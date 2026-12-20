// A typed, read-only view of the WFM Ontology for the builder's screens and generators.
import { load, sides, WFM, SKOS, type Model } from "./model";

const SCHEMA = "https://schema.org/";

export type Kind =
  | "TimeComponent" | "Count" | "DurationTotal" | "Measure" | "MeasureVariant" | "EntityType" | "Relationship"
  | "Channel" | "Parameter" | "PlanningClass" | "Standard";

export interface Term {
  iri: string;
  id: string; // WFM-0036, or a prefixed name for standard terms
  kind: Kind;
  label: string;
  altLabels: string[];
  definition: string;
}

export interface Variant extends Term {
  measure: string;
  recommended: boolean;
  recommendedReason?: string;
  unit?: string; // IRI
  channel?: string;
  numerator: string[]; // leaf time-component, count or duration-total IRIs
  denominator: string[];
  formula: string[];
  /** The range the ontology states for a variant given by a formula (wfm:minValue, wfm:maxValue). */
  minValue?: number;
  maxValue?: number;
  /** True for a calculation of your own, held in your namespace and not part of the WFM Ontology. */
  local?: boolean;
  /** The standard calculation a calculation of your own started from. */
  basedOn?: string;
}

export interface Measure extends Term {
  direction?: string; // IRI
  variants: Variant[];
}

export interface Relationship extends Term {
  domain: string[];
  range: string[];
}

export interface Catalog {
  model: Model;
  terms: Term[];
  byIri: Map<string, Term>;
  timeRoots: string[];
  children: Map<string, string[]>;
  measures: Measure[];
  variants: Map<string, Variant>;
  entityTypes: Term[];
  relationships: Relationship[];
  channels: Term[];
  /** The broader kind of thing each WFM kind is declared under (rdfs:subClassOf), e.g. Human agent → Agent. */
  superClass: Map<string, string>;
  label: (iri: string) => string;
  /** Set on a catalogue that also holds calculations of your own: the WFM Ontology alone. */
  standard?: Catalog;
}

// A few general-purpose terms from standard vocabularies, offered alongside the WFM terms when they
// fit a description better. A curated starting set, not each vocabulary's full contents.
export const STANDARD: Term[] = [
  ["http://www.w3.org/ns/org#Organization", "org:Organization", "Organization", ["company", "employer", "business"], "An organization, such as a company or an outsourcing partner. W3C Organization Ontology."],
  ["http://www.w3.org/ns/org#OrganizationalUnit", "org:OrganizationalUnit", "Organizational unit", ["department", "division", "line of business", "business unit"], "A part of an organization, such as a department. W3C Organization Ontology."],
  ["http://www.w3.org/ns/org#Site", "org:Site", "Site", ["office", "location", "centre", "center"], "An office or other premises at which an organization is located. W3C Organization Ontology."],
  ["https://schema.org/Person", "schema:Person", "Person", ["employee", "staff member"], "A person. schema.org."],
  ["https://schema.org/Organization", "schema:Organization", "Organization (schema.org)", ["vendor", "outsourcer", "bpo", "partner"], "An organization such as a vendor or partner. schema.org."],
  ["https://schema.org/Customer", "schema:Customer", "Customer", ["client", "caller", "traveler", "traveller", "member"], "Someone who receives service. schema.org (pending)."],
  ["https://schema.org/ContactPoint", "schema:ContactPoint", "Contact point", ["hotline", "help desk", "service line"], "A way of reaching an organization: a phone line, an email address. schema.org."],
  ["https://schema.org/Language", "schema:Language", "Language", ["languages", "spanish", "french", "german"], "A natural language. schema.org."],
  ["https://schema.org/Product", "schema:Product", "Product", ["service offering", "program"], "A product or service offered. schema.org."],
  ["http://www.w3.org/2006/time#ProperInterval", "time:ProperInterval", "Time interval", ["period", "week", "month", "day"], "A stretch of time with a start and an end. W3C OWL-Time."],
  ["http://xmlns.com/foaf/0.1/Group", "foaf:Group", "Group", ["pod", "cohort", "crew"], "A group of people. FOAF."],
  ["http://purl.org/dc/terms/Policy", "dct:Policy", "Policy", ["rule", "agreement", "contract", "sla"], "A plan or course of action, such as a service agreement. Dublin Core."],
  ["http://www.w3.org/ns/prov#Agent", "prov:Agent", "Producer (person or system)", ["producer", "author", "analyst", "owner"], "Something that bears responsibility for a record or a result: a person, a team or software. W3C PROV-O."],
  ["http://www.w3.org/ns/prov#SoftwareAgent", "prov:SoftwareAgent", "AI or software agent", ["ai agent", "bot", "chatbot", "virtual agent", "virtual assistant", "copilot", "automation"], "Running software that acts, such as an AI agent or a bot. W3C PROV-O."],
  ["http://www.w3.org/ns/dcat#Dataset", "dcat:Dataset", "Dataset", ["report", "data source", "extract", "data feed"], "A collection of data published or curated as one thing, such as a report or a feed. W3C DCAT."],
  ["http://www.w3.org/ns/odrl/2/Policy", "odrl:Policy", "Permission policy", ["permission", "prohibition", "entitlement", "consent"], "Who may do what with what: permissions, prohibitions and duties. W3C ODRL."],
  ["http://qudt.org/schema/qudt/Unit", "qudt:Unit", "Unit of measure", ["unit of measure", "units"], "A unit, such as seconds or percent. QUDT."],
].map(([iri, id, label, alt, definition]) => ({ iri: iri as string, id: id as string, kind: "Standard" as Kind, label: label as string, altLabels: alt as string[], definition: definition as string }));

