// Keyword matching from a description of an operation to ontology terms.
// Words, not meaning: a label matches when its words appear in the text. No AI, nothing sent anywhere.
import type { Term } from "../model/catalog";

export interface Match { term: Term; score: number; phrase: string; via: string; reason: string }

const STOP = new Set(("a an the of to in on at for and or by with from per is are be as it its our we their this that " +
  "time rate total number average work").split(" "));

export const words = (s: string) => s.toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9]+/).filter(Boolean);
const stem = (w: string) => w.length > 4 ? w.replace(/(ies)$/, "y").replace(/(ing|ed|es|s)$/, "") : w;

/** Every label a term can be matched by. */
const labelsOf = (t: Term) => [t.label, ...t.altLabels].filter(l => l && !/^.{0,2}$/.test(l));

export function match(text: string, terms: Term[], opts: { limit?: number; exclude?: Set<string> } = {}): Match[] {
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
        if (!best || score > best.score) best = { term, score, phrase: head, via, reason: `"${head}" appears in your description (${via})` };
        continue;
      }
      const sig = lw.filter(w => !STOP.has(w) && w.length > 2);
      if (sig.length < 2) continue;
      const hit = sig.filter(w => tokset.has(w));
      if (hit.length >= Math.ceil(sig.length * 0.67)) {
        const score = hit.length * 3;
        if (!best || score > best.score) best = { term, score, phrase: head, via, reason: `words of "${head}" appear: ${hit.join(", ")}` };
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
