// The how-to-use guide: a Start page that walks the ladder, and a short panel at the top of each step.
import { useState } from "react";
import { GLOSSARY, GUIDE, type StepGuide } from "./guide-content";
import About from "./About";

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
export function Start({ go, loadExample, startBlank }: { go: (id: StepGuide["id"]) => void; loadExample: () => void; startBlank: () => void }) {
  return (
    <>
      <section className="card space-y-3">
        <h2 className="h2">Start here</h2>
        <p className="text-slate-700">
          This builder helps you turn the way your operation talks about its work into checks that people and AI agents
          must pass. You climb one ladder in five steps, each building on the one before. Allow about 30 minutes with the
          example, or an afternoon with your own data.
        </p>
        <p className="text-slate-700">
          Everything stays in this browser: there is no server and no AI. Your project is saved here as you go, and you can
          export it at any time.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => go("taxonomy")}>Begin step 1 with the example →</button>
          <button className="btn" onClick={loadExample}>Reload the example</button>
          <button className="btn" onClick={startBlank}>Start blank</button>
        </div>
      </section>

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
          week of occupancy results, one of them reported by an AI agent. Walk it first: each step opens with a panel saying
          what to do and what the example shows there. Then press “Start blank” and repeat with your own words and tables.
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
