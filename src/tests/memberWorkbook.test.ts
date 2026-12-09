import { Workbook } from 'exceljs-community';
import { describe, expect, it } from 'vitest';
import { createMemberWorkbookTemplate, memberWorkbookToCsv } from '../design-system/owner/memberWorkbook';

describe('member workbook import', () => {
  it('preserves the template header, names with commas and quotes, phone text, and Excel dates', async () => {
    const workbook = new Workbook();
    await workbook.xlsx.load(await createMemberWorkbookTemplate());
    workbook.worksheets[0].addRow(['Rao, "Asha"', 'asha@example.test', '+919876543210', '', new Date('2028-02-29T00:00:00Z')]);
    expect(await memberWorkbookToCsv(await workbook.xlsx.writeBuffer())).toBe(
      'name,email,phone,status,renewal_date\r\n"Rao, ""Asha""","asha@example.test","+919876543210","","2028-02-29"',
    );
  });

  it('rejects formula cells even when their cached result looks like a valid name', async () => {
    const workbook = new Workbook();
    const sheet = workbook.addWorksheet('Members');
    sheet.addRow(['name']);
    sheet.addRow([{ formula: 'UPPER("name")', result: 'NAME' }]);
    await expect(memberWorkbookToCsv(await workbook.xlsx.writeBuffer())).rejects.toThrow('Paste formula results as values');
  });
});
