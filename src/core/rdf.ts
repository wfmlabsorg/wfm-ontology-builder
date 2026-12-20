// Turns the project into RDF: your vocabulary and model (my-ontology.ttl) and your records (data.ttl).
import { DataFactory, Writer, type Quad } from "n3";
import type { Catalog } from "../model/catalog";
import { hybridIri, withHybrids } from "./hybrid";
import { WFM } from "../model/model";
import { cellValues, parseCsv } from "./csv";
import { resolveTerm } from "./match";
import { slug, type Datatype, type Project, RESULT_BY, RESULT_ON, RESULT_PERIOD, RESULT_VALUE, exactLabels, MATCHES, strength, type LocalLabel } from "./project";
import { DCT, OWL, RDF, RDFS, SKOS, XSD, effective, resultProps, type Effective } from "./schema";
import { derived, inverseIri } from "./rules";

const { namedNode: N, literal: L, quad: Q } = DataFactory;
const type = N(RDF + "type");

export const PREFIXES = (base: string): Record<string, string> => ({
  ex: base, wfm: WFM, rdf: RDF, rdfs: RDFS, owl: OWL, skos: SKOS, xsd: XSD, dct: DCT,
  sh: "http://www.w3.org/ns/shacl#", schema: "https://schema.org/", org: "http://www.w3.org/ns/org#",
  time: "http://www.w3.org/2006/time#", foaf: "http://xmlns.com/foaf/0.1/",
  prov: PROV, dcat: "http://www.w3.org/ns/dcat#", odrl: "http://www.w3.org/ns/odrl/2/", qudt: "http://qudt.org/schema/qudt/",
});

export const PROV = "http://www.w3.org/ns/prov#";
/** A producer whose name says it is software: "Reporting agent (AI)", "Forecast bot". */
export const isSoftware = (name: string) => /\((ai|bot|llm|automated)\)|\b(bot|llm|copilot)\b/i.test(name);

export function toTurtle(quads: Quad[], base: string, header = ""): Promise<string> {
  const w = new Writer({ prefixes: PREFIXES(base) });
  w.addQuads(quads);
  return new Promise((ok, no) => w.end((e, r) => (e ? no(e) : ok(header + (r ?? "")))));
}

