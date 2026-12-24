import { useEffect, useMemo, useRef, useState } from "react";
import ontologyTtl from "./data/wfm-ontology.ttl?raw";
import Path from "./ui/Path";
import { buildCatalog } from "./model/catalog";
import { withHybrids } from "./core/hybrid";
import { emptyProject, ownProject, loadLocal, normalise, saveLocal, type Project } from "./core/project";
import { isExample, sampleProject } from "./core/sample";
import { applyPack, packProject, type Pack } from "./core/packs";
import { AppCtx, download, useEffective, writeJoined } from "./ui/shared";
import Taxonomy from "./ui/Taxonomy";
import ModelStep from "./ui/ModelStep";
import Graph from "./ui/Graph";
import Guardrails from "./ui/Guardrails";
import Export from "./ui/Export";
import { Start, StepIntro } from "./ui/Guide";
import { isShare, unpackModel } from "./core/share";
import { cameFrom } from "./core/travel";
import { clearDrafts } from "./core/draft";
import { Figure, type FigureId } from "./ui/Figure";

/** The pictures shown under each step's guide. The first is open when you arrive; the rest open when asked for. */
const STEP_FIGURES: Partial<Record<string, FigureId[]>> = {
  taxonomy: ["ladder"], ontology: ["four-answers", "own-calculation"], graph: ["one-measure"], guardrails: ["guardrails"], export: ["files", "joining"],
};

const STEPS = [
  { id: "start", n: 0, title: "Start here", sub: "how it works" },
  { id: "path", n: 0, title: "Guided path", sub: "one measure, end to end" },
  { id: "taxonomy", n: 1, title: "Taxonomy", sub: "your words" },
  { id: "ontology", n: 2, title: "Ontology", sub: "your model" },
  { id: "graph", n: 3, title: "Knowledge graph", sub: "your facts" },
  { id: "guardrails", n: 4, title: "Guardrails", sub: "your rules" },
  { id: "export", n: 5, title: "Export", sub: "your files" },
] as const;
type StepId = (typeof STEPS)[number]["id"];

