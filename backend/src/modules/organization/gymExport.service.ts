import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { DatabaseError, PublicAppError, ValidationError } from '@errors/AppError';

const gymDataset = z.enum(['members', 'attendance', 'trainer-assignments', 'fees']);
const dateRange = z.object({ from: z.string().date(), to: z.string().date() });
const MAX_ROWS = 20_000;
const CSV_COLUMNS: Record<z.infer<typeof gymDataset>, string[]> = {
  members: ['member_id', 'name', 'email', 'phone', 'status', 'renewal_date', 'joined_at'],
  attendance: ['attendance_id', 'member_id', 'member_name', 'checked_in_at', 'checked_out_at', 'duration_minutes', 'status', 'location'],
  'trainer-assignments': ['assignment_id', 'member_id', 'member_name', 'trainer_id', 'trainer_name', 'assigned_at'],
  fees: ['entry_id', 'member_id', 'member_name', 'kind', 'label', 'due_id', 'target_entry_id', 'amount_paise',
    'currency', 'entry_date', 'method', 'reference', 'reason', 'recorded_at', 'recorded_by', 'superseded'],
};

const cellData = z.union([z.string(), z.number(), z.boolean(), z.null()]);
type Cell = z.infer<typeof cellData>;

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
    if (!selected.success) throw new ValidationError('Choose an available gym export.');
    const dataset = selected.data;
    let from: string | null = null;
    let to: string | null = null;
    if (dataset === 'attendance' || dataset === 'fees') {
      const range = dateRange.safeParse(query);
      if (!range.success || range.data.to < range.data.from ||
          Date.parse(range.data.to) - Date.parse(range.data.from) > 89 * 86_400_000) {
        throw new ValidationError('Provide a date range of up to 90 days.');
      }
      ({ from, to } = range.data);
    }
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
    const headers = CSV_COLUMNS[dataset];
    const rows = z.array(z.array(cellData).length(headers.length)).safeParse(data);
    if (!rows.success) throw new DatabaseError('Unable to read export rows.');
    return { filename: `striva-${dataset}.csv`, body: gymCsv(headers, rows.data) };
  }
}
