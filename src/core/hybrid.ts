// Calculations of your own ("hybrids"): a standard measure computed your way. Each starts from a
// standard calculation and changes which standard quantities are counted on top and underneath, so
// it stays comparable with the standard ones term by term. It lives in your namespace, never in the
// WFM Ontology's, and is marked as yours wherever it is shown or written.
import type { Catalog, Term, Variant } from "../model/catalog";
import { slug, type Hybrid, type Project } from "./project";

export const HYBRID_PATH = "calculation/";
export const hybridIri = (base: string, id: string) => base + HYBRID_PATH + id;

/** An id for a new calculation that no other calculation of yours has. */
export function newHybridId(p: Pick<Project, "hybrids">, label: string): string {
  const taken = new Set(p.hybrids.map(h => h.id)), root = slug(label);
  if (!taken.has(root)) return root;
  for (let n = 2; ; n++) if (!taken.has(`${root}-${n}`)) return `${root}-${n}`;
}

const sorted = (xs: string[]) => [...new Set(xs)].sort();
/** True when two sides count the same quantities, in any order. */
/** Changes one of your calculations where it stands. Its identifier is kept, so the measure that uses it, its target band and any table tied to it still point at it. */
export function changeHybrid<P extends Pick<Project, "hybrids">>(p: P, id: string, d: Pick<Hybrid, "label" | "basedOn" | "numerator" | "denominator">): P {
  return { ...p, hybrids: p.hybrids.map(h => {
    if (h.id !== id) return h;
    const next: Hybrid = { ...h, label: d.label.trim(), basedOn: d.basedOn, numerator: d.numerator, denominator: d.denominator };
    // A definition written for what it used to count would now describe something else. It is dropped, and the difference from the standard is said afresh.
    if (h.basedOn !== d.basedOn || !sameQuantities(h.numerator, d.numerator) || !sameQuantities(h.denominator, d.denominator)) delete next.definition;
    return next;
  }) };
}

export const sameQuantities = (a: string[], b: string[]) => { const x = sorted(a), y = sorted(b); return x.length === y.length && x.every((v, i) => v === y[i]); };

/** What a calculation of yours changes from the one it started from. */
export function hybridDiff(cat: Catalog, h: Pick<Hybrid, "basedOn" | "numerator" | "denominator">) {
  const from = (cat.standard ?? cat).variants.get(h.basedOn);
  const side = (mine: string[], theirs: string[]) => ({ added: sorted(mine.filter(q => !theirs.includes(q))), removed: sorted(theirs.filter(q => !mine.includes(q))) });
  return { numerator: side(h.numerator, from?.numerator ?? []), denominator: side(h.denominator, from?.denominator ?? []) };
}

/** The difference in a sentence, used as the definition when you give none. */
export function describeHybrid(cat: Catalog, h: Pick<Hybrid, "basedOn" | "numerator" | "denominator">): string {
  const c = cat.standard ?? cat, from = c.variants.get(h.basedOn), d = hybridDiff(c, h);
  const names = (xs: string[]) => xs.map(c.label).join(", ");
  const say = (where: string, s: { added: string[]; removed: string[] }) =>
    [s.added.length ? `${where} it also counts ${names(s.added)}` : "", s.removed.length ? `${where} it leaves out ${names(s.removed)}` : ""].filter(Boolean);
  const parts = [...say("On top", d.numerator), ...say("Underneath", d.denominator)];
  const start = `A local calculation, not part of the WFM Ontology. It starts from ${from ? `${from.label} (${from.id})` : "a calculation this builder does not know"}.`;
  return `${start} ${parts.length ? parts.join("; ") + "." : "It counts the same quantities."}`;
}

/** The quantities that may go on one side: leaf quantities of the kinds the starting calculation has there. */
export function sideChoices(cat: Catalog, basedOn: string, side: "numerator" | "denominator"): Term[] {
  const c = cat.standard ?? cat, m = c.model, from = c.variants.get(basedOn);
  if (!from) return [];
  const kinds = new Set(from[side].map(m.kind));
  return m.quantities.filter(q => !m.children.has(q) && kinds.has(m.kind(q))).map(q => c.byIri.get(q)).filter((t): t is Term => !!t)
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.label.localeCompare(b.label));
}

