import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildCatalog, valueBounds } from "../src/model/catalog";
import { WFM } from "../src/model/model";
import { sampleProject } from "../src/core/sample";
import { normalise, type Hybrid, type Project } from "../src/core/project";
import { changeHybrid, describeHybrid, hybridFindings, hybridIri, newHybridId, sideChoices, withHybrids } from "../src/core/hybrid";
import { importOntology } from "../src/core/importer";
import { ontologyQuads, toTurtle } from "../src/core/rdf";
import { generateShapes } from "../src/core/shapes";
import { generateGate1 } from "../src/core/gate1";
import { hookConfig } from "../src/core/hooks";
import { checkModel } from "../src/core/checks";
import { modelGraph } from "../src/core/modelgraph";
import { effective } from "../src/core/schema";

const c = buildCatalog(readFileSync("src/data/wfm-ontology.ttl", "utf8"));
const w = (id: string) => WFM + id;
const OCC = w("WFM-0035"), STD = w("WFM-0036");
const std = c.variants.get(STD)!;

/** Occupancy our way: the standard calculation with one quantity left off the top. */
const ours = (): Hybrid => ({ id: "occupancy-our-way", label: "Occupancy, our way", basedOn: STD, numerator: std.numerator.slice(1), denominator: std.denominator });
const withOurs = (): Project => {
  const p = sampleProject(), h = ours();
  const iri = hybridIri(p.base, h.id);
  // The example's occupancy table is reported with the calculation in use, so it moves with the choice.
  return { ...p, hybrids: [h], variants: { ...p.variants, [OCC]: iri }, datasets: p.datasets.map(d => d.variant === STD ? { ...d, variant: iri } : d) };
};
const ttl = async (p: Project) => toTurtle(ontologyQuads(p, c), p.base);

