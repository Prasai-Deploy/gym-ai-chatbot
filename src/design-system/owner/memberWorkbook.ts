import { Workbook } from 'exceljs-community';

const columns = ['name', 'email', 'phone', 'status', 'renewal_date'];
const maxRows = 2_001; // Header plus member rows.

export async function memberWorkbookToCsv(file: ArrayBuffer) {
  const workbook = new Workbook();
  try {
    await workbook.xlsx.load(file);
  } catch {
    throw new Error('This workbook could not be opened. Save it as an Excel .xlsx file or use the CSV template.');
  }
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 2 || sheet.rowCount > maxRows || sheet.columnCount > columns.length) {
    throw new Error('Use the first worksheet for the template headers and 1 to 2,000 member rows.');
  }
  const headers = Array.from({ length: sheet.columnCount }, (_, index) => {
    const value = sheet.getRow(1).getCell(index + 1).value;
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
  });
  if (!headers.includes('name') || headers.some(header => !columns.includes(header))
      || new Set(headers).size !== headers.length) {
    throw new Error('Use the member template with a name column and unique supported headers.');
  }
  const lines = [headers.join(',')];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
    const row = sheet.getRow(rowNumber);
    const values = headers.map((header, index) => {
      const cell = row.getCell(index + 1);
      const value = cell.value;
      if (value === null) return '';
      if (cell.isMerged) throw new Error(`Unmerge the cells in row ${rowNumber} before importing.`);
      if (typeof value === 'string') return value;
      if (header === 'renewal_date' && value instanceof Date && Number.isFinite(value.getTime())) {
        return value.toISOString().slice(0, 10);
      }
      if (header === 'phone' && typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
      throw new Error(`Use plain text or an Excel date in row ${rowNumber}. Paste formula results as values before importing.`);
    });
    // Blank worksheet rows keep their row numbers in the server's preview.
    lines.push(values.some(value => value.trim()) ? values.map(value => '"' + value.replaceAll('"', '""') + '"').join(',') : '');
  }
  return lines.join('\r\n');
}

export async function createMemberWorkbookTemplate() {
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet('Members');
  sheet.columns = columns.map(header => ({ header, key: header, width: 22 }));
  sheet.getColumn('phone').numFmt = '@';
  sheet.getColumn('renewal_date').numFmt = 'yyyy-mm-dd';
  sheet.getRow(1).font = { bold: true };
  return workbook.xlsx.writeBuffer();
}
