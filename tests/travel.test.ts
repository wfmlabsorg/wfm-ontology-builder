// The gallery of models, and what a model carries when it travels.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { buildCatalog } from "../src/model/catalog";
import { WFM } from "../src/model/model";
import { checkModel } from "../src/core/checks";
import { sampleProject } from "../src/core/sample";
import { parseProject } from "../src/core/project";
import { authored } from "../src/gallery/authored";
import { describeHybrid, hybridDiff, hybridFindings, withHybrids } from "../src/core/hybrid";
import { joinProjects } from "../src/core/join";
import { cameFrom, entry, galleryProblems, modelOnly, parseGallery, provenance, stamp, MODEL_LICENCE } from "../src/core/travel";
import { ONTOLOGY_COMMIT } from "../src/data/source";

const c = buildCatalog(readFileSync("src/data/wfm-ontology.ttl", "utf8"));
const DIR = "public/models", ours = authored(c);
const file = (slug: string) => readFileSync(`${DIR}/${slug}.json`, "utf8");

describe("the gallery on disk", () => {
  test("holds exactly what the models written here produce (run `bun run models` after a change)", () => {
    for (const m of ours) expect(JSON.parse(file(m.slug))).toEqual(JSON.parse(JSON.stringify(m.project)));
  });
  test("lists every model file, ours first, with figures worked out from the model", () => {
    const index = JSON.parse(readFileSync(`${DIR}/index.json`, "utf8"));
    const files = readdirSync(DIR).filter(f => f.endsWith(".json") && f !== "index.json").map(f => f.slice(0, -5));
    expect(parseGallery(index).map(e => e.slug).sort()).toEqual(files.sort());
    expect(index.models.slice(0, ours.length).map((e: { slug: string }) => e.slug)).toEqual(ours.map(m => m.slug));
    for (const e of index.models) expect(e).toEqual(entry(e.slug, parseProject(JSON.parse(file(e.slug)))));
  });
  test("every model is a model only: invented, licensed, stamped, and free of data", () => {
    for (const f of readdirSync(DIR).filter(f => f.endsWith(".json") && f !== "index.json")) {
      const slug = f.slice(0, -5), p = parseProject(JSON.parse(file(slug)));
      expect(galleryProblems(slug, file(slug))).toEqual([]);
      expect([p.datasets, p.sources, p.columns]).toEqual([[], [], []]);
      expect(p.meta?.licence).toBe(MODEL_LICENCE);
    }
    // Ours are invented, so they live under example.org. A model brought in from a fork keeps its own address.
    for (const m of ours) { expect(m.project.meta?.ontology).toBe(ONTOLOGY_COMMIT); expect(m.project.base.startsWith("https://example.org/")).toBe(true); }
  });
  test("every term, word and calculation in our models is one the ontology has", () => {
    for (const { project: p } of ours) {
      for (const t of p.adopted) expect(c.byIri.has(t)).toBe(true);
      for (const l of p.labels) expect(p.adopted).toContain(l.term);
      for (const [m, v] of Object.entries(p.variants)) { expect(p.adopted).toContain(m); if (!v.startsWith(p.base)) expect(c.variants.has(v)).toBe(true); }
    }
  });
  test("the builder's own model check finds no error in any of them", () => {
    for (const { slug, project: p } of ours) expect([slug, checkModel(p, withHybrids(c, p)).filter(f => f.severity === "Error")]).toEqual([slug, []]);
  });
  test("the model with a calculation of its own states a real difference from the standard", () => {
    const p = ours.find(m => m.slug === "own-occupancy")!.project, h = p.hybrids[0];
    expect(hybridFindings(c, h)).toEqual([]);
    expect(hybridDiff(c, h).numerator.removed).toEqual([WFM + "WFM-0031"]);
    expect(describeHybrid(c, h)).toContain("After-contact work");
    expect(Object.values(p.variants)).toContain(p.base + "calculation/" + h.id);
  });
  test("a gallery model joins into the example without touching what the example already chose", () => {
    const mine = sampleProject(), out = joinProjects(mine, ours[1].project, c);
    expect(out.added.length).toBeGreaterThan(0);
    for (const [m, v] of Object.entries(mine.variants)) expect(out.project.variants[m]).toBe(v);
  });
});

