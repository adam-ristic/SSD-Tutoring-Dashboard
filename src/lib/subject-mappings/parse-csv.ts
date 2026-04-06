/**
 * Minimal CSV parser: handles quoted fields (commas and newlines inside quotes).
 * Returns array of record objects with normalized keys.
 */
const QUOTE = '"';

function normalizeHeader(h: string): string {
  const t = h.trim().toLowerCase();
  if (t === 'pre-requisites' || t === 'pre-requisite') return 'prerequisites';
  return h.trim();
}

function parseLine(line: string): string[] {
  const out: string[] = [];
  let i = 0;
  let field = '';
  while (i < line.length) {
    if (line[i] === QUOTE) {
      i += 1;
      while (i < line.length) {
        if (line[i] === QUOTE) {
          i += 1;
          if (line[i] === QUOTE) {
            field += QUOTE;
            i += 1;
          } else {
            break;
          }
        } else {
          field += line[i];
          i += 1;
        }
      }
      out.push(field);
      field = '';
      if (line[i] === ',') i += 1;
      continue;
    }
    if (line[i] === ',') {
      out.push(field);
      field = '';
      i += 1;
      continue;
    }
    if (line[i] === '\r' || line[i] === '\n') break;
    field += line[i];
    i += 1;
  }
  if (field !== '' || out.length > 0) out.push(field);
  return out;
}

/**
 * Parse CSV string into rows of records. First row is headers (normalized).
 * Handles multiline: quoted fields may contain newlines.
 */
export function parseCSV(csv: string): Record<string, string>[] {
  const normalized = csv.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let start = 0;
  let inQuote = false;
  for (let i = 0; i <= normalized.length; i++) {
    const c = normalized[i];
    if (c === QUOTE) inQuote = !inQuote;
    else if (!inQuote && (c === '\n' || c === undefined)) {
      const line = normalized.slice(start, i).trim();
      if (line) {
        const fields = parseLine(line);
        if (fields.length > 0) rows.push(fields);
      }
      start = i + 1;
    }
  }
  if (rows.length === 0) return [];
  const headers = rows[0].map(normalizeHeader);
  const result: Record<string, string>[] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const rec: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      rec[headers[c]] = (row[c] ?? '').trim();
    }
    result.push(rec);
  }
  return result;
}

/** Build URL-safe slug from course name when course code is n/a. */
export function slugFromName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'course';
}
