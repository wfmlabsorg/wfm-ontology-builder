import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildCatalog } from "../src/model/catalog";
import { WFM } from "../src/model/model";
import { sampleProject } from "../src/core/sample";
import { emptyProject, exactLabels, type Hybrid, type Project } from "../src/core/project";
import { hybridIri, withHybrids } from "../src/core/hybrid";
import { joinProjects } from "../src/core/join";
import { importOntology } from "../src/core/importer";
import { dataQuads, ontologyQuads, toTurtle } from "../src/core/rdf";
import { generateGate1 } from "../src/core/gate1";
import { hookConfig } from "../src/core/hooks";
import { checkModel } from "../src/core/checks";
import { modelGraph } from "../src/core/modelgraph";

const c = buildCatalog(readFileSync("src/data/wfm-ontology.ttl", "utf8"));
const w = (id: string) => WFM + id;
const OCC = w("WFM-0035"), STD = w("WFM-0036"), std = c.variants.get(STD)!;
const ttl = async (p: Project) => toTurtle(ontologyQuads(p, c), p.base);
const time = (n: number) => c.model.components.filter(q => !c.model.children.has(q))[n];

describe("how firmly a word of yours matches a term", () => {
  const base = sampleProject(), word = base.labels[0];
  const p: Project = { ...base, labels: [...base.labels, { text: "Shrink", term: time(0), match: "close" }, { text: "Idle", term: time(1), match: "related" }, { text: "Idle", term: time(2), match: "related" }] };

  test("each strength is written as its SKOS property and read back", async () => {
    const text = await ttl(p);
    expect(text).toContain("skos:closeMatch");
    expect(text).toContain("skos:relatedMatch");
    const got = importOntology(text, c, p);
    expect(got.unread).toBe(0);
    expect(got.project.labels.filter(l => l.match === "close").map(l => l.text)).toEqual(["Shrink"]);
    expect(got.project.labels.filter(l => l.match === "related").map(l => l.term).sort()).toEqual([time(1), time(2)].sort());
    expect(got.project.labels.find(l => l.text === word.text)).toEqual({ text: word.text, term: word.term });
    expect((await ttl(got.project)).split("\n").sort()).toEqual(text.split("\n").sort());
  });
  test("only an exact match lets the word stand in for the term", () => {
    expect(exactLabels(p).some(l => l.text === "Shrink" || l.text === "Idle")).toBe(false);
    const vocab = hookConfig(p, c).vocab as Record<string, string>;
    expect(vocab["shrink"]).toBeUndefined();
    expect(vocab[word.text.toLowerCase()]).toBe(word.term);
    const s = JSON.parse(generateGate1(p, c).json);
    const allowed = JSON.stringify(Object.fromEntries(Object.entries(s.$defs).filter(([k]) => k !== "Vocabulary")));
    expect(allowed).not.toContain('"Shrink"');
    expect(s.$defs.Vocabulary.enum).toContain("Shrink"); // still one of your words
    expect(dataQuads(p, c).notes).toEqual(dataQuads(base, c).notes);
  });
  test("a word that could mean two things is not an error; a word that exactly means two is", () => {
    expect(checkModel(p, c).filter(f => f.severity === "Error")).toEqual([]);
    const two = { ...base, labels: [...base.labels, { text: word.text, term: time(5) }] };
    expect(checkModel(two, c).some(f => f.severity === "Error" && f.message.includes("two meanings"))).toBe(true);
  });
  test("the graph says how firmly", () => {
    const g = modelGraph({ ...p, adopted: [...p.adopted, time(0)] }, c);
    expect(g.edges.some(e => e.from === "word:Shrink" && e.label === "is close to")).toBe(true);
    expect(g.edges.some(e => e.from === "word:" + word.text && e.label === "means")).toBe(true);
  });
});

