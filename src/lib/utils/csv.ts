import { NextResponse } from "next/server";

export const CSV_UTF8_BOM = "\uFEFF";
export const MAX_CSV_EXPORT_ROWS = 10_000;

const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;

/**
 * Escapes a single CSV cell with:
 * 1. Formula injection protection (prefixes leading =, +, -, @, \t, \r with ')
 * 2. RFC 4180 quoting for commas, double quotes, and newlines
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  let str = value instanceof Date ? value.toISOString() : String(value);

  if (FORMULA_TRIGGER_REGEX.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

/**
 * Builds an RFC 4180 CSV string with UTF-8 BOM for clean Excel compatibility
 * and caps rows at MAX_CSV_EXPORT_ROWS for memory safety.
 */
export function buildCsv(
  headers: readonly string[],
  rows: ReadonlyArray<readonly unknown[]>,
  maxRows: number = MAX_CSV_EXPORT_ROWS,
): string {
  const safeRows = rows.slice(0, maxRows);
  const lines: string[] = [headers.map(escapeCsvCell).join(",")];

  for (const row of safeRows) {
    lines.push(row.map(escapeCsvCell).join(","));
  }

  return `${CSV_UTF8_BOM}${lines.join("\r\n")}`;
}

export function createCsvResponse(
  csvContent: string,
  filename: string,
): NextResponse {
  const safeFilename = filename
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 120);

  const finalName = safeFilename.endsWith(".csv")
    ? safeFilename
    : `${safeFilename}.csv`;

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${finalName}"`,
      "Cache-Control": "no-store",
    },
  });
}
