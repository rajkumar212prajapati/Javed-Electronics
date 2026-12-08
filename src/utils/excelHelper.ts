import ExcelJS from 'exceljs';

export interface ExcelSheetDefinition {
  name: string;
  rows: Record<string, unknown>[];
  colWidths?: number[];
}

export interface ExcelReadOptions {
  sheetNameMatcher?: RegExp;
  maxRows?: number;
  maxBytes?: number;
}

export interface ExcelReadResult {
  sheetName: string;
  rows: Record<string, unknown>[];
}

const DEFAULT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB safety limit
const DEFAULT_MAX_ROWS = 5000;
const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeSheetName(name: string): string {
  // Excel forbids: \ / ? * [ ] : and max length is 31 chars
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim();
  return (cleaned || 'Sheet1').slice(0, 31);
}

function sanitizeHeaderKey(raw: unknown): string {
  const key = String(raw ?? '').trim();
  if (!key || BLOCKED_KEYS.has(key)) return '';
  return key;
}

function normalizeCellValue(val: ExcelJS.CellValue): unknown {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined) {
      return normalizeCellValue(val.result as ExcelJS.CellValue);
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text || '').join('');
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text;
    }
    if ('hyperlink' in val && typeof val.hyperlink === 'string') {
      return val.hyperlink;
    }
    return String(val);
  }
  return val;
}

/**
 * Generates an .xlsx file in the browser using exceljs and triggers a safe Blob download.
 */
export async function exportSheetsToExcel(
  sheets: ExcelSheetDefinition[],
  filename: string
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Javed Electronics';
  workbook.created = new Date();

  for (const sheetDef of sheets) {
    const worksheet = workbook.addWorksheet(sanitizeSheetName(sheetDef.name));
    const rows = sheetDef.rows || [];

    // Preserve column order across all rows
    const headerSet = new Set<string>();
    for (const row of rows) {
      for (const key of Object.keys(row)) {
        if (!BLOCKED_KEYS.has(key)) headerSet.add(key);
      }
    }
    const headers = Array.from(headerSet);

    if (headers.length > 0) {
      worksheet.columns = headers.map((header, idx) => ({
        header,
        key: header,
        width: sheetDef.colWidths?.[idx] || Math.min(48, Math.max(14, header.length + 4)),
      }));

      // Style header row cleanly
      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true };

      for (const row of rows) {
        const cleanRow: Record<string, unknown> = {};
        for (const h of headers) {
          const cellVal = row[h];
          cleanRow[h] = cellVal === undefined || cellVal === null ? '' : cellVal;
        }
        worksheet.addRow(cleanRow);
      }
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Lightweight RFC-4180 compliant CSV parser for fallback when users upload .csv files.
 */
function parseCsvToRows(text: string, maxRows: number): Record<string, unknown>[] {
  const lines: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const normalized = text.replace(/^\uFEFF/, ''); // strip UTF-8 BOM
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        lines.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        lines.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (lines.length > maxRows + 1) {
      throw new Error(`CSV exceeds maximum allowed ${maxRows} rows.`);
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    lines.push(row);
  }

  if (lines.length < 2) return [];
  const headers = lines[0].map((h) => sanitizeHeaderKey(h));
  const result: Record<string, unknown>[] = [];

  for (let r = 1; r < lines.length; r++) {
    const values = lines[r];
    if (values.every((v) => !v.trim())) continue;
    const obj: Record<string, unknown> = Object.create(null);
    headers.forEach((header, idx) => {
      if (header) obj[header] = (values[idx] ?? '').trim();
    });
    result.push({ ...obj });
  }
  return result;
}

/**
 * Safely reads rows from an uploaded .xlsx or .csv File with file size, row count,
 * and prototype-pollution safeguards.
 */
export async function readSheetFromFile(
  file: File,
  options: ExcelReadOptions = {}
): Promise<ExcelReadResult> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxRows = options.maxRows ?? DEFAULT_MAX_ROWS;

  if (file.size > maxBytes) {
    throw new Error(`File too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Max allowed is ${(maxBytes / (1024 * 1024)).toFixed(0)} MB.`);
  }

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.csv')) {
    const text = await file.text();
    const rows = parseCsvToRows(text, maxRows);
    return { sheetName: 'CSV', rows };
  }

  if (!lowerName.endsWith('.xlsx')) {
    throw new Error('Unsupported file format. Please upload an .xlsx or .csv file.');
  }

  const arrayBuffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  if (workbook.worksheets.length === 0) {
    return { sheetName: '', rows: [] };
  }

  let targetSheet = workbook.worksheets[0];
  if (options.sheetNameMatcher) {
    const matched = workbook.worksheets.find((ws) => options.sheetNameMatcher!.test(ws.name));
    if (matched) targetSheet = matched;
  }

  const headers: string[] = [];
  const headerRow = targetSheet.getRow(1);
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber] = sanitizeHeaderKey(normalizeCellValue(cell.value));
  });

  const rows: Record<string, unknown>[] = [];
  const totalRows = targetSheet.rowCount;
  if (totalRows > maxRows + 1) {
    throw new Error(`Spreadsheet exceeds maximum allowed ${maxRows} rows.`);
  }

  for (let rowNum = 2; rowNum <= totalRows; rowNum++) {
    const row = targetSheet.getRow(rowNum);
    const obj: Record<string, unknown> = {};
    let hasAnyValue = false;

    for (let colIdx = 1; colIdx < headers.length; colIdx++) {
      const key = headers[colIdx];
      if (!key) continue;
      const normalized = normalizeCellValue(row.getCell(colIdx).value);
      if (normalized !== '' && normalized !== null && normalized !== undefined) {
        hasAnyValue = true;
      }
      obj[key] = normalized;
    }

    if (hasAnyValue) {
      rows.push(obj);
    }
  }

  return { sheetName: targetSheet.name, rows };
}
