// The data end of the model: where each quantity lives in your own tables, and a question answered.
import { COLUMN_OK, TABLE_OK, measureSql, needs } from "../core/overlay";
import { demoAnswer } from "../core/demo";
import { Section, TermBadge, plain, useApp } from "./shared";

/** Optional: name the table and column that hold each quantity your calculations need. */
export function YourTables({ only }: { only?: string } = {}) {
  const { c, p, set } = useApp();
  // On the guided path only the quantities of one measure are asked for.
  const rows = needs(p, c).filter(r => !only || r.usedBy.includes(only));
  const at = (term: string) => p.columns.find(x => x.term === term);
  const upd = (term: string, k: "table" | "column", v: string) => set(q => {
    const cur = { term, table: "", column: "", ...q.columns.find(x => x.term === term), [k]: v };
    const rest = q.columns.filter(x => x.term !== term);
    return { ...q, columns: cur.table.trim() || cur.column.trim() ? [...rest, cur] : rest };
  });
  const done = rows.filter(r => { const m = at(r.term); return m && TABLE_OK.test(m.table.trim()) && COLUMN_OK.test(m.column.trim()); }).length;
  const body = (<>
      {rows.length === 0 && <p className="muted">Choose a calculation for a measure in step 2 first. The quantities it is made of will be listed here.</p>}
      {rows.length > 0 && (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-1">Quantity</th><th>Used by</th><th>Table</th><th>Column</th></tr></thead>
          <tbody>
            {rows.map(r => {
              const t = c.byIri.get(r.term)!, m = at(r.term);
              const badTable = !!m?.table.trim() && !TABLE_OK.test(m.table.trim()), badColumn = !!m?.column.trim() && !COLUMN_OK.test(m.column.trim());
              return (
                <tr key={r.term} className="border-t border-slate-100 align-top">
                  <td className="py-1" title={t.definition}><span className="font-medium">{t.label}</span> <TermBadge t={t} /></td>
                  <td className="text-slate-600">{r.usedBy.join(", ")}</td>
                  <td><input className={`input py-0.5 ${badTable ? "border-danger" : ""}`} placeholder="e.g. agent_time" value={m?.table ?? ""} onChange={ev => upd(r.term, "table", ev.target.value)} aria-label={`Table that holds ${t.label}`} /></td>
                  <td><input className={`input py-0.5 ${badColumn ? "border-danger" : ""}`} placeholder="e.g. talk_seconds" value={m?.column ?? ""} onChange={ev => upd(r.term, "column", ev.target.value)} aria-label={`Column that holds ${t.label}`} />
                    {(badTable || badColumn) && <div className="text-xs text-danger">Use the plain name as the database has it: letters, digits and underscores, with a schema in front of the table if there is one.</div>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
  </>);
  if (only) return body;
  return (
    <Section title={`Where it lives in your data (optional) (${done} of ${rows.length})`}
      hint="For each quantity your calculations use, name the table and the column that hold it. You only type names: the builder connects to nothing and reads no data. If you do not know them, skip this and hand the export to whoever looks after your data. With names in place, step 5 adds two files an AI agent or a data team can use: the SQL for each measure computed your way, and a comment for each column that says what it means.">
      {body}
    </Section>
  );
}

/** The answer stage, on made-up numbers: each measure worked your way, and the standard way where they differ. */
export function TryQuestion({ only }: { only?: string } = {}) {
  const { c, p } = useApp();
  const asked = c.measures.filter(m => (!only || m.iri === only) && p.adopted.includes(m.iri) && c.variants.has(p.variants[m.iri] ?? ""));
  const names = (xs: string[]) => xs.length;
  const body = (<>
      {asked.length === 0 && <p className="muted">Adopt a measure in step 2 to see it answered.</p>}
      <ul className="divide-y divide-slate-100 text-sm">
        {asked.map(m => {
          const v = c.variants.get(p.variants[m.iri])!, a = demoAnswer(c, v), s = measureSql(c, p, v);
          const std = v.local && v.basedOn ? c.variants.get(v.basedOn) : undefined, b = std ? demoAnswer(c, std) : undefined;
          const unit = v.unit ? c.label(v.unit) : "";
          return (
            <li key={m.iri} className="space-y-1 py-2">
              <div className="font-medium">“What was {m.label.toLowerCase()} last week?”</div>
              <div className="text-slate-600">Computed as: {v.label} <TermBadge t={v} />{v.local && <span className="chip ml-1 bg-amber-100 text-amber-800">yours</span>}</div>
              {a ? <div>Answer on the invented week: <b>{a.text}</b>{unit && !a.text.endsWith("%") && <span className="text-slate-500"> ({plain(unit)})</span>}
                  <span className="text-slate-500"> = {a.top.toLocaleString("en-US")} ÷ {a.bottom.toLocaleString("en-US")}, from {names(v.numerator)} {names(v.numerator) === 1 ? "quantity" : "quantities"} on top and {names(v.denominator)} underneath</span></div>
                : <div className="text-slate-500">This calculation is given by a formula, so the worked example does not run it.</div>}
              {a && b && std && <div className="rounded bg-amber-50 p-2 text-amber-900">The standard calculation ({std.id}) gives <b>{b.text}</b> on the same week. The gap of {Math.abs((a.value - b.value) * (a.text.endsWith("%") ? 100 : 1)).toFixed(a.text.endsWith("%") ? 1 : 2)}{a.text.endsWith("%") ? " points" : ""} is the difference in definition, not in performance: say which one a figure uses whenever you share it.</div>}
              {s.sql ? <pre className="mono overflow-x-auto rounded bg-slate-50 p-2 text-xs">{s.sql}</pre>
                : a && <div className="text-xs text-slate-500">{s.why ? `No SQL is written for it: ${s.why}.` : `Name a column above for ${s.missing.map(c.label).join(", ")} to see the SQL in your own names.`}</div>}
            </li>
          );
        })}
      </ul>
  </>);
  if (only) return body;
  return (
    <Section title="Ask a question (a worked example)"
      hint="What an AI agent does with your model: it reads the calculation you chose, writes SQL that follows it, and reports the number. The figures here come from one invented week at an invented contact centre, the same for everyone. They show the arithmetic; they are not a benchmark, and none of your data is used.">
      {body}
    </Section>
  );
}
