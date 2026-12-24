import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Catalog, Kind, Term } from "../model/catalog";
import type { Project } from "../core/project";
import { effective, type Effective } from "../core/schema";

export interface Ctx {
  c: Catalog; p: Project; e: Effective; set: (f: (p: Project) => Project) => void;
  /** Puts another project in this one's place, after asking with `what`. The one replaced is held, so it can be put back. False if the person said no. */
  replace: (next: Project, what: string) => boolean;
}
export const AppCtx = createContext<Ctx | null>(null);
export function useApp(): Ctx { const v = useContext(AppCtx); if (!v) throw new Error("no app context"); return v; }
export function useEffective(p: Project, c: Catalog) { return useMemo(() => effective(p, c), [p, c]); }

export const KIND_LABEL: Record<Kind, string> = {
  TimeComponent: "Time component", Count: "Count", DurationTotal: "Duration total", Measure: "Measure", MeasureVariant: "Calculation",
  EntityType: "Kind of thing", Relationship: "Relationship", Channel: "Channel", Parameter: "Parameter",
  PlanningClass: "Planning class", Standard: "Standard vocabulary",
};

/** A name the ontology writes as one word, in plain words: "RatioOfSums" → "ratio of sums". Ordinary labels are left alone. */
export const plain = (s: string) => /^[A-Z][a-z]+([A-Z][a-z]+)+$/.test(s) ? s.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase() : s;

export function toggle(list: string[], v: string, on: boolean) {
  return on ? (list.includes(v) ? list : [...list, v]) : list.filter(x => x !== v);
}

export function Section({ title, hint, children, right }: { title: string; hint?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="card space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div><h2 className="h2">{title}</h2>{hint && <p className="muted mt-0.5">{hint}</p>}</div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function TermBadge({ t }: { t: Term }) {
  return <span className="mono text-slate-400" title={t.iri}>{t.id}</span>;
}

/** A select of terms grouped by kind, with a filter box for long lists. */
export function TermPicker({ terms, value, onChange, placeholder = "Choose a term…" }: { terms: Term[]; value: string; onChange: (iri: string) => void; placeholder?: string }) {
  const [q, setQ] = useState("");
  const shown = q ? terms.filter(t => (t.label + " " + t.altLabels.join(" ") + " " + t.id).toLowerCase().includes(q.toLowerCase())) : terms;
  const groups = new Map<Kind, Term[]>();
  for (const t of shown) groups.set(t.kind, [...(groups.get(t.kind) ?? []), t]);
  return (
    <div className="flex gap-1">
      <input className="input w-28" placeholder="filter" value={q} onChange={e => setQ(e.target.value)} aria-label="Filter terms" />
      <select className="input" value={value} onChange={e => onChange(e.target.value)} aria-label="Term">
        <option value="">{placeholder}</option>
        {[...groups].map(([k, ts]) => (
          <optgroup key={k} label={KIND_LABEL[k]}>
            {ts.map(t => <option key={t.iri} value={t.iri}>{t.label} ({t.id})</option>)}
          </optgroup>
        ))}
      </select>
    </div>
  );
}

export function download(name: string, text: string | Blob, type = "text/plain") {
  const blob = typeof text === "string" ? new Blob([text], { type }) : text;
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** What the last join did: kept in this browser until it is dismissed or the project is replaced, so the list of differences is not lost on the way to another step. */
export interface Joined { name: string; added: string[]; differences: string[]; notes: string[] }
const JOINED = "wfm-ontology-builder:joined";
let held: Joined | null = null, blocked = false;
/** Read from the browser's storage each time, so a change made in another tab is seen. What is held serves only where storage is blocked. */
export function readJoined(): Joined | null {
  if (!blocked) { try { held = JSON.parse(localStorage.getItem(JOINED) ?? "null"); } catch { blocked = true; } }
  return held;
}
export function writeJoined(j: Joined | null) {
  held = j;
  try { if (j) localStorage.setItem(JOINED, JSON.stringify(j)); else localStorage.removeItem(JOINED); } catch { blocked = true; }
  // Tells any open view that the account changed. The event is made by the window it is sent to.
  try { window.dispatchEvent(new window.Event(JOINED)); } catch { /* no window to tell */ }
}
/** The last join's account, kept in step with whoever writes it: a join here, a join from the gallery, or a project being replaced. */
export function useJoined(): [Joined | null, (j: Joined | null) => void] {
  const [j, setJ] = useState<Joined | null>(readJoined);
  useEffect(() => {
    const f = () => setJ(readJoined());
    // Another tab of this browser changed or dismissed the account: what is stored replaces what is held here.
    const other = (ev: StorageEvent) => { if (ev.key === JOINED || ev.key === null) f(); };
    window.addEventListener(JOINED, f); window.addEventListener("storage", other);
    return () => { window.removeEventListener(JOINED, f); window.removeEventListener("storage", other); };
  }, []);
  return [j, x => { setJ(x); writeJoined(x); }];
}
