// The gallery: models to look at, start from, or join into your own. They are files beside the
// builder (public/models), so a fork of this repository shows its own, and nothing is fetched from
// anywhere else.
import { useEffect, useState } from "react";
import { parseProject, type Project } from "../core/project";
import { cameFrom, parseGallery, SLUG_OK, type GalleryEntry } from "../core/travel";
import { joinProjects } from "../core/join";
import { useApp, writeJoined } from "./shared";

const at = (file: string) => `${import.meta.env?.BASE_URL ?? "/"}models/${file}`;

/** Fetches one gallery model by its name. The name can only point inside the models folder. */
export async function fetchModel(slug: string): Promise<Project> {
  if (!SLUG_OK.test(slug)) throw new Error("That is not the name of a gallery model.");
  const r = await fetch(at(slug + ".json"));
  // A site that answers every address with its page gives that page here, so what comes back is read before it is believed.
  const none = new Error(`There is no gallery model called ${slug}.`);
  if (!r.ok) throw none;
  let x: unknown;
  try { x = await r.json(); } catch { throw none; }
  return parseProject(x);
}
/** A gallery model made into a project of your own that remembers where it started. */
export const startFrom = (slug: string, m: Project): Project => cameFrom({ ...m, meta: { ...m.meta, from: [] } }, { title: m.name, how: "started-from", id: slug });

export default function Models({ open }: { open: (p: Project) => void }) {
  const { c, p, set } = useApp();
  const [list, setList] = useState<GalleryEntry[]>([]);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetch(at("index.json")).then(r => (r.ok ? r.json() : null)).then(x => { if (live) setList(parseGallery(x)); }).catch(() => { /* no gallery beside this builder */ });
    return () => { live = false; };
  }, []);
  if (!list.length) return null;
  const run = async (f: () => Promise<void>) => { setSaid(null); try { await f(); } catch (x) { setSaid(x instanceof Error ? x.message : String(x)); } };
  const join = (e: GalleryEntry) => run(async () => {
    const m = await fetchModel(e.slug), out = joinProjects(p, m, c);
    const what = out.added.length ? `This adds ${out.added.join("; ")}.` : "It holds nothing you do not already have.";
    if (!confirm(`Join "${e.title}" into "${p.name}"? ${what} Where the two disagree, yours is kept.`)) return;
    // Joined into the project as it is now, not as it was when the button was pressed, so two joins in a row both land.
    set(now => cameFrom(joinProjects(now, m, c).project, { title: e.title, how: "joined", id: e.slug }));
    writeJoined({ name: e.title, added: out.added, differences: out.differences, notes: [] });
    setSaid(`Joined ${e.title}. ${out.added.length ? `Added: ${out.added.join("; ")}.` : "It held nothing you did not already have."}${out.differences.length ? ` ${out.differences.length === 1 ? "One difference" : `${out.differences.length} differences`}, yours kept: ${out.differences.join(" ")} The list is kept on step 5 until you dismiss it.` : ""}`);
  });
  return (
    <section className="card space-y-3" aria-label="Models to start from">
      <h2 className="h2">Models to look at and start from</h2>
      <p className="text-slate-700">Each is a small, invented operation, written down the way this builder writes yours. Open one to see what a finished model looks like: it takes the place of your project, and the builder asks first and lets you put yours back. Or join one into your own to borrow its terms and words, which keeps everything you have. They are published under CC BY 4.0.</p>
      <ul className="grid gap-3 md:grid-cols-2">
        {list.map(e => (
          <li key={e.slug} className="flex flex-col rounded-md border border-slate-200 p-3 text-sm">
            <h3 className="font-semibold text-navy">{e.title}</h3>
            <p className="mt-1 flex-1 text-slate-700">{e.summary}</p>
            <p className="mt-2 text-xs text-slate-500">{e.terms} terms · {e.calculations} measures{e.ownCalculations > 0 && ` · ${e.ownCalculations} of its own`} · {e.words} words{e.author && ` · by ${e.author}`}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button className="btn" onClick={() => run(async () => open(startFrom(e.slug, await fetchModel(e.slug))))}>Open it</button>
              <button className="btn" onClick={() => join(e)}>Join into mine</button>
              <a className="btn" href={at(e.slug + ".json")} download={`${e.slug}.json`}>Download</a>
            </div>
          </li>
        ))}
      </ul>
      {said && <p className="rounded-md bg-slate-50 p-2 text-sm text-slate-700" role="status">{said}</p>}
      <p className="muted">Want a gallery of your own, for one company or one community? This builder is open source: fork it, put your models in its <span className="mono">public/models</span> folder, and it shows yours. <a className="underline" href="https://github.com/wfmlabsorg/wfm-ontology-builder#a-gallery-of-your-own" target="_blank" rel="noopener noreferrer">How to</a>.</p>
    </section>
  );
}
