import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildCatalog } from "../src/model/catalog";
import { authored } from "../src/gallery/authored";
import { sampleProject } from "../src/core/sample";
import { emptyProject } from "../src/core/project";
import { modelOnly, stamp } from "../src/core/travel";
import { isShare, packModel, unpackModel, SHARE_MARK } from "../src/core/share";

const c = buildCatalog(readFileSync("src/data/wfm-ontology.ttl", "utf8"));

describe("a model in a link", () => {
  test("comes back as the same model, for every gallery model", async () => {
    for (const { slug, project } of authored(c)) {
      const link = await packModel(project);
      expect(isShare(link)).toBe(true);
      expect(/^#m=1\.[A-Za-z0-9_-]+$/.test(link)).toBe(true);
      expect([slug, await unpackModel(link)]).toEqual([slug, stamp(modelOnly(project))]);
    }
  });
  test("carries the model only: no tables, source documents or column names", async () => {
    const s = sampleProject();
    expect(s.datasets.length).toBeGreaterThan(0);
    const got = await unpackModel(await packModel(s));
    expect([got.datasets, got.sources, got.columns]).toEqual([[], [], []]);
    expect(got.adopted).toEqual(s.adopted);
    expect(got.labels).toEqual(s.labels);
  });
  test("a link made elsewhere cannot bring tables or column names in", async () => {
    const s = sampleProject();
    // Packed by hand, with the data left in, as a link from another tool might be.
    const bytes = new TextEncoder().encode(JSON.stringify({ ...s, columns: [{ term: "x", table: "secret_table", sql: "secret_col", note: "" }] }));
    const cs = new CompressionStream("deflate-raw"); const w = cs.writable.getWriter(); void w.write(bytes); void w.close();
    const packed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
    let t = ""; for (const x of packed) t += String.fromCharCode(x);
    const got = await unpackModel(SHARE_MARK + btoa(t).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
    expect([got.datasets, got.sources, got.columns]).toEqual([[], [], []]);
    expect(got.name).toBe(s.name);
  });
  test("a link that is cut short, or is not one, is refused in plain words", async () => {
    const link = await packModel(sampleProject());
    for (const bad of [link.slice(0, link.length - 40), SHARE_MARK, SHARE_MARK + "!!!!", SHARE_MARK + "AAAA", "#export", "#m=2.abc", ""])
      await expect(unpackModel(bad)).rejects.toThrow("does not hold a model");
  });
  test("something that unpacks to far more than a model is refused", async () => {
    const cs = new CompressionStream("deflate-raw"); const w = cs.writable.getWriter(); void w.write(new Uint8Array(5_000_000)); void w.close();
    const packed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
    let t = ""; for (const x of packed) t += String.fromCharCode(x);
    await expect(unpackModel(SHARE_MARK + btoa(t).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""))).rejects.toThrow("does not hold a model");
  });
  test("a model too large to be opened again is not made into a link", async () => {
    const big = { ...sampleProject(), description: "a".repeat(200_001) };
    await expect(packModel(big)).rejects.toThrow("too large to put in a link");
  });
  test("an empty project makes a short link", async () => {
    expect((await packModel(emptyProject())).length).toBeLessThan(200);
  });
});
