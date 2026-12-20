// Step 2's graph view: the model as nodes and edges. Click a node to see only what it touches.
import { useMemo, useState } from "react";
import { GROUP_LABEL, modelGraph, neighbourhood, type NodeGroup } from "../core/modelgraph";
import { Section, useApp } from "./shared";

const COLOUR: Record<NodeGroup, { fill: string; stroke: string }> = {
  kind: { fill: "#dbeafe", stroke: "#3498DB" }, measure: { fill: "#fde2e2", stroke: "#C0392B" }, calculation: { fill: "#dcfce7", stroke: "#27AE60" },
  time: { fill: "#fef3c7", stroke: "#F39C12" }, count: { fill: "#ede9fe", stroke: "#7C3AED" }, duration: { fill: "#ffe4e6", stroke: "#BE185D" }, channel: { fill: "#cffafe", stroke: "#0891B2" },
  parameter: { fill: "#f1f5f9", stroke: "#64748b" }, word: { fill: "#ffffff", stroke: "#2C3E50" }, other: { fill: "#f1f5f9", stroke: "#94a3b8" },
};
const ORDER: NodeGroup[] = ["kind", "measure", "calculation", "time", "count", "duration", "channel", "parameter", "word", "other"];

/** A force layout worked out once per graph: nodes push apart, edges pull together, groups start in their own sector. */
function layout(ids: string[], groups: NodeGroup[], pairs: [number, number][], W: number, H: number, wide: boolean[]) {
  const n = ids.length, present = ORDER.filter(g => groups.includes(g));
  const P = ids.map((_, i) => {
    const a = (2 * Math.PI * present.indexOf(groups[i])) / present.length + (i % 7) * 0.11, r = 0.3 + ((i * 37) % 17) / 60;
    return { x: W / 2 + W * r * 0.8 * Math.cos(a), y: H / 2 + H * r * 0.8 * Math.sin(a) };
  });
  const rep = Math.min(14000, (W * H) / Math.max(n, 1) * 0.9);
  for (let it = 0; it < 260; it++) {
    const F = P.map(() => ({ x: 0, y: 0 })), cool = 1 - it / 300;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      // Two named nodes are wide boxes: they need more room side by side than above one another.
      const both = wide[a] && wide[b], sx = both ? 0.45 : 1;
      const dx = P[a].x - P[b].x, dy = P[a].y - P[b].y, d2 = Math.max(dx * dx * sx * sx + dy * dy, 60), d = Math.sqrt(dx * dx + dy * dy) || 1, f = (both ? rep * 2.6 : rep) / d2;
      F[a].x += (f * dx) / d; F[a].y += (f * dy) / d; F[b].x -= (f * dx) / d; F[b].y -= (f * dy) / d;
    }
    for (const [a, b] of pairs) { const dx = P[b].x - P[a].x, dy = P[b].y - P[a].y; F[a].x += dx * 0.03; F[a].y += dy * 0.03; F[b].x -= dx * 0.03; F[b].y -= dy * 0.03; }
    for (let a = 0; a < n; a++) {
      F[a].x += (W / 2 - P[a].x) * 0.012; F[a].y += (H / 2 - P[a].y) * 0.012;
      const mx = wide[a] ? 120 : 30;
      P[a].x = Math.min(W - mx, Math.max(mx, P[a].x + Math.max(-18, Math.min(18, F[a].x)) * cool));
      P[a].y = Math.min(H - 20, Math.max(20, P[a].y + Math.max(-18, Math.min(18, F[a].y)) * cool));
    }
  }
  return new Map(ids.map((id, i) => [id, P[i]]));
}

