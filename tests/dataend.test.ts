import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildCatalog, valueBounds } from "../src/model/catalog";
import { WFM } from "../src/model/model";
import { sampleProject } from "../src/core/sample";
import { normalise, type Hybrid, type Project } from "../src/core/project";
import { hybridIri, withHybrids } from "../src/core/hybrid";
import { collapse, columnComments, cover, measureSql, needs, overlay, overlayJson } from "../src/core/overlay";
import { demoAnswer, demoWeek } from "../src/core/demo";

const c = buildCatalog(readFileSync("src/data/wfm-ontology.ttl", "utf8"));
const w = (id: string) => WFM + id;
const OCC = w("WFM-0035"), STD = w("WFM-0036"), std = c.variants.get(STD)!;
const IN_WORK = w("WFM-0027"), PRODUCTIVE = w("WFM-0025");
const mapped = (p: Project = sampleProject()): Project => ({ ...p, columns: [
  { term: IN_WORK, table: "wfm.agent_interval_time", column: "in_work_seconds" },
  { term: PRODUCTIVE, table: "wfm.agent_interval_time", column: "productive_seconds" },
] });

describe("where a calculation lives in your data", () => {
  test("a side is named by the fewest quantities that make it up exactly", () => {
    expect(collapse(c, std.numerator)).toEqual([IN_WORK]);
    expect(collapse(c, std.denominator)).toEqual([PRODUCTIVE]);
    expect(collapse(c, std.numerator.slice(1)).includes(IN_WORK)).toBe(false); // one part missing: the total no longer stands for it
  });
  test("the quantities to name are those the chosen calculations use, with the measures that use them", () => {
    const n = needs(sampleProject(), c);
    expect(n.find(x => x.term === IN_WORK)!.usedBy).toContain("Occupancy");
    expect(n.find(x => x.term === PRODUCTIVE)).toBeDefined();
    for (const x of n) expect(c.model.kind(x.term)).not.toBe("none");
  });
  test("occupancy over two named columns is the SQL a reviewer would write", () => {
    const s = measureSql(c, mapped(), std);
    expect(s.sql).toBe("SELECT SUM(in_work_seconds)::numeric / NULLIF(SUM(productive_seconds)::numeric, 0) AS occupancy FROM wfm.agent_interval_time");
    expect(s.missing).toEqual([]);
  });
  test("a quantity with no column is named as missing, and no SQL is written", () => {
    const p = { ...sampleProject(), columns: mapped().columns.slice(0, 1) };
    const s = measureSql(c, p, std);
    expect(s.sql).toBeUndefined();
    // In-work time has a column and is part of productive time, so only the rest of productive time is still needed.
    expect(s.missing).toEqual([w("WFM-0026")]);
    expect(overlay(p, c).skipped.some(x => x.startsWith("Occupancy: no column named yet for Available-idle time"))).toBe(true);
  });
  test("sides in different tables are summed apart, never joined", () => {
    const p = mapped(); p.columns[1] = { ...p.columns[1], table: "wfm.agent_day_time" };
    expect(measureSql(c, p, std).sql).toBe("SELECT ((SELECT SUM(in_work_seconds) FROM wfm.agent_interval_time))::numeric / NULLIF(((SELECT SUM(productive_seconds) FROM wfm.agent_day_time))::numeric, 0) AS occupancy");
    expect(overlay(p, c).entries.find(e => e.term === "WFM-0036")!.note).toContain("different tables");
  });
  test("parts can be named one by one when there is no column for the total", () => {
    const p: Project = { ...sampleProject(), columns: [...std.numerator.map((q, i) => ({ term: q, table: "t", column: "n" + i })), { term: PRODUCTIVE, table: "t", column: "prod" }] };
    const got = cover(c, p.columns, std.numerator);
    expect(got.missing).toEqual([]);
    expect(got.parts.length).toBe(std.numerator.length);
    expect(measureSql(c, p, std).sql).toContain(`SUM(${std.numerator.map((_, i) => "n" + i).sort().join(" + ")})`);
  });
  test("a name that is not a plain table or column name is never written into SQL", () => {
    const p = mapped(); p.columns[0] = { ...p.columns[0], column: "x); DROP TABLE agents; --" };
    expect(measureSql(c, p, std).sql).toBeUndefined();
    expect(overlayJson(p, c)).not.toContain("DROP");
    expect(columnComments(p, c)).not.toContain("DROP");
  });
  test("a calculation that the ontology does not roll up by summing gets no SQL, with the reason", () => {
    const other = [...c.variants.values()].find(v => v.numerator.length && v.denominator.length && (c.model.refs(v.iri, WFM + "rollUp")[0] ?? WFM + "RatioOfSums") !== WFM + "RatioOfSums");
    if (!other) return; // none in this copy of the ontology
    expect(measureSql(c, sampleProject(), other).why).toContain("rolls it up");
  });
});