describe("joining someone else's model into yours", () => {
  const mine = sampleProject();
  const theirHybrid: Hybrid = { id: "occupancy-their-way", label: "Occupancy, their way", basedOn: STD, numerator: std.numerator.slice(1), denominator: std.denominator };
  const newTerm = c.terms.find(t => t.kind === "EntityType" && !mine.adopted.includes(t.iri))!.iri;
  const freeMeasure = c.measures.find(m => !mine.adopted.includes(m.iri) && m.variants.some(v => v.recommended))!;
  const theirs: Project = {
    ...emptyProject(), name: "Partner BPO", base: "https://example.org/partner/",
    adopted: [OCC, newTerm, freeMeasure.iri, mine.adopted[0]],
    hybrids: [theirHybrid],
    variants: { [OCC]: "https://example.org/partner/calculation/occupancy-their-way", [freeMeasure.iri]: freeMeasure.variants.find(v => v.recommended)!.iri },
    targets: { "https://example.org/partner/calculation/occupancy-their-way": { min: 0.7, max: 0.9 } },
    labels: [{ text: mine.labels[0].text, term: time(7) }, { text: "Partner word", term: time(3) }, mine.labels[1]],
    classes: [{ id: "Programme", label: "Programme" }, { id: "Campaign", label: "Campaign", parent: "https://example.org/partner/Programme" }],
    properties: [{ id: "launchDate", label: "launch date", domain: "https://example.org/partner/Campaign", range: "date", required: true }],
    required: [{ cls: "https://example.org/partner/Campaign", prop: "https://example.org/partner/launchDate" }],
  };
  const out = joinProjects(mine, theirs, c);
  const q = out.project;

  test("nothing of yours changes", () => {
    for (const t of mine.adopted) expect(q.adopted).toContain(t);
    for (const [m, v] of Object.entries(mine.variants)) expect(q.variants[m]).toBe(v);
    for (const l of mine.labels) expect(q.labels).toContainEqual(l);
    expect(q.classes.slice(0, mine.classes.length)).toEqual(mine.classes);
    expect(q.datasets).toBe(mine.datasets);
    expect(q.name).toBe(mine.name);
    expect(q.base).toBe(mine.base);
  });
  test("what they have and you lack is added", () => {
    expect(q.adopted).toContain(newTerm);
    expect(q.variants[freeMeasure.iri]).toBe(theirs.variants[freeMeasure.iri]);
    expect(q.labels).toContainEqual({ text: "Partner word", term: time(3) });
    expect(q.labels.filter(l => l.text === mine.labels[1].text).length).toBe(1); // the same word and meaning is not doubled
    expect(out.added.join(" ")).toMatch(/term|calculation|word|class/);
  });
  test("their own classes and properties move into your namespace, links and all", () => {
    expect(q.classes.find(k => k.id === "Campaign")!.parent).toBe(mine.base + "Programme");
    expect(q.properties.find(x => x.id === "launchDate")!.domain).toBe(mine.base + "Campaign");
    expect(q.required).toContainEqual({ cls: mine.base + "Campaign", prop: mine.base + "launchDate" });
    expect(JSON.stringify(q)).not.toContain("example.org/partner/C");
  });
  test("their calculation comes in as theirs, remembers where it came from, and yours stays in use", () => {
    const h = q.hybrids.find(x => x.id === "occupancy-their-way")!;
    expect(h.origin).toBe("https://example.org/partner/calculation/occupancy-their-way");
    const iri = hybridIri(mine.base, h.id);
    expect(withHybrids(c, q).measures.find(m => m.iri === OCC)!.variants.map(v => v.iri)).toContain(iri);
    expect(q.variants[OCC]).toBe(STD);
    expect(q.targets[iri]).toEqual({ min: 0.7, max: 0.9 });
    expect(out.differences.some(d => d.startsWith("Occupancy: you compute it as") && d.includes("Partner BPO") && d.includes("Occupancy, their way"))).toBe(true);
  });
  test("a word that means something else for them is a listed difference, and yours is kept", () => {
    expect(out.differences.some(d => d.includes(`"${mine.labels[0].text}"`) && d.includes("Yours is kept"))).toBe(true);
    expect(exactLabels(q).filter(l => l.text === mine.labels[0].text).map(l => l.term)).toEqual([mine.labels[0].term]);
  });
  test("the joined model has no new errors and exports and loads back whole", async () => {
    expect(checkModel(q, c).filter(f => f.severity === "Error")).toEqual(checkModel(mine, c).filter(f => f.severity === "Error"));
    const text = await ttl(q);
    expect(text).toContain("dct:source <https://example.org/partner/calculation/occupancy-their-way>");
    const back = importOntology(text, c, q);
    expect(back.unread).toBe(0);
    expect(back.project.hybrids[0].origin).toBe("https://example.org/partner/calculation/occupancy-their-way");
    expect((await ttl(back.project)).split("\n").sort()).toEqual(text.split("\n").sort());
  });
  test("joining the same model twice adds nothing more", () => {
    const again = joinProjects(q, theirs, c);
    expect(again.added).toEqual([]);
    expect(again.project.hybrids.length).toBe(q.hybrids.length);
    expect(again.project.labels.length).toBe(q.labels.length);
    expect(again.project.adopted.length).toBe(q.adopted.length);
  });
  test("a calculation of theirs with your name but different quantities is kept under their name", () => {
    const me = { ...mine, hybrids: [{ ...theirHybrid, numerator: std.numerator.slice(0, 1) }] };
    const r = joinProjects(me, theirs, c);
    expect(r.project.hybrids.map(h => h.label)).toEqual(["Occupancy, their way", "Occupancy, their way (Partner BPO)"]);
    expect(new Set(r.project.hybrids.map(h => h.id)).size).toBe(2);
    expect(r.differences.some(d => d.includes("same name as one of yours"))).toBe(true);
  });
  test("a file exported by someone else joins the same way", async () => {
    const got = importOntology(await ttl(theirs), c);
    const r = joinProjects(mine, got.project, c);
    expect(r.project.hybrids.map(h => h.id)).toEqual(["occupancy-their-way"]);
    expect(r.project.classes.find(k => k.id === "Campaign")!.parent).toBe(mine.base + "Programme");
    expect(r.project.adopted).toContain(newTerm);
  });
});
