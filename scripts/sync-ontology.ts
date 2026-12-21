// Pins a copy of the public WFM Ontology into src/data, from a git ref of a local clone.
// Usage: bun scripts/sync-ontology.ts [path-to-wfm-ontology-clone] [ref]
// Defaults: ../wfm-ontology and origin/main. Reads the committed Turtle files, never the working tree,
// so whatever branch the clone has checked out does not leak into the pinned copy.
import { $ } from "bun";
import { Parser, Writer } from "n3";

const repo = process.argv[2] ?? "../wfm-ontology";
const ref = process.argv[3] ?? "origin/main";
const commit = (await $`git -C ${repo} rev-parse ${ref}`.text()).trim();
const files = (await $`git -C ${repo} ls-tree --name-only ${commit} ontology/`.text())
  .split("\n").filter(f => f.endsWith(".ttl")).sort();
if (!files.length) throw new Error(`no ontology/*.ttl at ${ref} in ${repo}`);

const prefixes: Record<string, string> = {};
const quads = [];
for (const f of files) {
  const text = await $`git -C ${repo} show ${commit}:${f}`.text();
  quads.push(...new Parser({ baseIRI: "https://wfmlabs.org/ontology/" }).parse(text, null, (p, iri) => { prefixes[p] = iri.value; }));
}
const writer = new Writer({ prefixes });
writer.addQuads(quads);
const ttl: string = await new Promise((ok, no) => writer.end((e, r) => (e ? no(e) : ok(r ?? ""))));

await Bun.write("src/data/wfm-ontology.ttl", `# Pinned copy of the WFM Ontology (CC BY 4.0), https://github.com/wfmlabsorg/wfm-ontology\n# Commit ${commit}. Regenerate with: bun run sync-ontology\n${ttl}`);
await Bun.write("src/data/SOURCE.md", `# Pinned ontology source

- Repository: https://github.com/wfmlabsorg/wfm-ontology (CC BY 4.0)
- Commit: \`${commit}\`
- Files: ${files.map(f => `\`${f}\``).join(", ")}
- Statements: ${quads.length}

Regenerate with \`bun run sync-ontology [path-to-clone] [ref]\`. The builder never fetches the ontology at run time.
`);
await Bun.write("src/data/source.ts", `// Written by \`bun run sync-ontology\`. Which copy of the WFM Ontology this builder carries.
export const ONTOLOGY_REPO = "wfmlabsorg/wfm-ontology";
export const ONTOLOGY_COMMIT = "${commit}";
`);
console.log(`pinned ${quads.length} statements from ${commit.slice(0, 10)} (${files.length} files)`);
