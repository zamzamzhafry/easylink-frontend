const EXCEL_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function createExcelWorkbook() {
  const excelJsPackage = await import('exceljs');
  const ExcelJS = excelJsPackage.default ?? excelJsPackage;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'EasyLink HRD';
  workbook.created = new Date();
  return workbook;
}

export async function downloadExcelWorkbook(workbook, filename) {
  if (typeof window === 'undefined') {
    throw new Error('Excel export must run in a browser environment.');
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: EXCEL_MIME_TYPE });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

export function cellValueToText(value) {
  if (value == null) return '';
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  if (typeof value !== 'object') return String(value);
  if ('result' in value) return cellValueToText(value.result);
  if ('text' in value) return cellValueToText(value.text);
  if (Array.isArray(value.richText)) return value.richText.map((item) => item.text ?? '').join('');
  return '';
}

export function worksheetToRows(worksheet) {
  if (!worksheet) return [];

  const rows = [];
  worksheet.eachRow((row) => {
    const values = row.values;
    rows.push(
      Array.from({ length: worksheet.actualColumnCount }, (_, index) =>
        cellValueToText(values[index + 1])
      )
    );
  });

  return rows;
}

export function findWorksheetWithHeader(workbook, firstHeader, secondHeader) {
  const first = String(firstHeader ?? '')
    .trim()
    .toLowerCase();
  const second = String(secondHeader ?? '')
    .trim()
    .toLowerCase();
  return (
    workbook.worksheets.find((worksheet) => {
      const firstCell = cellValueToText(worksheet.getRow(1).getCell(1).value).trim().toLowerCase();
      const secondCell = cellValueToText(worksheet.getRow(1).getCell(2).value).trim().toLowerCase();
      return firstCell === first && secondCell === second;
    }) ?? null
  );
}

export function resolveImportedScheduleRows(rows, employees, shifts, parseRows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return parseRows(rows ?? [], employees, shifts);
  }

  const rowsFromCellArray = Array.isArray(rows[0]) ? rows : [rows];
  const markerIndex = rowsFromCellArray.findIndex(
    (row) =>
      String(row?.[0] ?? '')
        .trim()
        .toLowerCase() === 'nama' &&
      String(row?.[1] ?? '')
        .trim()
        .toLowerCase() === 'pin'
  );
  if (markerIndex < 0) {
    return parseRows(rowsFromCellArray, employees, shifts);
  }

  const templateRows = rowsFromCellArray.slice(markerIndex);
  const header = templateRows[0] ?? [];
  const dateColumns = [];
  const isDigitOnly = (value) =>
    value.length > 0 && [...value].every((char) => char >= '0' && char <= '9');
  const isDayLabel = (value) => {
    const [day, ...label] = value.split(/\s+/);
    const labelText = label.join('');
    return (
      day.length <= 2 &&
      isDigitOnly(day) &&
      [...labelText].every(
        (char) => char === '.' || char === '-' || char.toLowerCase() !== char.toUpperCase()
      )
    );
  };
  for (let index = 0; index < header.length; index += 1) {
    const value = header[index];
    const text = String(value ?? '').trim();
    const isoParts = text.split('-');
    const isIsoHeader =
      isoParts.length === 3 &&
      isoParts[0].length === 4 &&
      isoParts[1].length === 2 &&
      isoParts[2].length === 2 &&
      isoParts.every(isDigitOnly);
    const isCompactDayHeader =
      !/^total\s*(?:jam|hours?)(?:\s*\(.*\))?$/i.test(text) && isDayLabel(text);
    const isDateHeader = isIsoHeader || isCompactDayHeader;
    if (isDateHeader) dateColumns.push({ value, index });
  }
  const normalizedRows = [
    [header[0], header[1], ...dateColumns.map(({ value }) => value)],
    ...templateRows
      .slice(1)
      .map((row) => [
        row[0] ?? '',
        row[1] ?? '',
        ...dateColumns.map(({ index }) => row?.[index] ?? ''),
      ]),
  ];

  return parseRows(normalizedRows, employees, shifts);
}

export function uniqueWorksheetName(workbook, requestedName, fallback = 'Sheet') {
  const base =
    String(requestedName || fallback)
      .replace(/[:\\/?*\[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^'+|'+$/g, '')
      .slice(0, 31) || fallback;
  const usedNames = new Set(workbook.worksheets.map((worksheet) => worksheet.name.toLowerCase()));
  if (!usedNames.has(base.toLowerCase())) return base;

  for (let suffix = 2; ; suffix += 1) {
    const marker = ` (${suffix})`;
    const candidate = `${base.slice(0, 31 - marker.length)}${marker}`;
    if (!usedNames.has(candidate.toLowerCase())) return candidate;
  }
}

export function addWorksheetRows(workbook, name, rows, options = {}) {
  const worksheet = workbook.addWorksheet(uniqueWorksheetName(workbook, name));
  const safeRows = Array.isArray(rows) ? rows : [];
  if (options.columns) worksheet.columns = options.columns;
  worksheet.addRows(safeRows);

  const headerRow = Number(options.headerRow ?? 1);
  const header = worksheet.getRow(headerRow);
  const headerCellCount = Math.max(header.cellCount, header.actualCellCount);
  if (headerCellCount > 0) {
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F766E' },
    };
    header.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    header.height = 24;
    worksheet.views = [{ state: 'frozen', ySplit: headerRow }];

    if (options.autoFilter !== false && headerCellCount > 1) {
      worksheet.autoFilter = {
        from: { row: headerRow, column: 1 },
        to: { row: headerRow, column: headerCellCount },
      };
    }
  }

  worksheet.columns.forEach((column) => {
    let maxLength = 10;
    column.eachCell({ includeEmpty: false }, (cell) => {
      const value = cellValueToText(cell.value);
      maxLength = Math.max(maxLength, value.length);
    });
    column.width = Math.min(maxLength + 2, 42);
  });

  return worksheet;
}

export function protectScheduleWorksheet(worksheet) {
  worksheet.eachRow((row, rowNumber) => {
    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      cell.protection = {
        locked: rowNumber === 1 || columnNumber <= 2 || (rowNumber > 1 && columnNumber === 3),
      };
    });
    row.commit();
  });

  return worksheet.protect('', {
    selectLockedCells: true,
    selectUnlockedCells: true,
    autoFilter: true,
    sort: true,
  });
}
