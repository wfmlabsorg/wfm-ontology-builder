// Rules that derive facts: the rung where a reasoner states facts nobody typed in. Each rule is a
// SPARQL CONSTRUCT, the portable form of a SWRL or OWL rule, run in order so later rules see earlier ones.
import type { Catalog } from "../model/catalog";
import { WFM } from "../model/model";
import { camel, type Project } from "./project";
import { effective, type Effective } from "./schema";

export interface Rule { id: string; title: string; text: string; why: string; query: string; kind: "RDFS" | "OWL" | "Policy" }

const PRE = (base: string) => `PREFIX wfm: <${WFM}>
PREFIX ex: <${base}>
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX schema: <https://schema.org/>
`;
const W = (id: string) => `wfm:${id}`;
const R = { memberOf: "WFM-0118", basedAt: "WFM-0119", hasSkill: "WFM-0120", requiresSkill: "WFM-0121", countedAs: "WFM-0130" };
const AGENT = "WFM-0104", QUEUE = "WFM-0108";

/** Your name for the inverse of a relationship, in your namespace. */
export const inverseIri = (p: Project, rel: string) => p.base + camel(p.traits[rel]?.inverse ?? "");
export const derived = (base: string) => ({ eligibleFor: base + "eligibleFor", countsToward: base + "countsToward" });