export default function ModelGraphView() {
  const { c, p, e } = useApp();
  const full = useMemo(() => modelGraph(p, c, e), [p, c, e]);
  const [hidden, setHidden] = useState<NodeGroup[]>([]);
  const [focus, setFocus] = useState<string | null>(null);
  const [find, setFind] = useState("");

  const present = ORDER.filter(g => full.nodes.some(n => n.group === g));
  const g = useMemo(() => {
    const nodes = full.nodes.filter(n => !hidden.includes(n.group)), ids = new Set(nodes.map(n => n.id));
    return { nodes, edges: full.edges.filter(x => ids.has(x.from) && ids.has(x.to)) };
  }, [full, hidden]);
  const dense = g.nodes.length > 45;
  const named = (n: { group: NodeGroup }) => !dense || n.group === "measure" || n.group === "kind";
  const W = 980, H = Math.round(Math.max(460, Math.min(1500, 72 * Math.sqrt(g.nodes.length) + 240)));
  const pos = useMemo(() => {
    const idx = new Map(g.nodes.map((n, i) => [n.id, i]));
    return layout(g.nodes.map(n => n.id), g.nodes.map(n => n.group), g.edges.map(x => [idx.get(x.from)!, idx.get(x.to)!]), W, H, g.nodes.map(named));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.nodes.map(n => n.id).join("|"), g.edges.length, H]);

  const sel = focus && g.nodes.some(n => n.id === focus) ? focus : null;
  const near = sel ? neighbourhood(g, sel) : null;
  // A focused node is drawn on its own, in columns: what points at it beside it, what it points at next, and what those point at last.
  const cols = useMemo(() => {
    if (!sel || !near) return null;
    const out = g.edges.filter(x => x.from === sel).map(x => x.to), inn = g.edges.filter(x => x.to === sel).map(x => x.from);
    const a = [sel, ...new Set(inn.filter(i => !out.includes(i)))], b = [...new Set(out)], c = [...near].filter(i => !a.includes(i) && !b.includes(i));
    const rows = Math.max(a.length, b.length, c.length), h = Math.max(160, rows * 30 + 40), m = new Map<string, { x: number; y: number }>();
    const xs = b.length ? (c.length ? [140, 440, 800] : [250, 730, 0]) : [490, 0, 0];
    [a, b, c].forEach((col, k) => col.forEach((id, i) => m.set(id, { x: xs[k], y: h / 2 + (i - (col.length - 1) / 2) * 30 })));
    return { pos: m, h };
  }, [g, sel, near]);
  const at = (id: string) => (cols ? cols.pos.get(id) : pos.get(id));
  const short = (s: string) => (cols && s.length > 46 ? s.slice(0, 44) + "…" : s);
  const q = find.trim().toLowerCase();
  const hit = (n: { label: string; code?: string }) => !!q && (n.label + " " + (n.code ?? "")).toLowerCase().includes(q);
  const picked = sel ? g.nodes.find(n => n.id === sel)! : null;
  const touching = sel ? g.edges.filter(x => near!.has(x.from) && near!.has(x.to) && (x.from === sel || x.to === sel || near!.has(x.from) && x.label !== "part of")) : [];
  const missing = full.nodes.filter(n => n.missing);

  if (!full.nodes.length) return (
    <Section title="Your model as a graph"><p className="muted">Adopt terms in step 1, or load a starter pack from the Start page, to see them here.</p></Section>
  );
  return (
    <Section title="Your model as a graph"
      hint={`${full.nodes.length} nodes and ${full.edges.length} edges. Each measure points to the calculation you chose, and each calculation to the time components and counts it is made of. Click a node to see only what it touches; click it again, or press “Show everything”, to return.`}
      right={sel ? <button className="btn" onClick={() => setFocus(null)}>Show everything</button> : undefined}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {present.map(k => {
          const off = hidden.includes(k), n = full.nodes.filter(x => x.group === k).length;
          return (
            <button key={k} aria-pressed={!off} onClick={() => setHidden(off ? hidden.filter(x => x !== k) : [...hidden, k])}
              className={`rounded-full border px-2 py-0.5 ${off ? "opacity-40" : ""}`} style={{ background: COLOUR[k].fill, borderColor: COLOUR[k].stroke }}>
              {GROUP_LABEL[k]} · {n}
            </button>
          );
        })}
        <input className="input ml-auto w-44" placeholder="find a term" value={find} onChange={ev => setFind(ev.target.value)} aria-label="Find a term in the graph" />
      </div>
      {missing.length > 0 && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {missing.length} part{missing.length > 1 ? "s" : ""} of your calculations {missing.length > 1 ? "are" : "is"} not adopted yet, shown with a dashed outline: {missing.slice(0, 6).map(n => n.label).join(", ")}{missing.length > 6 ? ", and more" : ""}.
        </p>
      )}
      <svg viewBox={`0 0 ${W} ${cols ? cols.h : H}`} className="w-full rounded-md bg-slate-50" role="img" aria-label="Graph of your model: terms, calculations and links">
        <defs><marker id="mg-arr" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="#94a3b8" /></marker></defs>
        {g.edges.map((x, i) => {
          const a = at(x.from), b = at(x.to);
          if (!a || !b) return null;
          if (near && !(x.from === sel || x.to === sel || (x.label !== "part of" && near.has(x.from) && near.has(x.to)))) return null;
          // Two links between the same pair (counted above and below the line) get their labels apart.
          const twin = g.edges.slice(0, i).filter(y => y.from === x.from && y.to === x.to).length;
          return (
            <g key={i}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={near ? "#94a3b8" : "#cbd5e1"} strokeWidth={near ? 1.2 : 0.9} markerEnd={near ? undefined : "url(#mg-arr)"} />
              {(near || !dense) && <text x={a.x + (b.x - a.x) * (near ? 0.6 : 0.5)} y={a.y + (b.y - a.y) * (near ? 0.6 : 0.5) - 3 + twin * 10} fontSize={9} fill="#64748b" textAnchor="middle">{x.label}</text>}
            </g>
          );
        })}
        {g.nodes.map(n => {
          const q2 = at(n.id);
          if (!q2) return null;
          const on = true, found = hit(n), col = COLOUR[n.group];
          const label = found || !!near || named(n);
          const text = short(n.label), w = Math.max(44, text.length * 5.6 + 14);
          return (
            <g key={n.id} opacity={on ? 1 : 0.12} onClick={() => setFocus(sel === n.id ? null : n.id)} style={{ cursor: "pointer" }} tabIndex={0} role="button"
              aria-label={`${n.label}, ${GROUP_LABEL[n.group]}`} onKeyDown={ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); setFocus(sel === n.id ? null : n.id); } }}>
              <title>{n.label}{n.code ? ` (${n.code})` : ""}</title>
              {label
                ? <rect x={q2.x - w / 2} y={q2.y - 11} width={w} height={22} rx={n.group === "kind" ? 4 : 11} fill={col.fill} stroke={found ? "#000" : col.stroke}
                    strokeWidth={found || sel === n.id ? 2.2 : 1} strokeDasharray={n.missing ? "4 3" : undefined} />
                : <circle cx={q2.x} cy={q2.y} r={6} fill={col.fill} stroke={col.stroke} strokeDasharray={n.missing ? "3 2" : undefined} />}
              {label && <text x={q2.x} y={q2.y + 3.5} fontSize={10} textAnchor="middle" fill="#2C3E50">{text}</text>}
            </g>
          );
        })}
      </svg>
      {picked ? (
        <div className="rounded-md border border-slate-200 p-3 text-sm">
          <p><b className="text-navy">{picked.label}</b> <span className="mono text-slate-400">{picked.code}</span> <span className="muted">· {GROUP_LABEL[picked.group]}{picked.missing ? " · not adopted" : ""}</span></p>
          {picked.definition && <p className="mt-1 text-slate-700">{picked.definition}</p>}
          <ul className="mt-2 grid gap-x-6 gap-y-0.5 md:grid-cols-2">
            {touching.map((x, i) => {
              const name = (id: string) => g.nodes.find(n => n.id === id)!.label;
              if (x.from !== sel && x.to !== sel) return <li key={i} className="text-slate-500">{name(x.from)} {x.label} → <button className="underline" onClick={() => setFocus(x.to)}>{name(x.to)}</button></li>;
              const other = x.from === sel ? x.to : x.from;
              return <li key={i} className="text-slate-700">{x.from === sel ? <>{x.label} → </> : <>← {x.label} </>}
                <button className="underline" onClick={() => setFocus(other)}>{name(other)}</button></li>;
            })}
          </ul>
          {!touching.length && <p className="muted mt-1">Nothing in your model links to this yet.</p>}
        </div>
      ) : <p className="muted">{dense ? "With this many terms only measures and kinds of thing are named. Hover a dot for its name, use the filter buttons to thin the graph, or click a node." : "Click any node for its definition and its links."}</p>}
    </Section>
  );
}