export default function App() {
  const standard = useMemo(() => buildCatalog(ontologyTtl), []);
  const [p, setP] = useState<Project>(() => loadLocal() ?? sampleProject());
  const c = useMemo(() => withHybrids(standard, p), [standard, p.hybrids, p.base]);
  const [step, setStep] = useState<StepId>(() => {
    const h = location.hash.slice(1);
    return STEPS.some(s => s.id === h) ? (h as StepId) : "start";
  });
  // A link that carries a model is noted before the address is given its step.
  const shared = useRef(isShare(location.hash) ? location.hash : null);
  const e = useEffective(p, c);
  // The project that was last replaced, held while this page is open, so that opening something else can be taken back.
  // The untouched example is not held: nothing in it is the person's own.
  const [before, setBefore] = useState<Project | null>(null);
  // Said once to someone who has just opened a model from a link or the gallery: what they are looking at and whose it is now.
  const [opened, setOpened] = useState<string | null>(null);
  // The project as it is now, for anything that finishes later than the render it started in: a fetch, a confirm, an effect that runs once.
  const mine = useRef(p); mine.current = p;
  const replace = (next: Project, from: string | null = null) => { setBefore(isExample(mine.current) ? null : mine.current); setP(next); writeJoined(null); clearDrafts(); setOpened(from); };
  const latest = useRef(replace); latest.current = replace;
  /** Asks before the person's own work is replaced. The untouched example is replaced without asking. */
  const ask = (what: string) => isExample(mine.current) || confirm(`${what} It takes the place of “${mine.current.name}”, which is only saved in this browser. You can put it back afterwards, until you close or reload this page.`);
  useEffect(() => saveLocal(p), [p]);
  // Each step is an entry in the browser's history, so Back returns to the step before and not to the site before.
  // The entry the person arrived on is given its step first, so that Back never lands on an address with no step.
  const arrived = useRef(true);
  useEffect(() => {
    if (arrived.current) { arrived.current = false; history.replaceState(null, "", "#" + step); }
    else if (location.hash !== "#" + step) history.pushState(null, "", "#" + step);
    window.scrollTo(0, 0);
  }, [step]);
  useEffect(() => {
    const back = () => { const h = location.hash.slice(1); setStep(STEPS.some(s => s.id === h) ? (h as StepId) : "start"); };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);

  // A link such as ?model=voice-core opens that gallery model. It is asked for once, then taken out of the address.
  useEffect(() => {
    const slug = new URLSearchParams(location.search).get("model");
    if (!slug) return;
    history.replaceState(null, "", location.pathname + location.hash);
    import("./ui/Models").then(async ({ fetchModel, startFrom }) => {
      try { const m = await fetchModel(slug); if (ask(`Open the gallery model "${m.name}"?`)) { latest.current(startFrom(slug, m), "the gallery"); setStep("ontology"); } }
      catch (x) { alert(x instanceof Error ? x.message : String(x)); }
    });
  }, []);

  // A link that carries a model opens it, once asked. The model is read from the address in this browser and sent nowhere.
  useEffect(() => {
    const open = async (hash: string) => {
      try {
        const m = await unpackModel(hash);
        if (!ask(`Open the model "${m.name}" from this link?`)) return;
        latest.current(cameFrom({ ...m, meta: { ...m.meta, from: [] } }, { title: m.name, how: "started-from" }), "a link someone sent"); setStep("ontology");
      } catch (x) { alert(x instanceof Error ? x.message : String(x)); }
    };
    if (shared.current) { void open(shared.current); shared.current = null; }
    // The same when a link is pasted into the address of a builder that is already open.
    const pasted = () => { if (!isShare(location.hash)) return; const h = location.hash; history.replaceState(null, "", "#start"); void open(h); };
    window.addEventListener("hashchange", pasted);
    return () => window.removeEventListener("hashchange", pasted);
  }, []);

  const reset = (next: Project, from: string | null = null) => {
    if (!ask("Replace the current project?")) return false;
    replace(normalise(next), from); return true;
  };

  return (
    <AppCtx.Provider value={{ c, p, e, set: f => setP(prev => f(prev)), replace: (next, what) => { if (!ask(what)) return false; replace(next); return true; } }}>
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h1 className="text-xl font-semibold">WFM Ontology Builder</h1>
            <p className="text-xs text-slate-300">Write down what your measures mean, in files people and AI tools can check against. Built on the public WFM Ontology. Nothing leaves your browser.</p>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <input className="rounded bg-white/10 px-2 py-1 text-white placeholder:text-slate-300" value={p.name} aria-label="Project name"
              onChange={ev => setP({ ...p, name: ev.target.value })} />
            <button className="rounded border border-white/30 px-2 py-1 hover:bg-white/10" onClick={() => reset(sampleProject())}>Load example</button>
            <button className="rounded border border-white/30 px-2 py-1 hover:bg-white/10" onClick={() => reset(emptyProject())}>Start blank</button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl flex-wrap gap-x-1 px-4" aria-label="Steps">
          {STEPS.map(s => (
            <button key={s.id} onClick={() => setStep(s.id)} aria-current={step === s.id ? "step" : undefined} title={s.sub}
              className={`whitespace-nowrap rounded-t-md px-3 py-2 text-sm ${step === s.id ? "bg-mist text-navy" : "text-slate-200 hover:bg-white/10"}`}>
              {s.n > 0 && <span className="mr-1 font-semibold">{s.n}.</span>}{s.title}{/* The few words under a title are shown for the open step only, so that all seven fit on one row. */}{step === s.id && <span className="ml-1 hidden text-xs opacity-60 sm:inline">{s.sub}</span>}
            </button>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
        {opened && step === "ontology" && (
          <div className="card flex flex-wrap items-start gap-x-3 gap-y-1 border-l-4 border-l-brand text-sm" role="status">
            <span className="min-w-0 flex-1 basis-60">
              <b>You opened “{p.name}” from {opened}.</b> It is now a project in this browser and yours to change; the copy it came from is not affected.
              This is step 2, where its measures and calculations are listed.{p.hybrids.length > 0 && " Calculations marked “yours” are the ones this model made for itself, beside the standard ones."} It
              carries a model only: no tables, documents or column names came with it.
            </span>
            <button className="text-xs text-slate-500 underline" onClick={() => setOpened(null)}>dismiss</button>
          </div>
        )}
        {before && (
          <div className="card flex flex-wrap items-center gap-x-3 gap-y-1 border-l-4 border-l-amber-400 text-sm" role="status">
            <span className="min-w-0 flex-1 basis-60">“{p.name}” took the place of <b>{before.name}</b>. It is held until you close or reload this page.</span>
            <button className="btn" onClick={() => { const back = before; setBefore(p); setP(back); writeJoined(null); clearDrafts(); setOpened(null); }}>Put {before.name} back</button>
            <button className="btn" onClick={() => download("project.json", JSON.stringify(before, null, 2), "application/json")}>Download it</button>
            <button className="text-xs text-slate-500 underline" onClick={() => setBefore(null)}>dismiss</button>
          </div>
        )}
        {step === "start" && <Start go={setStep} example={isExample(p)} name={p.name}
          follow={name => { if (isExample(p)) { setP(ownProject(name)); writeJoined(null); clearDrafts(); } setStep("path"); }}
          followExample={() => { if (isExample(p) || reset(sampleProject())) setStep("path"); }} loadExample={() => reset(sampleProject())} startBlank={() => { if (reset(emptyProject())) setStep("taxonomy"); }}
          openModel={(m: Project) => { if (reset(m, "the gallery")) setStep("ontology"); }}
          startFromPack={(k: Pack) => { if (reset(packProject(k))) setStep("ontology"); }}
          addPack={(k: Pack) => { setP(prev => applyPack(prev, k)); setStep("ontology"); }} />}
        {step === "path" && <Path go={setStep} />}
        {step !== "start" && step !== "path" && <StepIntro key={step} id={step} />}
        {(STEP_FIGURES[step] ?? []).map((f, i) => <Figure key={f} id={f} go={setStep} here={step} open={i === 0} />)}
        {step === "taxonomy" && <Taxonomy />}
        {step === "ontology" && <ModelStep />}
        {step === "graph" && <Graph />}
        {step === "guardrails" && <Guardrails />}
        {step === "export" && <Export />}
        <div className="flex justify-between pt-2">
          {STEPS.findIndex(s => s.id === step) > 0 ? <button className="btn" onClick={() => setStep(STEPS[STEPS.findIndex(s => s.id === step) - 1].id)}>← Back</button> : <span />}
          {STEPS.findIndex(s => s.id === step) < STEPS.length - 1 && <button className={step === "start" ? "btn" : "btn-primary"} onClick={() => setStep(STEPS[STEPS.findIndex(s => s.id === step) + 1].id)}>Next →</button>}
        </div>
      </main>
      <footer className="mx-auto max-w-6xl px-4 pb-8 text-xs text-slate-500">
        Built on the <a className="underline" href="https://github.com/wfmlabsorg/wfm-ontology">WFM Ontology</a> (CC BY 4.0) ·
        {" "}<a className="underline" href="https://github.com/wfmlabsorg/wfm-ontology-builder">source</a> (MIT) · build {__COMMIT__.slice(0, 7)} ·
        {" "}Your project is saved in this browser only. A free tool from <a className="underline" href="https://wfmlabs.com">WFM Labs</a>.
      </footer>
    </AppCtx.Provider>
  );
}
