import type { SupabaseClient } from '@supabase/supabase-js';
import { PassThrough } from 'node:stream';
import { stream } from 'exceljs-community';
import { z } from 'zod';
import { DatabaseError, PublicAppError, ValidationError } from '@errors/AppError';

const gymDataset = z.enum(['members', 'attendance', 'trainer-assignments', 'fees']);
const exportOptions = z.object({ format: z.enum(['csv', 'xlsx']).default('csv') });
const dateRange = z.object({ from: z.string().date(), to: z.string().date() });
const MAX_ROWS = 20_000;
type GymDataset = z.infer<typeof gymDataset>;
const COLUMNS: Record<GymDataset, string[]> = {
  members: ['member_id', 'name', 'email', 'phone', 'status', 'renewal_date', 'joined_at'],
  attendance: ['attendance_id', 'member_id', 'member_name', 'checked_in_at', 'checked_out_at', 'duration_minutes', 'status', 'location'],
  'trainer-assignments': ['assignment_id', 'member_id', 'member_name', 'trainer_id', 'trainer_name', 'assigned_at'],
  fees: ['entry_id', 'member_id', 'member_name', 'kind', 'label', 'due_id', 'target_entry_id', 'amount_paise',
    'currency', 'entry_date', 'method', 'reference', 'reason', 'recorded_at', 'recorded_by', 'superseded'],
};
const SHEETS: Record<GymDataset, string> = {
  members: 'Members', attendance: 'Attendance', 'trainer-assignments': 'Trainer assignments', fees: 'Fee history',
};

const cellData = z.union([z.string(), z.number(), z.boolean(), z.null()]);
type Cell = z.infer<typeof cellData>;
type ExportSheet = { dataset: GymDataset; headers: string[]; rows: Cell[][] };

async function gymWorkbook(sheets: ExportSheet[]) {
  const output = new PassThrough();
  const chunks: Buffer[] = [];
  output.on('data', (chunk: Buffer) => chunks.push(chunk));
  const workbook = new stream.xlsx.WorkbookWriter({ stream: output });
  for (const { dataset, headers, rows } of sheets) {
    const sheet = workbook.addWorksheet(SHEETS[dataset], { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.columns = headers.map(header => ({ width: Math.max(16, header.length + 2) }));
    sheet.addRow(headers).commit();
    // Plain strings stay literal in Excel, including strings that start with "=" or "+".
    for (const row of rows) sheet.addRow(row).commit();
    sheet.commit();
  }
  await workbook.commit();
  return Buffer.concat(chunks);
}

export function gymCsv(headers: string[], rows: Cell[][]) {
  const record = (cells: Cell[]) => cells.map(cell => {
    let value = cell === null ? '' : String(cell);
    if (typeof cell === 'string' && (/^[\t\r\n]/u.test(value) || /^[\s\u0000-\u001F]*[=+\-@]/u.test(value))) {
      value = "'" + value;
    }
    return '"' + value.replace(/"/g, '""') + '"';
  }).join(',');
  return ['\uFEFF' + record(headers), ...rows.map(record)].join('\r\n') + '\r\n';
}

export class GymExportService {
  constructor(private readonly database: SupabaseClient) {}

  async download(orgId: string, datasetName: string, query: unknown) {
    const selected = gymDataset.safeParse(datasetName);
    if (!selected.success && datasetName !== 'all') throw new ValidationError('Choose an available gym export.');
    const options = exportOptions.safeParse(query);
    if (!options.success || (datasetName === 'all' && options.data.format !== 'xlsx')) {
      throw new ValidationError('Choose CSV or Excel. Exporting all records requires Excel.');
    }
    const { format } = options.data;
    const datasets = selected.success ? [selected.data] : gymDataset.options;
    let from: string | null = null;
    let to: string | null = null;
    if (datasets.includes('attendance') || datasets.includes('fees')) {
      const range = dateRange.safeParse(query);
      if (!range.success || range.data.to < range.data.from ||
          Date.parse(range.data.to) - Date.parse(range.data.from) > 89 * 86_400_000) {
        throw new ValidationError('Provide a date range of up to 90 days.');
      }
      ({ from, to } = range.data);
    }
    const sheets: ExportSheet[] = [];
    for (const dataset of datasets) {
      const dated = dataset === 'attendance' || dataset === 'fees';
      sheets.push(await this.readRows(orgId, dataset, dated ? from : null, dated ? to : null));
    }
    const filename = `striva-${datasetName}.${format}`;
    if (format === 'xlsx') {
      return {
        filename,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: await gymWorkbook(sheets),
      };
    }
    const [sheet] = sheets;
    return { filename, contentType: 'text/csv', body: gymCsv(sheet.headers, sheet.rows) };
  }

  private async readRows(orgId: string, dataset: GymDataset, from: string | null, to: string | null): Promise<ExportSheet> {
    const { data, error } = await this.database.rpc('export_gym_pilot_rows', {
      p_org: orgId, p_dataset: dataset, p_from: from, p_to: to,
    });
    if (error?.code === 'PGRST202') throw new PublicAppError('GYM_EXPORT_UNAVAILABLE', 'Gym exports are unavailable while the database is upgraded.', 503, true);
    if (error) throw new DatabaseError('Unable to export the gym records.');
    if (Array.isArray(data) && data.length > MAX_ROWS) {
      const message = from ? 'This export exceeds 20,000 rows. Select a shorter date range.'
        : 'This roster exceeds the 20,000-row export limit.';
      throw new PublicAppError('GYM_EXPORT_LIMIT', message, 413);
    }
    const headers = COLUMNS[dataset];
    const rows = z.array(z.array(cellData).length(headers.length)).safeParse(data);
    if (!rows.success) throw new DatabaseError('Unable to read export rows.');
    return { dataset, headers, rows: rows.data };
  }
}
