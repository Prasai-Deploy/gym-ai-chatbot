import type { SupabaseClient } from '@supabase/supabase-js';
import { parse } from 'csv-parse/sync';
import { describe, expect, it, vi } from 'vitest';
import { Workbook } from 'exceljs-community';
import { GymExportService, gymCsv } from '../../src/modules/organization/gymExport.service';

describe('gym pilot CSV export', () => {
  it('preserves Unicode, commas, line breaks, and quotes and neutralizes spreadsheet formulas', () => {
    const csv = gymCsv(['name', 'notes', 'phone', 'number'], [
      ['आशा, "Rao"', '  =1+1', '+919123456789', -100],
      ['Member', '\n@risk', null, 5],
      ['New\nLine', 'Text', null, 0],
    ]);
    expect(parse(csv, { bom: true })).toEqual([
      ['name', 'notes', 'phone', 'number'],
      ['आशा, "Rao"', "'  =1+1", "'+919123456789", '-100'],
      ['Member', "'\n@risk", '', '5'],
      ['New\nLine', 'Text', '', '0'],
    ]);
  });

  it('rejects invalid datasets and ranges before accessing the database', async () => {
    const rpc = vi.fn();
    const service = new GymExportService({ rpc } as unknown as SupabaseClient);
    await expect(service.download('verified-gym', 'subscriptions', {})).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.download('verified-gym', 'fees', { from: '2026-09-01', to: '2026-12-01' })).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.download('verified-gym', 'attendance', { from: '2026-12-08', to: '2026-12-07' })).rejects.toMatchObject({ statusCode: 400 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('uses the verified gym and returns headers for empty exports', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    const service = new GymExportService({ rpc } as unknown as SupabaseClient);
    const result = await service.download('verified-gym', 'members', { organization_id: 'other-gym' });
    expect(rpc).toHaveBeenCalledWith('export_gym_pilot_rows', { p_org: 'verified-gym', p_dataset: 'members', p_from: null, p_to: null });
    expect(result.filename).toBe('striva-members.csv');
    expect(parse(result.body, { bom: true })).toEqual([['member_id', 'name', 'email', 'phone', 'status', 'renewal_date', 'joined_at']]);
  });

  it('reports an oversized export without returning a partial file', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: Array.from({ length: 20_001 }, () => []), error: null });
    const service = new GymExportService({ rpc } as unknown as SupabaseClient);
    await expect(service.download('verified-gym', 'attendance', { from: '2026-12-01', to: '2026-12-07' }))
      .rejects.toMatchObject({ statusCode: 413, code: 'GYM_EXPORT_LIMIT' });
  });

  it('exports a single scoped workbook with separate sheets and literal spreadsheet strings', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null })
      .mockResolvedValueOnce({ data: [['id', '=1+1', null, '+919123456789', 'active', null, '2026-12-01']], error: null });
    const service = new GymExportService({ rpc } as unknown as SupabaseClient);
    const range = { from: '2026-12-01', to: '2026-12-08' };
    const result = await service.download('verified-gym', 'all', { ...range, format: 'xlsx' });
    expect(result.filename).toBe('striva-all.xlsx');
    expect(result.contentType).toMatch(/spreadsheetml/);
    const workbook = new Workbook();
    await workbook.xlsx.load(result.body as Buffer);
    expect(workbook.worksheets.map(sheet => sheet.name)).toEqual(['Members', 'Attendance', 'Trainer assignments', 'Fee history']);
    expect(workbook.getWorksheet('Members')?.getCell('B2').value).toBe('=1+1');
    expect(workbook.getWorksheet('Members')?.getCell('D2').value).toBe('+919123456789');
    expect(rpc.mock.calls.map(([, args]) => args)).toEqual([
      { p_org: 'verified-gym', p_dataset: 'members', p_from: null, p_to: null },
      { p_org: 'verified-gym', p_dataset: 'attendance', p_from: range.from, p_to: range.to },
      { p_org: 'verified-gym', p_dataset: 'trainer-assignments', p_from: null, p_to: null },
      { p_org: 'verified-gym', p_dataset: 'fees', p_from: range.from, p_to: range.to },
    ]);
  });
});
