// The guided path: one measure followed through five stages, from what publishers say the word
// means to a question answered. This file works out, for a project and a measure, what each stage
// holds and whether it is done. The screens only show it.
import type { Catalog, Variant } from "../model/catalog";
import { WFM } from "../model/model";
import { demoAnswer } from "./demo";
import { withHybrids } from "./hybrid";
import { collapse, measureSql } from "./overlay";
import type { Project } from "./project";

const DCT_SOURCE = "http://purl.org/dc/terms/source", NOTE = "http://www.w3.org/2004/02/skos/core#note";

/** Stages carry letters, so that "stage B" is never taken for "step 2" of the numbered steps. */
export const STAGES = [
  { id: "definitions", n: 1, letter: "A", title: "Definitions", line: "What publishers say the word means, each with its link and the date it was read." },
  { id: "taxonomy", n: 2, letter: "B", title: "Taxonomy", line: "One place for every term in a tree of broader and narrower terms." },
  { id: "ontology", n: 3, letter: "C", title: "Ontology", line: "The rule: what the measure divides by what, its unit, how it rolls up." },
  { id: "graph", n: 4, letter: "D", title: "Knowledge graph", line: "Terms joined to the tables and columns that hold them." },
  { id: "answer", n: 5, letter: "E", title: "Answer", line: "A plain question answered with SQL that follows the rule." },
] as const;
export type StageId = (typeof STAGES)[number]["id"];

export interface Published { id: string; publisher: string; term: string; reading: string; url?: string; accessed?: string; match: "exactly" | "closely" | "possibly" | "no match"; to: string[]; note?: string }
/** What publishers say this measure means, and which calculation each reading matches. */
export function publishedFor(cat: Catalog, measure: string): Published[] {
  const m = (cat.standard ?? cat).model, one = (s: string, p: string) => m.values(s, p)[0];
  return m.store.getSubjects(WFM + "defines", measure, null).map(s => s.value).sort().map(s => {
    const exact = m.refs(s, WFM + "matchesExactly"), close = m.refs(s, WFM + "matchesClosely"), maybe = m.refs(s, WFM + "candidate");
    return {
      id: s.replace(WFM, ""), publisher: one(s, WFM + "publisher") ?? "", term: one(s, WFM + "sourceTerm") ?? "", reading: one(s, WFM + "reading") ?? "",
      url: one(s, DCT_SOURCE), accessed: one(s, WFM + "accessed"), note: one(s, NOTE),
      match: exact.length ? "exactly" : close.length ? "closely" : maybe.length ? "possibly" : "no match", to: exact.length ? exact : close.length ? close : maybe,
    } as Published;
  });
}

/** The calculation in use for a measure, if the measure is adopted and the calculation is known. */
export function inUse(p: Project, cat: Catalog, measure: string): Variant | undefined {
  return p.adopted.includes(measure) ? withHybrids(cat, p).variants.get(p.variants[measure] ?? "") : undefined;
}

/** Each quantity a calculation is made of, with the line of broader terms above it, broadest first. */
export function places(cat: Catalog, v: Pick<Variant, "numerator" | "denominator">): { term: string; side: "top" | "underneath"; path: string[] }[] {
  const m = cat.model, row = (side: "top" | "underneath") => (term: string) => ({ term, side, path: [...m.ancestors(term).path].reverse() });
  return [...collapse(cat, v.numerator).map(row("top")), ...collapse(cat, v.denominator).map(row("underneath"))];
}

/** True when you track a quantity: it is adopted, or every part of it is. */
export const tracked = (p: Project, c: Catalog, q: string) => p.adopted.includes(q) || (c.model.children.has(q) && c.model.leaves(q).every(l => p.adopted.includes(l)));

export interface StageState { id: StageId; done: boolean; state: string }
export function pathState(p: Project, cat: Catalog, measure: string): StageState[] {
  const c = withHybrids(cat, p), adopted = p.adopted.includes(measure), v = inUse(p, c, measure);
  const qs = v ? places(c, v).map(x => x.term) : [], untracked = qs.filter(q => !tracked(p, c, q));
  const ratio = !!v && v.numerator.length > 0 && v.denominator.length > 0;
  const sql = v ? measureSql(c, p, v) : undefined;
  return [
    { id: "definitions", done: adopted, state: adopted ? "in use" : "not yet in use" },
    { id: "taxonomy", done: !!v && untracked.length === 0, state: !v ? "choose a calculation first" : !ratio ? "nothing to place: it is given by a formula" : untracked.length ? `${untracked.length} of ${qs.length} quantities not yet tracked` : "every quantity tracked" },
    { id: "ontology", done: !!v, state: v ? (v.local ? "your own calculation" : v.recommended ? "the recommended calculation" : "a standard calculation") : "no calculation chosen" },
    { id: "graph", done: !!sql?.sql, state: sql?.sql ? "columns named" : sql?.why ? "no SQL for this kind of calculation" : "optional: columns not named" },
    { id: "answer", done: !!v && !!demoAnswer(c, v), state: !v ? "choose a calculation first" : demoAnswer(c, v) ? "worked on the invented week" : "not run: it is given by a formula" },
  ];
}

/** Takes the measure into use the quick way: adopt it, choose the recommended calculation if none is
 *  chosen, and track the quantities that calculation is made of. Nothing already chosen is changed. */
export function takeUp(p: Project, cat: Catalog, measure: string): Project {
  const c = withHybrids(cat, p), me = c.measures.find(m => m.iri === measure);
  if (!me) return p;
  const chosen = c.variants.get(p.variants[measure] ?? "") ?? me.variants.find(v => v.recommended) ?? me.variants[0];
  const add = [measure, ...(chosen ? places(c, chosen).map(x => x.term) : [])];
  return { ...p, adopted: [...new Set([...p.adopted, ...add])], variants: chosen ? { ...p.variants, [measure]: chosen.iri } : p.variants };
}
