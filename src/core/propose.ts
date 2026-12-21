// Proposing a calculation of your own to the WFM Ontology. The builder writes the text of a public
// issue and a link that opens it ready to send; nothing is sent from here. A person reads it first,
// because the issue is public and the calculation's name and wording are their own.
import type { Catalog } from "../model/catalog";
import { WFM } from "../model/model";
import { hybridDiff, hybridFindings } from "./hybrid";
import type { Hybrid } from "./project";

export const UPSTREAM_ISSUES = "https://github.com/wfmlabsorg/wfm-ontology/issues/new";

export interface Proposal { title: string; body: string; url: string }

/** True when a calculation is worth proposing: it is sound, and it is not already a standard one. */
/** A calculation joined from someone else is theirs to propose, not yours. */
export const canPropose = (c: Catalog, h: Hybrid) => !h.origin && hybridFindings(c, h).length === 0;

export function proposal(cat: Catalog, h: Hybrid): Proposal {
  const c = cat.standard ?? cat, from = c.variants.get(h.basedOn);
  if (!from) throw new Error("The calculation it starts from is not in this builder's copy of the WFM Ontology.");
  const measure = c.byIri.get(from.measure)!, d = hybridDiff(c, h);
  const id = (iri: string) => c.byIri.get(iri)?.id ?? iri;
  const list = (xs: string[]) => xs.length ? xs.map(q => `- ${c.label(q)} (${id(q)})`).join("\n") : "- none";
  const change = (s: { added: string[]; removed: string[] }) =>
    [s.added.length ? `adds ${s.added.map(q => `${c.label(q)} (${id(q)})`).join(", ")}` : "", s.removed.length ? `leaves out ${s.removed.map(q => `${c.label(q)} (${id(q)})`).join(", ")}` : ""].filter(Boolean).join("; ") || "no change";
  const wfm = (iri: string) => iri.startsWith(WFM) ? "wfm:" + iri.slice(WFM.length) : `<${iri}>`;
  const title = `Proposed calculation for ${measure.label}: ${h.label}`;
  const body = `## Proposed calculation

**Measure:** ${measure.label} (${measure.id})
**Name:** ${h.label}
**Starts from:** ${from.label} (${from.id})

## How it differs from ${from.id}

- On top (numerator): ${change(d.numerator)}
- Underneath (denominator): ${change(d.denominator)}

## What it counts

On top:
${list(h.numerator)}

Underneath:
${list(h.denominator)}
${h.definition?.trim() ? `\n## Definition as we use it\n\n${h.definition.trim()}\n` : ""}
## Why it should be a standard calculation

<!-- Say who computes it this way and why. A public source helps most: a published definition, a standard, a vendor's documentation. -->

## Public source

<!-- A link anyone can open. The ontology records a source for every calculation. -->

## Draft in the ontology's form

\`\`\`turtle
wfm:WFM-nnnn a wfm:MeasureVariant;
    wfm:status "draft";
    wfm:unit ${from.unit ? wfm(from.unit) : "wfm:Proportion"};
    wfm:variantOf ${wfm(from.measure)};
    skos:prefLabel ${JSON.stringify(`${measure.label}: ${h.label}`)}@en;
    wfm:numeratorIncludes ${h.numerator.map(wfm).join(", ")};
    wfm:denominatorIncludes ${h.denominator.map(wfm).join(", ")}.
\`\`\`

Written with the WFM Ontology Builder (https://ontobuilder.wfmlabs.com).
`;
  return { title, body, url: `${UPSTREAM_ISSUES}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}` };
}
