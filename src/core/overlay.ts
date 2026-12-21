// The data end: where each quantity lives in your own tables, and what that gives an AI agent.
// A person names a table and a column for each quantity their calculations need. From that the
// builder writes (1) overlay.json: for each measure, the SQL that computes it your way, in the
// {term, table, sql, note} form an agent or a SQL-writing pipeline reads; and (2)
// column-comments.sql: a comment on each column carrying its definition and WFM identifier, so the
// meaning travels with the database. Nothing is connected to and nothing is run: these are files.
import type { Catalog, Variant } from "../model/catalog";
import { WFM } from "../model/model";
import { withHybrids } from "./hybrid";
import type { ColumnMap, Project } from "./project";

const NAME = "[A-Za-z_][A-Za-z0-9_$]*";
/** A plain table name, with or without a schema in front: agent_time, wfm.agent_time. */
export const TABLE_OK = new RegExp(`^${NAME}(\\.${NAME}){0,2}$`);
export const COLUMN_OK = new RegExp(`^${NAME}$`);
export const mapOk = (m: ColumnMap) => TABLE_OK.test(m.table.trim()) && COLUMN_OK.test(m.column.trim());

const RATIO_OF_SUMS = WFM + "RatioOfSums";

/** The fewest quantities that make up one side exactly: a total stands for its parts when all of them are counted. */
export function collapse(c: Catalog, side: string[]): string[] {
  const m = c.model, set = new Set(side), out = new Set<string>();
  for (const leaf of side) {
    let top = leaf;
    for (const a of m.ancestors(leaf).path) { if (m.leaves(a).every(x => set.has(x))) top = a; else break; }
    out.add(top);
  }
  return [...out].sort();
}

/** The mapped columns that make up one side exactly, and the quantities still without a column. */
export function cover(c: Catalog, maps: ColumnMap[], side: string[]): { parts: ColumnMap[]; missing: string[] } {
  const m = c.model, left = new Set(side), parts: ColumnMap[] = [];
  const usable = maps.filter(mapOk).map(x => ({ x, leaves: m.leaves(x.term) })).sort((a, b) => b.leaves.length - a.leaves.length);
  for (const { x, leaves } of usable) if (leaves.length && leaves.every(l => left.has(l))) { parts.push(x); for (const l of leaves) left.delete(l); }
  return { parts, missing: collapse(c, [...left]) };
}

export interface Need { term: string; usedBy: string[] }
/** The quantities worth naming a column for: what the calculations you chose are made of. */
export function needs(p: Project, cat: Catalog): Need[] {
  const c = withHybrids(cat, p), by = new Map<string, string[]>();
  for (const me of c.measures) {
    const v = c.variants.get(p.variants[me.iri] ?? "");
    if (!v || !p.adopted.includes(me.iri) || !v.numerator.length) continue;
    // Once a column covers part of a side, what is left over is asked for too, so every quantity the hint names has a row.
    const left = [...cover(c, p.columns, v.numerator).missing, ...cover(c, p.columns, v.denominator).missing];
    for (const q of [...collapse(c, v.numerator), ...collapse(c, v.denominator), ...left]) by.set(q, [...new Set([...(by.get(q) ?? []), me.label])]);
  }
  return [...by].map(([term, usedBy]) => ({ term, usedBy })).sort((a, b) => c.label(a.term).localeCompare(c.label(b.term)));
}

const snake = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "value";

export interface MeasureSql { sql?: string; tables: string[]; missing: string[]; why?: string }
/** The SQL for one calculation over your columns: sum each side, then divide. One row, one number,
 *  the whole table; whoever asks a question adds the dates and filters. */
