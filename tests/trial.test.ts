// What a first user trial in a real browser found (21 Dec 2026), kept as tests.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildCatalog } from "../src/model/catalog";
import { WFM } from "../src/model/model";
import { sampleProject } from "../src/core/sample";
import { emptyProject, loadLocal, parseProject, type Hybrid, type Project } from "../src/core/project";
import { needs, measureSql } from "../src/core/overlay";
import { canPropose } from "../src/core/propose";
import { hookConfig } from "../src/core/hooks";

const c = buildCatalog(readFileSync("src/data/wfm-ontology.ttl", "utf8"));
const w = (id: string) => WFM + id;

describe("only a project.json is taken as a project", () => {
  test("a project written by the builder is read back as it was", () => {
    const p = sampleProject();
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  test("a project saved before newer fields existed still loads, with those fields empty", () => {
    const { hybrids: _h, columns: _c, ...old } = emptyProject();
    const got = parseProject(JSON.parse(JSON.stringify({ ...old, name: "Older" })));
    expect([got.name, got.hybrids, got.columns]).toEqual(["Older", [], []]);
  });
  test("other files from the same zip, and anything else, are refused", () => {
    const others: unknown[] = [{ foo: 1 }, [], [{ term: "WFM-0036", table: "t", sql: "SELECT 1", note: "" }], null, "text", 3,
      JSON.parse(JSON.stringify(hookConfig(sampleProject(), c))), { $schema: "https://json-schema.org/draft/2020-12/schema", type: "object" },
      { ...sampleProject(), classes: {} }, { ...sampleProject(), adopted: "all" }, { ...sampleProject(), version: 2 }];
    for (const x of others) expect(() => parseProject(x)).toThrow("not a project.json");
  });
});

test("stored state that is not a project is set aside, not lost", () => {
  const kept = new Map<string, string>([["wfm-ontology-builder:project", '{"version":2,"name":"From a later build"}']]);
  (globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } };
  expect(loadLocal()).toBeNull();
  expect(kept.get("wfm-ontology-builder:project:unreadable")).toContain("From a later build");
});

describe("a calculation joined from someone else", () => {
  test("is not yours to propose as a standard", () => {
    const v = c.variants.get(w("WFM-0036"))!;
    const mine: Hybrid = { id: "our-way", label: "Our way", basedOn: v.iri, numerator: v.numerator.slice(1), denominator: v.denominator };
    expect(canPropose(c, mine)).toBe(true);
    expect(canPropose(c, { ...mine, origin: "https://example.org/northside/calculation/our-way" })).toBe(false);
  });
});

describe("where it lives in your data", () => {
  test("every quantity the builder asks for by name has a row to name it in", () => {
    const base = sampleProject(), occ = w("WFM-0035"), v = c.variants.get(base.variants[occ])!;
    const p: Project = { ...base, columns: [{ term: w("WFM-0027"), table: "agent_interval", column: "in_work_seconds" }] };
    const asked = measureSql(c, p, v).missing, rows = needs(p, c).map(n => n.term);
    expect(asked.length).toBeGreaterThan(0);
    for (const q of asked) expect(rows).toContain(q);
    // Before any column is named, the rows are the totals only.
    expect(needs(base, c).map(n => n.term)).not.toContain(asked[0]);
  });
});

describe("names the ontology writes as one word are shown in plain words", () => {
  test("a roll-up rule and a unit read as words; ordinary labels are left alone", async () => {
    const { plain } = await import("../src/ui/shared");
    expect([plain("RatioOfSums"), plain("TimePerContact"), plain("Proportion"), plain("Average handle time"), plain("WFM-0036")])
      .toEqual(["ratio of sums", "time per contact", "Proportion", "Average handle time", "WFM-0036"]);
  });
});
