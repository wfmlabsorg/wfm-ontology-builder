import { useMemo, useState } from "react";
import { Parser, type Quad } from "n3";
import ontologyTtl from "../data/wfm-ontology.ttl?raw";
import { checkModel } from "../core/checks";
import { generateGate1 } from "../core/gate1";
import { checksFile, generateChecks } from "../core/queries";
import { dataQuads, ontologyQuads, toTurtle } from "../core/rdf";
import { generateShapes } from "../core/shapes";
import { runChecks, runShacl, type CheckResult, type ShaclResult } from "../core/validate";
import { Section, useApp } from "./shared";

let ontoQuads: Quad[] | null = null;
const shortIri = (base: string) => (s: string) => s.replace(base + "id/", "").replace(base, "ex:").replace("https://wfmlabs.org/ontology/", "wfm:");

export default function Guardrails() {
  const { c, p, e } = useApp();
  const findings = useMemo(() => checkModel(p, c, e), [p, c, e]);
  const shapes = useMemo(() => generateShapes(p, c, e), [p, c, e]);
  const checks = useMemo(() => generateChecks(p), [p]);
  const gate1 = useMemo(() => generateGate1(p, c, e), [p, c, e]);
  const [run, setRun] = useState<{ shacl: ShaclResult[]; sparql: CheckResult[]; at: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<"shapes" | "checks" | "json" | "py">("shapes");
  const sh = shortIri(p.base);

  const go = async () => {
    setBusy(true); setErr("");
    try {
      ontoQuads ??= new Parser().parse(ontologyTtl);
      const model = ontologyQuads(p, c, e), data = dataQuads(p, c, e).quads;
      const shacl = await runShacl(shapes.ttl, [ontoQuads, model, data]);
      const sparql = await runChecks(checks, [ontologyTtl, await toTurtle(model, p.base), await toTurtle(data, p.base)]);
      setRun({ shacl, sparql, at: new Date().toLocaleTimeString() });
    } catch (x) { setErr(String(x)); } finally { setBusy(false); }
  };

  const v = run?.shacl.filter(r => r.severity === "Violation") ?? [];
  const wn = run?.shacl.filter(r => r.severity !== "Violation") ?? [];
  const failing = run?.sparql.filter(r => r.rows.length || r.error) ?? [];

  return (
    <>
      <div className="card bg-navy text-white">
        <p className="text-sm">An agent proposes; the ontology permits. Two gates sit in the agent loop:</p>
        <div className="mt-2 grid gap-2 text-sm md:grid-cols-2">
          <div className="rounded bg-white/10 p-2"><b>Gate 1, before the tool runs.</b> Is the call well-formed? JSON Schema and Pydantic, with allowed values from your taxonomy.</div>
          <div className="rounded bg-white/10 p-2"><b>Gate 2, after the tool runs.</b> Does the data fit the shape (SHACL), and is the claim true (SPARQL)? Run here against your records.</div>
        </div>
      </div>

      <Section title={`Model checks (${findings.length})`} hint="Problems in the ontology itself, found before any data is loaded.">
        {findings.length === 0 ? <p className="text-sm text-ok">No problems found in your model.</p> : (
          <ul className="space-y-1 text-sm">{findings.map((f, i) => (
            <li key={i} className="flex gap-2"><span className={`chip ${f.severity === "Error" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>{f.severity}</span><span><b>{f.where}</b>: {f.message}</span></li>
          ))}</ul>
        )}
      </Section>

      <Section title="Run the guardrails on your records" hint={`${shapes.rules.length} SHACL rules and ${checks.length} SPARQL checks, generated from steps 1 to 3. Everything runs in this browser.`}
        right={<button className="btn-primary" onClick={go} disabled={busy}>{busy ? "Running…" : run ? "Run again" : "Run"}</button>}>
        {err && <p className="text-sm text-danger">{err}</p>}
        {run && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 text-sm">
              <span className={`chip ${v.length ? "bg-red-100 text-red-800" : "bg-green-100 text-green-800"}`}>{v.length} SHACL violations</span>
              <span className="chip bg-amber-100 text-amber-900">{wn.length} SHACL warnings</span>
              <span className={`chip ${failing.length ? "bg-amber-100 text-amber-900" : "bg-green-100 text-green-800"}`}>{failing.length} of {run.sparql.length} SPARQL checks found something</span>
              <span className="muted">at {run.at}</span>
            </div>
            {run.shacl.length > 0 && (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-slate-500"><th>Severity</th><th>Record</th><th>Value</th><th>Message</th></tr></thead>
                <tbody>{[...v, ...wn].slice(0, 200).map((r, i) => (
                  <tr key={i} className="border-t border-slate-100 align-top">
                    <td className={r.severity === "Violation" ? "text-danger" : "text-warn"}>{r.severity}</td>
                    <td className="mono">{sh(r.focus)}</td><td className="mono">{r.value ? sh(r.value) : ""}</td><td>{r.message}</td>
                  </tr>
                ))}</tbody>
              </table>
            )}
            <ul className="space-y-2">{run.sparql.map(r => (
              <li key={r.check.id} className="text-sm">
                <div className="flex gap-2"><span className={r.rows.length || r.error ? (r.check.severity === "Violation" ? "text-danger" : "text-warn") : "text-ok"}>{r.error ? "error" : r.rows.length ? `${r.rows.length} found` : "pass"}</span>
                  <b>{r.check.title}</b></div>
                <div className="muted pl-4">{r.check.why}</div>
                {r.error && <div className="mono pl-4 text-danger">{r.error}</div>}
                {r.rows.slice(0, 10).map((x, i) => <div key={i} className="mono pl-4">{sh(x.focus)}: {sh(x.detail)}</div>)}
              </li>
            ))}</ul>
          </div>
        )}
      </Section>

      <Section title="The rules, as files" hint="What you will export. Use them in your own agent loop: Pydantic or JSON Schema before a tool runs, SHACL and SPARQL after.">
        <div className="flex flex-wrap gap-1 text-sm">
          {([["shapes", "shapes.ttl (SHACL)"], ["checks", "checks.rq (SPARQL)"], ["json", "schema.json"], ["py", "models.py (Pydantic)"]] as const).map(([k, l]) => (
            <button key={k} className={tab === k ? "btn-primary" : "btn"} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
        <pre className="mono max-h-[28rem] overflow-auto rounded-md bg-slate-900 p-3 text-slate-100">
          {tab === "shapes" ? shapes.ttl : tab === "checks" ? checksFile(checks, p.name) : tab === "json" ? gate1.json : gate1.py}
        </pre>
      </Section>
    </>
  );
}
