// The method, and who it comes from.
export default function About() {
  return (
    <details className="card text-sm">
      <summary className="cursor-pointer font-semibold text-navy">About this method</summary>
      <div className="mt-2 space-y-2 text-slate-700">
        <p>
          The builder climbs one ladder: <b>taxonomy</b> (agreed words and their synonyms) → <b>ontology</b> (kinds of thing,
          their properties, and the rules that link them) → <b>knowledge graph</b> (your records as facts, each traced to where it
          came from) → <b>guardrails</b> (checks an AI agent must pass).
        </p>
        <p>
          The guardrails are two gates in the agent's loop. <b>Gate 1</b>, before a tool runs: is the call well-formed? (JSON Schema,
          Pydantic). <b>Gate 2</b>, after it runs: does the data fit the shape, is the claim true, and what do the rules allow?
          (SHACL, SPARQL, rules). Hooks in agent frameworks such as Claude Code are where the gates plug in.
        </p>
        <p>
          The framing follows <b>Frank Coyle</b>'s talk on ontologies as guardrails for agents (AI Engineer Code Summit, November 2026),
          and his <a className="underline" href="https://onto-explorer.codesupreme.ai/">Onto-Explorer</a>, which helps you pick terms
          from standard vocabularies before you build. See <a className="underline" href="https://codesupreme.ai/">codesupreme.ai</a>.
          Like his tool, this one matches by keyword, works top down and bottom up, and keeps everything in your browser.
          It starts from the <a className="underline" href="https://github.com/wfmlabsorg/wfm-ontology">WFM Ontology</a> rather than
          general vocabularies, and generates and runs the guardrails too.
        </p>
      </div>
    </details>
  );
}
