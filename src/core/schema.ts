// The project's effective schema: every class and property in play, whatever its source.
// The generators (Turtle, SHACL, JSON Schema, Pydantic, SPARQL) all read this one view.
import type { Catalog } from "../model/catalog";
import { WFM } from "../model/model";
import { pascal, camel, type Datatype, type Project } from "./project";
import { withHybrids } from "./hybrid";

export const XSD = "http://www.w3.org/2001/XMLSchema#";
export const RDFS = "http://www.w3.org/2000/01/rdf-schema#";
export const RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";
export const OWL = "http://www.w3.org/2002/07/owl#";
export const SKOS = "http://www.w3.org/2004/02/skos/core#";
export const SH = "http://www.w3.org/ns/shacl#";
export const DCT = "http://purl.org/dc/terms/";

/** Classes whose members are ontology terms, not records: a link to one is a link into the vocabulary. */
export const VOCAB_CLASSES = new Set([WFM + "TimeComponent", WFM + "Channel", WFM + "Count", WFM + "DurationTotal", WFM + "Parameter"]);

export interface EClass { iri: string; name: string; label: string; source: "wfm" | "standard" | "local" | "result"; parent?: string; definition?: string; variant?: string }
export interface EProp {
  iri: string; name: string; label: string; domain: string[];
  range: string[]; // class IRIs for a link
  datatype?: Datatype; // for a value
  required: boolean; values?: string[]; source: "wfm" | "local" | "result";
}
export interface Effective {
  base: string;
  classes: EClass[];
  props: EProp[];
  results: EClass[]; // one per measure whose variant you compute
  term: (name: string) => string; // your namespace
  cls: (iri: string) => EClass | undefined;
  propsOf: (cls: string) => EProp[];
  /** The class and every broader class above it that the model knows. */
  lineage: (cls: string) => string[];
  adoptedOfKind: (kind: string) => string[];
}

export function effective(p: Project, c: Catalog): Effective {
  c = withHybrids(c, p);
  const base = p.base;
  const term = (name: string) => base + name;
  const adopted = new Set(p.adopted);
  const classes: EClass[] = [];
  for (const t of c.entityTypes) if (adopted.has(t.iri)) classes.push({ iri: t.iri, name: pascal(t.label), label: t.label, source: "wfm", parent: c.superClass.get(t.iri), definition: t.definition });
  for (const t of c.byIri.values()) if (t.kind === "Standard" && adopted.has(t.iri)) classes.push({ iri: t.iri, name: pascal(t.label), label: t.label, source: "standard", definition: t.definition });
  for (const l of p.classes) classes.push({ iri: term(l.id), name: l.id, label: l.label, source: "local", parent: l.parent, definition: l.definition });
  // Any class a dataset is typed with also counts, adopted or not: the data says it is in use.
  for (const d of p.datasets) if (d.kind === "entities" && d.cls && !classes.some(k => k.iri === d.cls)) {
    const t = c.byIri.get(d.cls);
    if (t) classes.push({ iri: t.iri, name: pascal(t.label), label: t.label, source: t.kind === "Standard" ? "standard" : "wfm", definition: t.definition });
  }

  const results: EClass[] = [];
  for (const m of c.measures) {
    const v = p.variants[m.iri];
    // A calculation that is no longer in the model yields no result class; the model checks report it.
    if (!v || !adopted.has(m.iri) || !c.variants.has(v)) continue;
    const name = pascal(m.label) + "Result";
    results.push({ iri: term(name), name, label: `${m.label} result`, source: "result", variant: v, definition: `A reported value of ${m.label}, computed as: ${c.label(v)}.` });
  }

  const props: EProp[] = [];
  for (const r of c.relationships) if (adopted.has(r.iri))
    props.push({ iri: r.iri, name: camel(r.label), label: r.label, domain: r.domain, range: r.range, required: false, source: "wfm" });
  for (const l of p.properties) {
    const isValue = !l.range.includes(":") && !l.range.startsWith("http");
    props.push({
      iri: term(l.id), name: l.id, label: l.label, domain: [l.domain],
      range: isValue ? [] : [l.range], datatype: isValue ? (l.range as Datatype) : undefined,
      required: l.required, values: l.values?.length ? l.values : undefined, source: "local",
    });
  }

  const byIri = new Map([...classes, ...results].map(k => [k.iri, k]));
  // A class's properties: those whose domain is the class or one of its ancestors among your classes.
  const lineage = (iri: string) => { const out = [iri]; for (let k = byIri.get(iri); k?.parent; k = byIri.get(k.parent)) { if (out.includes(k.parent)) break; out.push(k.parent); } return out; };
  return {
    base, classes, props, results, term,
    cls: iri => byIri.get(iri),
    lineage,
    // A relationship is required per class: "is on channel" may be required of a queue but not of a contact.
    propsOf: cls => { const l = lineage(cls); return props.filter(pr => pr.domain.some(d => l.includes(d)))
      .map(pr => pr.source === "wfm" ? { ...pr, required: p.required.some(r => r.prop === pr.iri && l.includes(r.cls)) } : pr); },
    adoptedOfKind: kind => p.adopted.filter(i => c.byIri.get(i)?.kind === kind),
  };
}

/** Result-record properties, in your namespace. */
export const resultProps = (base: string) => ({ value: base + "value", on: base + "on", period: base + "period", variant: base + "variant", MeasureResult: base + "MeasureResult" });
