// Runs the guardrails in the browser: SHACL shapes over your records, then the SPARQL checks.
// The data graph holds the WFM Ontology, your model and your records, so links into the vocabulary resolve.
import { DataFactory, Parser, Store, type Quad } from "n3";
import type { Check } from "./queries";
import type { Rule } from "./rules";

export interface ShaclResult { focus: string; path?: string; value?: string; message: string; severity: "Violation" | "Warning" | "Info" }
export interface CheckResult { check: Check; rows: { focus: string; detail: string }[]; error?: string }

const SH = "http://www.w3.org/ns/shacl#";

export async function runShacl(shapesTtl: string, graphs: Quad[][]): Promise<ShaclResult[]> {
  const { Validator } = await import("shacl-engine");
  const shapes = new Store(new Parser().parse(shapesTtl));
  const data = new Store();
  for (const g of graphs) data.addQuads(g);
  const factory = { ...DataFactory, dataset: (qs?: Quad[]) => new Store(qs) };
  const report = await new Validator(shapes, { factory }).validate({ dataset: data });
  // shacl-engine's report objects carry RDF/JS terms.
  return (report.results as Array<Record<string, any>>).map(r => ({
    focus: r.focusNode?.value ?? "",
    path: r.path?.[0]?.predicates?.[0]?.value,
    value: r.value?.value,
    message: (r.message?.[0]?.value as string) ?? "Does not fit the shape.",
    severity: (r.severity?.value ?? SH + "Violation").replace(SH, "") as ShaclResult["severity"],
  }));
}

type Ox = { Store: new () => { load(data: string, o: { format: string }): void; query(q: string): unknown } };
let ox: Promise<Ox> | null = null;
/** Loads Oxigraph once. In the browser it is WebAssembly that must be started; under Bun it is ready. */
function oxigraph(): Promise<Ox> {
  return ox ??= import("oxigraph").then(async (m: any) => { if (typeof m.default === "function") await m.default(); return m as Ox; });
}

export async function runChecks(checks: Check[], turtle: string[]): Promise<CheckResult[]> {
  const { Store: OxStore } = await oxigraph();
  const st = new OxStore();
  for (const t of turtle) st.load(t, { format: "text/turtle" });
  return checks.map(check => {
    try {
      const rows = (st.query(check.query) as Map<string, { value: string }>[]).map(b => ({ focus: b.get("focus")?.value ?? "", detail: b.get("detail")?.value ?? "" }));
      return { check, rows };
    } catch (e) { return { check, rows: [], error: String(e) }; }
  });
}

export interface Fact { s: string; p: string; o: string }
export interface RuleResult { rule: Rule; facts: Fact[]; error?: string }

/** Runs each rule in order and adds what it derives, so later rules build on earlier ones.
 *  Only facts not already stated are reported: stated versus inferred. */
export async function runRules(rules: Rule[], turtle: string[]): Promise<RuleResult[]> {
  const { Store: OxStore } = await oxigraph();
  const st = new OxStore() as unknown as { load(d: string, o: { format: string }): void; query(q: string): unknown; has(q: unknown): boolean; add(q: unknown): void };
  for (const t of turtle) st.load(t, { format: "text/turtle" });
  return rules.map(rule => {
    try {
      const quads = st.query(rule.query) as Array<{ subject: { value: string }; predicate: { value: string }; object: { value: string } }>;
      const fresh = quads.filter(q => !st.has(q));
      const seen = new Set<string>(), facts: Fact[] = [];
      for (const q of fresh) {
        const k = `${q.subject.value} ${q.predicate.value} ${q.object.value}`;
        if (seen.has(k)) continue; seen.add(k);
        st.add(q); facts.push({ s: q.subject.value, p: q.predicate.value, o: q.object.value });
      }
      return { rule, facts };
    } catch (e) { return { rule, facts: [], error: String(e) }; }
  });
}