const KINDS: Kind[] = ["TimeComponent", "Count", "DurationTotal", "Measure", "MeasureVariant", "EntityType", "Relationship", "Channel", "Parameter", "PlanningClass"];

export function buildCatalog(...turtle: string[]): Catalog {
  const m = load(...turtle);
  const lit = (s: string, p: string) => m.store.getObjects(s, p, null).map(o => o.value);
  const first = (s: string, p: string) => lit(s, p)[0];

  const terms: Term[] = [];
  const byIri = new Map<string, Term>();
  for (const k of KINDS)
    for (const s of m.ofType(k)) {
      if (byIri.has(s)) continue;
      const t: Term = {
        iri: s, id: s.replace(WFM, ""), kind: k,
        label: m.label(s), altLabels: lit(s, SKOS + "altLabel"), definition: first(s, SKOS + "definition") ?? "",
      };
      terms.push(t); byIri.set(s, t);
    }
  for (const t of STANDARD) byIri.set(t.iri, t);

  const num = (s: string, p: string) => { const o = m.store.getObjects(s, p, null)[0]; return o ? Number(o.value) : undefined; };
  const variants = new Map<string, Variant>();
  const measures: Measure[] = m.ofType("Measure").map(me => {
    const base = byIri.get(me)!;
    const vs = m.store.getSubjects(WFM + "variantOf", me, null).map(v => v.value).sort().map(v => {
      const sd = sides(m, v);
      const variant: Variant = {
        ...(byIri.get(v) ?? { iri: v, id: v.replace(WFM, ""), kind: "MeasureVariant", label: m.label(v), altLabels: [], definition: "" }),
        measure: me,
        recommended: m.isTrue(v, WFM + "recommended"),
        recommendedReason: first(v, WFM + "recommendedReason"),
        unit: m.refs(v, WFM + "unit")[0],
        channel: m.refs(v, WFM + "channel")[0],
        numerator: [...sd.numLeaves].sort(),
        denominator: [...sd.denLeaves].sort(),
        formula: sd.formula,
        minValue: num(v, WFM + "minValue"),
        maxValue: num(v, WFM + "maxValue"),
      };
      variants.set(v, variant);
      return variant;
    });
    return { ...base, direction: m.direction(me), variants: vs };
  }).sort((a, b) => a.label.localeCompare(b.label));

  const relationships: Relationship[] = m.ofType("Relationship").map(r => ({
    ...byIri.get(r)!,
    domain: m.refs(r, SCHEMA + "domainIncludes"),
    range: m.refs(r, SCHEMA + "rangeIncludes"),
  }));

  const RDFS_LABEL = "http://www.w3.org/2000/01/rdf-schema#label";
  const label = (iri: string) => byIri.get(iri)?.label ?? lit(iri, RDFS_LABEL)[0] ?? iri.replace(/^.*[#/]/, "");
  return {
    model: m, terms, byIri, measures, variants, relationships, label,
    timeRoots: m.components.filter(c => !m.parent.has(c)),
    children: m.children,
    entityTypes: terms.filter(t => t.kind === "EntityType"),
    channels: terms.filter(t => t.kind === "Channel"),
    superClass: new Map(m.ofType("EntityType").flatMap(t => m.refs(t, "http://www.w3.org/2000/01/rdf-schema#subClassOf").slice(0, 1).map(s => [t, s] as [string, string]))),
  };
}

export const DIRECTION_LABEL: Record<string, string> = {
  [WFM + "HigherIsBetter"]: "higher is better",
  [WFM + "LowerIsBetter"]: "lower is better",
  [WFM + "BestInRange"]: "best within a range",
  [WFM + "BestNearZero"]: "best near zero",
  [WFM + "NoPreferredDirection"]: "no preferred direction",
};
export const PROPORTION = WFM + "Proportion";

/** The range a variant's result can take, as far as its arithmetic proves it.
 *  A variant given by a formula carries its range in the ontology (wfm:minValue, wfm:maxValue), stated only
 *  where the arithmetic guarantees it; either end may be open, as with a signed bias. Otherwise the range
 *  follows from the quantities: a part over its whole (every numerator leaf also in the denominator) lies in
 *  [0, 1], and any other ratio of quantities, which are never negative, is at least 0. Without either, no
 *  bound: a guardrail must never reject a valid result. */
export function valueBounds(v: Pick<Variant, "unit" | "numerator" | "denominator" | "minValue" | "maxValue">): { min?: number; max?: number } {
  if (v.minValue !== undefined || v.maxValue !== undefined)
    return { ...(v.minValue !== undefined ? { min: v.minValue } : {}), ...(v.maxValue !== undefined ? { max: v.maxValue } : {}) };
  if (v.unit !== PROPORTION || !v.numerator.length || !v.denominator.length) return {};
  const whole = new Set(v.denominator);
  return v.numerator.every(n => whole.has(n)) ? { min: 0, max: 1 } : { min: 0 };
}
/** How a bound reads in a message. */
export const boundsText = (b: { min?: number; max?: number }) =>
  b.min !== undefined && b.max !== undefined ? ` between ${b.min} and ${b.max}`
    : b.min !== undefined ? ` of at least ${b.min}` : b.max !== undefined ? ` of at most ${b.max}` : "";