describe("the overlay an AI agent or a data team reads", () => {
  test("each entry is term, table, sql and a note that says how to roll it up", () => {
    const { entries } = overlay(mapped(), c);
    const e = entries.find(x => x.term === "WFM-0036")!;
    expect(Object.keys(e)).toEqual(["term", "table", "sql", "note"]);
    expect(e.table).toBe("wfm.agent_interval_time");
    expect(e.note).toContain("On top: In-work time. Underneath: Productive time.");
    expect(e.note).toContain("Never average the ratio");
    expect(JSON.parse(overlayJson(mapped(), c))).toEqual(entries);
  });
  test("a calculation of your own is written with its own columns and marked as not standard", () => {
    const h: Hybrid = { id: "our-way", label: "Occupancy, our way", basedOn: STD, numerator: std.numerator.slice(1), denominator: std.denominator };
    const base = sampleProject();
    const p: Project = { ...base, hybrids: [h], variants: { ...base.variants, [OCC]: hybridIri(base.base, h.id) },
      columns: [...h.numerator.map((q, i) => ({ term: q, table: "t", column: "part_" + i })), { term: PRODUCTIVE, table: "t", column: "productive_seconds" }] };
    const e = overlay(p, c).entries.find(x => x.term === "local:our-way")!;
    expect(e.sql).toContain("NULLIF(SUM(productive_seconds)::numeric, 0) AS occupancy FROM t");
    expect(e.note).toContain("A local calculation, not part of the WFM Ontology");
    expect(e.note).toContain("WFM-0036");
    // A reader cannot look a local term up in the WFM Ontology, so the entry names itself and what it calculates.
    expect(Object.keys(e)).toEqual(["term", "table", "sql", "note", "label", "measure", "basedOn"]);
    expect([e.label, e.measure, e.basedOn]).toEqual(["Occupancy, our way", "WFM-0035", "WFM-0036"]);
    expect(needs(p, c).map(n => n.term)).not.toContain(IN_WORK); // the total no longer fits; its parts are asked for
  });
  test("column comments carry the label, the definition and the WFM identifier, safely quoted", () => {
    const sql = columnComments(mapped(), c);
    expect(sql).toContain("comment on column wfm.agent_interval_time.in_work_seconds is 'In-work time. ");
    expect(sql).toContain("WFM Labs ontology WFM-0027.';");
    for (const line of sql.split("\n").filter(l => l.startsWith("comment"))) expect((line.match(/(?<!')'(?!')/g) ?? []).length).toBe(2);
  });
  test("an older project.json has no columns and nothing breaks", () => {
    const { columns: _gone, ...old } = sampleProject();
    const p = normalise(old);
    expect(p.columns).toEqual([]);
    expect(overlay(p, c).entries).toEqual([]);
  });
});

describe("the worked answer on an invented week", () => {
  test("the week is the same every time and gives every single quantity a value", () => {
    const a = demoWeek(c), b = demoWeek(withHybrids(c, sampleProject()));
    expect(a).toBe(b);
    for (const q of c.model.quantities.filter(x => !c.model.children.has(x))) expect(a.get(q)).toBeGreaterThan(0);
  });
  test("occupancy comes out where a practitioner expects, and every answer respects the range its arithmetic allows", () => {
    const occ = demoAnswer(c, std)!;
    expect(occ.value).toBeGreaterThan(0.7);
    expect(occ.value).toBeLessThan(0.95);
    expect(occ.text).toMatch(/^\d\d\.\d%$/);
    for (const v of c.variants.values()) {
      const a = demoAnswer(c, v), b = valueBounds(v);
      if (!a) { expect(v.numerator.length === 0 || v.denominator.length === 0).toBe(true); continue; }
      if (b.min !== undefined) expect(a.value).toBeGreaterThanOrEqual(b.min);
      if (b.max !== undefined) expect(a.value).toBeLessThanOrEqual(b.max);
    }
  });
  test("leaving a quantity out moves the answer: the gap is the definition", () => {
    const mine = demoAnswer(c, { ...std, numerator: std.numerator.slice(1) })!, theirs = demoAnswer(c, std)!;
    expect(mine.value).toBeLessThan(theirs.value);
    expect(mine.bottom).toBe(theirs.bottom);
  });
  test("a calculation given by a formula is not run", () => {
    const formula = [...c.variants.values()].find(v => !v.numerator.length && v.formula.length)!;
    expect(demoAnswer(c, formula)).toBeUndefined();
  });
});
