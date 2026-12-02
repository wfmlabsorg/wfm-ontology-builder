import { useMemo, useState } from "react";
import { parseCsv } from "../core/csv";
import { dataQuads } from "../core/rdf";
import { RESULT_ON, RESULT_PERIOD, RESULT_VALUE, type Dataset } from "../core/project";
import { Section, useApp } from "./shared";

export default function Graph() {
  const { c, p, e, set } = useApp();
  const built = useMemo(() => dataQuads(p, c, e), [p, c, e]);
  const [paste, setPaste] = useState("");
  const [name, setName] = useState("");

  const addTable = (fileName: string, text: string) => {
    const t = parseCsv(text);
    if (!t.header.length) return alert("That table has no header row.");
    const guess = e.classes.find(k => fileName.toLowerCase().includes(k.label.toLowerCase().split(" ")[0]));
    set(q => ({ ...q, datasets: [...q.datasets, {
      name: fileName, csv: text, kind: "entities", cls: guess?.iri, idColumn: t.header[0],
      columns: Object.fromEntries(t.header.map(h => [h, /^name$|^label$/i.test(h) ? "label" : ""])),
    }] }));
  };
  const onFiles = async (files: FileList | null) => { for (const f of [...(files ?? [])]) addTable(f.name, await f.text()); };

  return (
    <>
      <Section title="Your records"
        hint="Upload tables (CSV) of the things you keep records of: sites, teams, agents, queues, agent states, results. Map each column to a property; links may name a row of any other table, a WFM id, or one of your words.">
        <div className="grid gap-2 md:grid-cols-2">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed border-slate-300 p-6 text-sm text-slate-500 hover:border-brand">
            <span className="font-medium text-navy">Choose CSV files</span>
            <span>read in your browser, never uploaded</span>
            <input type="file" accept=".csv,text/csv" multiple className="hidden" onChange={ev => onFiles(ev.target.files)} />
          </label>
          <div className="space-y-1">
            <input className="input" placeholder="Table name, e.g. queues.csv" value={name} onChange={ev => setName(ev.target.value)} aria-label="Table name" />
            <textarea className="input mono h-20" placeholder={"or paste CSV here\nqueue,name,channel"} value={paste} onChange={ev => setPaste(ev.target.value)} aria-label="Paste CSV" />
            <button className="btn" disabled={!paste.trim()} onClick={() => { addTable(name.trim() || `table-${p.datasets.length + 1}.csv`, paste); setPaste(""); setName(""); }}>Add pasted table</button>
          </div>
        </div>
      </Section>

      {p.datasets.map((d, i) => <DatasetCard key={i} d={d} i={i} />)}

      <Section title="Your graph" hint="The kinds of thing in your model, how they link, and how many records of each you loaded.">
        <SchemaGraph counts={built.counts} />
        {built.notes.length > 0 && (
          <div className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">
            <b>Notes while building</b>
            <ul className="list-disc pl-5">{built.notes.slice(0, 30).map((n, j) => <li key={j}>{n}</li>)}</ul>
            {built.notes.length > 30 && <p>…and {built.notes.length - 30} more.</p>}
          </div>
        )}
        <p className="muted">{built.quads.length} statements from {p.datasets.length} tables.</p>
      </Section>
    </>
  );
}

