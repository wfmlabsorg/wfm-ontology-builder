import ModelGraphView from "./ModelGraph";
import { Fragment, useEffect, useState } from "react";
import { DIRECTION_LABEL, PROPORTION, STANDARD, type Measure } from "../model/catalog";
import { DATATYPES, pascal, camel, type Hybrid, type LocalProperty } from "../core/project";
import { changeHybrid, hybridFindings, hybridIri, newHybridId, sameQuantities, sideChoices } from "../core/hybrid";
import { canPropose, proposal } from "../core/propose";
import { editKey, newKey, readDrafts, writeDraft } from "../core/draft";
import { Section, TermBadge, toggle, useApp } from "./shared";

export default function ModelStep() {
  return (<><Measures /><Things /><LocalClasses /><LocalProperties /><ModelGraphView /></>);
}

function Measures() {
  const { c, p, set } = useApp();
  const adopted = new Set(p.adopted);
  const names = (xs: string[]) => xs.map(c.label).join(" + ") || "—";
  // A calculation left half made, here or on the way to another step, is opened again where it was.
  const [left] = useState(() => Object.keys(readDrafts()));
  // The calculation of yours being changed where it stands.
  const [changing, setChanging] = useState<string | null>(() => {
    const h = p.hybrids.find(x => !x.origin && left.includes(editKey(x.id)));
    return h ? hybridIri(p.base, h.id) : null;
  });
  const [proposing, setProposing] = useState<string | null>(null); // the calculation of yours being proposed to the WFM Ontology
  const hybridOf = (iri: string) => p.hybrids.find(h => hybridIri(p.base, h.id) === iri);
  // The measure a calculation of your own is being made for. The guided path can ask for it to be open on arrival.
  const [editing, setEditing] = useState<string | null>(() => { try { const m = sessionStorage.getItem(OPEN_OWN); sessionStorage.removeItem(OPEN_OWN); if (m) return m; } catch { /* storage blocked */ } return c.measures.find(m => adopted.has(m.iri) && left.includes(newKey(m.iri)))?.iri ?? null; });
  useEffect(() => {
    if (!editing) return;
    const t = setTimeout(() => document.getElementById("own-editor")?.scrollIntoView?.({ block: "center" }), 60);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Taking one of your calculations away: the measure falls back to a standard one, and nothing is left pointing at it.
  const removeHybrid = (m: Measure, iri: string) => set(q => {
    const targets = { ...q.targets }; delete targets[iri];
    const fallback = m.variants.find(v => v.recommended && !v.local)?.iri ?? m.variants.find(v => !v.local)?.iri;
    const variants = { ...q.variants };
    if (variants[m.iri] === iri) { if (fallback) variants[m.iri] = fallback; else delete variants[m.iri]; }
    return { ...q, hybrids: q.hybrids.filter(h => hybridIri(q.base, h.id) !== iri), variants, targets,
      datasets: q.datasets.map(d => d.variant === iri ? { ...d, variant: undefined } : d) };
  });
  return (
    <Section title="Measures: which calculation you use"
      hint="Each measure has several published calculations. Pick the one you actually compute. Two teams reporting “occupancy” from different formulas is the commonest source of slop.">
      <div className="space-y-3">
        {c.measures.map(m => {
          const on = adopted.has(m.iri);
          const chosen = p.variants[m.iri];
          return (
            <div key={m.iri} className={`rounded-md border p-3 ${on ? "border-brand/50 bg-sky-50/40" : "border-slate-200"}`}>
              <label className="flex items-baseline gap-2">
                <input type="checkbox" checked={on} onChange={e => set(q => ({
                  ...q, adopted: toggle(q.adopted, m.iri, e.target.checked),
                  variants: e.target.checked && !q.variants[m.iri] ? { ...q.variants, [m.iri]: m.variants.find(v => v.recommended)?.iri ?? m.variants[0]?.iri } : q.variants,
                }))} />
                <span className="font-semibold">{m.label}</span> <TermBadge t={m} />
                {m.direction && <span className="chip">{DIRECTION_LABEL[m.direction]}</span>}
                <span className="muted">{m.definition}</span>
              </label>
              {on && (
                <div className="mt-2 space-y-1 pl-6">
                  {m.variants.map(v => (<Fragment key={v.iri}>
                    <label className="flex items-start gap-2 rounded p-1 text-sm hover:bg-white">
                      <input type="radio" name={m.iri} className="mt-1" checked={chosen === v.iri} onChange={() => set(q => ({ ...q, variants: { ...q.variants, [m.iri]: v.iri } }))} />
                      <div>
                        <div><span className="font-medium">{v.label.split(":").slice(1).join(":").trim() || v.label}</span> <TermBadge t={v} />
                          {v.recommended && <span className="chip ml-1 bg-green-100 text-green-800">recommended</span>}
                          {v.local && (hybridOf(v.iri)?.origin
                            ? <span className="chip ml-1 bg-sky-100 text-sky-800" title={`Joined from another model (${hybridOf(v.iri)!.origin}). It is kept in your files and is not part of the WFM Ontology.`}>theirs, joined</span>
                            : <span className="chip ml-1 bg-amber-100 text-amber-800" title="A calculation of your own. It is kept in your files and is not part of the WFM Ontology.">yours</span>)}
                          {v.local && hybridOf(v.iri) && canPropose(c, hybridOf(v.iri)!) && <button className="ml-2 text-xs text-brand underline" onClick={ev => { ev.preventDefault(); setChanging(null); setProposing(proposing === v.iri ? null : v.iri); }}>propose as a standard</button>}
                          {v.local && hybridOf(v.iri) && !hybridOf(v.iri)!.origin && <button className="ml-2 text-xs text-brand underline" onClick={ev => { ev.preventDefault(); setProposing(null); setChanging(changing === v.iri ? null : v.iri); }}>change</button>}
                          {v.local && <button className="ml-2 text-xs text-danger" onClick={ev => { ev.preventDefault(); if (confirm(`Remove "${v.label}"? ${chosen === v.iri ? `${m.label} goes back to a standard calculation. ` : ""}This cannot be undone.`)) { const h = hybridOf(v.iri); if (h) writeDraft(editKey(h.id), null); removeHybrid(m, v.iri); } }}>remove</button>}</div>
                        {v.numerator.length > 0 ? (
                          <div className="mono text-slate-500">({names(v.numerator)}) ÷ ({names(v.denominator)})</div>
                        ) : v.formula.length > 0 ? <div className="mono text-slate-500">{v.formula[0]}</div> : <div className="text-xs text-slate-500">{v.definition}</div>}
                        {v.local && <div className="text-xs text-slate-500">{v.definition}</div>}
                        {v.recommended && v.recommendedReason && chosen === v.iri && <div className="text-xs text-slate-500">Why: {v.recommendedReason}</div>}
                      </div>
                    </label>
                    {/* Outside the label, so that its link and text box are not taken as a click on the choice. */}
                    {v.local && proposing === v.iri && changing !== v.iri && hybridOf(v.iri) && canPropose(c, hybridOf(v.iri)!) && <Propose h={hybridOf(v.iri)!} />}
                    {v.local && changing === v.iri && hybridOf(v.iri) && <div className="ml-6"><HybridEditor measure={m} edit={hybridOf(v.iri)!} close={() => setChanging(null)} /></div>}
                  </Fragment>))}
                  {chosen && <TargetBand variant={chosen} proportion={c.variants.get(chosen)?.unit === PROPORTION} />}
                  {m.variants.some(v => !v.local && v.numerator.length > 0 && v.denominator.length > 0) && (editing === m.iri
                    ? <div id="own-editor"><HybridEditor measure={m} start={chosen} close={() => setEditing(null)} /></div>
                    : <button className="text-sm text-brand underline" onClick={() => setEditing(m.iri)}>None of these is how you compute it? Make your own version</button>)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/** The text of a public issue proposing one of your calculations to the WFM Ontology, for you to read and send. */
/** Where the guided path leaves the measure whose editor step 2 should open with. */
export const OPEN_OWN = "wfm-ontology-builder:open-own";

function Propose({ h }: { h: Hybrid }) {
  const { c } = useApp();
  const pr = proposal(c, h);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const copy = async () => {
    // The browser can refuse the clipboard (no permission, or a page not served securely); say so, as the text is there to select.
    try { await navigator.clipboard.writeText(`${pr.title}\n\n${pr.body}`); setCopied("yes"); } catch { setCopied("no"); }
  };
  return (
    <div className="ml-6 mt-1 space-y-2 rounded-md border border-slate-200 bg-white p-3 text-sm">
      <p><b>Propose it to the WFM Ontology.</b> If others compute {c.label(c.variants.get(h.basedOn)!.measure)} this way, it can become a standard calculation that everyone can adopt. The builder has written the proposal; you send it, as an issue on GitHub (a free account is needed).</p>
      <p className="text-amber-700">The issue is public. Read the text first and take out anything that names a client, an employer's system or other confidential detail.</p>
      <textarea className="input mono h-40 text-xs" readOnly value={pr.body} aria-label="Proposal text" />
      <div className="flex flex-wrap gap-2">
        <a className="btn-primary" href={pr.url} target="_blank" rel="noopener noreferrer">Open the proposal on GitHub</a>
        <button className="btn" onClick={copy}>Copy the text</button>
      </div>
      {copied === "yes" && <p className="text-slate-600" role="status">Copied.</p>}
      {copied === "no" && <p className="text-amber-700" role="status">Your browser did not allow the copy. Select the text in the box above and copy it yourself.</p>}
    </div>
  );
}

/** Builds a calculation of your own from a standard one: tick what you count on top and underneath. */
function HybridEditor({ measure, start, edit, close }: { measure: Measure; start?: string; edit?: Hybrid; close: () => void }) {
  const { c, p, set } = useApp();
  const bases = measure.variants.filter(v => !v.local && v.numerator.length > 0 && v.denominator.length > 0);
  const first = bases.find(v => v.iri === start) ?? bases.find(v => v.recommended) ?? bases[0];
  const fresh: Hybrid = edit ?? { id: "", label: "", basedOn: first.iri, numerator: first.numerator, denominator: first.denominator };
  // What was being made here before the person left the step, if it still fits this measure.
  const key = edit ? editKey(edit.id) : newKey(measure.iri);
  const [kept] = useState(() => { const k = readDrafts()[key]; return k && bases.some(v => v.iri === k.basedOn) ? (edit ? { ...k, id: edit.id } : k) : null; });
  const [d, setDraft] = useState<Hybrid>(kept ?? fresh);
  const [resumed, setResumed] = useState(!!kept);
  // Every change is kept as it is made, so that Back, another step or a reload does not drop it.
  const setD = (next: Hybrid) => { setDraft(next); writeDraft(key, next); };
  const done = () => { writeDraft(key, null); close(); };
  const rebase = (iri: string) => { const v = c.variants.get(iri)!; setD({ ...d, basedOn: iri, numerator: v.numerator, denominator: v.denominator }); };
  const findings = hybridFindings(c, d);
  // One of yours for this measure that this draft would repeat: the same name, or the same things counted.
  const mine = p.hybrids.filter(h => h.id !== edit?.id && c.variants.get(h.basedOn)?.measure === measure.iri);
  const sameName = mine.find(h => h.label.trim().toLowerCase() === d.label.trim().toLowerCase());
  const sameCount = mine.find(h => sameQuantities(h.numerator, d.numerator) && sameQuantities(h.denominator, d.denominator));
  const twin = sameCount ?? sameName;
  const blocked = !d.label.trim() || !!twin || findings.some(f => f.severity === "Error");
  const save = () => {
    if (edit) { set(q => changeHybrid(q, edit.id, d)); done(); return; }
    set(q => {
      const id = newHybridId(q, d.label);
      return { ...q, hybrids: [...q.hybrids, { ...d, id, label: d.label.trim() }], variants: { ...q.variants, [measure.iri]: hybridIri(q.base, id) } };
    });
    done();
  };
  return (
    <div className="mt-2 space-y-2 rounded-md border border-amber-300 bg-amber-50/50 p-3 text-sm">
      <div className="font-semibold">{edit ? <>Change “{edit.label}”</> : <>Your own version of {measure.label}</>}</div>
      <p className="muted">{edit
        ? "Change its name or what it counts. It stays the same calculation in your files: its target band and anything tied to it are kept."
        : "Start from the standard calculation nearest to yours, then tick what you really count. It is saved as yours, beside the standard ones, and anyone reading your files can see exactly where it differs."}</p>
      {resumed && <p className="rounded-md bg-white p-2 text-slate-700" role="status">This is as you left it. It is kept in this tab until you save or cancel.{" "}
        <button className="text-brand underline" onClick={() => { setDraft(fresh); writeDraft(key, null); setResumed(false); }}>Start again</button></p>}
      <div className="grid gap-2 md:grid-cols-2">
        <input className="input" placeholder={`Name, e.g. ${measure.label}, our way`} value={d.label} onChange={ev => setD({ ...d, label: ev.target.value })} aria-label="Name of your calculation" />
        <select className="input" value={d.basedOn} onChange={ev => rebase(ev.target.value)} aria-label="Start from">
          {bases.map(v => <option key={v.iri} value={v.iri}>Start from: {v.label} ({v.id})</option>)}
        </select>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <SidePicker title="On top: what you count" basedOn={d.basedOn} side="numerator" value={d.numerator} onChange={numerator => setD({ ...d, numerator })} />
        <SidePicker title="Underneath: what you divide by" basedOn={d.basedOn} side="denominator" value={d.denominator} onChange={denominator => setD({ ...d, denominator })} />
      </div>
      {findings.map((f, i) => <div key={i} className={f.severity === "Error" ? "text-danger" : "text-amber-700"}>{f.severity === "Error" ? "Cannot save: " : "Note: "}{f.message}</div>)}
      {twin && <p className="text-amber-700">{sameCount
        ? <>This counts the same things as “{sameCount.label}”, which you already have. Count something different, or cancel.</>
        : <>You already have a calculation called “{twin.label}”. Give this one another name.</>}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={blocked} onClick={save}>{edit ? "Save the change" : "Save and use this calculation"}</button>
        <button className="btn" onClick={done}>Cancel</button>
        {!d.label.trim() && <span className="muted self-center">Give it a name to save it.</span>}
      </div>
    </div>
  );
}

function SidePicker({ title, basedOn, side, value, onChange }: { title: string; basedOn: string; side: "numerator" | "denominator"; value: string[]; onChange: (v: string[]) => void }) {
  const { c } = useApp();
  const [q, setQ] = useState("");
  const all = sideChoices(c, basedOn, side);
  const standard = new Set(c.variants.get(basedOn)?.[side] ?? []);
  const shown = q ? all.filter(t => (t.label + " " + t.altLabels.join(" ") + " " + t.id).toLowerCase().includes(q.toLowerCase())) : all;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="font-medium">{title} <span className="text-slate-500">({value.length})</span></span>
        {all.length > 12 && <input className="input w-32 py-0 text-xs" placeholder="filter" value={q} onChange={ev => setQ(ev.target.value)} aria-label={`Filter: ${title}`} />}
      </div>
      <div className="max-h-56 overflow-auto rounded border border-slate-200 bg-white p-2">
        {shown.map(t => (
          <label key={t.iri} className="flex items-baseline gap-2" title={t.definition}>
            <input type="checkbox" checked={value.includes(t.iri)} onChange={ev => onChange(toggle(value, t.iri, ev.target.checked))} />
            <span>{t.label}</span> <TermBadge t={t} />
            {standard.has(t.iri) !== value.includes(t.iri) && <span className="chip bg-amber-100 text-amber-800">{value.includes(t.iri) ? "added" : "left out"}</span>}
          </label>
        ))}
      </div>
    </div>
  );
}

function TargetBand({ variant, proportion }: { variant: string; proportion: boolean }) {
  const { c, p, set } = useApp();
  const t = p.targets[variant] ?? {};
  // A band belongs to one calculation. When this one has none and another calculation of the same measure has, offer it.
  const has = (x?: { min?: number; max?: number }) => !!x && (x.min !== undefined || x.max !== undefined);
  const other = has(t) ? undefined : c.measures.find(m => m.iri === c.variants.get(variant)?.measure)?.variants.find(x => x.iri !== variant && has(p.targets[x.iri]));
  const theirs = other ? p.targets[other.iri] : undefined;
  const upd = (k: "min" | "max", v: string) => set(q => {
    const cur = { ...(q.targets[variant] ?? {}) };
    if (v === "") delete cur[k]; else cur[k] = Number(v);
    return { ...q, targets: { ...q.targets, [variant]: cur } };
  });
  return (
    <>
    {other && theirs && (
      <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-800">
        This calculation has no target band yet. A band is kept for each calculation, and the one you set for “{other.label}” ({theirs.min ?? "no minimum"} to {theirs.max ?? "no maximum"}) stays with it.{" "}
        <button className="underline" onClick={() => set(q => ({ ...q, targets: { ...q.targets, [variant]: { ...theirs } } }))}>Use the same band here</button>
      </p>
    )}
    <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
      <span className="text-slate-500">Target band (a warning, not an error){proportion ? ", as a proportion 0–1" : ""}:</span>
      <input className="input w-20" type="number" step="0.01" placeholder="min" value={t.min ?? ""} onChange={e => upd("min", e.target.value)} aria-label="Target minimum" />
      <span>to</span>
      <input className="input w-20" type="number" step="0.01" placeholder="max" value={t.max ?? ""} onChange={e => upd("max", e.target.value)} aria-label="Target maximum" />
    </div>
    </>
  );
}

function Things() {
  const { c, p, set } = useApp();
  const adopted = new Set(p.adopted);
  const isReq = (cls: string, prop: string) => p.required.some(r => r.cls === cls && r.prop === prop);
  const trait = (rel: string, t: Partial<import("../core/project").Traits>) => set(q => ({ ...q, traits: { ...q.traits, [rel]: { ...q.traits[rel], ...t } } }));
  return (
    <Section title="Kinds of thing and how they link"
      hint="The things you keep records about, and the relationships between them. Mark a link as required for a kind of thing to make its absence a violation. Traits (only one, carries through a chain, read the other way) are OWL characteristics: a reasoner uses them to derive facts in step 3.">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="mb-1 text-sm font-semibold">From the WFM Ontology</h3>
          {c.entityTypes.map(t => (
            <label key={t.iri} className="flex items-baseline gap-2 text-sm" title={t.definition}>
              <input type="checkbox" checked={adopted.has(t.iri)} onChange={e => set(q => ({ ...q, adopted: toggle(q.adopted, t.iri, e.target.checked) }))} />
              {t.label} <TermBadge t={t} />
            </label>
          ))}
          <h3 className="mb-1 mt-3 text-sm font-semibold">From standard vocabularies</h3>
          {STANDARD.map(t => (
            <label key={t.iri} className="flex items-baseline gap-2 text-sm" title={t.definition}>
              <input type="checkbox" checked={adopted.has(t.iri)} onChange={e => set(q => ({ ...q, adopted: toggle(q.adopted, t.iri, e.target.checked) }))} />
              {t.label} <TermBadge t={t} />
            </label>
          ))}
        </div>
        <div>
          <h3 className="mb-1 text-sm font-semibold">Relationships</h3>
          {c.relationships.map(r => (
            <div key={r.iri} className="py-0.5 text-sm">
              <label className="flex items-baseline gap-2" title={r.definition}>
                <input type="checkbox" checked={adopted.has(r.iri)} onChange={e => set(q => ({ ...q, adopted: toggle(q.adopted, r.iri, e.target.checked) }))} />
                <span>{r.domain.map(c.label).join(" / ")} <b>{r.label}</b> {r.range.map(c.label).join(" / ")}</span>
                <TermBadge t={r} />
              </label>
              {adopted.has(r.iri) && (
                <div className="flex flex-wrap gap-3 pl-6 text-xs text-slate-500">
                  required for:
                  {r.domain.map(d => (
                    <label key={d} className="flex items-center gap-1">
                      <input type="checkbox" checked={isReq(d, r.iri)} onChange={e => set(q => ({
                        ...q, required: e.target.checked ? [...q.required, { cls: d, prop: r.iri }] : q.required.filter(x => !(x.cls === d && x.prop === r.iri)),
                      }))} />{c.label(d)}
                    </label>
                  ))}
                  <span className="text-slate-300">|</span>
                  <label className="flex items-center gap-1" title="OWL functional: at most one value. Becomes sh:maxCount 1 and a single value in Gate 1.">
                    <input type="checkbox" checked={!!p.traits[r.iri]?.functional} onChange={e => trait(r.iri, { functional: e.target.checked })} />only one
                  </label>
                  <label className="flex items-center gap-1" title="OWL transitive: if A links to B and B to C, then A links to C.">
                    <input type="checkbox" checked={!!p.traits[r.iri]?.transitive} onChange={e => trait(r.iri, { transitive: e.target.checked })} />carries through a chain
                  </label>
                  <label className="flex items-center gap-1" title="OWL inverse: the same link read from the other end.">
                    read the other way:
                    <input className="input w-32 py-0 text-xs" placeholder="e.g. handles" value={p.traits[r.iri]?.inverse ?? ""} onChange={e => trait(r.iri, { inverse: e.target.value })} />
                  </label>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}

function LocalClasses() {
  const { c, p, e, set } = useApp();
  const [label, setLabel] = useState("");
  const [parent, setParent] = useState("");
  const [definition, setDefinition] = useState("");
  const parents = [...c.entityTypes, ...STANDARD, ...p.classes.map(k => ({ iri: p.base + k.id, label: k.label }))];
  const add = () => {
    if (!label.trim()) return;
    set(q => ({ ...q, classes: [...q.classes, { id: pascal(label), label: label.trim(), parent: parent || undefined, definition: definition.trim() || undefined }] }));
    setLabel(""); setParent(""); setDefinition("");
  };
  return (
    <Section title="Classes of your own" hint="For things the WFM Ontology does not cover. Give each a parent where one fits, so tools that know the parent understand yours.">
      <div className="grid gap-2 md:grid-cols-[1fr_1fr_2fr_auto]">
        <input className="input" placeholder="Name, e.g. Line of business" value={label} onChange={ev => setLabel(ev.target.value)} aria-label="Class name" />
        <select className="input" value={parent} onChange={ev => setParent(ev.target.value)} aria-label="Parent class">
          <option value="">No parent</option>
          {parents.map(x => <option key={x.iri} value={x.iri}>{x.label}</option>)}
        </select>
        <input className="input" placeholder="Definition: one sentence" value={definition} onChange={ev => setDefinition(ev.target.value)} aria-label="Definition" />
        <button className="btn-primary" disabled={!label.trim()} onClick={add}>Add class</button>
      </div>
      <ul className="text-sm">
        {p.classes.map((k, i) => (
          <li key={k.id} className="flex flex-wrap items-baseline gap-x-2 border-t border-slate-100 py-1">
            <span className="font-medium">{k.label}</span><span className="mono text-slate-400">ex:{k.id}</span>
            {k.parent && <span className="text-slate-500">is a kind of {c.label(k.parent) || e.cls(k.parent)?.label}</span>}
            <span className="muted flex-1">{k.definition}</span>
            <button className="text-xs text-danger" onClick={() => set(q => ({ ...q, classes: q.classes.filter((_, j) => j !== i) }))}>remove</button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function LocalProperties() {
  const { c, p, e, set } = useApp();
  const blank: LocalProperty = { id: "", label: "", domain: "", range: "string", required: false };
  const [d, setD] = useState<LocalProperty>(blank);
  const [values, setValues] = useState("");
  const classes = [...e.classes];
  const add = () => {
    if (!d.label.trim() || !d.domain) return;
    const vals = values.split(",").map(v => v.trim()).filter(Boolean);
    set(q => ({ ...q, properties: [...q.properties, { ...d, id: camel(d.label), label: d.label.trim(), values: vals.length ? vals : undefined }] }));
    setD(blank); setValues("");
  };
  return (
    <Section title="Properties of your own" hint="A value (a number, a date, one of a list) or a link to another class. Allowed values become a SHACL sh:in list and a Pydantic Literal.">
      <div className="grid gap-2 md:grid-cols-[1fr_1fr_1fr_1fr_auto_auto]">
        <input className="input" placeholder="Name, e.g. tenure band" value={d.label} onChange={ev => setD({ ...d, label: ev.target.value })} aria-label="Property name" />
        <select className="input" value={d.domain} onChange={ev => setD({ ...d, domain: ev.target.value })} aria-label="Belongs to">
          <option value="">Belongs to…</option>
          {classes.map(k => <option key={k.iri} value={k.iri}>{k.label}</option>)}
        </select>
        <select className="input" value={d.range} onChange={ev => setD({ ...d, range: ev.target.value })} aria-label="Value type">
          <optgroup label="A value">{DATATYPES.map(t => <option key={t} value={t}>{t}</option>)}</optgroup>
          <optgroup label="A link to">{classes.map(k => <option key={k.iri} value={k.iri}>{k.label}</option>)}</optgroup>
        </select>
        <input className="input" placeholder="Allowed values, comma separated" value={values} disabled={d.range.startsWith("http")} onChange={ev => setValues(ev.target.value)} aria-label="Allowed values" />
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={d.required} onChange={ev => setD({ ...d, required: ev.target.checked })} />required</label>
        <button className="btn-primary" disabled={!d.label.trim() || !d.domain} onClick={add}>Add</button>
      </div>
      <ul className="text-sm">
        {p.properties.map((x, i) => (
          <li key={x.id + i} className="flex flex-wrap items-baseline gap-x-2 border-t border-slate-100 py-1">
            <span>{e.cls(x.domain)?.label ?? c.label(x.domain)} <b>{x.label}</b> → {x.range.startsWith("http") ? (e.cls(x.range)?.label ?? c.label(x.range)) : x.range}</span>
            <span className="mono text-slate-400">ex:{x.id}</span>
            {x.required && <span className="chip">required</span>}
            {x.values && <span className="text-slate-500">one of: {x.values.join(", ")}</span>}
            <span className="flex-1" />
            <button className="text-xs text-danger" onClick={() => set(q => ({ ...q, properties: q.properties.filter((_, j) => j !== i) }))}>remove</button>
          </li>
        ))}
      </ul>
    </Section>
  );
}