describe("calculations of your own", () => {
  test("the starting calculation has more than one quantity on top, so the example differs from it", () => {
    expect(std.numerator.length).toBeGreaterThan(1);
    expect(std.denominator.length).toBeGreaterThan(0);
  });

  test("one of yours sits beside the standard calculations, marked local, and the standard catalogue is untouched", () => {
    const p = withOurs(), cc = withHybrids(c, p), iri = hybridIri(p.base, "occupancy-our-way");
    const v = cc.variants.get(iri)!;
    expect(v.local).toBe(true);
    expect(v.measure).toBe(OCC);
    expect(v.unit).toBe(std.unit);
    expect(v.basedOn).toBe(STD);
    expect(iri.startsWith(WFM)).toBe(false);
    expect(cc.measures.find(m => m.iri === OCC)!.variants.map(x => x.iri)).toContain(iri);
    expect(cc.label(iri)).toBe("Occupancy, our way");
    expect(cc.standard).toBe(c);
    expect(c.variants.has(iri)).toBe(false);
    expect(c.measures.find(m => m.iri === OCC)!.variants.some(x => x.local)).toBe(false);
    expect(withHybrids(cc, p)).toBe(cc); // applying it twice changes nothing
    expect(withHybrids(c, sampleProject())).toBe(c);
  });

  test("changing one of yours keeps it the same calculation: chosen, with its target band, under a new name and count", () => {
    const iri = hybridIri(withOurs().base, "occupancy-our-way");
    const before: Project = { ...withOurs(), targets: { ...withOurs().targets, [iri]: { min: 0.7, max: 0.9 } } };
    const after = changeHybrid(before, "occupancy-our-way", { label: "  Occupancy, strict  ", basedOn: STD, numerator: std.numerator.slice(2), denominator: std.denominator });
    expect(after.hybrids.map(h => [h.id, h.label])).toEqual([["occupancy-our-way", "Occupancy, strict"]]);
    expect(after.hybrids[0].numerator).toEqual(std.numerator.slice(2));
    expect(after.variants[OCC]).toBe(before.variants[OCC]);
    expect(after.targets[iri]).toEqual({ min: 0.7, max: 0.9 });
    const v = withHybrids(c, after).variants.get(iri)!;
    expect(v.label).toContain("Occupancy, strict");
    expect(v.numerator).toEqual(std.numerator.slice(2));
    expect(before.hybrids[0].label).toBe("Occupancy, our way"); // the project it was made from is untouched
    // A definition written for the old count goes when the count changes, and stays for a change of name alone.
    const told: Project = { ...before, hybrids: [{ ...before.hybrids[0], definition: "Written for the old count." }] };
    expect(changeHybrid(told, "occupancy-our-way", { ...told.hybrids[0], label: "Renamed" }).hybrids[0].definition).toBe("Written for the old count.");
    const recount = changeHybrid(told, "occupancy-our-way", { ...told.hybrids[0], numerator: std.numerator.slice(2) });
    expect("definition" in recount.hybrids[0]).toBe(false);
    expect(withHybrids(c, recount).variants.get(iri)!.definition).not.toContain("old count");
    expect(changeHybrid(before, "no-such", { label: "x", basedOn: STD, numerator: [], denominator: [] })).toEqual(before);
  });
  test("its definition says where it differs from the standard", () => {
    const text = describeHybrid(c, ours());
    expect(text).toContain("not part of the WFM Ontology");
    expect(text).toContain("WFM-0036");
    expect(text).toContain(`On top it leaves out ${c.label(std.numerator[0])}`);
  });

  test("every generator accepts it where a standard calculation would go", () => {
    const p = withOurs(), iri = hybridIri(p.base, "occupancy-our-way");
    expect(effective(p, c).results.find(r => r.variant === iri)).toBeDefined();
    const gate = generateGate1(p, c);
    expect(gate.json).toContain('"const": "local:occupancy-our-way"');
    expect(gate.py).toContain('Literal["local:occupancy-our-way"]');
    expect(generateShapes(p, c).ttl).toContain("calculation/occupancy-our-way");
    const cfg = hookConfig(p, c);
    expect((Object.values(cfg.results) as { variant: string; variantId: string }[]).find(r => r.variant === iri)!.variantId).toBe("local:occupancy-our-way");
    const g = modelGraph(p, c);
    expect(g.nodes.find(n => n.id === iri)?.label).toBe("Occupancy, our way");
    expect(g.edges.some(e => e.from === iri && e.label === "divided by")).toBe(true);
    expect(checkModel(p, c).filter(f => f.severity === "Error")).toEqual([]);
  });

  test("a part over its whole is still held between 0 and 1", () => {
    const v = withHybrids(c, withOurs()).variants.get(hybridIri(sampleProject().base, "occupancy-our-way"))!;
    expect(valueBounds(v)).toEqual(valueBounds(std));
  });

  test("it is written the way the WFM Ontology writes its own calculations, in your namespace", async () => {
    const text = await ttl(withOurs());
    expect(text).toContain("a wfm:MeasureVariant");
    expect(text).toContain("wfm:variantOf wfm:WFM-0035");
    expect(text).toContain("prov:wasDerivedFrom wfm:WFM-0036");
    expect(text).toContain("wfm:numeratorIncludes");
    expect(text).toContain("wfm:denominatorIncludes");
    expect(text).toContain("rdfs:isDefinedBy");
  });

  test("it survives export and loading back, still chosen for its measure", async () => {
    const p = withOurs(), first = await ttl(p);
    const got = importOntology(first, c, p);
    expect(got.unread).toBe(0);
    expect(got.project.hybrids.map(h => h.id)).toEqual(["occupancy-our-way"]);
    expect(got.project.hybrids[0].numerator).toEqual([...ours().numerator].sort());
    expect(got.project.variants[OCC]).toBe(hybridIri(p.base, "occupancy-our-way"));
    expect((await ttl(got.project)).split("\n").sort()).toEqual(first.split("\n").sort());
  });

  test("loading reads the file's calculations, not the open project's", async () => {
    const p = withOurs(), plain = await ttl(sampleProject());
    const got = importOntology(plain, withHybrids(c, p), p);
    expect(got.project.hybrids).toEqual([]);
    expect(got.project.variants[OCC]).toBe(STD);
  });

  test("a calculation that starts from one this builder does not know is left out with a note", async () => {
    const text = (await ttl(withOurs())).replace("prov:wasDerivedFrom wfm:WFM-0036", "prov:wasDerivedFrom wfm:WFM-9999");
    const got = importOntology(text, c);
    expect(got.project.hybrids).toEqual([]);
    expect(got.project.variants[OCC]).toBeUndefined();
    expect(got.notes.some(n => n.includes("Occupancy, our way") && n.includes("left out"))).toBe(true);
  });

  test("an older project.json without calculations of your own still loads", () => {
    const { hybrids: _gone, ...old } = sampleProject();
    const p = normalise(old);
    expect(p.hybrids).toEqual([]);
    expect(checkModel(p, c).filter(f => f.severity === "Error")).toEqual([]);
  });
});