/** Your vocabulary and model, importing the WFM Ontology. */
export function ontologyQuads(p: Project, c: Catalog, e: Effective = effective(p, c)): Quad[] {
  c = withHybrids(c, p);
  const out: Quad[] = [];
  const add = (s: string, pr: string, o: string | ReturnType<typeof L>) => out.push(Q(N(s), N(pr), typeof o === "string" ? N(o) : o));
  const en = (s: string) => L(s, "en");
  const r = resultProps(p.base);
  const ont = p.base;
  add(ont, RDF + "type", OWL + "Ontology");
  add(ont, RDFS + "label", en(p.name));
  if (p.description.trim()) add(ont, DCT + "description", en(p.description.trim()));
  add(ont, OWL + "imports", WFM);

  // Builder terms: what this file says about the WFM terms, stated with properties of your own.
  for (const [name, label, comment] of [
    ["adopts", "adopts", "The operation uses this WFM or standard term."],
    ["computes", "computes", "The operation computes the measure this way."],
  ]) { add(e.term(name), RDF + "type", RDF + "Property"); add(e.term(name), RDFS + "label", en(label)); add(e.term(name), RDFS + "comment", en(comment)); }
  for (const t of [...p.adopted].sort()) add(ont, e.term("adopts"), t);

  // Relationship characteristics a reasoner uses, and the properties rules derive.
  for (const [rel, t] of Object.entries(p.traits)) {
    if (t.functional) add(rel, RDF + "type", OWL + "FunctionalProperty");
    if (t.transitive) add(rel, RDF + "type", OWL + "TransitiveProperty");
    if (t.inverse?.trim()) {
      const inv = inverseIri(p, rel);
      add(inv, RDF + "type", OWL + "ObjectProperty"); add(inv, RDFS + "label", en(t.inverse.trim())); add(inv, OWL + "inverseOf", rel);
    }
  }
  const dv = derived(p.base);
  for (const [pn, label, comment] of [
    [dv.eligibleFor, "is eligible for", "Derived by a rule: the agent holds every skill the queue requires."],
    [dv.countsToward, "counts toward", "Derived by a rule: the state is counted as a component that is part of this total."],
  ]) { add(pn, RDF + "type", OWL + "ObjectProperty"); add(pn, RDFS + "label", en(label)); add(pn, RDFS + "comment", en(comment)); }
  for (const [m, v] of Object.entries(p.variants)) if (p.adopted.includes(m)) add(ont, e.term("computes"), v);

  // Calculations of your own, stated the way the WFM Ontology states its own, so any tool that reads one reads the other.
  for (const h of p.hybrids) {
    const v = c.variants.get(hybridIri(p.base, h.id));
    if (!v?.local) continue;
    add(v.iri, RDF + "type", WFM + "MeasureVariant");
    add(v.iri, SKOS + "prefLabel", en(v.label));
    add(v.iri, SKOS + "definition", en(v.definition));
    add(v.iri, WFM + "variantOf", v.measure);
    add(v.iri, PROV + "wasDerivedFrom", h.basedOn);
    add(v.iri, SKOS + "closeMatch", h.basedOn);
    if (h.origin) add(v.iri, DCT + "source", h.origin);
    add(v.iri, RDFS + "isDefinedBy", ont);
    if (v.unit) add(v.iri, WFM + "unit", v.unit);
    for (const q of v.numerator) add(v.iri, WFM + "numeratorIncludes", q);
    for (const q of v.denominator) add(v.iri, WFM + "denominatorIncludes", q);
  }

  // Taxonomy: your own words, each tied to the term it means.
  const scheme = e.term("vocabulary");
  add(scheme, RDF + "type", SKOS + "ConceptScheme");
  add(scheme, SKOS + "prefLabel", en(`${p.name}: vocabulary`));
  const skosOf = (l: LocalLabel) => SKOS + MATCHES.find(x => x.id === strength(l))!.skos;
  for (const l of p.labels) {
    const s = e.term("label/" + slug(l.text));
    add(s, RDF + "type", SKOS + "Concept");
    add(s, SKOS + "inScheme", scheme);
    add(s, SKOS + "prefLabel", en(l.text));
    add(s, skosOf(l), l.term);
  }

  // Model: classes and properties of your own, and a result class per measure you compute.
  for (const k of e.classes.filter(k => k.source === "local")) {
    add(k.iri, RDF + "type", OWL + "Class");
    add(k.iri, RDFS + "label", en(k.label));
    if (k.parent) add(k.iri, RDFS + "subClassOf", k.parent);
    if (k.definition) add(k.iri, SKOS + "definition", en(k.definition));
  }
  for (const pr of e.props.filter(x => x.source === "local")) {
    add(pr.iri, RDF + "type", pr.datatype ? OWL + "DatatypeProperty" : OWL + "ObjectProperty");
    add(pr.iri, RDFS + "label", en(pr.label));
    for (const d of pr.domain) add(pr.iri, RDFS + "domain", d);
    if (pr.datatype) add(pr.iri, RDFS + "range", XSD + pr.datatype); else for (const rg of pr.range) add(pr.iri, RDFS + "range", rg);
    // Stated here as well as in the shapes, so that this file alone can be loaded back into the builder.
    if (pr.required) add(pr.iri, e.term("isRequired"), L("true", N(XSD + "boolean")));
    for (const v of pr.values ?? []) add(pr.iri, e.term("allowedValue"), L(v));
  }
  p.required.forEach((rq, i) => {
    const s = e.term("requirement/" + (i + 1));
    add(s, RDF + "type", e.term("Requirement")); add(s, e.term("ofClass"), rq.cls); add(s, e.term("ofProperty"), rq.prop);
  });
  if (e.results.length) {
    add(r.MeasureResult, RDF + "type", OWL + "Class");
    add(r.MeasureResult, RDFS + "label", en("Measure result"));
    for (const [pn, label, range] of [[r.value, "value", XSD + "decimal"], [r.period, "period", XSD + "string"]] as const) {
      add(pn, RDF + "type", OWL + "DatatypeProperty"); add(pn, RDFS + "label", en(label)); add(pn, RDFS + "domain", r.MeasureResult); add(pn, RDFS + "range", range);
    }
    add(r.on, RDF + "type", OWL + "ObjectProperty"); add(r.on, RDFS + "label", en("is a result for")); add(r.on, RDFS + "domain", r.MeasureResult);
    add(r.variant, RDF + "type", OWL + "ObjectProperty"); add(r.variant, RDFS + "label", en("computed as")); add(r.variant, RDFS + "domain", r.MeasureResult); add(r.variant, RDFS + "range", WFM + "MeasureVariant");
  }
  for (const k of e.results) {
    add(k.iri, RDF + "type", OWL + "Class");
    add(k.iri, RDFS + "label", en(k.label));
    add(k.iri, RDFS + "subClassOf", r.MeasureResult);
    if (k.definition) add(k.iri, SKOS + "definition", en(k.definition));
    const tg = p.targets[k.variant!];
    if (tg && (tg.min !== undefined || tg.max !== undefined)) {
      const t = e.term("target/" + slug(c.byIri.get(k.variant!)?.id ?? k.name));
      add(t, RDF + "type", e.term("Target"));
      add(t, RDFS + "label", en(`Target band for ${c.label(k.variant!)}`));
      add(t, e.term("forVariant"), k.variant!);
      if (tg.min !== undefined) add(t, e.term("minimum"), L(String(tg.min), N(XSD + "decimal")));
      if (tg.max !== undefined) add(t, e.term("maximum"), L(String(tg.max), N(XSD + "decimal")));
    }
  }
  return out;
}

