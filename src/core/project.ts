// The builder's whole state: one JSON document, saved in the browser and exported as project.json.

export type Datatype = "string" | "integer" | "decimal" | "boolean" | "date";
export const DATATYPES: Datatype[] = ["string", "integer", "decimal", "boolean", "date"];

/** How firmly a word of yours is tied to a term. Only an exact match makes the word stand for the term in data. */
export type MatchStrength = "exact" | "close" | "related";
export const MATCHES: { id: MatchStrength; says: string; skos: string; help: string }[] = [
  { id: "exact", says: "means exactly", skos: "exactMatch", help: "The same thing. Your word may be used wherever the term is expected." },
  { id: "close", says: "is close to", skos: "closeMatch", help: "Nearly the same, with a known difference. Recorded for readers; not accepted in place of the term." },
  { id: "related", says: "could mean", skos: "relatedMatch", help: "Not settled yet, or it depends on who says it. Recorded as an open question." },
];
/** A word or code used in your operation, tied to a WFM term or a standard term. No match stated means exact. */
export interface LocalLabel { text: string; term: string; match?: MatchStrength }
export const strength = (l: LocalLabel): MatchStrength => l.match ?? "exact";
/** The words that stand for a term in data: exact matches only. */
export const exactLabels = (p: Pick<Project, "labels">) => p.labels.filter(l => strength(l) === "exact");

/** A calculation of your own for a standard measure: it starts from a standard calculation and changes
 *  which quantities are counted on top and underneath. Kept in your namespace and marked as yours. */
export interface Hybrid {
  id: string; label: string;
  basedOn: string; // the standard calculation it started from; the measure is that calculation's measure
  numerator: string[]; denominator: string[]; // leaf time components, counts or duration totals
  definition?: string;
  origin?: string; // where it came from, when it was joined in from someone else's model: its address there
}

/** A class of your own, for something the WFM Ontology does not cover. */
export interface LocalClass { id: string; label: string; parent?: string; definition?: string }

/** A property of your own. range is a class IRI (a link) or a datatype (a value). */
export interface LocalProperty {
  id: string; label: string; domain: string; range: string;
  required: boolean; values?: string[]; // allowed values, for a datatype range
}

/** One uploaded table. kind "entities": each row is a thing of class `cls`. kind "results": each row
 *  is a reported value of measure variant `variant`. */
export interface Dataset {
  name: string; csv: string; kind: "entities" | "results";
  cls?: string; variant?: string;
  idColumn: string;
  columns: Record<string, string>; // column → property IRI, "label", or "" (ignored)
  importedAt?: string; // ISO time the table was added: provenance for every record it yields
}

/** Where a quantity lives in your own data: the table and column that hold it. */
export interface ColumnMap { term: string; table: string; column: string }

/** A document read for terms, bottom up: customer questions, procedures, a glossary. */
export interface SourceDoc { name: string; text: string }

/** OWL characteristics of a relationship, as a reasoner uses them. */
export interface Traits { inverse?: string; transitive?: boolean; functional?: boolean }

export interface Project {
  version: 1;
  name: string;
  base: string; // namespace for your own terms and records
  description: string;
  labels: LocalLabel[];
  adopted: string[]; // WFM and standard term IRIs in use
  variants: Record<string, string>; // measure IRI → the variant you compute
  hybrids: Hybrid[]; // calculations of your own
  targets: Record<string, { min?: number; max?: number }>; // variant IRI → target band
  required: { cls: string; prop: string }[]; // links a thing of this class must have
  classes: LocalClass[];
  properties: LocalProperty[];
  datasets: Dataset[];
  columns: ColumnMap[]; // quantity → the table and column that hold it in your data
  sources: SourceDoc[];
  traits: Record<string, Traits>; // relationship IRI → its characteristics
  rulesOff: string[]; // ids of derivation rules switched off
  meta?: Meta; // where this model came from; absent in projects made before it existed
}

/** A model this one started from or took in. `id` is its name in a gallery, when it came from one. */
export interface Origin { title: string; how: "started-from" | "joined"; id?: string; from?: string }
/** Where a model came from and what it was built on, so that it can travel and still be traced. */
export interface Meta {
  author?: string;
  licence?: string;
  ontology?: string; // the commit of the WFM Ontology the builder carried when the model was last exported
  from?: Origin[];
}