function DatasetCard({ d, i }: { d: Dataset; i: number }) {
  const { c, e, set } = useApp();
  const t = useMemo(() => parseCsv(d.csv), [d.csv]);
  const upd = (patch: Partial<Dataset>) => set(q => ({ ...q, datasets: q.datasets.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const props = d.kind === "entities" && d.cls ? e.propsOf(d.cls) : [];
  const variants = e.results.map(r => ({ iri: r.variant!, label: `${r.label.replace(/ result$/, "")}: ${c.label(r.variant!)}` }));
  return (
    <Section title={d.name} hint={`${t.rows.length} rows · ${t.header.length} columns`}
      right={<button className="text-xs text-danger" onClick={() => set(q => ({ ...q, datasets: q.datasets.filter((_, j) => j !== i) }))}>remove table</button>}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        Each row is
        <select className="input w-auto" value={d.kind} onChange={ev => upd({ kind: ev.target.value as Dataset["kind"] })} aria-label="Row kind">
          <option value="entities">a thing</option><option value="results">a measure result</option>
        </select>
        {d.kind === "entities" ? (
          <>of kind
            <select className="input w-auto" value={d.cls ?? ""} onChange={ev => upd({ cls: ev.target.value || undefined })} aria-label="Class">
              <option value="">choose…</option>
              {e.classes.map(k => <option key={k.iri} value={k.iri}>{k.label}</option>)}
            </select>
            identified by
            <select className="input w-auto" value={d.idColumn} onChange={ev => upd({ idColumn: ev.target.value })} aria-label="Identifier column">
              {t.header.map(h => <option key={h}>{h}</option>)}
            </select>
          </>
        ) : (
          <>of
            <select className="input w-auto" value={d.variant ?? ""} onChange={ev => upd({ variant: ev.target.value || undefined })} aria-label="Measure">
              <option value="">choose an adopted measure…</option>
              {variants.map(v => <option key={v.iri} value={v.iri}>{v.label}</option>)}
            </select>
          </>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr>{t.header.map(h => (
              <th key={h} className="px-2 py-1 text-left align-bottom">
                <div className="mono text-slate-500">{h}</div>
                {d.kind === "entities" && h === d.idColumn ? <span className="chip">identifier</span> : (
                  <select className="input mt-1 w-40 text-xs" value={d.columns[h] ?? ""} onChange={ev => upd({ columns: { ...d.columns, [h]: ev.target.value } })} aria-label={`Map column ${h}`}>
                    <option value="">ignore</option>
                    {d.kind === "entities" ? (
                      <>
                        <option value="label">name (rdfs:label)</option>
                        {props.map(pr => <option key={pr.iri} value={pr.iri}>{pr.label}{pr.datatype ? "" : " →"}</option>)}
                      </>
                    ) : (
                      <>
                        <option value={RESULT_VALUE}>value</option>
                        <option value={RESULT_ON}>is a result for (a record)</option>
                        <option value={RESULT_PERIOD}>period</option>
                      </>
                    )}
                  </select>
                )}
              </th>
            ))}</tr>
          </thead>
          <tbody>
            {t.rows.slice(0, 5).map((r, j) => <tr key={j} className="border-t border-slate-100">{t.header.map(h => <td key={h} className="px-2 py-1">{r[h]}</td>)}</tr>)}
          </tbody>
        </table>
        {t.rows.length > 5 && <p className="muted">…{t.rows.length - 5} more rows</p>}
      </div>
      {d.kind === "entities" && !d.cls && <p className="text-sm text-danger">Choose what kind of thing each row is. Adopt kinds of thing in step 2.</p>}
    </Section>
  );
}

/** A small force-directed layout, computed once per model. Nodes are classes; edges are links between them. */
function SchemaGraph({ counts }: { counts: Record<string, number> }) {
  const { c, e } = useApp();
  const nodes = [...e.classes, ...e.results];
  const ids = new Set(nodes.map(n => n.iri));
  const edges = e.props.flatMap(pr => pr.domain.filter(d => ids.has(d)).flatMap(d => pr.range.filter(r => ids.has(r)).map(r => ({ from: d, to: r, label: pr.label }))));
  const vocabEdges = e.props.flatMap(pr => pr.domain.filter(d => ids.has(d)).flatMap(d => pr.range.filter(r => !ids.has(r)).map(r => ({ from: d, to: r, label: pr.label }))));
  const extra = [...new Set(vocabEdges.map(v => v.to))];
  const all = [...nodes.map(n => ({ iri: n.iri, label: n.label, vocab: false, result: n.source === "result" })), ...extra.map(x => ({ iri: x, label: c.label(x), vocab: true, result: false }))];
  const W = 860, H = 420;
  const pos = useMemo(() => {
    const n = all.length, P = all.map((_, i) => ({ x: W / 2 + 160 * Math.cos((2 * Math.PI * i) / n), y: H / 2 + 140 * Math.sin((2 * Math.PI * i) / n) }));
    const idx = new Map(all.map((a, i) => [a.iri, i]));
    const E = [...edges, ...vocabEdges].map(x => [idx.get(x.from)!, idx.get(x.to)!]);
    for (let it = 0; it < 300; it++) {
      const F = P.map(() => ({ x: 0, y: 0 }));
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const dx = P[a].x - P[b].x, dy = P[a].y - P[b].y, d2 = Math.max(dx * dx + dy * dy, 100), f = 9000 / d2, d = Math.sqrt(d2);
        F[a].x += (f * dx) / d; F[a].y += (f * dy) / d; F[b].x -= (f * dx) / d; F[b].y -= (f * dy) / d;
      }
      for (const [a, b] of E) { if (a === b) continue; const dx = P[b].x - P[a].x, dy = P[b].y - P[a].y; F[a].x += dx * 0.02; F[a].y += dy * 0.02; F[b].x -= dx * 0.02; F[b].y -= dy * 0.02; }
      for (let a = 0; a < n; a++) { F[a].x += (W / 2 - P[a].x) * 0.01; F[a].y += (H / 2 - P[a].y) * 0.01;
        P[a].x = Math.min(W - 70, Math.max(70, P[a].x + Math.max(-20, Math.min(20, F[a].x)))); P[a].y = Math.min(H - 24, Math.max(24, P[a].y + Math.max(-20, Math.min(20, F[a].y)))); }
    }
    return new Map(all.map((a, i) => [a.iri, P[i]]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all.map(a => a.iri).join("|"), edges.length, vocabEdges.length]);
  if (!all.length) return <p className="muted">Adopt kinds of thing in step 2 to see them here.</p>;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-md bg-slate-50" role="img" aria-label="Graph of your classes and links">
      <defs><marker id="arr" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="#94a3b8" /></marker></defs>
      {[...edges, ...vocabEdges].map((x, i) => {
        const a = pos.get(x.from)!, b = pos.get(x.to)!;
        if (x.from === x.to) return null;
        return (<g key={i}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#cbd5e1" strokeWidth={1.2} markerEnd="url(#arr)" />
          <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 3} fontSize={9} fill="#64748b" textAnchor="middle">{x.label}</text>
        </g>);
      })}
      {all.map(a => {
        const q = pos.get(a.iri)!, n = counts[a.iri];
        const fill = a.vocab ? "#fef3c7" : a.result ? "#dcfce7" : "#dbeafe", stroke = a.vocab ? "#F39C12" : a.result ? "#27AE60" : "#3498DB";
        const w = Math.max(70, a.label.length * 6.2 + 16);
        return (<g key={a.iri}>
          <rect x={q.x - w / 2} y={q.y - 13} width={w} height={26} rx={a.vocab ? 13 : 5} fill={fill} stroke={stroke} />
          <text x={q.x} y={q.y + 4} fontSize={11} textAnchor="middle" fill="#2C3E50">{a.label}{n ? ` · ${n}` : ""}</text>
        </g>);
      })}
    </svg>
  );
}
