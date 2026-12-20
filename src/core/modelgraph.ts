// The model as a graph: what you adopted, how each measure is computed, what each calculation is
// made of, and how your kinds of thing link. This is the ontology seen as nodes and edges, before any
// record is loaded; step 3 shows the records.
import type { Catalog } from "../model/catalog";
import { withHybrids } from "./hybrid";
import { MATCHES, strength } from "./project";
import type { Project } from "./project";
import { effective, type Effective } from "./schema";

export type NodeGroup = "kind" | "measure" | "calculation" | "time" | "count" | "duration" | "channel" | "parameter" | "word" | "other";
export interface GNode { id: string; label: string; group: NodeGroup; code?: string; definition?: string; /** needed by a calculation but not adopted */ missing?: boolean }
export interface GEdge { from: string; to: string; label: string }
export interface ModelGraph { nodes: GNode[]; edges: GEdge[] }

export const GROUP_LABEL: Record<NodeGroup, string> = {
  kind: "Kinds of thing", measure: "Measures", calculation: "Calculations", time: "Time components", count: "Counts", duration: "Duration totals",
  channel: "Channels", parameter: "Parameters", word: "Your words", other: "Other terms",
};

const GROUP_OF: Record<string, NodeGroup> = {
  EntityType: "kind", Standard: "kind", Measure: "measure", MeasureVariant: "calculation", TimeComponent: "time",
  Count: "count", DurationTotal: "duration", Channel: "channel", Parameter: "parameter", PlanningClass: "other",
};

export function modelGraph(p: Project, c: Catalog, e: Effective = effective(p, c)): ModelGraph {
  c = withHybrids(c, p);
  const nodes = new Map<string, GNode>(), edges: GEdge[] = [], seen = new Set<string>();
  const adopted = new Set(p.adopted);
  const node = (iri: string, missing = false) => {
    if (nodes.has(iri)) return;
    const t = c.byIri.get(iri);
    nodes.set(iri, { id: iri, label: t?.label ?? c.label(iri), group: t ? GROUP_OF[t.kind] ?? "other" : "other", code: t?.id, definition: t?.definition, ...(missing ? { missing: true } : {}) });
  };
  const edge = (from: string, to: string, label: string) => { const k = `${from}|${to}|${label}`; if (from === to || seen.has(k)) return; seen.add(k); edges.push({ from, to, label }); };

  // Relationships are edges, not nodes: a relationship joins two kinds of thing.
  for (const iri of p.adopted) if (c.byIri.get(iri)?.kind !== "Relationship") node(iri);
  for (const k of e.classes) if (!nodes.has(k.iri)) nodes.set(k.iri, { id: k.iri, label: k.label, group: "kind", definition: k.definition });

  for (const m of c.measures) {
    const v = p.variants[m.iri];
    if (!adopted.has(m.iri) || !v) continue;
    const variant = c.variants.get(v);
    if (!variant) continue;
    node(v); edge(m.iri, v, "computed as");
    for (const leaf of variant.numerator) { node(leaf, !adopted.has(leaf)); edge(v, leaf, "counts"); }
    for (const leaf of variant.denominator) { node(leaf, !adopted.has(leaf)); edge(v, leaf, "divided by"); }
    if (variant.channel) { node(variant.channel, !adopted.has(variant.channel)); edge(v, variant.channel, "only for"); }
  }
  // A time component is part of the one above it.
  for (const [parent, kids] of c.children) for (const kid of kids) if (nodes.has(parent) && nodes.has(kid)) edge(kid, parent, "part of");
  // Links between kinds of thing, and from a kind of thing into the vocabulary.
  for (const pr of e.props) for (const d of pr.domain) for (const r of pr.range) if (nodes.has(d) && nodes.has(r)) edge(d, r, pr.label);
  for (const k of e.classes) if (k.parent && nodes.has(k.parent)) edge(k.iri, k.parent, "is a kind of");
  // Your own words, each tied to the term it means.
  for (const l of p.labels) if (nodes.has(l.term)) { const id = "word:" + l.text; nodes.set(id, { id, label: l.text, group: "word" }); edge(id, l.term, strength(l) === "exact" ? "means" : MATCHES.find(x => x.id === strength(l))!.says); }
  return { nodes: [...nodes.values()], edges };
}

/** A node and everything one step from it. From a measure the view runs on through its calculation
 *  to the parts, because a measure alone shows nothing of what it is made of. */
export function neighbourhood(g: ModelGraph, id: string): Set<string> {
  const out = new Set([id]);
  for (const e of g.edges) { if (e.from === id) out.add(e.to); if (e.to === id) out.add(e.from); }
  for (const c of g.edges.filter(e => e.from === id && e.label === "computed as")) for (const e of g.edges) if (e.from === c.to) out.add(e.to);
  return out;
}
