import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { Parser } from "n3";
import { buildCatalog } from "../src/model/catalog";
import { WFM } from "../src/model/model";
import { canPropose, proposal, UPSTREAM_ISSUES } from "../src/core/propose";
import type { Hybrid } from "../src/core/project";

const c = buildCatalog(readFileSync("src/data/wfm-ontology.ttl", "utf8"));
const STD = WFM + "WFM-0036", std = c.variants.get(STD)!;
const h: Hybrid = { id: "our-way", label: "our way & theirs", basedOn: STD, numerator: std.numerator.slice(1), denominator: std.denominator };

describe("proposing a calculation of your own to the WFM Ontology", () => {
  const pr = proposal(c, h);
  test("the text names the measure, the starting calculation and the exact difference", () => {
    expect(pr.title).toBe("Proposed calculation for Occupancy: our way & theirs");
    expect(pr.body).toContain("**Measure:** Occupancy (WFM-0035)");
    expect(pr.body).toContain("(WFM-0036)");
    expect(pr.body).toContain(`On top (numerator): leaves out ${c.label(std.numerator[0])}`);
    expect(pr.body).toContain("Underneath (denominator): no change");
    for (const q of [...h.numerator, ...h.denominator]) expect(pr.body).toContain(c.byIri.get(q)!.id);
    expect(pr.body).toContain("## Public source");
  });
  test("the draft is Turtle the ontology's own tools can read", () => {
    const draft = pr.body.match(/```turtle\n([\s\S]*?)```/)![1];
    const quads = new Parser().parse(`@prefix wfm: <${WFM}>. @prefix skos: <http://www.w3.org/2004/02/skos/core#>.\n${draft}`);
    expect(quads.filter(q => q.predicate.value === WFM + "numeratorIncludes").map(q => q.object.value).sort()).toEqual([...h.numerator].sort());
    expect(quads.filter(q => q.predicate.value === WFM + "denominatorIncludes").length).toBe(h.denominator.length);
    expect(quads.some(q => q.predicate.value === WFM + "variantOf" && q.object.value === WFM + "WFM-0035")).toBe(true);
  });
  test("the link opens a new issue on the ontology's repository with the text filled in", () => {
    const u = new URL(pr.url);
    expect(pr.url.startsWith(UPSTREAM_ISSUES + "?")).toBe(true);
    expect(u.searchParams.get("title")).toBe(pr.title);
    expect(u.searchParams.get("body")).toBe(pr.body);
    expect(pr.url.length).toBeLessThan(8000); // within what a browser and GitHub accept
  });
  test("nothing of the project's own address goes into the proposal", () => {
    expect(pr.body).not.toContain("example.org");
    expect(pr.body).not.toContain("local:");
  });
  test("one that matches a standard calculation, or does not add up, is not offered", () => {
    expect(canPropose(c, h)).toBe(true);
    expect(canPropose(c, { ...h, numerator: std.numerator })).toBe(false);
    expect(canPropose(c, { ...h, denominator: [] })).toBe(false);
  });
});
