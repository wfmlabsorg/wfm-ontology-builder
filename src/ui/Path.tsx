// The guided path: follow one measure through five stages, from definition to answer.
import { Figure, type StepTarget } from "./Figure";
import { useState, type ReactNode } from "react";
import { DIRECTION_LABEL, boundsText, valueBounds } from "../model/catalog";
import { WFM } from "../model/model";
import { MATCHES, strength } from "../core/project";
import { OPEN_OWN } from "./ModelStep";
import { STAGES, inUse, pathState, places, publishedFor, takeUp, tracked, type StageId, type StageState } from "../core/path";
import { collapse } from "../core/overlay";
import { TryQuestion, YourTables } from "./DataEnd";
import { TermBadge, plain, useApp } from "./shared";

/** One stage of the path. Kept outside the page so that typing in a stage does not rebuild it. */
function Stage({ id, now, children }: { id: StageId; now: StageState; children: ReactNode }) {
  const s = STAGES.find(x => x.id === id)!;
  return (
    <section className="card space-y-3" aria-label={`Stage ${s.letter}: ${s.title}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="h2">{s.letter}. {s.title}</h2><p className="muted mt-0.5">{s.line}</p></div>
        <span className={`chip ${now.done ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"}`}>{now.done ? "✓ " : ""}{now.state}</span>
      </div>
      {children}
    </section>
  );
}

type Go = (step: StepTarget) => void;

export default function Path({ go }: { go: Go }) {
  const { c, p, set } = useApp();
  const [measure, setMeasure] = useState(() => (c.measures.find(m => m.label === "Occupancy" && p.adopted.includes(m.iri)) ?? c.measures.find(m => p.adopted.includes(m.iri)) ?? c.measures.find(m => m.label === "Occupancy") ?? c.measures[0]).iri);
  const me = c.measures.find(m => m.iri === measure) ?? c.measures[0];
  const state = pathState(p, c, me.iri), st = (id: StageId) => state.find(s => s.id === id)!;
  const v = inUse(p, c, me.iri), adopted = p.adopted.includes(me.iri);
  const published = publishedFor(c, me.iri);
  const names = (xs: string[]) => collapse(c, xs).map(c.label).join(" + ") || "—";
  const spots = v ? places(c, v) : [];
  const about = new Set([me.iri, ...(v ? [v.iri, ...v.numerator, ...v.denominator, ...spots.flatMap(s => [s.term, ...s.path])] : [])]);
  const words = p.labels.filter(l => about.has(l.term));
  const roll = v ? c.model.refs(v.basedOn ?? v.iri, WFM + "rollUp")[0] : undefined;
  const done = state.filter(s => s.done).length;

  return (
    <>
      <section className="card space-y-3">
        <h2 className="h2">Follow one measure, end to end</h2>
        <p className="text-slate-700">Pick one measure and take it through all five stages: what the word means, where it sits, the rule that computes it, where it lives in your data, and a question answered. When one measure works, the rest follow the same way. The stages here are lettered A to E; the numbered steps 1 to 5 in the bar above are the full workbench, where you do the same for every measure.</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm font-medium" htmlFor="path-measure">Measure</label>
          <select id="path-measure" className="input w-auto max-w-full" value={me.iri} onChange={ev => setMeasure(ev.target.value)}>
            {c.measures.map(m => <option key={m.iri} value={m.iri}>{m.label}{p.adopted.includes(m.iri) ? " (in use)" : ""}</option>)}
          </select>
          <span className="muted">{done} of 5 stages done</span>
        </div>
        <ol className="flex flex-wrap gap-2 text-sm" aria-label="Progress">
          {STAGES.map(s => <li key={s.id} className={`chip ${st(s.id).done ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"}`}>{st(s.id).done ? "✓ " : ""}{s.letter}. {s.title}</li>)}
        </ol>
      </section>

      <Figure id="one-measure" go={go} here="path" />

      <Stage id="definitions" now={st("definitions")}>
        <p><span className="font-semibold">{me.label}</span> <TermBadge t={me} /> {me.direction && <span className="chip">{DIRECTION_LABEL[me.direction]}</span>}</p>
        <p className="text-slate-700">{me.definition}</p>
        {me.altLabels.length > 0 && <p className="muted">Also called: {me.altLabels.join(", ")}.</p>}
        {!adopted && <button className="btn-primary" onClick={() => set(q => takeUp(q, c, me.iri))}>Use {me.label} in my model</button>}
        {published.length > 0 && <p className="muted">How {published.length === 1 ? "one publisher defines" : `${published.length} publishers define`} it, and how each matches the standard term:</p>}
        {published.length > 0 ? (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-1">Publisher</th><th>Their words</th><th>Matches</th></tr></thead>
            <tbody>
              {published.map(d => (
                <tr key={d.id} className="border-t border-slate-100 align-top">
                  <td className="py-1">{d.url ? <a className="underline" href={d.url} target="_blank" rel="noopener noreferrer">{d.publisher}</a> : d.publisher}{d.accessed && <div className="text-xs text-slate-400">read {d.accessed}</div>}</td>
                  <td><span className="font-medium">{d.term}</span>: {d.reading}{d.note && <div className="text-xs text-slate-500">{d.note}</div>}</td>
                  <td>{d.match}{d.to.length > 0 && <>: {d.to.map(t => c.byIri.get(t)?.id ?? t).join(", ")}</>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted">No published definitions are recorded for this measure yet.</p>}
      </Stage>

      <Stage id="taxonomy" now={st("taxonomy")}>
        <p className="text-slate-700">{me.label} has {me.variants.length} {me.variants.length === 1 ? "calculation" : "calculations"} beneath it{me.variants.some(x => x.local) ? ", one or more of them yours" : ""}. {v ? "The one you use is made of the quantities below, each shown under the broader terms it belongs to." : "Use the measure in stage A to see what its calculation is made of."}</p>
        {spots.length > 0 && (
          <ul className="space-y-1 text-sm">
            {spots.map(s => (
              <li key={s.side + s.term} className="flex flex-wrap items-baseline gap-2">
                <span className="chip">{s.side === "top" ? "on top" : "underneath"}</span>
                <span className="text-slate-500">{s.path.map(c.label).join(" › ")}{s.path.length > 0 && " › "}</span>
                <span className="font-medium">{c.label(s.term)}</span> {c.byIri.get(s.term) && <TermBadge t={c.byIri.get(s.term)!} />}
                {tracked(p, c, s.term) ? <span className="text-green-700">✓ tracked</span> : <span className="text-amber-700">not tracked yet</span>}
              </li>
            ))}
          </ul>
        )}
        {words.length > 0 && <p className="text-sm">Your words here: {words.map((l, i) => <span key={i}>{i > 0 && "; "}“{l.text}” {MATCHES.find(x => x.id === strength(l))!.says} {c.label(l.term)}</span>)}.</p>}
        <div className="flex flex-wrap gap-2">
          {v && spots.some(s => !tracked(p, c, s.term)) && <button className="btn-primary" onClick={() => set(q => takeUp(q, c, me.iri))}>Track the quantities this calculation uses</button>}
          <button className="btn" onClick={() => go("taxonomy")}>Tie your own words to these terms in step 1</button>
        </div>
      </Stage>

      <Stage id="ontology" now={st("ontology")}>
        {!adopted && <p className="muted">Use the measure in stage A first.</p>}
        {adopted && (<>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label className="font-medium" htmlFor="path-calculation">Calculation</label>
            <select id="path-calculation" className="input w-auto max-w-full" value={v?.iri ?? ""} onChange={ev => set(q => ({ ...q, variants: { ...q.variants, [me.iri]: ev.target.value } }))}>
              {!v && <option value="">Choose…</option>}
              {me.variants.map(x => <option key={x.iri} value={x.iri}>{x.label} ({x.id}){x.recommended ? ", recommended" : ""}{x.local ? ", yours" : ""}</option>)}
            </select>
          </div>
          {v && (
            <dl className="grid gap-x-4 gap-y-1 text-sm md:grid-cols-[10rem_1fr]">
              <dt className="text-slate-500">The rule</dt>
              <dd className="mono">{v.numerator.length ? `(${names(v.numerator)}) ÷ (${names(v.denominator)})` : v.formula[0] ?? v.definition}</dd>
              {v.unit && <><dt className="text-slate-500">Unit</dt><dd>{plain(c.label(v.unit))}{boundsText(valueBounds(v)) && `, always${boundsText(valueBounds(v))}`}</dd></>}
              {roll && <><dt className="text-slate-500">Rolling up</dt><dd>{plain(c.label(roll))}</dd></>}
              {me.direction && <><dt className="text-slate-500">Direction</dt><dd>{DIRECTION_LABEL[me.direction]}</dd></>}
              {v.recommended && v.recommendedReason && <><dt className="text-slate-500">Why recommended</dt><dd>{v.recommendedReason}</dd></>}
              {v.local && <><dt className="text-slate-500">Yours</dt><dd>{v.definition}</dd></>}
            </dl>
          )}
          {me.variants.some(x => !x.local && x.numerator.length > 0 && x.denominator.length > 0) && <button className="btn" onClick={() => { try { sessionStorage.setItem(OPEN_OWN, me.iri); } catch { /* storage blocked: step 2 opens without the editor */ } go("ontology"); }}>None of these is how you compute it? Make your own version in step 2</button>}
        </>)}
      </Stage>

      <Stage id="graph" now={st("graph")}>
        <p className="text-slate-700">Optional. Name the table and column that hold each quantity. You type names only: nothing is connected to and no data is read. If you do not know them, leave this for whoever looks after your data.</p>
        {v ? <YourTables only={me.label} /> : <p className="muted">Choose a calculation in stage C first.</p>}
        <button className="btn" onClick={() => go("graph")}>Load records and see every quantity in step 3</button>
      </Stage>

      <Stage id="answer" now={st("answer")}>
        <p className="text-slate-700">What an AI agent does with all of the above: it reads your rule, writes SQL that follows it, and reports the number. The figures come from one invented week, the same for everyone. They show the arithmetic and are not a benchmark.</p>
        {v ? <TryQuestion only={me.iri} /> : <p className="muted">Choose a calculation in stage C first.</p>}
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={() => go("guardrails")}>Check your facts against the rule in step 4</button>
          <button className="btn-primary" onClick={() => go("export")}>Take the files with you in step 5</button>
        </div>
      </Stage>
    </>
  );
}
