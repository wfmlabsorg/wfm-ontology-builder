// A small RFC 4180 CSV reader: quoted fields, doubled quotes, commas and newlines inside quotes.

export interface Table { header: string[]; rows: Record<string, string>[] }

export function parseCsv(text: string): Table {
  const records: string[][] = [];
  let field = "", rec: string[] = [], q = false;
  const t = text.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') { if (t[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { rec.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      rec.push(field); field = "";
      if (rec.some(f => f !== "")) records.push(rec);
      rec = [];
    } else field += ch;
  }
  rec.push(field);
  if (rec.some(f => f !== "")) records.push(rec);
  const [head = [], ...body] = records;
  const header = head.map(h => h.trim());
  return { header, rows: body.map(r => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()]))) };
}

/** A cell may hold several values separated by semicolons or vertical bars. */
export const cellValues = (s: string) => s.split(/[;|]/).map(v => v.trim()).filter(Boolean);
