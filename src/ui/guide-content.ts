// Content of the how-to-use guide: one entry per step, in plain words. The Start page and the panel at the top of each
// step both read from here, and docs/GUIDE.md says the same in long form.

export interface StepGuide {
  id: "taxonomy" | "ontology" | "graph" | "guardrails" | "export";
  n: number;
  title: string;
  /** One line: what this rung of the ladder is. */
  what: string;
  /** Why it matters for people and for AI agents. */
  why: string;
  /** What you do on the screen, in order. */
  todo: string[];
  /** What you have when you leave the step. */
  get: string;
  /** What the example project shows at this step. */
  example: string;
}

export const GUIDE: StepGuide[] = [
  {
    id: "taxonomy", n: 1, title: "Taxonomy: agree the words",
    what: "A controlled vocabulary: the words your operation uses, each tied to one agreed meaning.",
    why: "If “wrap”, “ACW” and “AUX 6” mean the same thing to people but three things to a system, every report and every AI agent inherits the confusion. Agreeing the words comes first.",
    todo: [
      "Describe your operation in a few sentences. The builder suggests the WFM and standard terms your words match, each with the reason. Keyword matching only: it finds words, not meaning.",
      "Add documents in your customers' and agents' own words (questions, chat logs, notes). They suggest terms from the bottom up.",
      "Adopt the terms that fit. Tick “Group by idea” to browse them by what they describe.",
      "Under “Your words”, tie each code your systems use to the term it means: AUX 3 → Training. Say how firmly: “means exactly”, “is close to” or “could mean”. Only an exact match lets your word stand in for the term in data.",
      "Tick the parts of paid time you actually track.",
    ],
    get: "A SKOS vocabulary: each of your words linked to a defined term with skos:exactMatch, closeMatch or relatedMatch. The exact matches become the allowed values in step 4.",
    example: "Ten agent-state codes such as AUX 3 Training are tied to WFM time components, and a file of customer questions suggests terms such as Queue, Chat and Answered contacts.",
  },
  {
    id: "ontology", n: 2, title: "Ontology: model how things relate",
    what: "The kinds of thing you keep records about, their properties, and the rules that link them.",
    why: "A vocabulary says what words mean; an ontology says what follows from them. Once a queue “requires skill” and an agent “has skill”, a machine can work out who is eligible for what.",
    todo: [
      "For each measure, pick the calculation you actually compute. The recommended one is marked with the reason; the numerator and denominator are shown.",
      "If none of the published calculations is how you compute a measure, make your own version: start from the nearest one and tick what you count on top and underneath. It is saved as yours, marked local, and shows where it differs from the standard. If others compute it your way too, “propose as a standard” writes the proposal for the WFM Ontology; you read it and send it.",
      "Adopt the kinds of thing (Agent, Queue, Skill…) and the relationships between them that you keep records for.",
      "Give relationships traits where they hold: “only one” (an agent is in one team), “carries through a chain”, or a name read the other way (“handles” for “is handled by”).",
      "Add your own kinds of thing and properties, each with a parent or a range.",
      "Read the graph at the foot of the page: each measure points to its calculation, and each calculation to the time components and counts it is made of. Click a node to see only what it touches.",
    ],
    get: "An OWL and RDFS model that imports the WFM Ontology, with your additions in your own namespace.",
    example: "Occupancy uses the recommended calculation, in-work time over productive time; a local class, Line of business, sits under org:OrganizationalUnit; “is a member of” is marked as only one.",
  },
  {
    id: "graph", n: 3, title: "Knowledge graph: load your facts",
    what: "Your records as connected facts, each one traced to where it came from.",
    why: "Rules and checks need real records to work on. Recording the source of every fact (and who or what produced each result, a person or an AI agent) is what lets you audit an answer later.",
    todo: [
      "Upload or paste CSV tables: sites, teams, agents, queues, results and so on.",
      "Map each table to a kind of thing and each column to a property. A link may name a row of another table, a WFM id, or one of your words.",
      "For a table of results, name the calculation, the period, the value and, optionally, who produced it.",
      "Look at the graph, then press “Run rules” to see the facts the rules derive that nobody typed in.",
      "Optional: under “Where it lives in your data”, name the table and column that hold each quantity your calculations use. You type names only; nothing is connected to. Skip it if you do not know them and pass the export to whoever looks after your data.",
      "Read “Ask a question”: each measure worked your way on one invented week, with the SQL in your own column names once you have named them. Where your calculation is your own, the standard one is worked beside it.",
    ],
    get: "Your records as RDF with PROV-O provenance, plus inferred facts shown separately from stated ones.",
    example: "Nine tables load; the rules infer six facts, such as which agents are eligible for which queues from the skills they hold.",
  },
  {
    id: "guardrails", n: 4, title: "Guardrails: check the facts",
    what: "Checks that data, and anything an AI agent claims, must pass before anyone relies on it.",
    why: "An AI agent can produce a well-formed answer that is wrong. Guardrails test it against your own definitions: is the value in range, is it the calculation you adopted, does every record say where it came from?",
    todo: [
      "Read the model checks: problems in the ontology itself, found before any data.",
      "Press “Run”. SHACL shapes test the shape of every record, and SPARQL checks test claims across records.",
      "Each finding names the record and the rule it broke. Fix the data or the model, then run again.",
    ],
    get: "SHACL shapes and SPARQL checks, run here in your browser, plus a JSON Schema and Pydantic models generated for Gate 1 and exported in step 5.",
    example: "The example passes every SHACL shape and SPARQL check, with four warnings (contacts have no name). Its one model check says the occupancy calculation needs a time component you have not ticked in step 1.",
  },
  {
    id: "export", n: 5, title: "Export: take it into your agent loop",
    what: "Everything above as standard files, plus ready-made hooks for an AI agent.",
    why: "The guardrails earn their keep inside the agent's loop. Gate 1 checks a tool call before it runs; Gate 2 checks what the tool returned before the agent may use it.",
    todo: [
      "Download the files singly or as one zip.",
      "For Claude Code or the Agent SDK, copy the hooks/ folder and follow its README: the pre- and post-tool-use hooks run Gate 1 and Gate 2.",
      "Keep project.json: load it again here later to carry on.",
      "To combine with a colleague, a partner or another team, join their my-ontology.ttl or project.json into yours. What you lack is added; where you disagree, yours is kept and each difference is listed.",
    ],
    get: "my-ontology.ttl, data.ttl, shapes.ttl, checks.rq, rules.rq, schema.json, models.py, project.json and hooks/. If you named columns in step 3, also overlay.json (the SQL for each measure, for an AI agent or a data team) and column-comments.sql.",
    example: "With the example's hooks, an agent whose tool returns an occupancy of 1.4 is stopped: the shapes say occupancy lies between 0 and 1.",
  },
];

