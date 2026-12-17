import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildCatalog } from "../src/model/catalog";
import { WFM } from "../src/model/model";
import { sampleProject } from "../src/core/sample";
import { applyPack, corePack, fullPack, packProject, packSize } from "../src/core/packs";
import { importOntology } from "../src/core/importer";
import { ontologyQuads, dataQuads, toTurtle } from "../src/core/rdf";
import { generateShapes } from "../src/core/shapes";
import { generateRules } from "../src/core/rules";
import { modelGraph } from "../src/core/modelgraph";
import type { Project } from "../src/core/project";

const c = buildCatalog(readFileSync("src/data/wfm-ontology.ttl", "utf8"));
const w = (id: string) => WFM + id;
const lines = async (p: Project) => (await toTurtle(ontologyQuads(p, c), p.base)).split("\n").sort();

describe("starter packs", () => {
  const core = corePack(c), full = fullPack(c);
  test("the core pack is 60 to 80 terms and leaves no calculation open", () => {
    expect(packSize(core)).toBeGreaterThanOrEqual(60);
    expect(packSize(core)).toBeLessThanOrEqual(80);
    expect(core.open).toEqual([]);
    expect(Object.keys(core.variants).length).toBe(10);
  });
  test("every calculation chosen is the recommended one, and its parts come with it", () => {
    for (const k of [core, full]) for (const [m, v] of Object.entries(k.variants)) {
      const variant = c.variants.get(v)!;
      expect(variant.measure).toBe(m);
      expect(variant.recommended).toBe(true);
      for (const leaf of [...variant.numerator, ...variant.denominator]) expect(k.adopted).toContain(leaf);
    }
  });
  test("the full pack adopts every term that is not a calculation", () => {
    const want = c.terms.filter(t => t.kind !== "MeasureVariant").map(t => t.iri).sort();
    expect(full.adopted).toEqual(want);
    expect(full.open.length + Object.keys(full.variants).length).toBe(c.measures.length);
    for (const m of full.open) expect(c.measures.find(x => x.iri === m)!.variants.some(v => v.recommended)).toBe(false);
  });
  test("every term in the core pack is in the full pack", () => { for (const i of core.adopted) expect(full.adopted).toContain(i); });
  test("adding a pack keeps what you had", () => {
    const p = sampleProject(), q = applyPack(p, full);
    for (const i of p.adopted) expect(q.adopted).toContain(i);
    expect(q.variants[w("WFM-0064")]).toBe(p.variants[w("WFM-0064")]);
    expect(q.labels).toEqual(p.labels);
    expect(new Set(q.adopted).size).toBe(q.adopted.length);
  });
  test("a project started from either pack generates its files", async () => {
    for (const k of [core, full]) {
      const p = packProject(k);
      expect((await toTurtle(ontologyQuads(p, c), p.base)).length).toBeGreaterThan(500);
      expect(generateShapes(p, c).ttl).toContain("sh:NodeShape");
      expect(generateRules(p, c).length).toBeGreaterThan(0);
      expect(dataQuads(p, c).quads.length).toBe(0);
    }
  });
});

