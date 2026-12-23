// The figures are drawn by scripts/figures and committed. These tests keep their links honest: every area leads
// somewhere real, and the committed copies are the ones the script would draw today.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEST, WIKI } from "../src/figures/links";

const DIR = "src/figures";
const STEPS = ["start", "path", "taxonomy", "ontology", "graph", "guardrails", "export"];
const svgs = readdirSync(DIR).filter(f => f.endsWith(".svg")).sort();

test("there are eight figures and each has selectable areas", () => {
  expect(svgs.length).toBe(8);
  for (const f of svgs) expect(readFileSync(join(DIR, f), "utf8")).toContain('class="hot"');
});

test("every area inside the builder opens a real step, and every other link goes to the wiki", () => {
  const pages = new Set(Object.values(DEST).map(d => WIKI + d.wiki));
  for (const f of svgs) {
    const svg = readFileSync(join(DIR, f), "utf8");
    for (const m of svg.matchAll(/<a class="hot" href="([^"]+)"( data-go="([^"]+)")?/g)) {
      const href = m[1].replace(/&amp;/g, "&"), go = m[3];
      if (go) { expect(STEPS).toContain(go); expect(href).toBe("#" + go); }
      else expect(pages.has(href)).toBe(true);
    }
  }
});

test("the committed figures are what the script draws", () => {
  const out = mkdtempSync(join(tmpdir(), "figures-"));
  const run = Bun.spawnSync(["bun", "scripts/figures/build.ts", out]);
  expect(run.exitCode).toBe(0);
  for (const f of svgs) expect(readFileSync(join(out, f), "utf8")).toBe(readFileSync(join(DIR, f), "utf8"));
});
