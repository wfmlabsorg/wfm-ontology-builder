// Writes the gallery: the models WFM Labs authors, and the list of every model in public/models.
//   bun run models                         rewrite our models and the list
//   bun run models --import owner/repo     bring in the models a fork of this builder publishes, for review
// A fork adds a model by exporting project.json from the builder, saving it in public/models under
// a short name, filling in its description, meta.author and meta.licence, and running this.
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { buildCatalog } from "../src/model/catalog";
import { authored } from "../src/gallery/authored";
import { parseProject } from "../src/core/project";
import { cameFrom, entry, galleryProblems, modelOnly, parseGallery, SLUG_OK, type Gallery } from "../src/core/travel";

const DIR = "public/models";
mkdirSync(DIR, { recursive: true });
const write = (slug: string, p: unknown) => writeFileSync(`${DIR}/${slug}.json`, JSON.stringify(p, null, 2) + "\n");

const from = process.argv.indexOf("--import");
if (from > 0) {
  const [repo, branch = "main"] = (process.argv[from + 1] ?? "").split("@");
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error("usage: bun run models --import owner/repo[@branch]");
  const raw = `https://raw.githubusercontent.com/${repo}/${branch}/${DIR}/`;
  const got = await fetch(raw + "index.json");
  if (!got.ok) throw new Error(`${repo}@${branch} has no ${DIR}/index.json (${got.status})`);
  const theirs: unknown = await got.json();
  if (!Array.isArray((theirs as { models?: unknown } | null)?.models)) throw new Error(`${repo}@${branch}: ${DIR}/index.json is not a gallery list`);
  const list = parseGallery(theirs);
  if (!list.length) console.log(`${repo} lists no models`);
  const same = (a: string, b: string) => { try { return JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b)); } catch { return false; } };
  const owner = repo.split("/")[0].toLowerCase().replace(/[^a-z0-9]+/g, "-");
  for (const e of list) {
    const slug = `${owner}-${e.slug}`;
    if (!SLUG_OK.test(slug)) { console.log(`skipped ${e.slug}: its name cannot be used`); continue; }
    if (existsSync(`${DIR}/${slug}.json`)) { console.log(`skipped ${e.slug}: ${slug} is already here`); continue; }
    const file = await fetch(raw + e.slug + ".json");
    if (!file.ok) { console.log(`skipped ${e.slug}: the fork lists it but has no such file (${file.status})`); continue; }
    const text = await file.text();
    // A fork starts with a copy of this gallery. A model it has not changed is not brought back in under a second name.
    if (existsSync(`${DIR}/${e.slug}.json`) && same(text, readFileSync(`${DIR}/${e.slug}.json`, "utf8"))) { console.log(`skipped ${e.slug}: the same as the one already here`); continue; }
    const problems = galleryProblems(slug, text);
    if (problems.length) { console.log(`refused ${e.slug}: ${problems.join("; ")}`); continue; }
    write(slug, cameFrom(modelOnly(parseProject(JSON.parse(text))), { title: e.title, how: "started-from", id: e.slug, from: `https://github.com/${repo}` }));
    console.log(`brought in ${slug} from ${repo}: read it before you commit it`);
  }
}

const c = buildCatalog(readFileSync("src/data/wfm-ontology.ttl", "utf8"));
const ours = authored(c);
for (const m of ours) write(m.slug, m.project);

const index: Gallery = { v: 1, models: [] };
const order = (s: string) => { const i = ours.findIndex(m => m.slug === s); return i < 0 ? ours.length : i; };
for (const f of readdirSync(DIR).filter(f => f.endsWith(".json") && f !== "index.json").sort((a, b) => order(a.slice(0, -5)) - order(b.slice(0, -5)) || a.localeCompare(b))) {
  const slug = f.slice(0, -5), text = readFileSync(`${DIR}/${f}`, "utf8"), problems = galleryProblems(slug, text);
  if (problems.length) throw new Error(`${DIR}/${f} cannot go in the gallery: ${problems.join("; ")}`);
  index.models.push(entry(slug, parseProject(JSON.parse(text))));
}
writeFileSync(`${DIR}/index.json`, JSON.stringify(index, null, 2) + "\n");
console.log(`gallery: ${index.models.length} models (${ours.length} written by WFM Labs) -> ${DIR}/index.json`);
