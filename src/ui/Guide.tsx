// The how-to-use guide: a Start page that walks the ladder, and a short panel at the top of each step.
import { useState } from "react";
import { GLOSSARY, GUIDE, type StepGuide } from "./guide-content";
import About from "./About";
import { packs, packSize, type Pack } from "../core/packs";
import { useApp } from "./shared";
import Models from "./Models";
import type { Project } from "../core/project";
import { Figure, type StepTarget } from "./Figure";
import hero from "../figures/hero.jpg";

const HIDDEN = "wfm-ontology-builder:guide-hidden";
const readHidden = (): string[] => { try { return JSON.parse(localStorage.getItem(HIDDEN) ?? "[]"); } catch { return []; } };

/** The guide for one step, open until you close it; the choice is remembered in this browser. */
export function StepIntro({ id }: { id: StepGuide["id"] }) {
  const g = GUIDE.find(x => x.id === id)!;
  const [open, setOpen] = useState(() => !readHidden().includes(id));
  const toggle = (next: boolean) => {
    setOpen(next);
    const rest = readHidden().filter(x => x !== id);
    localStorage.setItem(HIDDEN, JSON.stringify(next ? rest : [...rest, id]));
  };
  return (
    <details className="card border-l-4 border-l-navy text-sm" open={open}
      onToggle={ev => { const o = (ev.currentTarget as HTMLDetailsElement).open; if (o !== open) toggle(o); }}>
      <summary className="cursor-pointer font-semibold text-navy">How this step works: {g.what}</summary>
      <div className="mt-3 grid gap-4 text-slate-700 md:grid-cols-3">
        <div><h3 className="font-semibold text-navy">Why it matters</h3><p className="mt-1">{g.why}</p></div>
        <div>
          <h3 className="font-semibold text-navy">What you do</h3>
          <ol className="mt-1 list-decimal space-y-1 pl-5">{g.todo.map(t => <li key={t}>{t}</li>)}</ol>
        </div>
        <div>
          <h3 className="font-semibold text-navy">What you get</h3><p className="mt-1">{g.get}</p>
          <h3 className="mt-3 font-semibold text-navy">In the example</h3><p className="mt-1">{g.example}</p>
        </div>
      </div>
    </details>
  );
}

