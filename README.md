# WFM Ontology Builder

Build your workforce-management ontology in the browser, on top of the public
[WFM Ontology](https://github.com/wfmlabsorg/wfm-ontology), and get the guardrails your AI agents
need out of it.

**Taxonomy → ontology → knowledge graph → guardrails.** A taxonomy gives you a controlled vocabulary.
An ontology adds classes, properties and relationships. A knowledge graph holds the facts. Guardrails
check those facts and anything an agent claims about them. Each step builds on the one before.

Nothing leaves your browser. The project is saved in local storage, CSV files are read on your
machine, and there is no AI and no server. Matching is by keyword: it finds words, not meaning.

## The four steps

| Step | You do | You get |
|---|---|---|
| 1. Taxonomy | Describe your operation and adopt the WFM terms it matches. Tie your own words and codes ("AUX 3", "Wrap") to the terms they mean. Tick the parts of paid time you track. | A SKOS vocabulary: your words, each with `skos:exactMatch` to a defined term. |
| 2. Ontology | For each measure, pick the calculation you actually compute (13 measures, 53 published calculations). Adopt kinds of thing and relationships. Add your own classes and properties. | An OWL/RDFS model that imports the WFM Ontology. |
| 3. Knowledge graph | Upload CSV tables and map their columns. Links may name a row of another table, a WFM id, or one of your words. | Your records as RDF, and a graph of how your classes connect. |
| 4. Guardrails | Run them. | SHACL shapes, SPARQL checks, a JSON Schema and Pydantic models, all generated from steps 1 to 3 and run in the browser. |

Where the guardrails go in an agent loop:

- **Gate 1, before a tool runs: is the call well-formed?** `models.py` / `schema.json`. Allowed values come
  from your taxonomy, ranges from the measures you adopted.
- **Gate 2, after a tool runs: does the data fit the shape, and is the claim true?** `shapes.ttl` (SHACL)
  and `checks.rq` (SPARQL), run over what the tool returned before the agent may use it.

Examples of generated rules:

- An occupancy result must lie between 0 and 1.
- A result must state which calculation produced it, and that must be the one you adopted.
- An agent state must be counted as a time component you track.
- No contact may be handled by an agent without the skill its queue requires.
- A word may not mean two things.

## Export

`my-ontology.ttl`, `data.ttl`, `shapes.ttl`, `checks.rq`, `schema.json`, `models.py` and `project.json`,
singly or as one zip. These are standard formats. For example:

```sh
pyshacl -s shapes.ttl -e my-ontology.ttl data.ttl
```

## Develop

```sh
bun install
bun run dev          # local dev server
bun test             # core generators, the example project end to end, and a UI smoke test
bun run typecheck
bun run build        # static site in dist/, deployed by Netlify
bun run sync-ontology ../wfm-ontology origin/main   # refresh the pinned ontology copy
```

The ontology is pinned in `src/data/wfm-ontology.ttl`; `src/data/SOURCE.md` names the commit.
`src/model/model.ts` is a browser-safe port of `wfm-ontology/tools/model.ts`, so keep it in step
with upstream.

Libraries:

- [n3](https://github.com/rdfjs/N3.js) for Turtle
- [shacl-engine](https://github.com/rdf-ext/shacl-engine) for SHACL
- [Oxigraph](https://github.com/oxigraph/oxigraph) for SPARQL, loaded only when you run the checks

## Licence

The code is MIT. The WFM Ontology it ships is CC BY 4.0. The example project is fictional.