/** Plain-language meanings of the terms the builder uses. */
export const GLOSSARY: [string, string][] = [
  ["Taxonomy", "An agreed list of words and their meanings, with synonyms."],
  ["Ontology", "A model of the kinds of thing in a field and how they relate, precise enough for a machine to reason with."],
  ["Knowledge graph", "Facts stored as links between things: agent a01 is a member of team t-voice-1."],
  ["Guardrail", "A check that data or an AI agent's output must pass before it is used."],
  ["Hybrid (your own calculation)", "A standard measure computed your way: built from standard quantities, kept in your own files and marked as yours, never part of the WFM Ontology."],
  ["SKOS", "The W3C standard for vocabularies: preferred and alternative labels, broader and narrower."],
  ["RDF / Turtle", "The W3C standard for facts as subject–link–object, and the plain-text format the files use."],
  ["OWL", "The W3C standard for modelling: classes, properties and traits such as “only one value”."],
  ["PROV-O", "The W3C standard for provenance: where a fact came from and who or what produced it."],
  ["SHACL", "The W3C standard for checking that records fit a shape: required fields, ranges, counts."],
  ["SPARQL", "The query language for RDF. A check is a query that lists what breaks a rule; a rule is a query that adds facts."],
  ["Pydantic / JSON Schema", "Ways to check that a tool call is well-formed before it runs."],
  ["Hook", "A point in an AI agent's loop where your code runs, such as just before or after a tool call."],
];