export interface Built { quads: Quad[]; notes: string[]; counts: Record<string, number> }

const LEX: Record<Datatype, RegExp> = {
  string: /[\s\S]*/, integer: /^[+-]?\d+$/, decimal: /^[+-]?(\d+(\.\d*)?|\.\d+)$/, boolean: /^(true|false|1|0)$/, date: /^\d{4}-\d{2}-\d{2}$/,
};
/** A cell as a typed literal. A value that is not valid for the type stays plain text, so the shapes report it. */
function typed(v: string, dt: Datatype) {
  let s = v.trim();
  if (dt === "decimal" && /%$/.test(s) && LEX.decimal.test(s.slice(0, -1))) s = String(Number(s.slice(0, -1)) / 100);
  if (dt === "boolean") s = s.toLowerCase();
  return LEX[dt].test(s) && dt !== "string" ? L(s, N(XSD + dt)) : L(v);
}

/** Your records: every uploaded table turned into things and links. */
export function dataQuads(p: Project, c: Catalog, e: Effective = effective(p, c)): Built {
  const quads: Quad[] = [], notes: string[] = [], counts: Record<string, number> = {};
  const r = resultProps(p.base);
  const tables = p.datasets.map(d => ({ d, t: parseCsv(d.csv) }));
  const subject = (cls: string, id: string) => p.base + "id/" + slug(e.cls(cls)?.label ?? c.label(cls)) + "/" + slug(id);

  // Index every record id first, so a link may point at a row of any table.
  const index = new Map<string, { iri: string; cls: string }[]>();
  for (const { d, t } of tables) if (d.kind === "entities" && d.cls)
    for (const row of t.rows) { const id = row[d.idColumn]; if (!id) continue;
      const k = id.toLowerCase(); index.set(k, [...(index.get(k) ?? []), { iri: subject(d.cls, id), cls: d.cls }]); }

  const terms = [...c.byIri.values()];
  const link = (value: string, ranges: string[], where: string): string => {
    const hits = index.get(value.toLowerCase()) ?? [];
    // A narrower kind fits too: a human agent is an agent.
    const fit = hits.filter(h => !ranges.length || e.lineage(h.cls).some(k => ranges.includes(k)));
    if (fit.length === 1 || (fit.length && !ranges.length)) return fit[0].iri;
    if (fit.length > 1) { notes.push(`${where}: "${value}" names more than one record; the first is used`); return fit[0].iri; }
    // Not a record: it may be a vocabulary term, by WFM id, by one of your labels or by its own label.
    const t = resolveTerm(value, terms, exactLabels(p));
    if (t) return t;
    notes.push(`${where}: "${value}" matches no record and no term; kept as an unknown link`);
    return p.base + "id/unknown/" + slug(value);
  };

  // Provenance (PROV-O): each table is a source; loading it is an activity; every record derives from it.
  // Two tables with the same name are still two sources and two imports.
  const seen = new Map<string, number>();
  const provOf = (d: { name: string; importedAt?: string }) => {
    const n = (seen.get(d.name) ?? 0) + 1; seen.set(d.name, n);
    const key = slug(d.name) + (n > 1 ? `-${n}` : "");
    const src = N(p.base + "source/" + key), act = N(p.base + "import/" + key);
    quads.push(Q(src, type, N(PROV + "Entity")), Q(src, N(RDFS + "label"), L(d.name)),
      Q(act, type, N(PROV + "Activity")), Q(act, N(RDFS + "label"), L(`Load ${d.name}`)), Q(act, N(PROV + "used"), src));
    if (d.importedAt) quads.push(Q(act, N(PROV + "endedAtTime"), L(d.importedAt, N(XSD + "dateTime"))));
    return (s: ReturnType<typeof N>) => quads.push(Q(s, N(PROV + "wasDerivedFrom"), src), Q(s, N(PROV + "wasGeneratedBy"), act));
  };
  // Who or what produced a result: a record if one is named, otherwise a producer of its own.
  const producer = (name: string) => {
    const hit = index.get(name.toLowerCase());
    if (hit?.length) return N(hit[0].iri);
    const a = N(p.base + "producer/" + slug(name));
    quads.push(Q(a, type, N(PROV + (isSoftware(name) ? "SoftwareAgent" : "Agent"))), Q(a, N(RDFS + "label"), L(name)));
    return a;
  };

  for (const { d, t } of tables) {
    const stamp = provOf(d);
    if (d.kind === "entities") {
      if (!d.cls) { notes.push(`${d.name}: no class chosen; skipped`); continue; }
      const props = e.propsOf(d.cls);
      t.rows.forEach((row, i) => {
        const id = row[d.idColumn];
        if (!id) { notes.push(`${d.name} row ${i + 2}: no value in ${d.idColumn}; skipped`); return; }
        const s = N(subject(d.cls!, id));
        quads.push(Q(s, type, N(d.cls!)));
        stamp(s);
        counts[d.cls!] = (counts[d.cls!] ?? 0) + 1;
        for (const [col, target] of Object.entries(d.columns)) {
          const raw = row[col];
          if (!target || raw === undefined || raw === "") continue;
          if (target === "label") { quads.push(Q(s, N(RDFS + "label"), L(raw))); continue; }
          const pr = props.find(x => x.iri === target) ?? e.props.find(x => x.iri === target);
          if (!pr) continue;
          for (const v of cellValues(raw))
            quads.push(Q(s, N(pr.iri), pr.datatype ? typed(v, pr.datatype) : N(link(v, pr.range, `${d.name} row ${i + 2}, ${col}`))));
        }
      });
    } else {
      const k = e.results.find(x => x.variant === d.variant);
      if (!k) { notes.push(`${d.name}: the measure variant is not one you compute; skipped`); continue; }
      t.rows.forEach((row, i) => {
        const id = (d.idColumn && row[d.idColumn]) || String(i + 1);
        const s = N(p.base + "id/" + slug(k.name) + "/" + slug(id));
        quads.push(Q(s, type, N(k.iri)), Q(s, N(r.variant), N(d.variant!)));
        stamp(s);
        counts[k.iri] = (counts[k.iri] ?? 0) + 1;
        for (const [col, target] of Object.entries(d.columns)) {
          const raw = row[col];
          if (!raw) continue;
          if (target === RESULT_VALUE) quads.push(Q(s, N(r.value), typed(raw, "decimal")));
          else if (target === RESULT_PERIOD) quads.push(Q(s, N(r.period), L(raw)));
          else if (target === RESULT_ON) quads.push(Q(s, N(r.on), N(link(raw, [], `${d.name} row ${i + 2}, ${col}`))));
          else if (target === RESULT_BY) quads.push(Q(s, N(PROV + "wasAttributedTo"), producer(raw)));
        }
      });
    }
  }
  return { quads, notes, counts };
}