describe("what a model carries when it travels", () => {
  test("the model alone leaves the tables, the source documents and the column names behind", () => {
    const p = { ...sampleProject(), columns: [{ term: "t", table: "wfm.agent", column: "x" }], sources: [{ name: "n", text: "t" }] };
    const m = modelOnly(p);
    expect([m.datasets, m.sources, m.columns]).toEqual([[], [], []]);
    expect([m.labels, m.adopted, m.variants]).toEqual([p.labels, p.adopted, p.variants]);
    expect(p.datasets.length).toBeGreaterThan(0); // the project itself is untouched
  });
  test("an exported project says which ontology it was built on, and still loads", () => {
    const s = stamp(sampleProject());
    expect(s.meta?.ontology).toBe(ONTOLOGY_COMMIT);
    expect(parseProject(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  test("a file whose account of itself is malformed still loads, with only the sound parts kept", () => {
    const base = { version: 1, name: "x", adopted: [] };
    const bad: unknown[] = [{ from: {} }, { ontology: 123 }, { from: [null, 7, { title: "T" }, { title: 3, how: "joined" }] }, "words", [1], null, 5];
    for (const meta of bad) {
      const p = parseProject({ ...base, meta });
      expect(() => provenance(p)).not.toThrow();
      expect(provenance(p)).toEqual([]);
      expect(() => cameFrom(p, { title: "A", how: "joined" })).not.toThrow();
    }
    const kept = parseProject({ ...base, meta: { author: "A", licence: 4, ontology: "abc", from: [null, { title: "V", how: "started-from", id: "v", extra: 1 }, { title: "W", how: "copied" }] } });
    expect(kept.meta).toEqual({ author: "A", ontology: "abc", from: [{ title: "V", how: "started-from", id: "v" }] });
    expect("meta" in parseProject(base)).toBe(false);
  });
  test("where it started and what it took in are recorded once each, and read in plain words", () => {
    let p = cameFrom(sampleProject(), { title: "Voice centre", how: "started-from", id: "voice-core" });
    p = cameFrom(cameFrom(p, { title: "Northside", how: "joined" }), { title: "Northside", how: "joined" });
    expect(p.meta?.from?.length).toBe(2);
    expect(provenance(p)).toEqual(["Started from Voice centre (gallery model voice-core).", "Joined in: Northside."]);
    expect(provenance(sampleProject())).toEqual([]);
    expect(provenance({ ...p, meta: { ontology: "0000000aaaa" } })[0]).toContain("Last exported on WFM Ontology 0000000");
  });
  test("a file is refused for a gallery when it carries data, has no author, or is not a project", () => {
    const ok = ours[0].project, t = (p: unknown) => JSON.stringify(p);
    expect(galleryProblems("voice-core", t(ok))).toEqual([]);
    expect(galleryProblems("Voice Core", t(ok))[0]).toContain("file name");
    expect(galleryProblems("x", t({ ...ok, columns: [{ term: "t", table: "hr.agents", column: "x" }] })).join()).toContain("tables and columns");
    expect(galleryProblems("x", t({ ...ok, datasets: sampleProject().datasets })).join()).toContain("carries tables");
    expect(galleryProblems("x", t({ ...ok, meta: {} })).join()).toContain("who wrote it");
    expect(galleryProblems("x", t({ foo: 1 }))).toEqual(["it is not a project.json from this builder"]);
  });
  test("a gallery list never names a file outside the models folder", () => {
    const got = parseGallery({ v: 1, models: [{ slug: "voice-core", title: "A" }, { slug: "../../secrets", title: "B" }, { slug: "https://x", title: "C" }, { slug: "ok-2" }] });
    expect(got.map(e => e.slug)).toEqual(["voice-core"]);
    expect(parseGallery(null)).toEqual([]);
    expect(parseGallery({ models: "all" })).toEqual([]);
  });
});
