import { ApiError } from "./errors.js";

/** Small RFC 4180 reader that accepts quoted commas and line breaks. */
export const parseCsv = (source: string): string[][] => {
  const text = source.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else field += char;
      continue;
    }
    if (char === '"') {
      if (field) throw new ApiError(400, "CSVの引用符形式が正しくありません。");
      quoted = true;
    } else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += char;
  }
  if (quoted) throw new ApiError(400, "CSVの引用符が閉じられていません。");
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((values) => values.some((value) => value !== ""));
};

export const csvText = (headers: string[], rows: Array<Array<string | number | boolean | null>>) => {
  const quote = (value: string | number | boolean | null) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  return `\uFEFF${[headers, ...rows].map((row) => row.map(quote).join(",")).join("\r\n")}\r\n`;
};

export type CsvRow = Record<string, string | number> & { row_number: number };

export const csvObjects = (source: string, expectedHeaders: string[]): CsvRow[] => {
  const rows = parseCsv(source);
  if (rows.length < 2) throw new ApiError(400, "CSVには見出し行と1件以上のデータが必要です。");
  const headers = rows[0] ?? [];
  if (headers.length !== expectedHeaders.length || expectedHeaders.some((header, index) => headers[index] !== header))
    throw new ApiError(400, `CSVの見出しは ${expectedHeaders.join(",")} にしてください。`);
  return rows.slice(1).map((row, index) => ({
    ...(Object.fromEntries(expectedHeaders.map((header, column) => [header, row[column] ?? ""])) as Record<string, string>),
    row_number: index + 2,
  })) as CsvRow[];
};
