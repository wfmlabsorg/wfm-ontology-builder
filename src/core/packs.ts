// Starter packs: a way to begin from the WFM Ontology's own language instead of a blank page.
// A pack is worked out from the catalogue, so it stays right when the ontology is synced: only the
// list of headline measures below is curated by hand.
import type { Catalog } from "../model/catalog";
import { WFM } from "../model/model";
import { emptyProject, type Project } from "./project";

export interface Pack {
  id: "core" | "full";
  title: string;
  what: string;
  adopted: string[]; // term IRIs
  variants: Record<string, string>; // measure IRI → its recommended calculation
  /** Measures in the pack for which the ontology recommends no calculation: the choice is left open. */
  open: string[];
}

/** The ten measures most operations report first. Each has a recommended calculation. */
export const HEADLINE = ["WFM-0064", "WFM-0050", "WFM-0035", "WFM-0045", "WFM-0077", "WFM-0079", "WFM-0068", "WFM-0140", "WFM-0082", "WFM-0145"];

/** The kinds of thing nearly every contact centre has: agent, human agent, team, site, skill, queue, contact, agent state. */
export const CORE_KINDS = ["WFM-0104", "WFM-0176", "WFM-0105", "WFM-0106", "WFM-0107", "WFM-0108", "WFM-0109", "WFM-0112"];

const ofKinds = (c: Catalog, ...kinds: string[]) => c.terms.filter(t => kinds.includes(t.kind)).map(t => t.iri);

function build(c: Catalog, id: Pack["id"], title: string, what: string, measures: string[], extra: string[]): Pack {
  const adopted = new Set<string>(extra), variants: Record<string, string> = {}, open: string[] = [];
  for (const iri of measures) {
    const m = c.measures.find(x => x.iri === iri);
    if (!m) continue;
    adopted.add(iri);
    const rec = m.variants.find(v => v.recommended);
    if (!rec) { open.push(iri); continue; }
    variants[iri] = rec.iri;
    // What the calculation is made of comes with it: a measure is no use without its parts.
    for (const leaf of [...rec.numerator, ...rec.denominator]) if (c.byIri.has(leaf)) adopted.add(leaf);
  }
  return { id, title, what, adopted: [...adopted].sort(), variants, open };
}

/** The frame nearly every model stands on: the everyday kinds of thing, the relationships among them, and the channels. */
export function coreFrame(c: Catalog): string[] {
  const kinds = new Set(CORE_KINDS.map(i => WFM + i).filter(i => c.byIri.has(i)));
  // A relationship belongs when it starts at a core kind and ends at one, or at a vocabulary term such as a channel or a time component.
  const isKind = (i: string) => c.byIri.get(i)?.kind === "EntityType";
  const links = c.relationships.filter(r => r.domain.some(d => kinds.has(d)) && r.range.some(x => kinds.has(x) || !isKind(x))).map(r => r.iri);
  return [...kinds, ...links, ...ofKinds(c, "Channel")];
}

/** The measures named, each with its recommended calculation and what that is made of, on the core frame. */
export function measuresOnFrame(c: Catalog, ids: string[]): { adopted: string[]; variants: Record<string, string> } {
  const k = build(c, "core", "", "", ids.map(i => WFM + i), coreFrame(c));
  return { adopted: k.adopted, variants: k.variants };
}

/** The core pack: the everyday kinds of thing, the relationships among them, the channels, and ten headline measures with their parts. */
export function corePack(c: Catalog): Pack {
  return build(c, "core", "Core contact-centre language",
    "The everyday kinds of thing and how they link, the channels, and ten headline measures, each with the recommended calculation and the time components and counts it is made of.",
    HEADLINE.map(i => WFM + i), coreFrame(c));
}

/** The full pack: every term the WFM Ontology publishes, with the recommended calculation wherever one is stated. */
export function fullPack(c: Catalog): Pack {
  return build(c, "full", "The full WFM Ontology",
    "Every term the WFM Ontology publishes: all time components, counts, duration totals, parameters, kinds of thing, relationships and channels, and every measure with its recommended calculation where the ontology states one.",
    c.measures.map(m => m.iri), ofKinds(c, "TimeComponent", "Count", "DurationTotal", "Parameter", "PlanningClass", "EntityType", "Relationship", "Channel"));
}

export const packs = (c: Catalog): Pack[] => [corePack(c), fullPack(c)];

/** How many terms a pack brings: the terms adopted plus the calculations chosen. */
export const packSize = (k: Pack) => k.adopted.length + Object.keys(k.variants).length;

/** Adds a pack to a project. Nothing is removed, and a calculation you already chose is kept. */
export function applyPack(p: Project, k: Pack): Project {
  return { ...p, adopted: [...new Set([...p.adopted, ...k.adopted])], variants: { ...k.variants, ...p.variants } };
}

/** A new project that starts from a pack. */
export function packProject(k: Pack): Project {
  return applyPack({ ...emptyProject(), name: k.id === "core" ? "My operation (core language)" : "My operation (full WFM Ontology)" }, k);
}
