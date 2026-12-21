// Model checks: problems in the ontology you are building, found before any data is loaded.
import type { Catalog } from "../model/catalog";
import { hybridFindings, withHybrids } from "./hybrid";
import { PROPORTION } from "../model/catalog";
import type { Project } from "./project";
import { exactLabels } from "./project";
import { effective, type Effective } from "./schema";

export interface Finding { severity: "Error" | "Warning"; where: string; message: string }

/** True when every leaf the variant uses can be measured from the components you track. A leaf is
 *  covered by itself, or by a tracked ancestor whose leaves the variant uses whole. */
export function uncovered(c: Catalog, tracked: Set<string>, side: string[]): string[] {
  const m = c.model, set = new Set(side);
  return side.filter(l => !m.isComponent.has(l) ? false :
    ![l, ...m.ancestors(l).path].some(n => tracked.has(n) && m.leaves(n).every(x => set.has(x))));
}

export function checkModel(p: Project, c: Catalog, e: Effective = effective(p, c)): Finding[] {
  c = withHybrids(c, p);
  const out: Finding[] = [];
  const adopted = new Set(p.adopted);

  // Your words: each must mean one thing, and must not be the name of a different defined term.
  const byText = new Map<string, Set<string>>();
  for (const l of exactLabels(p)) { const k = l.text.trim().toLowerCase(); byText.set(k, new Set([...(byText.get(k) ?? []), l.term])); }
  for (const [text, ts] of byText) if (ts.size > 1)
    out.push({ severity: "Error", where: `"${text}"`, message: `means ${[...ts].map(c.label).join(" and ")}. A word with two meanings is how definitions drift.` });
  for (const l of exactLabels(p)) {
    const clash = c.terms.find(t => t.iri !== l.term && [t.label, ...t.altLabels].some(x => x.toLowerCase() === l.text.trim().toLowerCase()));
    if (clash) out.push({ severity: "Warning", where: `"${l.text}"`, message: `you use it for ${c.label(l.term)}, but in the WFM Ontology it names ${clash.label} (${clash.id}). Expect confusion with outside benchmarks.` });
  }

  // Measures: each adopted measure needs the way you compute it, and the time components that way uses.
  const tracked = new Set(e.adoptedOfKind("TimeComponent"));
  for (const m of c.measures) {
    if (!adopted.has(m.iri)) continue;
    const v = p.variants[m.iri];
    if (!v) { out.push({ severity: "Error", where: m.label, message: "no calculation chosen. Two teams can report the same name from different formulas." }); continue; }
    const vv = c.variants.get(v);
    if (!vv) { out.push({ severity: "Error", where: m.label, message: "the calculation chosen is no longer in the model. Choose another." }); continue; }
    if (tracked.size) {
      const miss = [...uncovered(c, tracked, vv.numerator), ...uncovered(c, tracked, vv.denominator)];
      if (miss.length) out.push({ severity: "Warning", where: m.label, message: `${vv.label} needs ${[...new Set(miss)].map(c.label).join(", ")}, which you do not track.` });
    }
    const tg = p.targets[v];
    if (tg && vv.unit === PROPORTION && ((tg.min ?? 0) < 0 || (tg.max ?? 1) > 1))
      out.push({ severity: "Error", where: m.label, message: "the target band must lie between 0 and 1: this measure is a proportion." });
    if (tg && tg.min !== undefined && tg.max !== undefined && tg.min > tg.max)
      out.push({ severity: "Error", where: m.label, message: "the target band's minimum is above its maximum." });
  }

  // Calculations of your own: each must add up, and should differ from every standard one.
  for (const h of p.hybrids) for (const f of hybridFindings(c, h)) out.push({ ...f, where: h.label });

  // Relationships: both ends should be kinds of thing you keep records of.
  const classes = new Set(e.classes.map(k => k.iri));
  for (const r of c.relationships) {
    if (!adopted.has(r.iri)) continue;
    const ends = [...r.domain, ...r.range].filter(x => c.byIri.get(x)?.kind === "EntityType" && !classes.has(x));
    if (ends.length) out.push({ severity: "Warning", where: r.label, message: `links ${[...new Set(ends)].map(c.label).join(" and ")}, which you have not adopted.` });
  }

  // Your own classes and properties must hang together.
  const ids = new Set<string>();
  for (const k of p.classes) {
    if (ids.has(k.id)) out.push({ severity: "Error", where: k.label, message: `the identifier ${k.id} is used twice.` });
    ids.add(k.id);
  }
  const known = new Set([...classes, ...e.results.map(r => r.iri)]);
  for (const pr of p.properties) {
    if (ids.has(pr.id)) out.push({ severity: "Error", where: pr.label, message: `the identifier ${pr.id} is used twice.` });
    ids.add(pr.id);
    if (!known.has(pr.domain)) out.push({ severity: "Error", where: pr.label, message: "belongs to a class that is not in your model." });
    if ((pr.range.startsWith("http")) && !known.has(pr.range) && !c.byIri.has(pr.range))
      out.push({ severity: "Error", where: pr.label, message: "points to a class that is not in your model." });
  }
  for (const d of p.datasets) {
    if (d.kind === "entities" && !d.cls) out.push({ severity: "Error", where: d.name, message: "no class chosen for this table." });
    if (d.kind === "results" && !e.results.some(r => r.variant === d.variant)) {
      // Say which calculation the figures were computed with and which one is in use now, so the reader can act on it.
      const was = c.variants.get(d.variant ?? ""), measure = was && c.byIri.get(was.measure), now = was && c.variants.get(p.variants[was.measure] ?? "");
      const chosen = !!was && p.adopted.includes(was.measure);
      out.push({ severity: "Error", where: d.name, message: !d.variant ? "no measure chosen for this table of results. Choose one in step 3."
        : !was ? "these results were computed with a calculation that is no longer in your model. In step 3, choose the table's measure again, or remove the table."
        : chosen && now ? `these results were computed as “${was.label}”, but you now compute ${measure?.label ?? "the measure"} as “${now.label}”. In step 3, set the table's measure to “${now.label}” if the figures were computed that way, or remove the table.`
        : chosen && p.variants[was.measure] ? `these results are for ${measure?.label ?? "a measure"}, and the calculation chosen for it is no longer in your model. Choose another in step 2.`
        : chosen ? `these results are for ${measure?.label ?? "a measure"}, which has no calculation chosen. Choose one in step 2.`
        : `these results are for ${measure?.label ?? "a measure"}, which is not in your model. Adopt it in step 2, or remove the table in step 3.` });
    }
  }
  return out;
}
