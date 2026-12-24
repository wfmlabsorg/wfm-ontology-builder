// The draft store keeps what was last written even when the browser's storage takes reads but refuses writes.
import { expect, test } from "bun:test";
import { clearDrafts, newKey, readDrafts, writeDraft } from "../src/core/draft";

const d = (label: string) => ({ id: "", label, basedOn: "b", numerator: ["n"], denominator: ["m"] });

test("a refused write does not let an older stored draft come back", () => {
  const store = new Map<string, string>();
  let full = false;
  (globalThis as unknown as { sessionStorage: unknown }).sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { if (full) throw new Error("QuotaExceededError"); store.set(k, v); },
    removeItem: (k: string) => { if (full) throw new Error("QuotaExceededError"); store.delete(k); },
  };
  clearDrafts();
  writeDraft(newKey("m"), d("first"));
  expect(readDrafts()[newKey("m")].label).toBe("first");
  full = true;
  writeDraft(newKey("m"), d("second"));
  expect(readDrafts()[newKey("m")].label).toBe("second");
  // Once storage takes writes again, it is used again.
  full = false;
  writeDraft(newKey("m"), d("third"));
  expect(JSON.parse(store.get("wfm-ontology-builder:own-drafts")!)[newKey("m")].label).toBe("third");
  // Anything stored that is not shaped like a draft is ignored.
  store.set("wfm-ontology-builder:own-drafts", JSON.stringify({ x: { label: 3 }, [newKey("m")]: d("kept") }));
  expect(Object.keys(readDrafts())).toEqual([newKey("m")]);
  clearDrafts();
  expect(readDrafts()).toEqual({});
});