describe("loading an ontology file back", () => {
  test("the example survives the round trip", async () => {
    const p = sampleProject();
    const back = importOntology(await toTurtle(ontologyQuads(p, c), p.base), c);
    expect(back.unread).toBe(0);
    expect(await lines(back.project)).toEqual(await lines(p));
    expect(back.project.name).toBe(p.name);
    expect(back.project.description).toBe(p.description);
    expect([...back.project.adopted].sort()).toEqual([...p.adopted].sort());
    expect(back.project.variants).toEqual(p.variants);
    expect(back.project.labels).toEqual(p.labels);
    expect(back.project.required).toEqual(p.required);
    expect(back.project.targets).toEqual(p.targets);
    expect(back.project.traits).toEqual(p.traits);
    expect(back.project.classes).toEqual(p.classes);
    expect(back.project.properties).toEqual(p.properties.map(x => ({ id: x.id, label: x.label, domain: x.domain, range: x.range, required: x.required, ...(x.values?.length ? { values: x.values } : {}) })));
    expect(back.project.datasets).toEqual([]);
  });
  test("both packs survive the round trip", async () => {
    for (const k of [corePack(c), fullPack(c)]) {
      const p = packProject(k), back = importOntology(await toTurtle(ontologyQuads(p, c), p.base), c);
      expect(back.unread).toBe(0);
      expect(await lines(back.project)).toEqual(await lines(p));
    }
  });
  test("the same model coming back keeps its tables; a different one does not", async () => {
    const p = sampleProject(), ttl = await toTurtle(ontologyQuads(p, c), p.base);
    expect(importOntology(ttl, c, p).project.datasets.length).toBe(p.datasets.length);
    expect(importOntology(ttl, c, { ...p, base: "https://example.org/other/" }).project.datasets).toEqual([]);
  });
  test("a model edited outside the builder comes back changed", async () => {
    const p = sampleProject(), ttl = await toTurtle(ontologyQuads(p, c), p.base);
    // Outside the builder: adopt one more measure and choose its calculation.
    const edited = ttl + `\n<${p.base}> <${p.base}adopts> <${w("WFM-0068")}> ; <${p.base}computes> <${w("WFM-0096")}> .\n`;
    const back = importOntology(edited, c, p).project;
    expect(back.adopted).toContain(w("WFM-0068"));
    expect(back.variants[w("WFM-0068")]).toBe(w("WFM-0096"));
  });
  test("a column mapped to a property that was removed is cleared and reported", async () => {
    const p = sampleProject(), prop = p.properties[0];
    const uses = p.datasets.some(d => Object.values(d.columns).includes(p.base + prop.id));
    const q = { ...p, properties: p.properties.slice(1) };
    const back = importOntology(await toTurtle(ontologyQuads(q, c), q.base), c, p);
    for (const d of back.project.datasets) expect(Object.values(d.columns)).not.toContain(p.base + prop.id);
    if (uses) expect(back.notes.join(" ")).toContain("no longer in the model");
  });
  test("statements the builder does not write are counted, not read", async () => {
    const p = sampleProject(), ttl = await toTurtle(ontologyQuads(p, c), p.base);
    const back = importOntology(ttl + `\n<${p.base}Thing9> <http://example.org/odd> "x" .\n`, c);
    expect(back.unread).toBe(1);
    expect(back.notes.join(" ")).toContain("not read");
  });
  test("a term this copy of the ontology does not hold is left out and named", async () => {
    const p = sampleProject(), ttl = await toTurtle(ontologyQuads(p, c), p.base);
    const back = importOntology(ttl + `\n<${p.base}> <${p.base}adopts> <${w("WFM-9999")}> .\n`, c);
    expect(back.project.adopted).not.toContain(w("WFM-9999"));
    expect(back.notes.join(" ")).toContain("WFM-9999");
  });
  test("other files are refused", () => {
    expect(() => importOntology("this is not turtle {", c)).toThrow("not valid Turtle");
    expect(() => importOntology(readFileSync("src/data/wfm-ontology.ttl", "utf8"), c)).toThrow("not a my-ontology.ttl");
  });
});

describe("the model as a graph", () => {
  test("the example: every edge joins two nodes, and a calculation reaches its parts", () => {
    const g = modelGraph(sampleProject(), c);
    const ids = new Set(g.nodes.map(n => n.id));
    expect(ids.size).toBe(g.nodes.length);
    for (const e of g.edges) { expect(ids.has(e.from)).toBe(true); expect(ids.has(e.to)).toBe(true); }
    const occ = w("WFM-0036");
    expect(g.edges.some(e => e.from === w("WFM-0035") && e.to === occ && e.label === "computed as")).toBe(true);
    expect(g.edges.filter(e => e.from === occ && e.label === "counts").length).toBeGreaterThan(0);
    expect(g.edges.filter(e => e.from === occ && e.label === "divided by").length).toBeGreaterThan(0);
    expect(g.edges.some(e => e.label === "means")).toBe(true);
  });
  test("a part a calculation needs but you have not adopted is shown and marked", () => {
    const p = sampleProject(), g = modelGraph({ ...p, adopted: p.adopted.filter(i => i !== w("WFM-0029")) }, c);
    expect(g.nodes.find(n => n.id === w("WFM-0029"))?.missing).toBe(true);
  });
  test("the full pack draws", () => {
    const g = modelGraph(packProject(fullPack(c)), c);
    expect(g.nodes.length).toBeGreaterThan(150); // relationships are edges, not nodes
    const ids = new Set(g.nodes.map(n => n.id));
    for (const e of g.edges) expect(ids.has(e.from) && ids.has(e.to)).toBe(true);
  });
});
