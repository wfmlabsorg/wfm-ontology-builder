import { useMemo, useState, type ReactElement } from "react";
import { match } from "../core/match";
import { Section, TermBadge, TermPicker, KIND_LABEL, toggle, useApp } from "./shared";

export default function Taxonomy() {
  const { c, p, set } = useApp();
  const all = useMemo(() => [...c.byIri.values()].filter(t => t.kind !== "MeasureVariant"), [c]);
  const found = useMemo(() => match(p.description, all), [p.description, all]);
  const adopted = new Set(p.adopted);

  return (
    <>
      <Section title="Describe your operation"
        hint="Write a few sentences: your channels, how agents are organised, what states your system records, what you report. Matching is by keyword, not AI: it finds words, not meaning.">
        <textarea className="input h-28" value={p.description} onChange={e => set(q => ({ ...q, description: e.target.value }))}
          placeholder="We run a voice and chat contact centre across two sites…" aria-label="Description of your operation" />
      </Section>

      <Section title={`Suggested terms (${found.length})`}
        hint="Adopt the terms your operation uses. Adopted terms become your controlled vocabulary: the allowed values every later step checks against.">
        {found.length === 0 && <p className="muted">Write a description above to get suggestions, or pick terms below.</p>}
        <ul className="divide-y divide-slate-100">
          {found.map(m => (
            <li key={m.term.iri} className="flex items-start gap-3 py-2">
              <input type="checkbox" className="mt-1" checked={adopted.has(m.term.iri)} aria-label={`Adopt ${m.term.label}`}
                onChange={e => set(q => ({ ...q, adopted: toggle(q.adopted, m.term.iri, e.target.checked) }))} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-medium">{m.term.label}</span>
                  <span className="chip">{KIND_LABEL[m.term.kind]}</span>
                  <TermBadge t={m.term} />
                </div>
                <p className="text-sm text-slate-600">{m.term.definition}</p>
                <p className="text-xs text-slate-400">{m.reason}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <LocalWords />
      <TimeTree />
    </>
  );
}

function LocalWords() {
  const { c, p, set } = useApp();
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const terms = useMemo(() => [...c.byIri.values()].filter(t => t.kind !== "MeasureVariant"), [c]);
  const add = () => {
    if (!text.trim() || !term) return;
    set(q => ({ ...q, labels: [...q.labels, { text: text.trim(), term }], adopted: q.adopted.includes(term) ? q.adopted : [...q.adopted, term] }));
    setText(""); setTerm("");
  };
  return (
    <Section title="Your words"
      hint={<>Tie the words and codes your systems use to the term they mean: “AUX 3” → Training. Each becomes a <span className="mono">skos:Concept</span> with <span className="mono">skos:exactMatch</span>, and an allowed value in your Gate 1 schema.</>}>
      <div className="grid gap-2 md:grid-cols-[1fr_2fr_auto]">
        <input className="input" placeholder="Your word or code, e.g. AUX 3" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === "Enter" && add()} aria-label="Your word" />
        <TermPicker terms={terms} value={term} onChange={setTerm} placeholder="…means this term" />
        <button className="btn-primary" onClick={add} disabled={!text.trim() || !term}>Add</button>
      </div>
      {p.labels.length > 0 && (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-1">Your word</th><th>Means</th><th /></tr></thead>
          <tbody>
            {p.labels.map((l, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="py-1 font-medium">{l.text}</td>
                <td>{c.label(l.term)} <span className="mono text-slate-400">{c.byIri.get(l.term)?.id}</span></td>
                <td className="text-right"><button className="text-xs text-danger" onClick={() => set(q => ({ ...q, labels: q.labels.filter((_, j) => j !== i) }))}>remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}

function TimeTree() {
  const { c, p, set } = useApp();
  const adopted = new Set(p.adopted);
  const node = (iri: string, depth: number): ReactElement => {
    const t = c.byIri.get(iri)!;
    const kids = c.children.get(iri) ?? [];
    return (
      <li key={iri}>
        <label className="flex items-baseline gap-2 py-0.5" style={{ paddingLeft: depth * 16 }}>
          <input type="checkbox" checked={adopted.has(iri)} onChange={e => set(q => ({ ...q, adopted: toggle(q.adopted, iri, e.target.checked) }))} />
          <span className={kids.length ? "font-medium" : ""}>{t.label}</span>
          <TermBadge t={t} />
          {t.altLabels.length > 0 && <span className="text-xs text-slate-400">also: {t.altLabels.slice(0, 3).join(", ")}</span>}
        </label>
        {kids.length > 0 && <ul>{kids.map(k => node(k, depth + 1))}</ul>}
      </li>
    );
  };
  const n = c.model.components.filter(x => adopted.has(x)).length;
  return (
    <Section title={`Paid time: what you track (${n} of ${c.model.components.length})`}
      hint="The WFM Ontology splits paid time into parts that add up exactly. Tick the parts your systems record. Measures in step 2 are checked against this list: a formula that needs a part you do not track gets a warning.">
      <ul className="text-sm">{c.timeRoots.map(r => node(r, 0))}</ul>
    </Section>
  );
}
