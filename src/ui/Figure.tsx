// The drawn figures, shown on the screens they explain. Each one is an SVG made by scripts/figures, with areas that open
// the step or the wiki article they depict, and a row of links underneath that leads to every rung from anywhere.
import { useState, type MouseEvent } from "react";
import ecosystem from "../figures/01-ecosystem.svg?raw";
import ladder from "../figures/02-ladder.svg?raw";
import oneMeasure from "../figures/03-one-measure.svg?raw";
import fourAnswers from "../figures/04-same-week-four-answers.svg?raw";
import ownCalculation from "../figures/05-your-own-calculation.svg?raw";
import joining from "../figures/06-joining-models.svg?raw";
import files from "../figures/07-files-and-readers.svg?raw";
import guardrails from "../figures/08-guardrails.svg?raw";
import { DEST, WIKI } from "../figures/links";

export type StepTarget = "start" | "path" | "taxonomy" | "ontology" | "graph" | "guardrails" | "export";
const STEPS: readonly string[] = ["start", "path", "taxonomy", "ontology", "graph", "guardrails", "export"];

export const FIGURES = {
  ecosystem: { title: "How the pieces fit", svg: ecosystem },
  ladder: { title: "The ladder, from shared words to checked actions", svg: ladder },
  "one-measure": { title: "One measure, followed all the way", svg: oneMeasure },
  "four-answers": { title: "Same week, same name, four different numbers", svg: fourAnswers },
  "own-calculation": { title: "When no published calculation fits", svg: ownCalculation },
  joining: { title: "Joining someone else's model into yours", svg: joining },
  files: { title: "What comes out, and who it is for", svg: files },
  guardrails: { title: "How an AI agent's actions are checked", svg: guardrails },
} as const;
export type FigureId = keyof typeof FIGURES;

const CLOSED = "wfm-ontology-builder:figures-closed", OPENED = "wfm-ontology-builder:figures-opened";
const read = (k: string): string[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (k: string, v: string[]) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private browsing: the choice just is not remembered */ } };

const RUNGS = [["1", "taxonomy"], ["2", "ontology"], ["3", "graph"], ["4", "guardrails"], ["5", "export"]] as const;

/** Every rung, twice: the builder step that does it, and the wiki article that explains it. */
export function LadderLinks({ go, here }: { go: (id: StepTarget) => void; here?: StepTarget }) {
  return (
    <nav className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" aria-label="The rungs, in the builder and on the wiki">
      {RUNGS.map(([n, id]) => (
        <span key={id} className="whitespace-nowrap">
          {here === id
            ? <b className="text-navy">{n}. {DEST[id].label}</b>
            : <button className="font-medium text-brand underline-offset-2 hover:underline" onClick={() => go(id)}>{n}. {DEST[id].label}</button>}
          {" "}<a className="text-xs text-slate-500 underline" href={WIKI + DEST[id].wiki} target="_blank" rel="noopener" aria-label={`${DEST[id].label} on the wiki, in a new tab`}>wiki ↗</a>
        </span>
      ))}
      <a className="whitespace-nowrap text-xs text-slate-500 underline" href={WIKI + DEST.hub.wiki} target="_blank" rel="noopener">WFM Ontology on the wiki ↗</a>
    </nav>
  );
}

/** One figure in a panel that can be closed; the choice is remembered in this browser. */
export function Figure({ id, go, here, open: openFirst = true }: { id: FigureId; go: (id: StepTarget) => void; here?: StepTarget; open?: boolean }) {
  const f = FIGURES[id];
  const [open, setOpen] = useState(() => (openFirst ? !read(CLOSED).includes(id) : read(OPENED).includes(id)));
  const toggle = (next: boolean) => {
    setOpen(next);
    const [key, listed] = openFirst ? [CLOSED, !next] : [OPENED, next];
    const rest = read(key).filter(x => x !== id);
    write(key, listed ? [...rest, id] : rest);
  };
  // Areas that lead to a builder step carry data-go; everything else is an ordinary link that opens in a new tab.
  const click = (ev: MouseEvent) => {
    // A modified click asks the browser for a new tab or window; the link's own address does that.
    if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const a = (ev.target as Element).closest?.("a[data-go]");
    const to = a?.getAttribute("data-go");
    if (!to || !STEPS.includes(to)) return;
    ev.preventDefault();
    if (to !== here) { go(to as StepTarget); window.scrollTo({ top: 0 }); }
  };
  return (
    <details className="card text-sm" open={open} onToggle={ev => { const o = (ev.currentTarget as HTMLDetailsElement).open; if (o !== open) toggle(o); }}>
      <summary className="cursor-pointer font-semibold text-navy">Picture: {f.title}</summary>
      <div className="mt-3 space-y-2">
        <div className="figure-art" onClick={click} dangerouslySetInnerHTML={{ __html: f.svg }} />
        <p className="text-xs text-slate-500">Select an area marked with an arrow to go to it. Areas inside the builder open that step; the others open the WFM Labs wiki in a new tab.</p>
        <LadderLinks go={go} here={here} />
      </div>
    </details>
  );
}
