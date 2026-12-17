import ModelGraphView from "./ModelGraph";
import { useState } from "react";
import { DIRECTION_LABEL, PROPORTION, STANDARD } from "../model/catalog";
import { DATATYPES, pascal, camel, type LocalProperty } from "../core/project";
import { Section, TermBadge, toggle, useApp } from "./shared";

export default function ModelStep() {
  return (<><Measures /><Things /><LocalClasses /><LocalProperties /><ModelGraphView /></>);
}

function Measures() {
  const { c, p, set } = useApp();
  const adopted = new Set(p.adopted);
  const names = (xs: string[]) => xs.map(c.label).join(" + ") || "—";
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
                  {m.variants.map(v => (
                    <label key={v.iri} className="flex items-start gap-2 rounded p-1 text-sm hover:bg-white">
                      <input type="radio" name={m.iri} className="mt-1" checked={chosen === v.iri} onChange={() => set(q => ({ ...q, variants: { ...q.variants, [m.iri]: v.iri } }))} />
                      <div>
                        <div><span className="font-medium">{v.label.split(":").slice(1).join(":").trim() || v.label}</span> <TermBadge t={v} />
                          {v.recommended && <span className="chip ml-1 bg-green-100 text-green-800">recommended</span>}</div>
                        {v.numerator.length > 0 ? (
                          <div className="mono text-slate-500">({names(v.numerator)}) ÷ ({names(v.denominator)})</div>
                        ) : v.formula.length > 0 ? <div className="mono text-slate-500">{v.formula[0]}</div> : <div className="text-xs text-slate-500">{v.definition}</div>}
                        {v.recommended && v.recommendedReason && chosen === v.iri && <div className="text-xs text-slate-500">Why: {v.recommendedReason}</div>}
                      </div>
                    </label>
                  ))}
                  {chosen && <TargetBand variant={chosen} proportion={c.variants.get(chosen)?.unit === PROPORTION} />}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function TargetBand({ variant, proportion }: { variant: string; proportion: boolean }) {
  const { p, set } = useApp();
  const t = p.targets[variant] ?? {};
  const upd = (k: "min" | "max", v: string) => set(q => {
    const cur = { ...(q.targets[variant] ?? {}) };
    if (v === "") delete cur[k]; else cur[k] = Number(v);
    return { ...q, targets: { ...q.targets, [variant]: cur } };
  });
  return (
    <div className="flex items-center gap-2 pt-1 text-sm">
      <span className="text-slate-500">Target band (a warning, not an error){proportion ? ", as a proportion 0–1" : ""}:</span>
      <input className="input w-20" type="number" step="0.01" placeholder="min" value={t.min ?? ""} onChange={e => upd("min", e.target.value)} aria-label="Target minimum" />
      <span>to</span>
      <input className="input w-20" type="number" step="0.01" placeholder="max" value={t.max ?? ""} onChange={e => upd("max", e.target.value)} aria-label="Target maximum" />
    </div>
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
          <li key={k.id} className="flex items-baseline gap-2 border-t border-slate-100 py-1">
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
          <li key={x.id + i} className="flex items-baseline gap-2 border-t border-slate-100 py-1">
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