/** The Start page: what the builder does, the five steps, and the words it uses. */
/** Starter packs: begin from the standard language instead of a blank page. */
function QuickStart({ startFromPack, addPack, go }: { startFromPack: (k: Pack) => void; addPack: (k: Pack) => void; go: (id: StepGuide["id"]) => void }) {
  const { c, p } = useApp();
  const all = packs(c);
  const total = c.terms.length;
  return (
    <section className="space-y-3">
      <h2 className="font-semibold text-navy">Quick start: adopt the standard language</h2>
      <p className="text-sm text-slate-700">
        You do not have to pick terms one by one. A starter pack adopts a set of WFM Ontology terms in one step, with the
        recommended calculation chosen for each measure. You land in step 2, where the model is drawn as a graph, and you
        can change any choice afterwards. The WFM Ontology publishes {total} terms in all.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {all.map(k => {
          const fresh = k.adopted.filter(i => !p.adopted.includes(i)).length;
          return (
            <div key={k.id} className="flex flex-col rounded-md border border-slate-200 p-3 text-sm">
              <h3 className="font-semibold text-navy">{k.title} · {packSize(k)} terms</h3>
              <p className="mt-1 text-slate-700">{k.what}</p>
              <p className="mt-1 text-slate-500">
                {k.adopted.length} terms adopted and {Object.keys(k.variants).length} calculations chosen.
                {k.open.length > 0 && ` ${k.open.length} measures have no recommended calculation, so you choose those in step 2.`}
              </p>
              <div className="mt-auto flex flex-wrap gap-2 pt-3">
                <button className="btn" onClick={() => startFromPack(k)}>Start a new project with it</button>
                <button className="btn" disabled={!fresh} onClick={() => addPack(k)}>{fresh ? `Add its ${fresh} new terms to this project` : "Already in this project"}</button>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-sm text-slate-700">
        <b className="text-navy">Bringing a model back.</b> The ontology file you export in step 5 can be loaded again there, also after it was
        reviewed or edited outside the builder. <button className="underline" onClick={() => go("export")}>Go to step 5</button>.
      </p>
    </section>
  );
}

export function Start({ go, example, name, follow, followExample, loadExample, startBlank, startFromPack, addPack, openModel }: { openModel: (p: Project) => void; go: (id: StepTarget) => void; example: boolean; name: string; follow: (name: string) => void; followExample: () => void; loadExample: () => void; startBlank: () => void; startFromPack: (k: Pack) => void; addPack: (k: Pack) => void }) {
  const [mine, setMine] = useState("");
  return (
    <>
      <section className="card border-l-4 border-l-navy md:grid md:grid-cols-5 md:items-center md:gap-6">
        <div className="space-y-3 md:col-span-3">
        <h2 className="h2">Write down what your numbers mean, once</h2>
        <p className="text-slate-700">
          Two teams can report the same measure and mean different things by it. This builder has you pick a measure, see
          how it is defined, choose the calculation your operation uses, and take away files that people and AI tools can
          check their numbers against.
        </p>
        <p className="text-slate-700">The quickest way to see it is to take one measure, such as occupancy, from its definition to an answered question. It is one page.</p>
        <form className="space-y-2" onSubmit={ev => { ev.preventDefault(); follow(mine); }}>
          {example ? (
            <div>
              <label className="block text-sm font-medium" htmlFor="start-name">What is your operation called?</label>
              <input id="start-name" className="input mt-1 max-w-sm" value={mine} onChange={ev => setMine(ev.target.value)} placeholder="My operation" maxLength={80} />
              <p className="mt-1 text-sm text-slate-500">It names your files, so they are yours and not the example's. You can change it at any time in the bar at the top.</p>
            </div>
          ) : <p className="text-sm text-slate-700">You are working in <b>{name}</b>. Your work so far is kept.</p>}
          <button type="submit" className="btn-primary px-5 py-2.5 text-base">Start with one measure →</button>
        </form>
        <p className="text-sm text-slate-500">Nothing leaves this browser: no account, no server, no AI. Your work is saved here as you go, and you can export it at any time.</p>
        </div>
        <img className="mt-4 w-full rounded-md md:col-span-2 md:mt-0" src={hero} width={1400} height={782} loading="lazy"
          alt="An illustration: published definitions on the left, a person building a model in four steps in the middle, and the files it produces going to colleagues, a database and an AI agent behind a gate on the right." />
      </section>

      <Figure id="ecosystem" go={go} here="start" />

      <details className="card text-sm">
        <summary className="cursor-pointer font-semibold text-navy">Other ways to start</summary>
        <div className="mt-3 space-y-4">
          <div className="space-y-2">
            <p className="text-slate-700">Work through all five steps yourself, with the example or with nothing in it. Allow about 30 minutes with the example, or an afternoon with your own data.</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn" onClick={() => go("taxonomy")}>Begin step 1 →</button>
              <button className="btn" onClick={followExample}>Follow one measure in the example</button>
              <button className="btn" onClick={loadExample}>Reload the example</button>
              <button className="btn" onClick={startBlank}>Start blank</button>
            </div>
          </div>
          <QuickStart startFromPack={startFromPack} addPack={addPack} go={go} />
        </div>
      </details>

      <Models open={openModel} />

      <ol className="grid gap-3 md:grid-cols-5" aria-label="The five steps">
        {GUIDE.map(g => (
          <li key={g.id} className="card flex flex-col text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Step {g.n}</span>
            <h3 className="font-semibold text-navy">{g.title}</h3>
            <p className="mt-1 text-slate-700">{g.what}</p>
            <p className="mt-2 text-slate-500"><b className="text-slate-600">You get:</b> {g.get}</p>
            <button className="btn mt-auto self-start" style={{ marginTop: "0.75rem" }} onClick={() => go(g.id)}>Go to step {g.n}</button>
          </li>
        ))}
      </ol>

      <section className="card space-y-2 text-sm">
        <h2 className="h2">Using the example</h2>
        <p className="text-slate-700">
          The example is a small contact centre: two sites, two teams, four agents, three queues, ten agent-state codes, four contacts and a
          week of occupancy results, one of them reported by an AI agent. It is loaded when you first arrive, and “Reload the example”
          under “Other ways to start” brings it back. Each step opens with a panel saying what to do and what the example shows there. The main
          button above leaves the example and starts a project of your own.
        </p>
      </section>

      <section className="card text-sm">
        <h2 className="h2">The words this builder uses</h2>
        <dl className="mt-2 grid gap-x-6 gap-y-2 md:grid-cols-2">
          {GLOSSARY.map(([t, d]) => (
            <div key={t}><dt className="font-semibold text-navy">{t}</dt><dd className="text-slate-700">{d}</dd></div>
          ))}
        </dl>
      </section>

      <About />
    </>
  );
}
