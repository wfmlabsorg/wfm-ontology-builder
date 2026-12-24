import type { Hybrid } from "./project";

/**
 * A calculation that is half made: kept for this tab, so that leaving step 2 (Back, another step, a reload) does not drop it.
 * It is not part of the project and is in no exported file. It goes when it is saved, cancelled, or the project is replaced.
 */
const KEY = "wfm-ontology-builder:own-drafts";
type Drafts = Record<string, Hybrid>;
// What is held serves where the browser's storage is blocked: the draft then lasts until the page is reloaded.
let held: Drafts = {};
// Set once a write is refused (full or blocked storage): from then on what is held is the truth, and storage is not read over it.
let refused = false;

const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === "string");
/** A draft is only used if it is shaped like one: storage can hold anything. */
const sound = (d: unknown): d is Hybrid => {
  if (!d || typeof d !== "object") return false;
  const o = d as Record<string, unknown>;
  return typeof o.id === "string" && typeof o.label === "string" && typeof o.basedOn === "string" && strings(o.numerator) && strings(o.denominator);
};

/** The key of the draft for a new calculation of a measure. */
export const newKey = (measure: string) => "new:" + measure;
/** The key of the draft that changes one of your calculations. */
export const editKey = (id: string) => "edit:" + id;

export function readDrafts(): Drafts {
  if (refused) return held;
  try {
    const got: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (got && typeof got === "object" && !Array.isArray(got)) held = Object.fromEntries(Object.entries(got).filter(([, d]) => sound(d))) as Drafts;
    else if (got === null) held = {};
  } catch { /* storage blocked or unreadable: what is held stands */ }
  return held;
}

/** Keeps a draft, or with null lets it go. */
export function writeDraft(key: string, d: Hybrid | null) {
  const next = { ...readDrafts() };
  if (d) next[key] = d; else delete next[key];
  held = next;
  try { if (Object.keys(next).length) sessionStorage.setItem(KEY, JSON.stringify(next)); else sessionStorage.removeItem(KEY); refused = false; } catch { refused = true; }
}

/** Lets every draft go: they belonged to the project that has just been replaced. */
export function clearDrafts() {
  held = {};
  try { sessionStorage.removeItem(KEY); refused = false; } catch { refused = true; }
}
