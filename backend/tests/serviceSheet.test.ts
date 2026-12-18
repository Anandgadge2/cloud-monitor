import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serviceRows } from '../../frontend/src/lib/serviceSheet';
import * as XLSX from '../../frontend/node_modules/xlsx';
test('Service imports preserve codes, reject truncated and ambiguous data', async () => {
  const csv = (s: string) => new File(['skuCode,quantity\n' + s], 'sample.csv');
  assert.deepEqual(await serviceRows(csv('0001,2')), [['0001', '2']]);
  await assert.rejects(serviceRows(csv('001,1\n001,1')), /Duplicate/);
  await assert.rejects(
    serviceRows(
      csv(Array.from({ length: 501 }, (_, i) => i + ',1').join('\n'))
    ),
    /500/
  );
  const book = XLSX.utils.book_new(),
    sheet = XLSX.utils.aoa_to_sheet([
      ['skuCode', 'quantity'],
      ['VM', 2],
    ]);
  XLSX.utils.book_append_sheet(book, sheet, 'Usage');
  const file = () =>
    new File(
      [XLSX.write(book, { type: 'array', bookType: 'xlsx' })],
      'data.xlsx'
    );
  assert.deepEqual(await serviceRows(file()), [['VM', '2']]);
  sheet.B2.f = '1+1';
  await assert.rejects(serviceRows(file()), /formulas/);
});
