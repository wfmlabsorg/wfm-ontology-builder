# WFM Ontology Builder

Build your workforce-management ontology in the browser, on top of the public
[WFM Ontology](https://github.com/wfmlabsorg/wfm-ontology), and get the guardrails your AI agents
need out of it.

**Taxonomy → ontology → knowledge graph → guardrails.** A taxonomy gives you a controlled vocabulary.
An ontology adds classes, properties and relationships. A knowledge graph holds the facts. Guardrails
check those facts and anything an agent claims about them. Each step builds on the one before.

Nothing leaves your browser. The project is saved in local storage, CSV files are read on your
machine, and there is no AI and no server. Matching is by keyword: it finds words, not meaning.

**New here?** Read [How to use the builder](docs/GUIDE.md). The same guide is on the app's Start page,
and each step opens with a short panel: what to do, what you get, and what the example shows.

## Quick start

The Start page offers two starter packs, so nobody has to begin from a blank page:

| Pack | What it adopts |
|---|---|
| Core contact-centre language (about 70 terms) | The everyday kinds of thing and their relationships, the channels, and ten headline measures, each with the recommended calculation and the time components and counts it is made of. |
| The full WFM Ontology | Every term the ontology publishes that is not a calculation, and the recommended calculation for each measure that has one. The measures without a recommendation are left for you to choose. |

Start a new project from a pack, or add a pack to the project you have; adding never removes anything or changes a
calculation you chose. Step 2 then draws the model as a graph: each measure points to its calculation, and each
calculation to its parts. Click a node to see only what it touches.

`my-ontology.ttl` can be loaded back in step 5, so a model can leave the builder for review or editing and return.
The loader reads what the builder writes and nothing else: other statements are counted and reported. Tables are kept
when the file is the same model coming back (same namespace); otherwise load `project.json`.

## The four steps

| Step | You do | You get |
|---|---|---|
| 1. Taxonomy | Describe your operation (top down) and add documents in your customers' and agents' own words (bottom up); adopt the WFM and standard terms they match, browsing by idea if you like. Tie your own words and codes ("AUX 3", "Wrap") to the terms they mean. Tick the parts of paid time you track. | A SKOS vocabulary: your words, each with `skos:exactMatch` to a defined term. |
| 2. Ontology | For each measure, pick the calculation you actually compute (26 measures, 76 published calculations). Adopt kinds of thing and relationships, and give relationships OWL traits (only one, carries through a chain, read the other way). Add your own classes and properties. | An OWL/RDFS model that imports the WFM Ontology. |
| 3. Knowledge graph | Upload CSV tables and map their columns. Links may name a row of another table, a WFM id, or one of your words. Results may name who produced them: a person, a team or an AI agent. Run the rules. | Your records as RDF, each traced to its source with PROV-O, plus the facts the rules derive (stated versus inferred). |
| 4. Guardrails | Run them. | SHACL shapes, SPARQL checks, a JSON Schema and Pydantic models, all generated from steps 1 to 3 and run in the browser. |

Where the guardrails go in an agent loop:

- **Gate 1, before a tool runs: is the call well-formed?** `models.py` / `schema.json`. Allowed values come
  from your taxonomy, ranges from the measures you adopted.
- **Gate 2, after a tool runs: does the data fit the shape, and is the claim true?** `shapes.ttl` (SHACL)
  and `checks.rq` (SPARQL), run over what the tool returned before the agent may use it.
- **The hooks** in `hooks/` wire both gates into Claude Code (PreToolUse and PostToolUse) or the Agent SDK.
  What a tool returns becomes RDF with provenance (the tool is the source, the AI agent is responsible)
  before it is checked. Gate 2 checks JSON records. For a tool you list in `TOOLS`, a result it cannot
  read (not JSON, untyped, or of a type you have not modelled) is flagged, not passed. Other tools are
  checked only when they return typed records. Both hooks fail closed: if a check itself errors, the
  call is denied or the result is flagged.

Rules that derive facts (`rules.rq`, SPARQL CONSTRUCT):

- An agent is eligible for a queue when they hold every skill it requires.
- An agent state counts toward every total above its time component (part-of is transitive).
- A link tells you the kind of thing at each end (RDFS domain and range); a narrower kind is also the broader kind.
- Inverse and transitive relationships, from the traits you set.
- An agent with no site of their own is based where their team is.

Examples of generated rules:

- An occupancy result must lie between 0 and 1.
- A result must state which calculation produced it, and that must be the one you adopted.
- An agent state must be counted as a time component you track.
- No contact may be handled by an agent without the skill its queue requires.
- A word may not mean two things.
- Every record must say where it came from; every result should say who or what produced it (PROV-O).
- A relationship marked "only one" may hold one value.

## Export

`my-ontology.ttl`, `data.ttl`, `shapes.ttl`, `checks.rq`, `rules.rq`, `schema.json`, `models.py`,
`project.json` and the `hooks/` folder, singly or as one zip. These are standard formats. For example:

```sh
pyshacl -s shapes.ttl -e my-ontology.ttl data.ttl
```

## Models and the gallery

The start page shows a gallery of small, invented operations written down the way the builder writes yours. Open one to see what a finished model looks like, or join one into your own. A link such as `https://ontobuilder.wfmlabs.com/?model=voice-core` opens one directly.

A gallery is a folder of files, `public/models/`, served beside the builder. Nothing is fetched from anywhere else.

- The models WFM Labs writes are defined in `src/gallery/authored.ts` and worked out from the ontology, so they stay right when it is synced. `bun run models` writes them and the list, `public/models/index.json`. A test fails if the files on disk are stale.
- Every exported `project.json` says which commit of the WFM Ontology it was built on, which model it started from and which it took in (`meta`). The export also gives `model.json`: the model alone, without tables, source documents or column names.

A model can also be sent to one person as a link: step 5 has **Make a link to this model**. The link holds the model itself after the `#`, which a browser does not send to any server, and it leaves out tables, source documents and column names. Long links can be cut short by email programs; `model.json` is the fallback.

### A gallery of your own

Fork this repository to run your own builder, for one company or one community, with your own models in it.

1. Fork and deploy it as a static site (`bun install`, `bun run build`, publish `dist/`).
2. In the builder, make a model and download `model.json` from step 5.
3. Save it in `public/models/` under a short name in lower-case letters, digits and hyphens, for example `public/models/northside-voice.json`.
4. In the file, write a `description`, and set `"meta": { "author": "Your name or team", "licence": "CC BY 4.0" }`.
5. Run `bun run models`. It refuses a file that carries tables, column names or source documents, and rebuilds the list.

To keep only your own models, empty the list `authored()` returns in `src/gallery/authored.ts`, delete the four launch files from `public/models/`, and run `bun run models` again. The generator lists every model file in that folder and never deletes one.

A model keeps its own web address (`base`). Only the models WFM Labs writes are held to `https://example.org/`.

A private fork is the right place for models that use an employer's own words. A public gallery is public: put nothing in one that names a client, an internal system or anything confidential.

### Offering a model to this gallery

At launch only WFM Labs adds models here. To offer one, publish it in the gallery of your own public fork and open an issue on this repository naming the fork. A maintainer brings it in for review with:

```sh
bun run models --import your-org/your-fork        # or your-org/your-fork@branch
```

That copies each model the fork lists into `public/models/` under the fork owner's name, checks it the same way, and records where it came from. It is read by a person before it is committed.

Gallery models are published under CC BY 4.0, the licence of the WFM Ontology.

## Develop

```sh
bun install
bun run dev          # local dev server
bun test             # core generators, the example project end to end, and a UI smoke test
bun run typecheck
bun run build        # static site in dist/, deployed by Netlify
bun run sync-ontology ../wfm-ontology origin/main   # refresh the pinned ontology copy
bun run models       # rewrite the gallery models and their list
bun run figures      # redraw the figures in src/figures (scripts/figures); a test fails if they are stale
```

The ontology is pinned in `src/data/wfm-ontology.ttl`; `src/data/SOURCE.md` names the commit.
`src/model/model.ts` is a browser-safe port of `wfm-ontology/tools/model.ts`, so keep it in step
with upstream.

Libraries:

- [n3](https://github.com/rdfjs/N3.js) for Turtle
- [shacl-engine](https://github.com/rdf-ext/shacl-engine) for SHACL
- [Oxigraph](https://github.com/oxigraph/oxigraph) for SPARQL, loaded only when you run the checks

## Credits

The method follows Frank Coyle's talk on ontologies as guardrails for agents (AI Engineer Code Summit,
November 2026): the taxonomy → ontology → knowledge graph → guardrails ladder, the two gates in the agent
loop, hooks as the place they plug in, and working top down and bottom up. His
[Onto-Explorer](https://onto-explorer.codesupreme.ai/) helps you pick terms from standard vocabularies
before you build; see [codesupreme.ai](https://codesupreme.ai/). This builder starts from the WFM Ontology
instead, and generates and runs the guardrails.

## Licence

The code is MIT. The WFM Ontology it ships is CC BY 4.0. The example project is fictional.

The models in `public/models/` are published under CC BY 4.0.
