// Gate 1: "Is the call well-formed?" A JSON Schema and matching Pydantic models, with allowed values
// read from your taxonomy. Check a tool call's arguments against these before the tool runs.
import type { Catalog } from "../model/catalog";
import { withHybrids } from "./hybrid";
import { boundsText, PROPORTION, valueBounds } from "../model/catalog";
import type { Datatype, Project } from "./project";
import { exactLabels } from "./project";
import { VOCAB_CLASSES, effective, type EClass, type EProp, type Effective } from "./schema";

const JSON_TYPE: Record<Datatype, object> = {
  string: { type: "string" }, integer: { type: "integer" }, decimal: { type: "number" },
  boolean: { type: "boolean" }, date: { type: "string", format: "date" },
};
const PY_TYPE: Record<Datatype, string> = { string: "str", integer: "int", decimal: "float", boolean: "bool", date: "date" };

/** The words a link into the vocabulary may use: WFM ids, and your own labels for those terms. */
function vocabValues(p: Project, c: Catalog, e: Effective, range: string): string[] {
  const kind = range.replace(/^.*\//, "");
  const allowed = e.adoptedOfKind(kind);
  const pool = allowed.length ? allowed : [...c.byIri.values()].filter(t => t.kind === kind).map(t => t.iri);
  const ids = pool.map(i => c.byIri.get(i)!.id);
  const labels = exactLabels(p).filter(l => pool.includes(l.term)).map(l => l.text);
  return [...new Set([...labels, ...ids])];
}

interface Field { name: string; json: Record<string, unknown>; py: string; required: boolean; description: string; minLength?: boolean }

function fields(p: Project, c: Catalog, e: Effective, k: EClass): Field[] {
  const out: Field[] = [
    { name: "id", json: { type: "string", minLength: 1 }, py: "str", required: true, description: "Identifier of the record." },
    { name: "label", json: { type: "string" }, py: "Optional[str] = None", required: false, description: "A name people can read." },
  ];
  for (const pr of e.propsOf(k.iri)) out.push(field(p, c, e, pr));
  return out;
}

function field(p: Project, c: Catalog, e: Effective, pr: EProp): Field {
  const description = pr.datatype ? pr.label : `${pr.label}: identifier of a ${pr.range.map(r => c.label(r)).join(" or ")}`;
  let json: Record<string, unknown>, py: string;
  if (pr.datatype) {
    json = pr.values ? { ...JSON_TYPE[pr.datatype], enum: pr.values } : { ...JSON_TYPE[pr.datatype] };
    py = pr.values ? `Literal[${pr.values.map(v => JSON.stringify(v)).join(", ")}]` : PY_TYPE[pr.datatype];
  } else {
    const vocab = pr.range.find(r => VOCAB_CLASSES.has(r));
    if (vocab) { const vals = vocabValues(p, c, e, vocab); json = { type: "string", enum: vals }; py = `Literal[${vals.map(v => JSON.stringify(v)).join(", ")}]`; }
    else { json = { type: "string" }; py = "str"; }
  }
  // Relationships may hold several values, unless marked functional; local properties hold one.
  const many = pr.source === "wfm" && !pr.datatype && !p.traits[pr.iri]?.functional;
  if (many) { json = { type: "array", items: json, ...(pr.required ? { minItems: 1 } : {}) }; py = `List[${py}]`; }
  if (!pr.required) py = many ? `${py} = []` : `Optional[${py}] = None`;
  return { name: pr.name, json, py, required: pr.required, description, minLength: many && pr.required };
}

export function generateGate1(p: Project, c: Catalog, e: Effective = effective(p, c)): { json: string; py: string } {
  c = withHybrids(c, p);
  const defs: Record<string, unknown> = {};
  const py: string[] = [];
  for (const k of e.classes) {
    const fs = fields(p, c, e, k);
    defs[k.name] = {
      title: k.label, description: k.definition, type: "object", additionalProperties: false,
      properties: Object.fromEntries(fs.map(f => [f.name, { ...f.json, description: f.description }])),
      required: fs.filter(f => f.required).map(f => f.name),
    };
    py.push(`class ${k.name}(BaseModel):
    """${(k.definition || k.label).replace(/"""/g, "'")}"""
    model_config = ConfigDict(extra="forbid")
${fs.map(f => `    ${f.name}: ${f.required && !f.py.includes("=") ? `${f.py} = Field(...${f.minLength ? ", min_length=1" : ""}, description=${JSON.stringify(f.description)})` : f.py}`).join("\n")}
`);
  }
  for (const k of e.results) {
    const v = c.variants.get(k.variant!)!;
    const prop = v.unit === PROPORTION, b = valueBounds(v);
    const tg = p.targets[k.variant!];
    defs[k.name] = {
      title: k.label, description: k.definition, type: "object", additionalProperties: false,
      properties: {
        variant: { const: v.id, description: "The way this result was computed. Only the one you adopted is allowed." },
        value: { type: "number", ...(b.min !== undefined ? { minimum: b.min } : {}), ...(b.max !== undefined ? { maximum: b.max } : {}), description: prop ? `A proportion${boundsText(b) || ", which may be negative"}.` : "The reported value." },
        on: { type: "string", description: "Identifier of the record the result is for." },
        period: { type: "string", description: "The period the result covers." },
        by: { type: "string", description: "Who or what produced it: a person, a team or an AI agent. Mark software with (AI)." },
      },
      required: ["variant", "value"],
      ...(tg && (tg.min !== undefined || tg.max !== undefined) ? { "x-target-band": tg } : {}),
    };
    py.push(`class ${k.name}(BaseModel):
    """${k.definition}"""
    model_config = ConfigDict(extra="forbid")
    variant: Literal[${JSON.stringify(v.id)}] = ${JSON.stringify(v.id)}
    value: float = Field(...${b.min !== undefined ? `, ge=${b.min}` : ""}${b.max !== undefined ? `, le=${b.max}` : ""})
    on: Optional[str] = None
    period: Optional[str] = None
    by: Optional[str] = None  # who or what produced it; mark software with (AI)
`);
  }
  // Every word in your vocabulary, for checking free-text arguments.
  const vocabulary = [...new Set(p.labels.map(l => l.text))];
  if (vocabulary.length) defs["Vocabulary"] = { title: "Your vocabulary", description: "Words your operation uses, each tied to a defined term.", enum: vocabulary };

  const json = JSON.stringify({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: p.base + "schema.json",
    title: `${p.name}: allowed shapes for tool calls`,
    description: "Gate 1. Generated by the WFM Ontology Builder from your taxonomy and model.",
    $defs: defs,
  }, null, 2);

  const head = `"""Pydantic models for ${p.name}, generated by the WFM Ontology Builder.

Gate 1 of an agent loop: validate a tool call's arguments with these before the tool runs.
Allowed values come from your taxonomy; result ranges come from the measures you adopted.
"""
from datetime import date
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field
${vocabulary.length ? `\nVocabulary = Literal[${vocabulary.map(v => JSON.stringify(v)).join(", ")}]\n` : ""}

`;
  return { json, py: head + py.join("\n\n") };
}
