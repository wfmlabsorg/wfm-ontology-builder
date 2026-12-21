import { useMemo, useState, type ReactElement } from "react";
import { IDEAS, ideaOf, matchAll } from "../core/match";
import { MATCHES, strength, type MatchStrength } from "../core/project";
import { Section, TermBadge, TermPicker, KIND_LABEL, toggle, useApp } from "./shared";

export default function Taxonomy() {
  const { c, p, set } = useApp();
  const all = useMemo(() => [...c.byIri.values()].filter(t => t.kind !== "MeasureVariant"), [c]);
  const found = useMemo(() => matchAll(p.description, p.sources, all), [p.description, p.sources, all]);
  const adopted = new Set(p.adopted);
  const [byIdea, setByIdea] = useState(false);
  const groups = byIdea ? IDEAS.map(i => [i, found.filter(m => ideaOf(m.term) === i)] as const).filter(([, ms]) => ms.length) : [["", found] as const];

  return (
    <>
      <Section title="Describe your operation"
        hint="Write a few sentences: your channels, how agents are organised, what states your system records, what you report. Matching is by keyword, not AI: it finds words, not meaning.">
        <textarea className="input h-28" value={p.description} onChange={e => set(q => ({ ...q, description: e.target.value }))}
          placeholder="We run a voice and chat contact centre across two sites…" aria-label="Description of your operation" />
      </Section>

      <Sources />

      <Section title={`Suggested terms (${found.length})`}
        right={<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={byIdea} onChange={e => setByIdea(e.target.checked)} /> Group by idea</label>}
        hint="Adopt the terms your operation uses. Adopted terms become your controlled vocabulary: the allowed values every later step checks against. Terms found in more than one place come first.">
        {found.length === 0 && <p className="muted">Write a description above to get suggestions, or pick terms below.</p>}
        {groups.map(([idea, ms]) => (<div key={idea}>
        {idea && <h3 className="mt-2 text-sm font-semibold text-navy">{idea} <span className="muted font-normal">({ms.length})</span></h3>}
        <ul className="divide-y divide-slate-100">
          {ms.map(m => (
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
                <p className="text-xs text-slate-400">{m.reason}{m.found.length > 1 && `; also found in ${m.found.filter(f => !m.reason.includes(f)).join(", ")}`}</p>
              </div>
            </li>
          ))}
        </ul>
        </div>))}
      </Section>

      <LocalWords />
      <TimeTree />
    </>
  );
}

/** "pasted text N" for the first N not already taken, so an unnamed document never replaces another. */
const unusedName = (taken: string[]) => { let n = 1; while (taken.includes(`pasted text ${n}`)) n++; return `pasted text ${n}`; };

function Sources() {
  const { p, set } = useApp();
  const [name, setName] = useState(""); const [text, setText] = useState("");
  const add = (n: string, t: string) => { if (t.trim()) set(q => ({ ...q, sources: [...q.sources.filter(d => d.name !== n), { name: n, text: t }] })); };
  const upload = async (files: FileList | null) => { for (const f of [...(files ?? [])]) add(f.name, await f.text()); };
  return (
    <Section title={`Bottom up: your customers' and agents' own words (${p.sources.length})`}
      hint="Top down is your description. Bottom up is the words people actually use: customer questions, call reasons, procedures, a glossary. Add documents as .txt or .md, or paste text. They are matched the same way, by keyword, and stay in this browser.">
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" multiple accept=".txt,.md,.csv,text/plain,text/markdown" onChange={e => upload(e.target.files)} aria-label="Add documents" />
      </div>
      <div className="grid gap-2 md:grid-cols-[1fr_3fr_auto]">
        <input className="input" placeholder="Name, e.g. call reasons" value={name} onChange={e => setName(e.target.value)} aria-label="Document name" />
        <textarea className="input h-16" placeholder="Paste text…" value={text} onChange={e => setText(e.target.value)} aria-label="Document text" />
        <button className="btn" disabled={!text.trim()} onClick={() => { add(name.trim() || unusedName(p.sources.map(d => d.name)), text); setName(""); setText(""); }}>Add</button>
      </div>
      {p.sources.length > 0 && (
        <ul className="text-sm">
          {p.sources.map(d => (
            <li key={d.name} className="flex items-baseline gap-2 py-0.5">
              <span className="mono font-medium">{d.name}</span>
              <span className="muted">{d.text.split(/\s+/).filter(Boolean).length} words</span>
              <button className="text-xs text-danger" onClick={() => set(q => ({ ...q, sources: q.sources.filter(x => x.name !== d.name) }))}>remove</button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function LocalWords() {
  const { c, p, set } = useApp();
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [how, setHow] = useState<MatchStrength>("exact");
  const terms = useMemo(() => [...c.byIri.values()].filter(t => t.kind !== "MeasureVariant"), [c]);
  const add = () => {
    if (!text.trim() || !term) return;
    if (p.labels.some(l => l.term === term && l.text.trim().toLowerCase() === text.trim().toLowerCase())) { alert(`"${text.trim()}" is already tied to ${c.label(term)}.`); return; }
    set(q => ({ ...q, labels: [...q.labels, how === "exact" ? { text: text.trim(), term } : { text: text.trim(), term, match: how }], adopted: q.adopted.includes(term) ? q.adopted : [...q.adopted, term] }));
    setText(""); setTerm(""); setHow("exact");
  };
  return (
    <Section title="Your words"
      hint={<>Tie the words and codes your systems use to the term they mean: “AUX 3” → Training. Say how firmly: “means exactly” makes your word an allowed value wherever the term is expected; “is close to” and “could mean” record the link for readers without letting the word stand in for the term. Each becomes a <span className="mono">skos:Concept</span> with <span className="mono">skos:exactMatch</span>, <span className="mono">closeMatch</span> or <span className="mono">relatedMatch</span>.</>}>
      <div className="grid gap-2 md:grid-cols-[1fr_auto_2fr_auto]">
        <input className="input" placeholder="Your word or code, e.g. AUX 3" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === "Enter" && add()} aria-label="Your word" />
        <select className="input w-auto max-w-full" value={how} onChange={e => setHow(e.target.value as MatchStrength)} aria-label="How firmly it matches" title={MATCHES.find(m => m.id === how)!.help}>
          {MATCHES.map(m => <option key={m.id} value={m.id}>{m.says}</option>)}
        </select>
        <TermPicker terms={terms} value={term} onChange={setTerm} placeholder="…this term" />
        <button className="btn-primary" onClick={add} disabled={!text.trim() || !term}>Add</button>
      </div>
      {p.labels.length > 0 && (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-1">Your word</th><th>How firmly</th><th>Term</th><th /></tr></thead>
          <tbody>
            {p.labels.map((l, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="py-1 font-medium">{l.text}</td>
                <td>
                  <select className="input w-auto max-w-full py-0 text-xs" value={strength(l)} aria-label={`How firmly ${l.text} matches`} title={MATCHES.find(m => m.id === strength(l))!.help}
                    onChange={e => set(q => ({ ...q, labels: q.labels.map((x, j) => j !== i ? x : e.target.value === "exact" ? { text: x.text, term: x.term } : { ...x, match: e.target.value as MatchStrength }) }))}>
                    {MATCHES.map(m => <option key={m.id} value={m.id}>{m.says}</option>)}
                  </select>
                </td>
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
