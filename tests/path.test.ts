import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildCatalog } from "../src/model/catalog";
import { WFM } from "../src/model/model";
import { sampleProject } from "../src/core/sample";
import { emptyProject, type Project } from "../src/core/project";
import { hybridIri } from "../src/core/hybrid";
import { STAGES, inUse, pathState, places, publishedFor, takeUp, tracked } from "../src/core/path";
import { checkModel } from "../src/core/checks";

const c = buildCatalog(readFileSync("src/data/wfm-ontology.ttl", "utf8"));
const w = (id: string) => WFM + id;
const OCC = w("WFM-0035"), STD = w("WFM-0036"), std = c.variants.get(STD)!;
const done = (p: Project, m = OCC) => pathState(p, c, m).filter(s => s.done).map(s => s.id);

describe("the guided path for one measure", () => {
  test("has five stages in the order of the flow: definitions, taxonomy, ontology, knowledge graph, answer", () => {
    expect(STAGES.map(s => s.id)).toEqual(["definitions", "taxonomy", "ontology", "graph", "answer"]);
    expect(pathState(emptyProject(), c, OCC).map(s => s.id)).toEqual(STAGES.map(s => s.id));
  });
  test("stage 1 lists what publishers say, with a link and which calculation each matches", () => {
    const pub = publishedFor(c, OCC);
    expect(pub.length).toBeGreaterThan(1);
    const wiki = pub.find(d => d.id === "DEF-0002")!;
    expect(wiki).toMatchObject({ publisher: "WFM Labs wiki", term: "Occupancy", match: "closely", to: [STD], accessed: "2026-11-29" });
    expect(wiki.url).toMatch(/^https:\/\//);
    for (const d of pub) expect(["exactly", "closely", "possibly", "no match"]).toContain(d.match);
    for (const m of c.measures) expect(() => publishedFor(c, m.iri)).not.toThrow();
  });
  test("a blank project has nothing done; taking the measure up does stages 1, 2, 3 and 5 at once", () => {
    const blank = emptyProject();
    expect(done(blank)).toEqual([]);
    const p = takeUp(blank, c, OCC);
    expect(p.variants[OCC]).toBe(STD); // the recommended calculation
    expect(done(p)).toEqual(["definitions", "taxonomy", "ontology", "answer"]);
    expect(checkModel(p, c).filter(f => f.severity === "Error")).toEqual([]);
    expect(checkModel(p, c).filter(f => f.where === "Occupancy")).toEqual([]); // nothing it needs is untracked
  });
  test("taking up never changes a calculation already chosen", () => {
    const other = c.measures.find(m => m.iri === OCC)!.variants.find(v => v.iri !== STD)!;
    const p = takeUp({ ...emptyProject(), variants: { [OCC]: other.iri } }, c, OCC);
    expect(p.variants[OCC]).toBe(other.iri);
    expect(takeUp(p, c, OCC)).toEqual(p);
  });
  test("stage 2 places each quantity under its broader terms, broadest first", () => {
    const spots = places(c, std);
    expect(spots.map(s => [s.side, s.term])).toEqual([["top", w("WFM-0027")], ["underneath", w("WFM-0025")]]);
    const inWork = spots[0];
    expect(inWork.path.at(-1)).toBe(w("WFM-0025")); // in-work time sits directly under productive time
    expect(c.model.parent.has(inWork.path[0])).toBe(false); // and the line starts at the top of paid time
  });
  test("a total counts as tracked when every part of it is", () => {
    const parts = c.model.leaves(w("WFM-0027"));
    expect(tracked({ ...emptyProject(), adopted: parts }, c, w("WFM-0027"))).toBe(true);
    expect(tracked({ ...emptyProject(), adopted: parts.slice(1) }, c, w("WFM-0027"))).toBe(false);
  });
  test("stage 4 is done once the columns are named, and says it is optional until then", () => {
    const p = takeUp(emptyProject(), c, OCC);
    expect(pathState(p, c, OCC).find(s => s.id === "graph")).toEqual({ id: "graph", done: false, state: "optional: columns not named" });
    const q = { ...p, columns: [{ term: w("WFM-0027"), table: "t", column: "a" }, { term: w("WFM-0025"), table: "t", column: "b" }] };
    expect(done(q)).toEqual(STAGES.map(s => s.id));
  });
  test("a calculation of your own walks the same path and is named as yours", () => {
    const base = takeUp(emptyProject(), c, OCC);
    const p: Project = { ...base, hybrids: [{ id: "ours", label: "Occupancy, ours", basedOn: STD, numerator: std.numerator.slice(1), denominator: std.denominator }], variants: { ...base.variants, [OCC]: hybridIri(base.base, "ours") } };
    expect(inUse(p, c, OCC)!.local).toBe(true);
    const s = pathState(p, c, OCC);
    expect(s.find(x => x.id === "ontology")).toEqual({ id: "ontology", done: true, state: "your own calculation" });
    expect(s.find(x => x.id === "answer")!.done).toBe(true);
    expect(done(takeUp(p, c, OCC))).toContain("taxonomy"); // tracking its own parts completes stage 2
  });
  test("a measure given by a formula still has a path: nothing to place, and the answer is not run", () => {
    const m = c.measures.find(x => x.variants.some(v => v.recommended && !v.numerator.length))!;
    const s = pathState(takeUp(emptyProject(), c, m.iri), c, m.iri);
    expect(s.find(x => x.id === "definitions")!.done).toBe(true);
    expect(s.find(x => x.id === "ontology")!.done).toBe(true);
    expect(s.find(x => x.id === "answer")).toMatchObject({ done: false, state: "not run: it is given by a formula" });
  });
  test("every measure in the ontology can be taken up without an error", () => {
    for (const m of c.measures) {
      const p = takeUp(emptyProject(), c, m.iri);
      expect(p.adopted).toContain(m.iri);
      expect(() => pathState(p, c, m.iri)).not.toThrow();
    }
  });
  test("the example project is already most of the way along for occupancy", () => {
    expect(done(sampleProject())).toEqual(expect.arrayContaining(["definitions", "ontology", "answer"]));
  });
});