const KIND_WORD: Record<string, string> = { time: "time", count: "a count", duration: "a duration total", none: "something that is not a quantity" };

/** Problems with one calculation of yours. An Error means its result could not be trusted or compared. */
export function hybridFindings(cat: Catalog, h: Hybrid): { severity: "Error" | "Warning"; message: string }[] {
  const c = cat.standard ?? cat, m = c.model, out: { severity: "Error" | "Warning"; message: string }[] = [];
  const from = c.variants.get(h.basedOn);
  if (!from) return [{ severity: "Error", message: "it starts from a calculation that is not in this builder's copy of the WFM Ontology." }];
  for (const [side, where] of [["numerator", "on top"], ["denominator", "underneath"]] as const) {
    if (!h[side].length) { out.push({ severity: "Error", message: `nothing is counted ${where}. A calculation needs both sides.` }); continue; }
    const notLeaf = h[side].filter(q => m.kind(q) === "none" || m.children.has(q));
    if (notLeaf.length) out.push({ severity: "Error", message: `${notLeaf.map(c.label).join(", ")} ${where} ${notLeaf.length > 1 ? "are" : "is"} not a single quantity. Use the parts it is made of.` });
    const allowed = new Set(from[side].map(m.kind));
    const wrong = [...new Set(h[side].map(m.kind).filter(k => k !== "none" && !allowed.has(k)))];
    if (wrong.length) out.push({ severity: "Error", message: `${where} it has ${wrong.map(k => KIND_WORD[k]).join(" and ")}, where ${from.label} has ${[...allowed].map(k => KIND_WORD[k]).join(" and ")}. The result would not be the same kind of number.` });
  }
  if (out.length) return out;
  const twin = c.measures.find(x => x.iri === from.measure)?.variants.find(v => v.numerator.length > 0 && sameQuantities(v.numerator, h.numerator) && sameQuantities(v.denominator, h.denominator));
  if (twin) out.push({ severity: "Warning", message: `it counts exactly what ${twin.label} (${twin.id}) counts. Use the standard calculation, so that others can compare with you.` });
  return out;
}

let memo: { std: Catalog; hybrids: Hybrid[]; base: string; out: Catalog } | undefined;

/** The catalogue with your own calculations beside the standard ones of each measure. Every screen
 *  and generator reads calculations through this, so one of yours works wherever a standard one does.
 *  The WFM Ontology's own catalogue is never changed, and stays reachable as `standard`. */
export function withHybrids(cat: Catalog, p: Pick<Project, "base" | "hybrids">): Catalog {
  const c = cat.standard ?? cat, hybrids = p.hybrids ?? [];
  if (!hybrids.length) return c;
  if (memo && memo.std === c && memo.hybrids === hybrids && memo.base === p.base) return memo.out;
  const variants = new Map(c.variants), byIri = new Map(c.byIri), extra = new Map<string, Variant[]>();
  for (const h of hybrids) {
    const from = c.variants.get(h.basedOn), iri = hybridIri(p.base, h.id);
    if (!from || variants.has(iri)) continue;
    const v: Variant = {
      iri, id: "local:" + h.id, kind: "MeasureVariant", label: h.label, altLabels: [], definition: h.definition?.trim() || describeHybrid(c, h),
      measure: from.measure, recommended: false, unit: from.unit, channel: from.channel,
      numerator: sorted(h.numerator), denominator: sorted(h.denominator), formula: [], local: true, basedOn: h.basedOn,
    };
    variants.set(iri, v); byIri.set(iri, v);
    extra.set(from.measure, [...(extra.get(from.measure) ?? []), v]);
  }
  const out: Catalog = {
    ...c, standard: c, variants, byIri,
    measures: c.measures.map(me => extra.has(me.iri) ? { ...me, variants: [...me.variants, ...extra.get(me.iri)!] } : me),
    label: iri => byIri.get(iri)?.label ?? c.label(iri),
  };
  memo = { std: c, hybrids, base: p.base, out };
  return out;
}
