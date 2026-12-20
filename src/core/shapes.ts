// Gate 2, part one: SHACL shapes. "Does the data fit the shape?" Generated from your model, written as
// readable Turtle with a comment on each rule, and run in the browser against your records.
import type { Catalog } from "../model/catalog";
import { withHybrids } from "./hybrid";
import { boundsText, valueBounds } from "../model/catalog";
import type { Project } from "./project";
import { slug } from "./project";
import { VOCAB_CLASSES, effective, resultProps, type Effective } from "./schema";

const lit = (s: string) => JSON.stringify(s);
const num = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const iri = (s: string) => `<${s}>`;
// Provenance: a record an agent cannot trace to a source is a claim nobody can check.
const PROVENANCE = (label: string) => `    sh:property [ sh:path prov:wasDerivedFrom ; sh:minCount 1 ; sh:nodeKind sh:IRI ;
        sh:message ${lit(`Every ${label} must say where it came from (prov:wasDerivedFrom).`)} ]`;

export interface ShapeRule { shape: string; about: string; rule: string; severity: "Violation" | "Warning" }

export function generateShapes(p: Project, c: Catalog, e: Effective = effective(p, c)): { ttl: string; rules: ShapeRule[] } {
  c = withHybrids(c, p);
  const rules: ShapeRule[] = [];
  const blocks: string[] = [];
  const shapeIri = (name: string) => iri(p.base + "shape/" + name);

  for (const k of e.classes) {
    const props = e.propsOf(k.iri);
    const ps: string[] = [];
    const sname = slug(k.label);
    // Every record should carry a name people can read.
    ps.push(`    sh:property [ sh:path rdfs:label ; sh:minCount 1 ; sh:severity sh:Warning ;
        sh:message ${lit(`Every ${k.label} should have a name.`)} ]`);
    rules.push({ shape: sname, about: k.label, rule: "has a name", severity: "Warning" });
    ps.push(PROVENANCE(k.label));
    rules.push({ shape: sname, about: k.label, rule: "says where it came from (prov:wasDerivedFrom)", severity: "Violation" });
    for (const pr of props) {
      const parts: string[] = [`sh:path ${iri(pr.iri)}`];
      const said: string[] = [];
      if (pr.required) { parts.push("sh:minCount 1"); said.push("is required"); }
      if (p.traits[pr.iri]?.functional) { parts.push("sh:maxCount 1"); said.push("has at most one value"); }
      if (pr.datatype) {
        parts.push(`sh:datatype xsd:${pr.datatype}`); said.push(`is a ${pr.datatype}`);
        if (pr.values) { parts.push(`sh:in ( ${pr.values.map(v => lit(v)).join(" ")} )`); said.push(`is one of ${pr.values.join(", ")}`); }
      } else if (pr.range.length) {
        const vocab = pr.range.filter(r => VOCAB_CLASSES.has(r));
        if (pr.range.length === 1) parts.push(`sh:class ${iri(pr.range[0])}`);
        else parts.push(`sh:or ( ${pr.range.map(r => `[ sh:class ${iri(r)} ]`).join(" ")} )`);
        said.push(`points to a ${pr.range.map(r => c.label(r)).join(" or ")}`);
        // A link into the vocabulary must use a term you adopted: your taxonomy is the allowed list.
        for (const v of vocab) {
          const allowed = e.adoptedOfKind(v.replace(/^.*\//, ""));
          if (allowed.length) { parts.push(`sh:in ( ${allowed.map(iri).join(" ")} )`); said.push(`uses only the ${c.label(v).toLowerCase()}s you adopted`); }
        }
      }
      const msg = `${k.label}: "${pr.label}" ${said.join(", ")}.`;
      ps.push(`    sh:property [ ${parts.join(" ;\n        ")} ;\n        sh:message ${lit(msg)} ]`);
      rules.push({ shape: sname, about: `${k.label} → ${pr.label}`, rule: said.join(", "), severity: "Violation" });
    }
    blocks.push(`# ${k.label}: ${k.source === "local" ? "a class of your own" : k.source === "wfm" ? "from the WFM Ontology" : "from a standard vocabulary"}.
${shapeIri(sname)} a sh:NodeShape ;
    sh:targetClass ${iri(k.iri)} ;
${ps.join(" ;\n")} .`);
  }

  const r = resultProps(p.base);
  for (const k of e.results) {
    const v = c.variants.get(k.variant!);
    const sname = slug(k.name);
    const valueParts = ["sh:path " + iri(r.value), "sh:minCount 1", "sh:maxCount 1", "sh:datatype xsd:decimal"];
    let said = "has exactly one decimal value";
    const b = v ? valueBounds(v) : {};
    if (b.min !== undefined) valueParts.push(`sh:minInclusive ${b.min.toFixed(1)}`);
    if (b.max !== undefined) valueParts.push(`sh:maxInclusive ${b.max.toFixed(1)}`);
    said += boundsText(b);
    blocks.push(`# ${k.label}. Computed as: ${c.label(k.variant!)} (${v?.id ?? ""}).
${shapeIri(sname)} a sh:NodeShape ;
    sh:targetClass ${iri(k.iri)} ;
    sh:property [ ${valueParts.join(" ;\n        ")} ;
        sh:message ${lit(`${k.label} ${said}.`)} ] ;
    sh:property [ sh:path ${iri(r.variant)} ; sh:minCount 1 ; sh:hasValue ${iri(k.variant!)} ;
        sh:message ${lit(`${k.label} must state the way it was computed, and it must be the one you adopted (${v?.id ?? ""}).`)} ] ;
    sh:property [ sh:path ${iri(r.on)} ; sh:nodeKind sh:IRI ;
        sh:message ${lit(`${k.label} must point at a record, not free text.`)} ] ;
${PROVENANCE(k.label)} ;
    sh:property [ sh:path prov:wasAttributedTo ; sh:minCount 1 ; sh:nodeKind sh:IRI ; sh:severity sh:Warning ;
        sh:message ${lit(`${k.label} should say who or what produced it: a person, a team or an AI agent.`)} ] .`);
    rules.push({ shape: sname, about: k.label, rule: said, severity: "Violation" });
    rules.push({ shape: sname, about: k.label, rule: `states it was computed as ${v?.id}`, severity: "Violation" });
    rules.push({ shape: sname, about: k.label, rule: "says where it came from", severity: "Violation" });
    rules.push({ shape: sname, about: k.label, rule: "says who or what produced it (prov:wasAttributedTo)", severity: "Warning" });
    const tg = p.targets[k.variant!];
    if (tg && (tg.min !== undefined || tg.max !== undefined)) {
      const b = [tg.min !== undefined ? `sh:minInclusive ${num(tg.min)}` : "", tg.max !== undefined ? `sh:maxInclusive ${num(tg.max)}` : ""].filter(Boolean);
      const band = `${tg.min ?? "…"} to ${tg.max ?? "…"}`;
      blocks.push(`# Target band for ${k.label}: outside it is a warning, not an error.
${shapeIri(sname + "-target")} a sh:NodeShape ;
    sh:targetClass ${iri(k.iri)} ;
    sh:property [ sh:path ${iri(r.value)} ; ${b.join(" ; ")} ; sh:severity sh:Warning ;
        sh:message ${lit(`${k.label} is outside your target band (${band}).`)} ] .`);
      rules.push({ shape: sname + "-target", about: k.label, rule: `within target band ${band}`, severity: "Warning" });
    }
  }

  const head = `# SHACL shapes for ${p.name}, generated by the WFM Ontology Builder.
# Gate 2 of an agent loop: run these over what a tool returns before the agent may use it.
# Validate with any SHACL engine, for example: pyshacl -s shapes.ttl -e my-ontology.ttl data.ttl
@prefix sh:   <http://www.w3.org/ns/shacl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .
@prefix wfm:  <https://wfmlabs.org/ontology/> .
@prefix prov: <http://www.w3.org/ns/prov#> .
@prefix ex:   <${p.base}> .

`;
  const eligibility = `
# A pattern to adapt: a hard eligibility rule. "A hard constraint is never a weight."
# An agent may handle a queue only if they hold every skill the queue requires. Expressed as a SPARQL
# check (see checks.rq) because it compares two paths; SHACL-SPARQL engines can run it as sh:sparql.
`;
  return { ttl: head + blocks.join("\n\n") + "\n" + eligibility, rules };
}
