// Browser-safe port of wfm-ontology/tools/model.ts: the same model, loaded from Turtle text rather
// than from the ontology/ directory. Keep the logic in step with upstream; only load() differs.
import { Parser, Store } from "n3";

export const WFM = "https://wfmlabs.org/ontology/";
export const SKOS = "http://www.w3.org/2004/02/skos/core#";
export const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
export const short = (iri: string) => iri.replace(WFM, "wfm:");
export const iri = (id: string) => (id.startsWith("http") ? id : WFM + id.replace(/^wfm:/, ""));

export function load(...turtle: string[]) {
  const store = new Store();
  for (const text of turtle) store.addQuads(new Parser({ baseIRI: WFM }).parse(text));

  const problems: string[] = [];
  const fail = (s: string, msg: string) => problems.push(`${short(s)}: ${msg}`);
  const values = (s: string, p: string) => store.getObjects(s, p, null).map(o => o.value);
  // References must be IRIs. A literal that merely spells an IRI is reported, not accepted.
  const refs = (s: string, p: string) => store.getObjects(s, p, null).filter(o => {
    if (o.termType === "NamedNode") return true;
    fail(s, `${short(p)} must point to a term, not the text "${o.value}"`);
    return false;
  }).map(o => o.value);
  // Sources in order of authority: ICMI and its founders' texts; COPC; peer-reviewed and statistical
  // sources; the WFM Labs wiki; then vendors and practitioner sites. Ties keep a stable URL order.
  const RANK: [RegExp, number][] = [[/icmi\.com|bradcleveland\.com/, 0], [/copc\.com/, 1], [/doi\.org|arxiv\.org|otexts\.com|gerkoole\.com|bls\.gov|pubsonline\.informs/, 2], [/wiki\.wfmlabs\.org/, 3]];
  const rank = (u: string) => RANK.find(([r]) => r.test(u))?.[1] ?? 4;
  const sources = (s: string, p: string) => refs(s, p).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const XSD = "http://www.w3.org/2001/XMLSchema#";
  // True only for a real boolean true ("true" or "1" typed xsd:boolean). Text that spells true is reported.
  const isTrue = (s: string, p: string) => store.getObjects(s, p, null).some(o => {
    if (o.termType === "Literal" && o.datatype.value === XSD + "boolean") return o.value === "true" || o.value === "1";
    fail(s, `${short(p)} must be a boolean, not "${o.value}"`);
    return false;
  });
  // A literal typed xsd:date that is a real calendar date.
  const isDate = (s: string, p: string) => { const o = store.getObjects(s, p, null);
    return o.length === 1 && o[0].termType === "Literal" && o[0].datatype.value === XSD + "date" && /^\d{4}-\d{2}-\d{2}$/.test(o[0].value) && new Date(o[0].value + "T00:00:00Z").toISOString().slice(0, 10) === o[0].value; };
  const ofType = (t: string) => store.getSubjects(RDF_TYPE, WFM + t, null).map(s => s.value).sort();
  const label = (s: string) => values(s, SKOS + "prefLabel")[0] ?? short(s);

  // A duration total is time added up over contacts or over a second cut of agent time; it is not in the partition of paid time.
  const components = ofType("TimeComponent"), counts = ofType("Count"), durations = ofType("DurationTotal");
  const isComponent = new Set(components), isCount = new Set(counts), isDuration = new Set(durations);
  const quantities = [...components, ...counts, ...durations];
  const kind = (q: string) => (isComponent.has(q) ? "time" : isCount.has(q) ? "count" : isDuration.has(q) ? "duration" : "none");
  const parent = new Map<string, string>();
  for (const c of quantities) {
    const p = refs(c, WFM + "partOf");
    if (p.length > 1) fail(c, "is part of more than one quantity; a split requires one parent");
    if (p.length === 1) {
      if (kind(p[0]) === "none") fail(c, `is part of ${short(p[0])}, which is not a quantity`);
      else if (kind(p[0]) !== kind(c)) fail(c, `is part of ${short(p[0])}, but they are different kinds of quantity`);
      else parent.set(c, p[0]);
    }
  }
  const children = new Map<string, string[]>();
  for (const [c, p] of parent) children.set(p, [...(children.get(p) ?? []), c]);

  // Ancestors of a component, nearest first. Stops at a cycle, so every walk terminates.
  const ancestors = (c: string): { path: string[]; cyclic: boolean } => {
    const path: string[] = [], seen = new Set([c]);
    for (let n = parent.get(c); n; n = parent.get(n)) { if (seen.has(n)) return { path, cyclic: true }; seen.add(n); path.push(n); }
    return { path, cyclic: false };
  };
  const within = (c: string, top: string) => c === top || ancestors(c).path.includes(top);
  const root = (c: string) => ancestors(c).path.at(-1) ?? c;
  // The leaf components under a component. Guarded against cycles.
  const leaves = (c: string, seen = new Set<string>()): string[] => {
    if (seen.has(c)) return []; seen.add(c);
    const kids = children.get(c);
    return kids ? kids.flatMap(k => leaves(k, seen)) : [c];
  };
  // A quantity is the included components less the excluded ones, as a set of leaves.
  const quantity = (inc: string[], exc: string[]) => {
    const out = new Set(inc.flatMap(c => leaves(c)));
    for (const l of exc.flatMap(c => leaves(c))) out.delete(l);
    return out;
  };

  // The channel a time component belongs to: its own, or that of the nearest component it is part of.
  const channelOf = (c: string): string | undefined => {
    for (const n of [c, ...ancestors(c).path]) { const ch = refs(n, WFM + "channel"); if (ch.length) return ch[0]; }
  };
  // The direction of a term, or failing that the direction of the measure it is a variant of.
  const direction = (t: string): string | undefined => refs(t, WFM + "direction")[0] ?? refs(t, WFM + "variantOf").flatMap(me => refs(me, WFM + "direction"))[0];

  // What a count is a number of: stated on the count or on the count it is part of.
  const countsWhat = (c: string): string | undefined => {
    for (const n of [c, ...ancestors(c).path]) { const t = refs(n, WFM + "counts"); if (t.length) return t[0]; }
  };

  return { countsWhat, channelOf, direction, store, problems, fail, values, refs, sources, isTrue, isDate, ofType, label, components, counts, durations, quantities, isComponent, isCount, isDuration, kind, parent, children, ancestors, within, root, leaves, quantity };
}
export type Model = ReturnType<typeof load>;

// The two sides of a variant, resolved to leaf time components.
export function sides(m: Model, v: string) {
  const g = (p: string) => m.refs(v, WFM + p);
  const num = { inc: g("numeratorIncludes"), exc: g("numeratorExcludes") };
  const den = { inc: g("denominatorIncludes"), exc: g("denominatorExcludes") };
  const numLeaves = m.quantity(num.inc, num.exc), denLeaves = m.quantity(den.inc, den.exc);
  // Parameters the variant's result depends on. Stated on the variant, not derived: a total can be
  // independent of a threshold even though the parts it is made of are split by one.
  const params = new Set(g("dependsOn"));
  return { num, den, numLeaves, denLeaves, params, formula: m.values(v, WFM + "formula").map(f => f.trim()) };
}
