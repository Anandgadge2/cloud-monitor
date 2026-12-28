// RFC-4180 compatible CSV parser (no external dependencies).
// Handles UTF-8 BOM, CRLF/LF/CR newlines, quoted fields, embedded commas/newlines,
// and escaped double quotes ("").

export interface ParsedCsv {
  headers: string[];
  rows: string[][];
}

export function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, "");
}

export function parseCsv(input: string): ParsedCsv {
  const text = stripBom(input);
  const allRows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field.trim());
      field = "";
      if (row.some((cell) => cell.length > 0)) {
        allRows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  // Push final field/row
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) {
      allRows.push(row);
    }
  }

  if (allRows.length === 0) {
    return { headers: [], rows: [] };
  }

  const [headers, ...rows] = allRows;
  return { headers, rows };
}

export function normalizeHeaderKey(header: string): string {
  return header
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s\-_]+/g, "");
}

export function cleanNumericCell(raw: string): string {
  return raw.replace(/[₹,\s]/g, "").trim();
}