describe("records reported with a calculation of your own", () => {
  test("the example conforms, and a result outside 0 to 1 is still a violation", async () => {
    const { Parser } = await import("n3");
    const { dataQuads } = await import("../src/core/rdf");
    const { runShacl } = await import("../src/core/validate");
    const onto = new Parser({ baseIRI: WFM }).parse(readFileSync("src/data/wfm-ontology.ttl", "utf8"));
    const p = withOurs(), shapes = generateShapes(p, c), model = ontologyQuads(p, c);
    const good = dataQuads(p, c);
    expect(good.counts[p.base + "OccupancyResult"]).toBe(3);
    expect((await runShacl(shapes.ttl, [onto, model, good.quads])).filter(x => x.severity === "Violation")).toEqual([]);
    const q = structuredClone(p);
    q.datasets.find(d => d.name === "occupancy.csv")!.csv += "\nq-tech,2026-W49,1.4";
    const bad = (await runShacl(shapes.ttl, [onto, model, dataQuads(q, c).quads])).filter(x => x.severity === "Violation");
    expect(bad.length).toBe(1);
    expect(bad[0].message).toMatch(/between 0 and 1/);
  });
});

describe("checks on a calculation of your own", () => {
  test("both sides are needed", () => {
    expect(hybridFindings(c, { ...ours(), numerator: [] }).some(f => f.severity === "Error" && f.message.includes("on top"))).toBe(true);
    expect(hybridFindings(c, { ...ours(), denominator: [] }).some(f => f.severity === "Error" && f.message.includes("underneath"))).toBe(true);
  });
  test("a count cannot go where the standard has time", () => {
    const count = c.model.counts.find(q => !c.model.children.has(q))!;
    const f = hybridFindings(c, { ...ours(), numerator: [...ours().numerator, count] });
    expect(f.some(x => x.severity === "Error" && x.message.includes("a count"))).toBe(true);
  });
  test("a total is refused: its parts must be named", () => {
    const total = [...c.model.children.keys()].find(q => c.model.isComponent.has(q))!;
    expect(hybridFindings(c, { ...ours(), numerator: [total] }).some(x => x.severity === "Error" && x.message.includes("parts"))).toBe(true);
  });
  test("one that matches a standard calculation is pointed back to the standard", () => {
    const f = hybridFindings(c, { ...ours(), numerator: std.numerator });
    expect(f).toEqual([{ severity: "Warning", message: expect.stringContaining("WFM-0036") }]);
  });
  test("a sound one raises nothing, and the model checks carry its name when it does not", () => {
    expect(hybridFindings(c, ours())).toEqual([]);
    const p = { ...withOurs(), hybrids: [{ ...ours(), denominator: [] }] };
    expect(checkModel(p, c).some(f => f.where === "Occupancy, our way" && f.severity === "Error")).toBe(true);
  });
  test("the choices for a side are single quantities of the kind the standard has there", () => {
    const top = sideChoices(c, STD, "numerator");
    expect(top.length).toBeGreaterThan(std.numerator.length);
    for (const t of top) { expect(t.kind).toBe("TimeComponent"); expect(c.model.children.has(t.iri)).toBe(false); }
    for (const q of std.numerator) expect(top.map(t => t.iri)).toContain(q);
  });
  test("a second calculation with the same name gets its own address", () => {
    expect(newHybridId({ hybrids: [] }, "Occupancy, our way")).toBe("occupancy-our-way");
    expect(newHybridId({ hybrids: [ours()] }, "Occupancy, our way")).toBe("occupancy-our-way-2");
  });
});