export function measureSql(cat: Catalog, p: Project, v: Variant): MeasureSql {
  const c = withHybrids(cat, p);
  if (!v.numerator.length || !v.denominator.length) return { tables: [], missing: [], why: "it is given by a formula, not by one quantity over another" };
  const roll = c.model.refs(v.basedOn ?? v.iri, WFM + "rollUp")[0];
  if (roll && roll !== RATIO_OF_SUMS) return { tables: [], missing: [], why: `the ontology rolls it up as “${c.label(roll)}”, not by summing each side` };
  const num = cover(c, p.columns, v.numerator), den = cover(c, p.columns, v.denominator);
  const missing = [...new Set([...num.missing, ...den.missing])];
  const tables = [...new Set([...num.parts, ...den.parts].map(x => x.table.trim()))];
  if (missing.length) return { tables, missing };
  const cols = (xs: ColumnMap[]) => xs.map(x => x.column.trim()).sort().join(" + ");
  const name = snake(c.label(v.measure));
  if (tables.length === 1)
    return { tables, missing, sql: `SELECT SUM(${cols(num.parts)})::numeric / NULLIF(SUM(${cols(den.parts)})::numeric, 0) AS ${name} FROM ${tables[0]}` };
  // Sides held in different tables are summed apart, so that joining them cannot double-count rows.
  const apart = (xs: ColumnMap[]) => [...new Set(xs.map(x => x.table.trim()))].sort().map(t => `(SELECT SUM(${cols(xs.filter(x => x.table.trim() === t))}) FROM ${t})`).join(" + ");
  return { tables, missing, sql: `SELECT (${apart(num.parts)})::numeric / NULLIF((${apart(den.parts)})::numeric, 0) AS ${name}` };
}

/** A calculation of your own also says what it is called, which standard measure it calculates and which standard
 *  calculation it starts from, since a reader of the file cannot look `local:` terms up in the WFM Ontology. */
export interface OverlayEntry { term: string; table: string; sql: string; note: string; label?: string; measure?: string; basedOn?: string }
/** One entry per measure whose calculation can be written over your columns. */
export function overlay(p: Project, cat: Catalog): { entries: OverlayEntry[]; skipped: string[] } {
  const c = withHybrids(cat, p), entries: OverlayEntry[] = [], skipped: string[] = [];
  const names = (xs: string[]) => collapse(c, xs).map(c.label).join(" + ");
  for (const me of c.measures) {
    const v = c.variants.get(p.variants[me.iri] ?? "");
    if (!v || !p.adopted.includes(me.iri)) continue;
    const s = measureSql(c, p, v);
    if (!s.sql) { skipped.push(`${me.label}: ${s.why ?? `no column named yet for ${s.missing.map(c.label).join(", ")}`}.`); continue; }
    const from = v.local && v.basedOn ? c.variants.get(v.basedOn) : undefined;
    entries.push({
      term: v.id, table: s.tables[0], sql: s.sql,
      note: [`${v.label}, a calculation of ${me.label} (${me.id}).`, `On top: ${names(v.numerator)}. Underneath: ${names(v.denominator)}.`,
        "Sum each side over the rows the question asks for, then divide. Never average the ratio across rows.",
        s.tables.length > 1 ? `The two sides are in different tables (${s.tables.join(", ")}): filter each the same way before dividing.` : "",
        v.local ? `A local calculation, not part of the WFM Ontology${from ? `; it starts from ${from.label} (${from.id})` : ""}. Do not compare it with a figure computed the standard way without saying so.` : ""].filter(Boolean).join(" "),
      ...(v.local ? { label: v.label, measure: me.id, ...(from ? { basedOn: from.id } : {}) } : {}),
    });
  }
  return { entries, skipped };
}
export const overlayJson = (p: Project, c: Catalog) => JSON.stringify(overlay(p, c).entries, null, 2) + "\n";

/** A comment on each column you named: its label, definition and WFM identifier, as a database stores it. */
export function columnComments(p: Project, cat: Catalog): string {
  const c = withHybrids(cat, p), q = (s: string) => `'${s.replace(/'/g, "''")}'`;
  const lines = p.columns.filter(mapOk).filter(x => c.byIri.has(x.term)).sort((a, b) => (a.table + a.column).localeCompare(b.table + b.column)).map(x => {
    const t = c.byIri.get(x.term)!;
    return `comment on column ${x.table.trim()}.${x.column.trim()} is ${q(`${t.label}. ${t.definition} WFM Labs ontology ${t.id}.`.replace(/\s+/g, " "))};`;
  });
  return `-- Column comments that carry each column's meaning. Review, then run against your own database.\n-- Written by the WFM Ontology Builder; it connects to nothing and has run nothing.\n${lines.join("\n")}\n`;
}