export function generateRules(p: Project, c: Catalog, e: Effective = effective(p, c)): Rule[] {
  const has = (...ids: string[]) => ids.every(id => p.adopted.includes(WFM + id));
  const pre = PRE(p.base);
  const out: Rule[] = [];
  const classes = new Set([...e.classes.map(k => k.iri), ...e.results.map(k => k.iri)]);

  // RDFS: a link tells you what kind of thing is at each end (Coyle's "orders" example).
  const typing = e.props.filter(pr => pr.domain.length === 1 || (pr.range.length === 1 && classes.has(pr.range[0])));
  if (typing.length) out.push({
    id: "domain-range", kind: "RDFS", title: "A link tells you what kind of thing is at each end",
    text: typing.slice(0, 3).map(pr => `If X ${pr.label} Y, then X is a ${pr.domain.length === 1 ? c.label(pr.domain[0]) : "…"}${pr.range.length === 1 && classes.has(pr.range[0]) ? ` and Y is a ${e.cls(pr.range[0])?.label ?? c.label(pr.range[0])}` : ""}.`).join(" ") + (typing.length > 3 ? ` (and ${typing.length - 3} more)` : ""),
    why: "Records loaded without a type still get one, so shapes and checks apply to them.",
    query: `${pre}CONSTRUCT { ?s a ?d . ?o a ?r . } WHERE {
  VALUES (?p ?d ?r) {
${typing.map(pr => `    (<${pr.iri}> ${pr.domain.length === 1 ? `<${pr.domain[0]}>` : "UNDEF"} ${pr.range.length === 1 && classes.has(pr.range[0]) ? `<${pr.range[0]}>` : "UNDEF"})`).join("\n")}
  }
  ?s ?p ?o .
}`,
  });

  // RDFS: a thing of a subclass is also a thing of its parent.
  if (e.classes.some(k => k.parent) || e.results.length) out.push({
    id: "subclass", kind: "RDFS", title: "A thing of a narrower kind is also a thing of the broader kind",
    text: e.classes.filter(k => k.parent).slice(0, 2).map(k => `Every ${k.label} is a ${c.label(k.parent!) || e.cls(k.parent!)?.label}.`).join(" ") || "Every occupancy result is a measure result.",
    why: "Rules and checks written for the broader kind cover the narrower one without being repeated.",
    query: `${pre}CONSTRUCT { ?x a ?super . } WHERE {
  ?x a ?cls . ?cls rdfs:subClassOf+ ?super .
  FILTER (isIRI(?super) && STRSTARTS(STR(?cls), "${p.base}"))
}`,
  });

  // OWL: inverse and transitive relationships.
  for (const [rel, t] of Object.entries(p.traits)) {
    const label = e.props.find(pr => pr.iri === rel)?.label ?? c.label(rel);
    if (t.inverse?.trim()) out.push({
      id: `inverse-${camel(t.inverse)}`, kind: "OWL", title: `"${label}" read the other way is "${t.inverse}"`,
      text: `If X ${label} Y, then Y ${t.inverse} X.`,
      why: "Questions can be asked from either end without storing every fact twice.",
      query: `${pre}CONSTRUCT { ?o <${inverseIri(p, rel)}> ?s . } WHERE { ?s <${rel}> ?o . }`,
    });
    if (t.transitive) out.push({
      id: `transitive-${camel(label)}`, kind: "OWL", title: `"${label}" carries through a chain`,
      text: `If X ${label} Y and Y ${label} Z, then X ${label} Z.`,
      why: "Like Denver in Colorado in the USA: the link holds across every step.",
      query: `${pre}CONSTRUCT { ?a <${rel}> ?z . } WHERE { ?a <${rel}>/<${rel}>+ ?z . FILTER (?a != ?z) }`,
    });
  }

  // OWL, in WFM terms: parts of paid time roll up. Agent states count toward every total above their component.
  if (has(R.countedAs)) out.push({
    id: "counts-toward", kind: "OWL", title: "An agent state counts toward every total above it",
    text: "If a state is counted as Break, and Break is part of Non-productive state time, which is part of Logged-in time, then the state counts toward Break and toward every total above it.",
    why: "Part-of is transitive. Any report at any level of the time tree can be traced to the states that make it up.",
    query: `${pre}CONSTRUCT { ?state ex:countsToward ?total . } WHERE {
  ?state ${W(R.countedAs)} ?c . ?c wfm:partOf* ?total .
}`,
  });

  // Policy: eligibility is a filter, never a weight.
  if (has(R.hasSkill, R.requiresSkill)) out.push({
    id: "eligible", kind: "Policy", title: "An agent is eligible for a queue when they hold every skill it requires",
    text: "If a queue requires skills S1…Sn and an agent has all of them, then the agent is eligible for the queue.",
    why: "A hard constraint is never a weight: routing and planning can use eligibility as a filter before anything is optimised.",
    query: `${pre}CONSTRUCT { ?agent ex:eligibleFor ?queue . } WHERE {
  ?agent a/rdfs:subClassOf* ${W(AGENT)} . ?queue a ${W(QUEUE)} .
  FILTER EXISTS { ?queue ${W(R.requiresSkill)} ?any }
  FILTER NOT EXISTS { ?queue ${W(R.requiresSkill)} ?skill . FILTER NOT EXISTS { ?agent ${W(R.hasSkill)} ?skill } }
}`,
  });

  // Policy: an agent with no site of their own sits where their team is.
  if (has(R.memberOf, R.basedAt)) out.push({
    id: "home-site", kind: "Policy", title: "An agent with no site of their own is based where their team is",
    text: "If an agent is a member of a team, the team is based at a site, and the agent has no site recorded, then the agent is based at that site.",
    why: "Fills a common gap in agent records without anyone typing it, and says so: the fact is marked as inferred.",
    query: `${pre}CONSTRUCT { ?a ${W(R.basedAt)} ?site . } WHERE {
  ?a ${W(R.memberOf)} ?t . ?t ${W(R.basedAt)} ?site .
  FILTER NOT EXISTS { ?a ${W(R.basedAt)} ?x }
}`,
  });

  return out;
}

/** The rules you have switched on. */
export const activeRules = (p: Project, rules: Rule[]) => rules.filter(r => !p.rulesOff.includes(r.id));

export function rulesFile(rules: Rule[], name: string): string {
  return `# Rules for ${name}, generated by the WFM Ontology Builder.
# Each rule derives new facts (a SPARQL CONSTRUCT, the portable form of a SWRL or OWL rule).
# Run them in order over my-ontology.ttl, data.ttl and the WFM Ontology; add what each returns before the next.
` + rules.map(r => `\n# ---- ${r.id} (${r.kind}): ${r.title}\n# ${r.text}\n# Why: ${r.why}\n${r.query}\n`).join("");
}
