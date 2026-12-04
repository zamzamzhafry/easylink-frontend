import assert from 'node:assert/strict';
import test from 'node:test';

const {
  addWorksheetRows,
  createExcelWorkbook,
  protectScheduleWorksheet,
  resolveImportedScheduleRows,
  uniqueWorksheetName,
  worksheetToRows,
} = await import('../lib/excel-export.js');
const { parseScheduleTemplateRows } = await import('../lib/schedule-helpers.js');

test('ExcelJS workbook helpers round-trip values and formula columns', async () => {
  const workbook = await createExcelWorkbook();
  const worksheet = addWorksheetRows(workbook, 'Team / North', [
    ['Employee', 'PIN', 'Total Hours', '01 Sen'],
    ['Ada', '001', { formula: 'SUM(D2:D2)', result: 8 }, 'Pagi'],
  ]);
  await protectScheduleWorksheet(worksheet);

  assert.equal(worksheet.name, 'Team   North'.replace(/\s+/g, ' '));
  assert.deepEqual(worksheetToRows(worksheet), [
    ['Employee', 'PIN', 'Total Hours', '01 Sen'],
    ['Ada', '001', '8', 'Pagi'],
  ]);
  assert.equal(worksheet.views[0].ySplit, 1);
  assert.deepEqual(worksheet.autoFilter, {
    from: { row: 1, column: 1 },
    to: { row: 1, column: 4 },
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const importedModule = await import('exceljs');
  const ExcelJS = importedModule.default ?? importedModule;
  const imported = new ExcelJS.Workbook();
  await imported.xlsx.load(buffer);

  assert.equal(imported.getWorksheet(worksheet.name).getCell('C2').value.result, 8);
  assert.equal(imported.getWorksheet(worksheet.name).getCell('C2').value.formula, 'SUM(D2:D2)');
  assert.equal(worksheet.getCell('C2').protection.locked, true);
  assert.equal(worksheet.getCell('D2').protection.locked, false);
});

test('Excel worksheet names are unique case-insensitively and stay under 31 chars', async () => {
  const workbook = await createExcelWorkbook();
  addWorksheetRows(workbook, 'Operations', [['Header']]);

  const duplicate = uniqueWorksheetName(workbook, 'operations');
  const longName = uniqueWorksheetName(workbook, `${'Long group '.repeat(5)}Name`);

  assert.equal(duplicate, 'operations (2)');
  assert.ok(longName.length <= 31);
});

test('schedule template import skips the generated Total Jam formula column', () => {
  const result = parseScheduleTemplateRows(
    [
      ['Nama', 'PIN', 'Total Jam', '01 Sen', '02 Sel'],
      ['Ada', '001', 16, 'Pagi', 'Malam'],
    ],
    [{ id: 7, pin: '001', nama: 'Ada' }],
    [
      { id: 2, nama_shift: 'Pagi' },
      { id: 4, nama_shift: 'Malam' },
    ],
    { from: '2026-01-01', to: '2026-01-02' }
  );

  assert.deepEqual(result.errors, []);
  assert.deepEqual(
    result.entries.map((entry) => [entry.tanggal, entry.shift_id]),
    [
      ['2026-01-01', 2],
      ['2026-01-02', 4],
    ]
  );
});

test('schedule workbook import finds the group sheet after Info and Shift Reference', () => {
  const rows = [
    ['Instructions'],
    ['Fill the shift name'],
    [],
    ['Nama', 'PIN', 'Total Jam', '01 Sen', '02 Sel'],
    ['Ada', '001', 16, 'Pagi', 'Malam'],
  ];
  const result = resolveImportedScheduleRows(
    rows,
    [{ id: 7, pin: '001', nama: 'Ada' }],
    [
      { id: 2, nama_shift: 'Pagi' },
      { id: 4, nama_shift: 'Malam' },
    ],
    (normalizedRows, employees, shifts) =>
      parseScheduleTemplateRows(normalizedRows, employees, shifts, {
        from: '2026-01-01',
        to: '2026-01-02',
      })
  );

  assert.deepEqual(result.errors, []);
  assert.deepEqual(
    result.entries.map((entry) => entry.shift_id),
    [2, 4]
  );
});