describe("a calculation that has gone from the model", () => {
  const p = { ...sampleProject(), variants: { ...sampleProject().variants, [OCC]: sampleProject().base + "calculation/gone" } };
  test("is reported, and no generator fails on it", () => {
    expect(checkModel(p, c).some(f => f.where === "Occupancy" && f.message.includes("no longer in the model"))).toBe(true);
    expect(() => generateGate1(p, c)).not.toThrow();
    expect(() => generateShapes(p, c)).not.toThrow();
    expect(() => hookConfig(p, c)).not.toThrow();
  });
});

test("the example is recognised only while untouched, and an own project takes its address from its name", async () => {
  const { isExample, sampleProject } = await import("../src/core/sample");
  const { ownProject, parseProject } = await import("../src/core/project");
  expect(isExample(sampleProject())).toBe(true);
  expect(isExample(parseProject(JSON.parse(JSON.stringify(sampleProject()))))).toBe(true); // as it comes back from the browser's storage
  expect(isExample({ ...sampleProject(), description: "ours" })).toBe(false);
  expect(isExample({ ...sampleProject(), adopted: sampleProject().adopted.slice(1) })).toBe(false);
  expect(ownProject("  North Desk ")).toMatchObject({ name: "North Desk", base: "https://example.org/north-desk/", adopted: [] });
  expect(ownProject("")).toMatchObject({ name: "My operation", base: "https://example.org/my-operation/" });
  expect(ownProject("北")).toMatchObject({ name: "北", base: "https://example.org/my-operation/" });
});

test("results computed with a calculation no longer in use say which one, and what to do", () => {
  const s = sampleProject();
  const table = s.datasets.find(d => d.kind === "results")!;
  const p: Project = { ...s, hybrids: [ours()] };
  const mine = hybridIri(p.base, "occupancy-our-way");
  const moved = { ...p, variants: { ...p.variants, [OCC]: mine } };
  const cat = withHybrids(c, moved);
  const said = checkModel(moved, cat).find(f => f.where === table.name)!;
  expect(said.message).toContain(`these results were computed as “${c.variants.get(table.variant!)!.label}”`);
  expect(said.message).toContain("you now compute Occupancy as “Occupancy, our way”");
  expect(said.message).toContain("In step 3");
  expect(checkModel(p, withHybrids(c, p)).some(f => f.where === table.name)).toBe(false);
});

test("a results table says the right thing when its calculation is gone or its measure has none chosen", () => {
  const s = sampleProject(), table = s.datasets.find(d => d.kind === "results")!;
  const say = (p: Project) => checkModel(p, withHybrids(c, p)).find(f => f.where === table.name)?.message ?? "";
  const withTable = (variant?: string) => ({ ...s, datasets: s.datasets.map(d => d === table ? { ...d, variant } : d) });
  expect(say(withTable(undefined))).toContain("no measure chosen");
  expect(say(withTable(s.base + "calculation/gone"))).toContain("no longer in your model");
  const none = { ...s, variants: Object.fromEntries(Object.entries(s.variants).filter(([k]) => k !== OCC)) };
  expect(say(none)).toContain("has no calculation chosen");
  expect(say({ ...s, variants: { ...s.variants, [OCC]: s.base + "calculation/gone" } })).toContain("the calculation chosen for it is no longer in your model");
  expect(say({ ...s, adopted: s.adopted.filter(x => x !== OCC) })).toContain("not in your model");
});