export const emptyProject = (): Project => ({
  version: 1, name: "My operation", base: "https://example.org/my-operation/", description: "",
  labels: [], adopted: [], variants: {}, hybrids: [], targets: {}, required: [], classes: [], properties: [], datasets: [], columns: [],
  sources: [], traits: {}, rulesOff: [],
});

/** A project of your own with nothing in it yet, named for your operation. The name also gives your own terms their address. */
export const ownProject = (name: string): Project => {
  const n = name.trim() || "My operation";
  return { ...emptyProject(), name: n, base: `https://example.org/${n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "my-operation"}/` };
};

/** Columns that hold links: a result's link to the thing it is about. */
export const RESULT_ON = "on";
export const RESULT_VALUE = "value";
export const RESULT_PERIOD = "period";
/** Who or what produced a result: a person, a team, or an AI agent. */
export const RESULT_BY = "by";

export function normalise(p: Partial<Project>): Project {
  const e = emptyProject();
  const out = { ...e, ...p, version: 1 as const };
  if (!/[/#]$/.test(out.base)) out.base += "/";
  return out;
}

/** Turns a label into an identifier safe for an IRI: "After call work" → "AfterCallWork". */
export const pascal = (s: string) =>
  s.replace(/[^A-Za-z0-9]+/g, " ").trim().split(" ").filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join("") || "Thing";
export const camel = (s: string) => { const p = pascal(s); return p[0].toLowerCase() + p.slice(1); };
export const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";

/** Reads a project from a file or from storage. Anything that is not a project.json from this builder is refused,
 *  so that another file from the same zip cannot replace the project or leave the app with lists that are not lists. */
export function parseProject(x: unknown): Project {
  const no = () => new Error("That file is not a project.json from this builder.");
  if (!x || typeof x !== "object" || Array.isArray(x)) throw no();
  const o = x as Record<string, unknown>, e = emptyProject() as unknown as Record<string, unknown>;
  if (o.version !== 1 || typeof o.name !== "string" || !Array.isArray(o.adopted)) throw no();
  const kind = (v: unknown) => Array.isArray(v) ? "list" : v === null ? "null" : typeof v;
  for (const k of Object.keys(e)) if (k in o && kind(o[k]) !== kind(e[k])) throw no();
  const out = normalise(o as Partial<Project>);
  if ("meta" in o) { const m = readMeta(o.meta); if (m) out.meta = m; else delete out.meta; }
  return out;
}

/** Where a file says it came from, keeping only the parts that are what they should be. A file's word about itself is never trusted to be well formed. */
function readMeta(x: unknown): Meta | undefined {
  if (!x || typeof x !== "object" || Array.isArray(x)) return undefined;
  const o = x as Record<string, unknown>, m: Meta = {};
  const text = (v: unknown): v is string => typeof v === "string";
  if (text(o.author)) m.author = o.author;
  if (text(o.licence)) m.licence = o.licence;
  if (text(o.ontology)) m.ontology = o.ontology;
  if (Array.isArray(o.from)) m.from = o.from.flatMap((f): Origin[] => {
    if (!f || typeof f !== "object") return [];
    const g = f as Record<string, unknown>;
    if (!text(g.title) || (g.how !== "started-from" && g.how !== "joined")) return [];
    return [{ title: g.title, how: g.how, ...(text(g.id) ? { id: g.id } : {}), ...(text(g.from) ? { from: g.from } : {}) }];
  });
  return m;
}

const KEY = "wfm-ontology-builder:project";
export function saveLocal(p: Project) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage full or blocked */ } }
export function loadLocal(): Project | null {
  let t: string | null = null;
  try { t = localStorage.getItem(KEY); return t ? parseProject(JSON.parse(t)) : null; }
  catch {
    // What was stored cannot be read as a project. It is set aside, not lost, before the app starts afresh and saves over it.
    try { if (t) localStorage.setItem(KEY + ":unreadable", t); } catch { /* storage full or blocked */ }
    return null;
  }
}
