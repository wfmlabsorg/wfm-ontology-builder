// The places a figure, or the row of links under it, can lead to. The figure generator (scripts/figures) and the
// builder's own screens both read this, so a picture and the page around it never disagree about where a link goes.

/** Where a selectable area leads. `app` is a step of the builder; `wiki` is a page title on wiki.wfmlabs.org. */
export const DEST = {
  start: { label: "the builder's start page", app: "start", wiki: "WFM_Ontology_Builder" },
  path: { label: "the guided path", app: "path", wiki: "WFM_Ontology_Builder#The_five_steps" },
  taxonomy: { label: "Taxonomy", app: "taxonomy", wiki: "Taxonomy" },
  ontology: { label: "Ontology", app: "ontology", wiki: "Ontology" },
  graph: { label: "Knowledge graph", app: "graph", wiki: "Knowledge_Graph" },
  guardrails: { label: "Guardrails", app: "guardrails", wiki: "Guardrails_for_AI_Agents" },
  export: { label: "Export", app: "export", wiki: "WFM_Ontology_Builder#Exported_files" },
  models: { label: "sharing and joining models", app: "start", wiki: "WFM_Ontology_Builder#Sharing_and_joining_models" },
  own: { label: "calculations of your own", app: "ontology", wiki: "WFM_Ontology_Builder#Calculations_of_one's_own" },
  calc: { label: "the occupancy calculations", app: "ontology", wiki: "WFM_Ontology/Occupancy" },
  occupancy: { label: "Occupancy in the WFM Ontology", app: "", wiki: "WFM_Ontology/Occupancy" },
  hub: { label: "the WFM Ontology", app: "", wiki: "WFM_Ontology" },
  standards: { label: "Ontology tools and standards", app: "", wiki: "Ontology_Tools_and_Standards" },
  wiki: { label: "the WFM Labs wiki", app: "", wiki: "Main_Page" },
} as const;
export type Key = keyof typeof DEST;
export type Target = "app" | "wiki";
export const WIKI = "https://wiki.wfmlabs.org/wiki/", APP = "https://ontobuilder.wfmlabs.com/";

