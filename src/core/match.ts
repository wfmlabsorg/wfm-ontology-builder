// Keyword matching from a description of an operation to ontology terms.
// Words, not meaning: a label matches when its words appear in the text. No AI, nothing sent anywhere.
import type { Term } from "../model/catalog";

export interface Match { term: Term; score: number; phrase: string; via: string; reason: string }

const STOP = new Set(("a an the of to in on at for and or by with from per is are be as it its our we their this that " +
  "time rate total number average work").split(" "));

export const words = (s: string) => s.toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9]+/).filter(Boolean);
// A light stemmer, the same for singular and plural: site = sites, case = cases, queue = queues,
// handle = handles = handled = handling, process = processes. Each step keeps at least three letters.
const STEPS: [RegExp, string][] = [[/ies$/, "y"], [/(ing|ed)$/, ""], [/(ss|x|z|ch|sh)es$/, "$1"], [/([^s])s$/, "$1"], [/([^e])e$/, "$1"]];
export const stem = (w: string) => STEPS.reduce((s, [re, to]) => { const t = s.replace(re, to); return t.length >= 3 ? t : s; }, w);

/** Every label a term can be matched by. */
const labelsOf = (t: Term) => [t.label, ...t.altLabels].filter(l => l && !/^.{0,2}$/.test(l));

export function match(text: string, terms: Term[], opts: { limit?: number; exclude?: Set<string>; where?: string } = {}): Match[] {
  const where = opts.where ?? "your description";
  const toks = words(text).map(stem);
  const joined = " " + toks.join(" ") + " ";
  const tokset = new Set(toks.filter(w => !STOP.has(w)));
  const out: Match[] = [];
  for (const term of terms) {
    if (opts.exclude?.has(term.iri)) continue;
    let best: Match | undefined;
    for (const l of labelsOf(term)) {
      // Labels like "Occupancy: in-work time over productive time" are matched on the part before the colon.
      const head = l.split(":")[0];
      const lw = words(head).map(stem);
      if (!lw.length) continue;
      const via = l === term.label ? "label" : "alternative label";
      if (joined.includes(" " + lw.join(" ") + " ")) {
        const content = lw.filter(w => !STOP.has(w)).length;
        if (!content) continue;
        const score = 10 + content * 5;
        if (!best || score > best.score) best = { term, score, phrase: head, via, reason: `"${head}" appears in ${where} (${via})` };
        continue;
      }
      const sig = lw.filter(w => !STOP.has(w) && w.length > 2);
      if (sig.length < 2) continue;
      const hit = sig.filter(w => tokset.has(w));
      if (hit.length >= Math.ceil(sig.length * 0.67)) {
        const score = hit.length * 3;
        if (!best || score > best.score) best = { term, score, phrase: head, via, reason: `words of "${head}" appear in ${where}: ${hit.join(", ")}` };
      }
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => b.score - a.score || a.term.label.localeCompare(b.term.label)).slice(0, opts.limit ?? 60);
}

/** Resolves a cell value to a term: by WFM identifier, by one of your labels, or by a term's own label. */
export function resolveTerm(value: string, terms: Term[], labels: { text: string; term: string }[]): string | undefined {
  const v = value.trim();
  if (!v) return undefined;
  const id = v.match(/^(?:wfm:)?(WFM-\d{4})$/i);
  if (id) return terms.find(t => t.id.toUpperCase() === id[1].toUpperCase())?.iri;
  const lv = v.toLowerCase();
  const local = labels.find(l => l.text.trim().toLowerCase() === lv);
  if (local) return local.term;
  return terms.find(t => labelsOf(t).some(l => l.toLowerCase() === lv))?.iri;
}

/** Top down and bottom up at once: your description, plus documents in your customers' and agents' own words.
 *  A term found in several places keeps its best match and says where else it was found. */
export function matchAll(description: string, sources: { name: string; text: string }[], terms: Term[], limit = 80): (Match & { found: string[] })[] {
  const by = new Map<string, Match & { found: string[] }>();
  const runs = [{ where: "your description", text: description }, ...sources.map(d => ({ where: d.name, text: d.text }))];
  for (const r of runs) for (const m of match(r.text, terms, { where: r.where, limit: 500 })) {
    const had = by.get(m.term.iri);
    if (!had) by.set(m.term.iri, { ...m, found: [r.where] });
    else { if (!had.found.includes(r.where)) had.found.push(r.where); if (m.score > had.score) by.set(m.term.iri, { ...m, found: had.found }); }
  }
  return [...by.values()].sort((a, b) => b.found.length - a.found.length || b.score - a.score || a.term.label.localeCompare(b.term.label)).slice(0, limit);
}

/** Browse by idea, as Onto-Explorer does: who, where, what work, when, how it is measured, rules and records. */
export const IDEAS = ["Who", "Where in the organisation", "What work arrives", "When", "How it is measured", "Rules and records"] as const;
export type Idea = typeof IDEAS[number];
export function ideaOf(t: Term): Idea {
  if (t.kind === "TimeComponent") return "When";
  if (t.kind === "Measure" || t.kind === "MeasureVariant" || t.kind === "Count" || t.kind === "DurationTotal" || t.kind === "Parameter" || t.kind === "PlanningClass") return "How it is measured";
  if (t.kind === "Channel") return "What work arrives";
  if (t.kind === "Relationship") return "Rules and records";
  const l = (t.label + " " + t.id).toLowerCase();
  if (/agent state|interval|period|shift|schedul|calendar/.test(l)) return "When";
  if (/unit of measure|forecast|staffing requirement/.test(l)) return "How it is measured";
  if (/agent|person|team|customer|group|producer|supervisor|employee|staff|partner|vendor/.test(l) && !/policy/.test(l)) return "Who";
  if (/site|organi[sz]ation|unit|line of business|location|region/.test(l)) return "Where in the organisation";
  if (/contact|queue|skill|language|product|channel|demand|case|interaction/.test(l)) return "What work arrives";
  return "Rules and records";
}
