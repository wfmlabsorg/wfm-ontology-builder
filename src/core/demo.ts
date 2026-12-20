// The answer stage, on made-up numbers. One invented week for one invented contact centre: a total
// for every single quantity in the WFM Ontology, the same every time. It exists to show the
// arithmetic of a calculation, and how far two calculations of the same measure drift apart on the
// same data. The numbers are not a benchmark and describe no real operation.
import { PROPORTION, type Catalog, type Variant } from "../model/catalog";
import { WFM } from "../model/model";

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

// Shares of paid time and sizes of counts for the few quantities most calculations lean on, so the
// common measures come out near what a practitioner expects. Every other quantity gets a small share.
const TIME_SHARE: Record<string, number> = { "WFM-0029": 46, "WFM-0030": 3, "WFM-0031": 9, "WFM-0026": 12 };
const PAID_SECONDS = 60 * 37.5 * 3600; // sixty agents, one week
const OFFERED = 42000;
// Offered contacts, split the way its parts are defined: answered in and after the threshold, and the three kinds of abandon.
const FIXED: Record<string, number> = { "WFM-0056": 31000, "WFM-0057": 7400, "WFM-0059": 900, "WFM-0060": 1100, "WFM-0061": 1600, "WFM-0241": 921600 };

let memo: { c: Catalog; week: Map<string, number> } | undefined;

/** The invented week: each single quantity → its total (seconds for time, a number for counts). */
export function demoWeek(cat: Catalog): Map<string, number> {
  const c = cat.standard ?? cat;
  if (memo?.c === c) return memo.week;
  const m = c.model, leaf = (q: string) => !m.children.has(q), id = (q: string) => q.replace(WFM, "");
  const week = new Map<string, number>();
  const time = m.components.filter(leaf), share = (q: string) => TIME_SHARE[id(q)] ?? 0.5 + hash(q) * 2.5;
  const all = time.reduce((s, q) => s + share(q), 0);
  for (const q of time) week.set(q, Math.round(PAID_SECONDS * share(q) / all));
  // A count that is part of a larger count takes a share of it, so the parts never exceed the whole.
  const roots = new Map<string, string[]>();
  for (const q of m.counts.filter(leaf)) roots.set(m.root(q), [...(roots.get(m.root(q)) ?? []), q]);
  for (const [root, leaves] of roots) {
    const whole = id(root) === "WFM-0054" ? OFFERED : Math.round(OFFERED * (0.05 + hash(root) * 0.9));
    const sum = leaves.reduce((s, q) => s + 0.2 + hash(q), 0);
    for (const q of leaves) week.set(q, FIXED[id(q)] ?? Math.max(1, Math.round(whole * (0.2 + hash(q)) / sum)));
  }
  for (const q of m.durations.filter(leaf)) week.set(q, FIXED[id(q)] ?? Math.round(OFFERED * (20 + hash(q) * 280)));
  memo = { c, week };
  return week;
}

export interface DemoAnswer { top: number; bottom: number; value: number; text: string }
/** One calculation worked on the invented week, or nothing when it is not one quantity over another. */
export function demoAnswer(cat: Catalog, v: Pick<Variant, "numerator" | "denominator" | "unit">): DemoAnswer | undefined {
  if (!v.numerator.length || !v.denominator.length) return undefined;
  const week = demoWeek(cat), sum = (xs: string[]) => xs.reduce((s, q) => s + (week.get(q) ?? 0), 0);
  const top = sum(v.numerator), bottom = sum(v.denominator);
  if (!bottom) return undefined;
  const value = top / bottom;
  return { top, bottom, value, text: v.unit === PROPORTION ? `${(value * 100).toFixed(1)}%` : value >= 100 ? Math.round(value).toLocaleString("en-US") : value.toFixed(2) };
}
