// Reads a my-ontology.ttl that this builder exported back into a project, so a model that was
// reviewed or changed outside the builder can return for more work. It reads what ontologyQuads()
// writes and nothing else: any other statement is counted and reported, never guessed at.
import { Parser, Store } from "n3";
import type { Catalog } from "../model/catalog";
import { WFM } from "../model/model";
import { camel, emptyProject, type Datatype, DATATYPES, MATCHES, type Project, type Traits } from "./project";
import { DCT, OWL, RDF, RDFS, SKOS, XSD, resultProps } from "./schema";
import { derived } from "./rules";
import { HYBRID_PATH, withHybrids } from "./hybrid";
import { PROV } from "./rdf";

export interface Imported { project: Project; notes: string[]; unread: number }

const TYPE = RDF + "type";

export function importOntology(ttl: string, c: Catalog, current?: Project): Imported {
  c = c.standard ?? c; // the file's own calculations are read from the file, never taken from the open project
  let store: Store;
  try { store = new Store(new Parser().parse(ttl)); } catch (x) { throw new Error(`The file is not valid Turtle: ${x instanceof Error ? x.message : String(x)}`); }
  const onts = store.getSubjects(TYPE, OWL + "Ontology", null).map(s => s.value).filter(s => store.countQuads(s, OWL + "imports", WFM, null) > 0);
  if (onts.length !== 1) throw new Error("This is not a my-ontology.ttl from this builder: it must hold one ontology that imports the WFM Ontology.");
  const base = onts[0];
  if (!/[/#]$/.test(base)) throw new Error("This is not a my-ontology.ttl from this builder: the ontology's address must end in / or #.");
  const t = (n: string) => base + n;
  const used = new Set<string>();
  const key = (s: string, p: string, o: string) => `${s}\u0001${p}\u0001${o}`;
  const objs = (s: string, p: string) => store.getQuads(s, p, null, null).map(q => { used.add(key(s, p, q.object.value)); return q.object.value; });
  const one = (s: string, p: string) => objs(s, p)[0];
  const isA = (s: string, k: string) => { const n = store.countQuads(s, TYPE, k, null) > 0; if (n) used.add(key(s, TYPE, k)); return n; };
  const ofType = (k: string) => store.getSubjects(TYPE, k, null).map(s => s.value).filter(s => isA(s, k));
  const notes: string[] = [];
  const known = (iri: string) => c.byIri.has(iri);

  isA(base, OWL + "Ontology"); objs(base, OWL + "imports");
  const p: Project = { ...emptyProject(), base, name: one(base, RDFS + "label") ?? "Imported model", description: one(base, DCT + "description") ?? "" };

  const adopted = objs(base, t("adopts"));
  p.adopted = adopted.filter(known);
  const dropped = adopted.filter(i => !known(i));
  if (dropped.length) notes.push(`${dropped.length} adopted term${dropped.length > 1 ? "s are" : " is"} not in this builder's copy of the WFM Ontology and ${dropped.length > 1 ? "were" : "was"} left out: ${dropped.map(i => i.replace(WFM, "")).join(", ")}.`);
  // Calculations of your own come first: one of them may be the calculation a measure is computed with.
  for (const s of ofType(WFM + "MeasureVariant")) {
    if (!s.startsWith(t(HYBRID_PATH))) continue;
    const id = s.slice(t(HYBRID_PATH).length), label = one(s, SKOS + "prefLabel") ?? id, definition = one(s, SKOS + "definition"), basedOn = one(s, PROV + "wasDerivedFrom");
    const numerator = objs(s, WFM + "numeratorIncludes").sort(), denominator = objs(s, WFM + "denominatorIncludes").sort();
    objs(s, WFM + "variantOf"); objs(s, WFM + "unit"); objs(s, RDFS + "isDefinedBy"); objs(s, SKOS + "closeMatch");
    const origin = one(s, DCT + "source");
    const missing = [...numerator, ...denominator].filter(q => !known(q));
    if (!basedOn || !c.variants.has(basedOn)) { notes.push(`Your calculation "${label}" starts from a calculation that is not in this builder's copy of the WFM Ontology, and was left out.`); continue; }
    if (missing.length) { notes.push(`Your calculation "${label}" uses ${missing.map(i => i.replace(WFM, "")).join(", ")}, which ${missing.length > 1 ? "are" : "is"} not in this builder's copy of the WFM Ontology, and was left out.`); continue; }
    p.hybrids.push({ id, label, basedOn, numerator, denominator, ...(definition ? { definition } : {}), ...(origin ? { origin } : {}) });
  }
  c = withHybrids(c, p);
  for (const v of objs(base, t("computes"))) { const m = c.variants.get(v)?.measure; if (m) p.variants[m] = v; else notes.push(`The calculation ${v.replace(WFM, "").replace(base, "")} is not in this builder's copy of the WFM Ontology and was left out.`); }

  for (const s of ofType(SKOS + "Concept")) {
    objs(s, SKOS + "inScheme");
    const text = one(s, SKOS + "prefLabel");
    // An exact match is stored without a strength, as it always was.
    if (text) for (const m of MATCHES) for (const term of objs(s, SKOS + m.skos)) p.labels.push(m.id === "exact" ? { text, term } : { text, term, match: m.id });
  }

  // Classes and properties of your own are those in your namespace; the result classes and the builder's own terms are written again on export.
  const rp = resultProps(base), dv = derived(base);
  const builderOwn = new Set<string>([rp.MeasureResult, rp.value, rp.period, rp.on, rp.variant, dv.eligibleFor, dv.countsToward]);
  const local = (iri: string) => iri.startsWith(base) && !builderOwn.has(iri);
  for (const s of ofType(OWL + "Class")) {
    const parent = one(s, RDFS + "subClassOf"), label = one(s, RDFS + "label"), definition = one(s, SKOS + "definition");
    if (!local(s) || parent === rp.MeasureResult) continue;
    p.classes.push({ id: s.slice(base.length), label: label ?? s.slice(base.length), ...(parent ? { parent } : {}), ...(definition ? { definition } : {}) });
  }
  const inverses = new Map<string, string>(); // inverse property → the relationship it inverts
  for (const q of store.getQuads(null, OWL + "inverseOf", null, null)) { inverses.set(q.subject.value, q.object.value); used.add(key(q.subject.value, OWL + "inverseOf", q.object.value)); }
  for (const kind of [OWL + "ObjectProperty", OWL + "DatatypeProperty"]) for (const s of ofType(kind)) {
    const label = one(s, RDFS + "label"), domain = objs(s, RDFS + "domain"), range = objs(s, RDFS + "range");
    objs(s, RDFS + "comment");
    if (inverses.has(s)) { const rel = inverses.get(s)!; p.traits[rel] = { ...p.traits[rel], inverse: label ?? "" }; continue; }
    if (!local(s)) continue;
    const dt = range[0]?.startsWith(XSD) ? (range[0].slice(XSD.length) as Datatype) : undefined;
    const values = objs(s, t("allowedValue"));
    p.properties.push({ id: s.slice(base.length), label: label ?? s.slice(base.length), domain: domain[0] ?? "", range: dt && DATATYPES.includes(dt) ? dt : range[0] ?? "string",
      required: one(s, t("isRequired")) === "true", ...(values.length ? { values } : {}) });
  }
  const trait = (kind: string, k: keyof Traits) => { for (const s of ofType(kind)) p.traits[s] = { ...p.traits[s], [k]: true }; };
  trait(OWL + "FunctionalProperty", "functional"); trait(OWL + "TransitiveProperty", "transitive");
  // An inverse name is stored as typed; the address written for it must be the one this name gives.
  for (const [inv, rel] of inverses) if (inv !== base + camel(p.traits[rel]?.inverse ?? "")) notes.push(`The inverse of ${c.label(rel)} will be renamed to match its label on the next export.`);

  for (const s of ofType(t("Requirement"))) { const cls = one(s, t("ofClass")), prop = one(s, t("ofProperty")); if (cls && prop) p.required.push({ cls, prop }); }
  for (const s of ofType(t("Target"))) {
    objs(s, RDFS + "label");
    const v = one(s, t("forVariant")), min = one(s, t("minimum")), max = one(s, t("maximum"));
    if (v) p.targets[v] = { ...(min !== undefined ? { min: Number(min) } : {}), ...(max !== undefined ? { max: Number(max) } : {}) };
  }

  // Statements the builder writes about its own terms carry nothing to read back.
  for (const s of [t("adopts"), t("computes"), t("vocabulary"), ...builderOwn]) for (const q of store.getQuads(s, null, null, null)) used.add(key(s, q.predicate.value, q.object.value));
  for (const s of store.getSubjects(RDFS + "subClassOf", rp.MeasureResult, null)) for (const q of store.getQuads(s, null, null, null)) used.add(key(s.value, q.predicate.value, q.object.value));
  const unread = store.getQuads(null, null, null, null).filter(q => !used.has(key(q.subject.value, q.predicate.value, q.object.value))).length;
  if (unread) notes.push(`${unread} statement${unread > 1 ? "s" : ""} in the file ${unread > 1 ? "are" : "is"} not something this builder writes, and ${unread > 1 ? "were" : "was"} not read.`);

  // Tables, source documents and switched-off rules are not in the ontology file. They are kept when the file is the same model coming back.
  if (current && current.base === base) {
    const props = new Set<string>([...c.relationships.map(r => r.iri), ...p.properties.map(x => base + x.id), "label", ""]);
    const classes = new Set<string>([...p.classes.map(k => base + k.id), ...c.byIri.keys()]);
    let cleared = 0;
    p.datasets = current.datasets.filter(d => d.kind === "results" ? !d.variant || c.variants.has(d.variant) : !d.cls || classes.has(d.cls)).map(d => d.kind === "results" ? d : ({ ...d,
      columns: Object.fromEntries(Object.entries(d.columns).map(([col, to]) => props.has(to) ? [col, to] : (cleared++, [col, ""]))) }));
    p.sources = current.sources; p.rulesOff = current.rulesOff; p.columns = current.columns;
    if (p.datasets.length) notes.push(`Your ${p.datasets.length} table${p.datasets.length > 1 ? "s were" : " was"} kept, because the file is the same model coming back.`);
    if (current.datasets.length > p.datasets.length) notes.push(`${current.datasets.length - p.datasets.length} table${current.datasets.length - p.datasets.length > 1 ? "s were" : " was"} dropped: the kind of thing it held is no longer in the model.`);
    if (cleared) notes.push(`${cleared} column${cleared > 1 ? "s" : ""} pointed at a property that is no longer in the model; map ${cleared > 1 ? "them" : "it"} again in step 3.`);
  } else notes.push("Tables and source documents are not part of an ontology file, so this project starts without them. Load a project.json to bring those too.");
  return { project: p, notes, unread };
}
