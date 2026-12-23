// Draws the eight figures. Every number comes from the builder's own invented week (src/core/demo.ts)
// and every term from the WFM Ontology, so the pictures agree with what the tool shows.
//
//   bun scripts/figures/build.ts                 the copies the builder shows, in src/figures (areas open builder steps)
//   bun scripts/figures/build.ts <dir> wiki      copies for the wiki: areas open wiki articles, and <name>.map.json
//                                                lists each area so an image map can be written for a rendered PNG
import { mkdirSync, writeFileSync } from "node:fs";
import { C, T, box, chip, chips, circle, arrow, line, figure, height, hot, resolve, overlay, type Key, type Target } from "./lib";

const OUT = process.argv[2] ?? "src/figures";
const TARGET: Target = process.argv[3] === "wiki" ? "wiki" : "app";
mkdirSync(OUT, { recursive: true });
const save = (name: string, w: number, h: number, title: string, sub: string, body: string, foot = "") => {
  const areas = resolve(TARGET);
  writeFileSync(`${OUT}/${name}.svg`, figure(w, h, title, sub, body, foot, overlay(areas)));
  if (TARGET === "wiki") writeFileSync(`${OUT}/${name}.map.json`, JSON.stringify({ w, h, title, sub, areas }, null, 1));
  console.log(name, areas.length, "areas");
};
const INVENTED = "Figures are from one invented week for one invented contact centre, the same week the builder uses. They show the arithmetic and are not a benchmark.";

// ---------------------------------------------------------------- 1. Ecosystem
{
  let b = "";
  const band = (x: number, w: number, label: string, fill: string) => box(x, 108, w, 612, { fill, stroke: "none", r: 14 }) + T(x + 18, 134, label, { size: 12, weight: 700, fill: C.soft });
  b += band(30, 340, "PUBLISHED, THE SAME FOR EVERYONE", "#F4F6F8");
  b += band(390, 420, "IN YOUR BROWSER", "#EEF5FB");
  b += band(830, 340, "IN YOUR OPERATION", "#F4F6F8");

  // left column
  b += box(50, 150, 300, 92, { stroke: C.def }) + T(66, 176, "What publishers say", { size: 16, weight: 700 }) + T(66, 198, "Textbooks, standards bodies and vendor documentation, each read and linked.", { size: 13, fill: C.soft, max: 270 });
  b += arrow([[200, 242], [200, 276]], { color: C.def });
  b += box(50, 278, 300, 190, { stroke: C.ont, sw: 2.5, fill: C.ontT }) + T(66, 306, "WFM Ontology", { size: 19, weight: 700, fill: C.ont });
  b += T(66, 330, "Every term and measure, and every way each measure is computed, under a permanent identifier.", { size: 13.5, max: 270 });
  b += chips(66, 396, 270, [{ s: "WFM-0036", fill: "#fff" }, { s: "WFM-0092", fill: "#fff" }, { s: "WFM-0093", fill: "#fff" }], { mono: true, size: 12, stroke: C.ont }).svg;
  b += T(66, 450, "Open on GitHub. CC BY 4.0.", { size: 12.5, fill: C.soft });
  b += arrow([[200, 468], [200, 520]], { color: C.ont });
  b += T(212, 499, "generates", { size: 12, fill: C.soft });
  b += box(50, 522, 300, 122, { stroke: C.tax }) + T(66, 548, "WFM Labs wiki", { size: 16, weight: 700 });
  b += T(66, 570, "A reading page for each measure, and articles that explain each rung of the ladder.", { size: 13, fill: C.soft, max: 270 });
  b += T(66, 628, "wiki.wfmlabs.org", { size: 12.5, mono: true, fill: C.tax });

  // middle: the builder
  b += box(410, 150, 380, 330, { stroke: C.tax, sw: 2.5 }) + T(428, 180, "WFM Ontology Builder", { size: 19, weight: 700, fill: C.tax });
  b += T(428, 203, "Where you record what your measures mean.", { size: 13.5 });
  const steps: [string, string, string, string][] = [["1", "Taxonomy", "your words tied to published terms", C.tax], ["2", "Ontology", "which way you compute each measure", C.ont], ["3", "Knowledge graph", "your tables, as connected facts", C.kg], ["4", "Guardrails", "checks generated from the model", C.guard], ["5", "Export", "files people and software can read", C.out]];
  const stepKeys: Key[] = ["taxonomy", "ontology", "graph", "guardrails", "export"];
  hot("hub", 50, 278, 300, 190); hot("wiki", 50, 522, 300, 122); hot("start", 410, 150, 380, 66, "app"); hot("export", 850, 150, 300, 110, "app"); hot("models", 390, 664, 780, 44);
  steps.forEach(([n, name, what, col], i) => {
    const y = 222 + i * 48;
    hot(stepKeys[i], 428, y, 344, 40, "app");
    b += box(428, y, 344, 40, { fill: "#fff", stroke: col, r: 8 }) + circle(450, y + 20, 12, n, col) + T(472, y + 18, name, { size: 14, weight: 700 }) + T(472, y + 34, what, { size: 12, fill: C.soft });
  });
  // inputs from you
  const ins = ["Your words and codes", "Your choice per measure", "Your tables, as CSV"];
  ins.forEach((s, i) => { const x = 410 + i * 128; b += box(x, 530, 122, 50, { fill: C.yoursT, stroke: C.yours, r: 8 }) + T(x + 61, 551, s, { size: 12.5, anchor: "middle", max: 112, lh: 15 }); b += arrow([[x + 61, 530], [x + 61, 484]], { color: C.yours }); });
  b += box(410, 600, 380, 44, { fill: "#fff", stroke: C.line, dash: "5 4" }) + T(600, 627, "No account, no server, no AI model. Nothing leaves your browser.", { size: 12.5, anchor: "middle", fill: C.soft });

  // arrows between columns
  b += arrow([[350, 350], [408, 350]], { color: C.ont, sw: 2.5 });
  b += T(379, 338, "built on", { size: 12, fill: C.soft, anchor: "middle" });
  b += arrow([[410, 420], [352, 420]], { color: C.yours, dash: "6 4" });
  b += T(380, 444, "propose", { size: 11.5, fill: C.yours, anchor: "middle" });

  // right column
  b += arrow([[790, 300], [848, 300]], { color: C.out, sw: 2.5 });
  b += T(819, 288, "export", { size: 12, fill: C.soft, anchor: "middle" });
  b += box(850, 150, 300, 110, { stroke: C.out }) + T(866, 176, "Your model, as files", { size: 16, weight: 700 });
  b += chips(866, 190, 275, ["my-ontology.ttl", "shapes.ttl", "schema.json", "overlay.json"], { mono: true, size: 11.5 }).svg;
  const readers: [string, string, string][] = [["People", "A colleague, a partner or an auditor reads what each number means.", C.tax], ["Your data team", "The query for each measure, computed your way, over your columns.", C.kg], ["An AI agent", "Each action is checked against the model before and after it runs.", C.guard]];
  readers.forEach(([who, what, col], i) => {
    const y = 290 + i * 100;
    b += box(850, y, 300, 86, { stroke: col }) + `<rect x="850" y="${y}" width="8" height="86" rx="4" fill="${col}"/>` + T(872, y + 26, who, { size: 15.5, weight: 700 }) + T(872, y + 46, what, { size: 12.5, fill: C.soft, max: 265, lh: 16 });
    if (i === 1) hot("graph", 850, y, 300, 86);
    if (i === 2) hot("guardrails", 850, y, 300, 86);
  });
  b += arrow([[1000, 260], [1000, 288]], { color: C.out });
  b += box(850, 600, 300, 44, { fill: "#fff", stroke: C.line, dash: "5 4" }) + T(1000, 627, "Your production data stays where it is.", { size: 12.5, anchor: "middle", fill: C.soft });

  // bottom strip: models travel
  b += box(390, 664, 780, 44, { fill: "#fff", stroke: C.yours, r: 22 });
  b += T(780, 691, "Models travel between people as a file, a link or a gallery entry, and can be joined.", { size: 13.5, anchor: "middle" });
  b += box(50, 664, 300, 44, { fill: "#fff", stroke: C.line, r: 22 }) + T(200, 691, "Anyone can fork either repository.", { size: 13, anchor: "middle", fill: C.soft });

  save("01-ecosystem", 1200, 750, "How the pieces fit", "A public ontology says what the measures are. The builder is where one operation records which of them it uses. The files it exports are what people and software check against.", b);
}

// ---------------------------------------------------------------- 2. The ladder
{
  let b = "";
  const rungs: { n: string; name: string; q: string; ex: string; std: string; col: string; tint: string }[] = [
    { n: "1", name: "Taxonomy", q: "What do we call things, and which word is the same as which?", ex: "“Wrap”, “ACW” and “after-call work” all mean After-contact work.", std: "SKOS", col: C.tax, tint: C.taxT },
    { n: "2", name: "Ontology", q: "What is each thing, and how is each measure computed?", ex: "Occupancy = in-work time ÷ productive time. A proportion. Summed before dividing.", std: "RDF, OWL", col: C.ont, tint: C.ontT },
    { n: "3", name: "Knowledge graph", q: "Where are the facts, and where did each one come from?", ex: "In-work time for last week is in this table and column, loaded on this date.", std: "RDF, SPARQL, PROV-O", col: C.kg, tint: C.kgT },
    { n: "4", name: "Guardrails", q: "Does this record, or this action by an AI agent, fit the model?", ex: "A tool call with a field missing is stopped before the tool runs.", std: "SHACL, SPARQL, JSON Schema", col: C.guard, tint: C.guardT },
  ];
  const W = 262, X0 = 40, GAP = 14, BASE = 640, RISE = 70;
  rungs.forEach((r, i) => {
    const x = X0 + i * (W + GAP), top = 346 - i * RISE;
    b += box(x, top, W, BASE - top, { fill: r.tint, stroke: r.col, sw: 2, r: 12 });
    hot((["taxonomy", "ontology", "graph", "guardrails"] as Key[])[i], x, top, W, BASE - top);
    b += circle(x + 30, top + 34, 17, r.n, r.col) + T(x + 56, top + 41, r.name, { size: 20, weight: 700, fill: r.col });
    b += T(x + 18, top + 76, r.q, { size: 14.5, weight: 600, max: W - 36, lh: 19 });
    const qh = height(r.q, { size: 14.5, weight: 600, max: W - 36, lh: 19 });
    const ey = top + 76 + qh + 2;
    const eh = height(r.ex, { size: 13, max: W - 60, lh: 17 }) + 34;
    b += box(x + 14, ey, W - 28, eh, { fill: "#fff", stroke: "none", r: 8 }) + T(x + 26, ey + 20, "EXAMPLE", { size: 10.5, weight: 700, fill: r.col }) + T(x + 26, ey + 38, r.ex, { size: 13, max: W - 60, lh: 17 });
    b += T(x + 18, BASE - 38, "STANDARD", { size: 10.5, weight: 700, fill: C.soft }) + T(x + 18, BASE - 18, r.std, { size: 13.5, mono: true });
    if (i < 3) b += arrow([[x + W - 40, top - 10], [x + W + GAP + 30, top - RISE + 22]], { color: C.faint, dash: "5 4" });
  });
  b += T(40, 150, "Each rung needs the one below it.", { size: 15, weight: 600 });
  b += T(40, 172, "Checks on an AI agent are only as good as the facts they read, the facts only as good as the rule that defines them, and the rule only as good as the words it is written in.", { size: 13.5, fill: C.soft, max: 470, lh: 18 });
  hot("export", 40, 664, 1090, 46);
  b += box(40, 664, 1090, 46, { fill: C.outT, stroke: C.out, r: 12 }) + circle(70, 687, 15, "5", C.out) + T(96, 693, "Export", { size: 17, weight: 700 }) + T(170, 693, "The builder adds a fifth step: every rung written out as files that people and software can check against.", { size: 13.5, fill: C.soft });
  save("02-ladder", 1200, 740, "The ladder, from shared words to checked actions", "Four rungs, each answering one question. The builder's steps 1 to 4 are these rungs, in this order.", b);
}

// ---------------------------------------------------------------- 3. One measure, five stages
{
  let b = "";
  const PW = 218, GAP = 12, X0 = 31, Y = 112, H = 478;
  const st: [string, string, string, string, string][] = [["A", "Definitions", "What publishers say the word means", C.def, C.defT], ["B", "Taxonomy", "Where it sits among broader terms", C.tax, C.taxT], ["C", "Ontology", "The rule that computes it", C.ont, C.ontT], ["D", "Knowledge graph", "The table and column that hold it", C.kg, C.kgT], ["E", "Answer", "A plain question, answered by the rule", C.out, C.outT]];
  const px = (i: number) => X0 + i * (PW + GAP);
  st.forEach(([l, name, sub, col, tint], i) => {
    const x = px(i);
    b += box(x, Y, PW, H, { fill: tint, stroke: col, sw: 2, r: 12 });
    hot((["occupancy", "taxonomy", "ontology", "graph", "path"] as Key[])[i], x, Y, PW, H);
    b += circle(x + 26, Y + 30, 15, l, col) + T(x + 50, Y + 36, name, { size: 17, weight: 700, fill: col });
    b += T(x + 14, Y + 66, sub, { size: 12.5, fill: C.soft, max: PW - 28, lh: 16 });
  });
  for (let i = 0; i < 4; i++) b += arrow([[px(i) + PW - 6, Y + 30], [px(i) + PW + GAP + 8, Y + 30]], { color: C.ink, sw: 3 });
  const inner = (i: number, y: number, h: number) => box(px(i) + 12, y, PW - 24, h, { fill: "#fff", stroke: "none", r: 8 });
  // A: three readings
  const reads: [string, string, string, string][] = [["A textbook", "Time handling contacts over time handling or waiting.", "exact", C.ok], ["A vendor's help page", "Handling time as a share of time signed in.", "close", C.yours], ["A glossary", "How busy agents are.", "possible", C.faint]];
  reads.forEach(([who, q, m, col], i) => {
    const y = 208 + i * 102;
    b += inner(0, y, 98) + T(px(0) + 22, y + 19, who, { size: 11.5, weight: 700, fill: C.soft }) + T(px(0) + 22, y + 37, q, { size: 12, italic: true, max: PW - 50, lh: 14 }) + chip(px(0) + 22, y + 71, m, { fill: "#fff", stroke: col, color: col, size: 11 }).svg;
  });
  b += T(px(0) + 14, 536, "Each published reading is matched as exact, close or possible. Examples, paraphrased.", { size: 11.5, fill: C.soft, max: PW - 28, lh: 14.5 });
  // B: a tree
  {
    const x = px(1) + 12;
    b += inner(1, 212, 300);
    const node = (nx: number, ny: number, s: string, strong = false) => chip(nx, ny, s, { fill: strong ? C.tax : C.taxT, color: strong ? "#fff" : C.ink, size: 11.5 });
    b += node(x + 10, 226, "Paid time").svg;
    b += line(x + 24, 250, x + 24, 274, C.tax) + node(x + 18, 274, "Productive time", true).svg;
    b += line(x + 36, 298, x + 36, 322, C.tax) + node(x + 30, 322, "In-work time", true).svg;
    ["Talk time", "Hold time", "After-contact work"].forEach((s, i) => { const y = 364 + i * 30; b += line(x + 50, 346, x + 50, y + 12, C.tax) + line(x + 50, y + 12, x + 60, y + 12, C.tax) + node(x + 60, y, s).svg; });
    b += line(x + 36, 298, x + 36, 472, C.tax, 1.5, "3 3") + line(x + 36, 472, x + 44, 472, C.tax) + node(x + 44, 460, "Available-idle time").svg;
    b += T(px(1) + 14, 536, "Every quantity has one place. Occupancy is built from the two in dark blue.", { size: 11.5, fill: C.soft, max: PW - 28, lh: 14.5 });
  }
  // C: the rule
  {
    const x = px(2), cx = x + PW / 2;
    b += inner(2, 212, 150);
    b += T(cx, 236, "Occupancy", { size: 13, weight: 700, anchor: "middle", fill: C.ont });
    b += T(cx, 272, "In-work time", { size: 16, weight: 600, anchor: "middle" }) + line(x + 34, 284, x + PW - 34, 284, C.ink, 2) + T(cx, 310, "Productive time", { size: 16, weight: 600, anchor: "middle" });
    b += chip(cx - 43, 326, "WFM-0036", { mono: true, size: 11.5, fill: C.ontT, color: C.ont, w: 86 }).svg;
    const facts: [string, string][] = [["Unit", "a proportion"], ["Rolls up as", "ratio of sums"], ["Counted", "when worked"], ["Status", "recommended"]];
    facts.forEach(([k, v], i) => { const y = 392 + i * 30; b += T(x + 16, y, k, { size: 12, fill: C.soft }) + T(x + PW - 16, y, v, { size: 12.5, weight: 600, anchor: "end" }) + line(x + 14, y + 9, x + PW - 14, y + 9, "#fff", 1.5); });
    b += T(x + 14, 536, "Or one of three other published ways, or a calculation of your own.", { size: 11.5, fill: C.soft, max: PW - 28, lh: 14.5 });
  }
  // D: term → column
  {
    const x = px(3) + 12, w = PW - 24;
    b += inner(3, 212, 300);
    const pair = (y: number, term: string, col: string) => chip(x + 10, y, term, { fill: C.kgT, size: 11.5 }).svg + arrow([[x + 30, y + 26], [x + 30, y + 48]], { color: C.kg, sw: 1.75 }) + box(x + 10, y + 50, w - 20, 30, { fill: "#fff", stroke: C.kg, r: 6 }) + T(x + 18, y + 70, col, { size: 10.5, mono: true });
    b += pair(226, "In-work time", "agent_time.in_work_sec");
    b += pair(322, "Productive time", "agent_time.productive_sec");
    b += T(x + 10, 434, "loaded from", { size: 11, fill: C.soft }) + T(x + 10, 452, "agent_time.csv", { size: 11.5, mono: true }) + T(x + 10, 476, "each fact traced to its table", { size: 11, fill: C.soft }) + T(x + 10, 494, "example names", { size: 11, fill: C.faint, italic: true });
    b += T(px(3) + 14, 536, "Terms are joined to your own tables and columns.", { size: 11.5, fill: C.soft, max: PW - 28, lh: 14.5 });
  }
  // E: answer
  {
    const x = px(4), cx = x + PW / 2;
    b += box(x + 12, 212, PW - 24, 62, { fill: "#fff", stroke: C.out, r: 14 }) + T(cx, 238, "“What was occupancy", { size: 13, anchor: "middle", weight: 600 }) + T(cx, 256, "last week?”", { size: 13, anchor: "middle", weight: 600 });
    b += arrow([[cx, 276], [cx, 298]], { color: C.out });
    b += box(x + 12, 300, PW - 24, 92, { fill: C.ink, stroke: "none", r: 8 });
    ["SELECT", "\u00a0\u00a0SUM(in_work_sec)", "\u00a0\u00a0/ SUM(productive_sec)", "FROM agent_time"].forEach((s, i) => { b += T(x + 22, 322 + i * 18, s, { size: 11, mono: true, fill: "#fff" }); });
    b += arrow([[cx, 394], [cx, 416]], { color: C.out });
    b += box(x + 12, 418, PW - 24, 94, { fill: "#fff", stroke: "none", r: 8 }) + T(cx, 468, "83.9%", { size: 38, weight: 700, anchor: "middle" }) + T(cx, 496, "on the invented week", { size: 11.5, fill: C.soft, anchor: "middle" });
    b += T(x + 14, 536, "The query follows the rule from stage C, so the answer can be checked.", { size: 11.5, fill: C.soft, max: PW - 28, lh: 14.5 });
  }
  save("03-one-measure", 1200, 640, "One measure, followed all the way: occupancy", "The builder's guided path takes a single measure through five lettered stages on one screen.", b, INVENTED);
}

// ---------------------------------------------------------------- 4. Same week, four answers
{
  let b = "";
  // hours in the invented week
  const seg: { k: string; label: string; h: number; col: string }[] = [
    { k: "talk", label: "Talk", h: 1074.5, col: "#1F618D" }, { k: "acw", label: "After-contact work", h: 210.2, col: "#2E86C1" }, { k: "hold", label: "Hold", h: 70.1, col: "#5DADE2" }, { k: "other", label: "Chat and asynchronous", h: 104.7, col: "#85C1E9" },
    { k: "idle", label: "Available, idle", h: 280.3, col: "#F5B041" }, { k: "notready", label: "Breaks, meals, training, meetings and other not-ready time", h: 355.7, col: "#B2BABB" }, { k: "absent", label: "Absent, late or left early", h: 60.7, col: "#E6B0AA" },
  ];
  const total = seg.reduce((s, x) => s + x.h, 0), X = 40, BW = 900, scale = BW / total;
  const xs: Record<string, [number, number]> = {}; let cx = X;
  for (const s of seg) { const w = s.h * scale; xs[s.k] = [cx, w]; cx += w; }
  // the week
  b += T(X, 128, "One week of scheduled time for sixty agents, by what the agents were doing", { size: 14.5, weight: 600 });
  seg.forEach(s => { const [x, w] = xs[s.k]; b += `<rect x="${x}" y="140" width="${w}" height="44" fill="${s.col}" stroke="#fff" stroke-width="1.5"/>`; });
  const lab = (k: string, text: string, tx: number, ty: number, anchor: "start" | "middle" | "end" = "middle") => { const [x, w] = xs[k]; return line(x + w / 2, 184, x + w / 2, ty - 14, C.faint, 1) + T(tx, ty, text, { size: 12, anchor, fill: C.soft }); };
  b += T(xs.talk[0] + xs.talk[1] / 2, 167, "Talk  1,075 h", { size: 13, weight: 600, fill: "#fff", anchor: "middle" });
  b += T(xs.idle[0] + xs.idle[1] / 2, 167, "Idle  280 h", { size: 12.5, weight: 600, anchor: "middle" });
  b += T(xs.notready[0] + xs.notready[1] / 2, 167, "Not ready  356 h", { size: 12.5, weight: 600, anchor: "middle" });
  b += lab("acw", "After-contact work 210 h", xs.acw[0] + xs.acw[1] / 2 + 8, 214, "end");
  b += lab("hold", "Hold 70 h", xs.hold[0] + xs.hold[1] / 2 + 6, 234);
  b += lab("other", "Chat and asynchronous 105 h", xs.other[0] + xs.other[1] / 2 - 8, 214, "start");
  b += lab("absent", "Absent, late or left early 61 h", xs.absent[0] + xs.absent[1] / 2 + 8, 240, "end");
  // legend
  b += `<rect x="${X}" y="262" width="22" height="14" fill="${C.ont}"/>` + T(X + 30, 274, "counted on top and underneath", { size: 12.5 });
  b += `<rect x="${X + 250}" y="262" width="22" height="14" fill="#D7BDE2"/>` + T(X + 280, 274, "counted underneath only", { size: 12.5 });
  b += `<rect x="${X + 460}" y="262" width="22" height="14" fill="#fff" stroke="${C.line}"/>` + T(X + 490, 274, "not counted", { size: 12.5 });
  const rows: { id: string; name: string; rule: string; top: string[]; under: string[]; val: string; rec?: boolean }[] = [
    { id: "WFM-0036", name: "In-work time over productive time", rule: "Recommended. Time handling contacts against time handling or ready.", top: ["talk", "acw", "hold", "other"], under: ["idle"], val: "83.9%", rec: true },
    { id: "WFM-0037", name: "Talk and after-contact work, hold left out", rule: "Voice only. Hold is in neither part.", top: ["talk", "acw"], under: ["idle"], val: "82.1%" },
    { id: "WFM-0092", name: "In-work time over logged-in time", rule: "Breaks, training and meetings are underneath.", top: ["talk", "acw", "hold", "other"], under: ["idle", "notready"], val: "69.6%" },
    { id: "WFM-0093", name: "In-work time over scheduled time", rule: "Absence and lateness are underneath too.", top: ["talk", "acw", "hold", "other"], under: ["idle", "notready", "absent"], val: "67.7%" },
  ];
  rows.forEach((r, i) => {
    const y = 304 + i * 92;
    if (r.rec) b += box(X - 12, y - 6, 1144, 84, { fill: C.ontT, stroke: "none", r: 10 });
    hot("calc", X - 12, y - 6, 1144, 84);
    b += chip(X, y + 2, r.id, { mono: true, size: 11.5, fill: "#fff", stroke: C.ont, color: C.ont, w: 86 }).svg + T(X + 96, y + 18, r.name, { size: 14.5, weight: 700 }) + T(X + 96 + r.name.length * 8.4 + 14, y + 18, r.rule, { size: 12.5, fill: C.soft });
    seg.forEach(s => { const [x, w] = xs[s.k]; const f = r.top.includes(s.k) ? C.ont : r.under.includes(s.k) ? "#D7BDE2" : "#fff"; b += `<rect x="${x}" y="${y + 32}" width="${w}" height="30" fill="${f}" stroke="${f === "#fff" ? C.line : "#fff"}" stroke-width="1.25"/>`; });
    b += T(1128, y + 60, r.val, { size: 34, weight: 700, anchor: "end", fill: r.rec ? C.ont : C.ink });
  });
  b += T(1128, 274, "Occupancy", { size: 12.5, weight: 700, anchor: "end", fill: C.soft });
  save("04-same-week-four-answers", 1200, 720, "Same week, same name, four different numbers", "The WFM Ontology records four published ways to compute occupancy. They differ only in which time is counted. The builder is where an operation records the one it uses.", b, INVENTED);
}

// ---------------------------------------------------------------- 5. A calculation of your own
{
  let b = "";
  const card = (x: number, title: string, sub: string, col: string, tint: string, iri: string, top: (string | { s: string; out?: boolean })[], under: string[], val: string, tag: string) => {
    let s = box(x, 112, 470, 392, { fill: tint, stroke: col, sw: 2, r: 12 });
    s += chip(x + 18, 126, tag, { fill: col, color: "#fff", size: 11.5, weight: 700 }).svg;
    s += T(x + 18, 176, title, { size: 19, weight: 700 }) + T(x + 18, 198, sub, { size: 13, fill: C.soft, max: 434 });
    s += T(x + 18, 232, "ON TOP", { size: 10.5, weight: 700, fill: C.soft });
    let cx = x + 18;
    for (const t of top) { const o = typeof t === "string" ? { s: t } : t; const c = chip(cx, 240, o.s, { fill: "#fff", stroke: o.out ? C.bad : col, color: o.out ? C.bad : C.ink, size: 11.5 }); s += c.svg; if (o.out) s += line(cx + 8, 253, cx + c.w - 8, 253, C.bad, 1.75); cx += c.w + 5; }
    s += line(x + 18, 282, x + 452, 282, C.ink, 2);
    s += T(x + 18, 304, "UNDERNEATH", { size: 10.5, weight: 700, fill: C.soft });
    s += chips(x + 18, 312, 440, under, { fill: "#fff", stroke: col, size: 11.5, gap: 5 }).svg;
    s += T(x + 18, 424, val, { size: 40, weight: 700 }) + T(x + 150, 424, "on the invented week", { size: 12.5, fill: C.soft });
    s += T(x + 18, 452, "IDENTIFIER", { size: 10.5, weight: 700, fill: C.soft }) + T(x + 18, 472, iri, { size: 11, mono: true, max: 440, lh: 15 });
    return s;
  };
  const inwork = ["Talk", "Hold", "After-contact work", "Chat", "Asynchronous"], under = ["Talk", "Hold", "After-contact work", "Chat", "Asynchronous", "Available-idle"];
  b += card(40, "Occupancy: in-work time over productive time", "A published calculation, the recommended one.", C.ont, C.ontT, "https://wfmlabs.org/ontology/WFM-0036", inwork, under, "83.9%", "PUBLISHED");
  b += card(690, "Occupancy without wrap", "A calculation of your own, started from the published one.", C.yours, C.yoursT, "https://example.org/my-operation/calculation/\noccupancy-without-wrap", ["Talk", "Hold", { s: "After-contact work", out: true }, "Chat", "Asynchronous"], under, "71.8%", "YOURS, LOCAL");
  hot("calc", 40, 112, 470, 392); hot("own", 690, 112, 470, 392);
  b += arrow([[512, 250], [688, 250]], { color: C.yours, sw: 2.5 });
  b += T(600, 214, "start from the nearest", { size: 12.5, anchor: "middle", fill: C.soft }) + T(600, 232, "published calculation", { size: 12.5, anchor: "middle", fill: C.soft });
  b += box(522, 290, 156, 92, { fill: "#fff", stroke: C.bad, r: 10 }) + T(600, 312, "THE DIFFERENCE,", { size: 10.5, weight: 700, anchor: "middle", fill: C.bad }) + T(600, 326, "STATED", { size: 10.5, weight: 700, anchor: "middle", fill: C.bad }) + T(600, 348, "After-contact work is not counted on top.", { size: 12, anchor: "middle", max: 140, lh: 15 });
  // proposal path
  b += box(40, 522, 1120, 64, { fill: "#fff", stroke: C.line, r: 12, dash: "6 4" });
  b += T(60, 550, "It stays yours.", { size: 14.5, weight: 700 }) + T(60, 570, "Marked local, in your own namespace, shown beside the published ones.", { size: 12.5, fill: C.soft });
  b += arrow([[520, 554], [600, 554]], { color: C.yours, dash: "6 4" });
  b += T(616, 550, "Or propose it.", { size: 14.5, weight: 700 }) + T(616, 570, "The builder writes the proposal. You read it and submit it as a GitHub issue yourself.", { size: 12.5, fill: C.soft });
  save("05-your-own-calculation", 1200, 636, "When no published calculation fits", "You mark which quantities are counted on top and underneath. The builder saves the result as yours and states how it differs.", b, INVENTED);
}

// ---------------------------------------------------------------- 6. Joining two models
{
  let b = "";
  const colX = [40, 440, 840], CW = 320;
  const head = (i: number, t: string, s: string, col: string) => box(colX[i], 112, CW, 60, { fill: col, stroke: "none", r: 10 }) + T(colX[i] + 18, 138, t, { size: 17, weight: 700, fill: "#fff" }) + T(colX[i] + 18, 158, s, { size: 12.5, fill: "#fff" });
  b += head(0, "Your model", "Northside support", C.tax) + head(1, "Their model", "A partner's operation", C.kg) + head(2, "Your model after joining", "Nothing of yours is overwritten", C.ink);
  colX.forEach(x => hot("models", x, 112, CW, 60));
  b += T(400, 150, "+", { size: 34, weight: 700, anchor: "middle", fill: C.soft }) + T(800, 150, "=", { size: 34, weight: 700, anchor: "middle", fill: C.soft });
  const rows: { item: string; mine?: string; theirs?: string; out: string; tag: string; col: string; note: string }[] = [
    { item: "Service level", mine: "WFM-0065", theirs: "WFM-0065", out: "WFM-0065", tag: "same", col: C.faint, note: "Both have it and agree. Kept once." },
    { item: "Shrinkage", theirs: "WFM-0046", out: "WFM-0046", tag: "added", col: C.ok, note: "Only they have it. Added to yours." },
    { item: "Occupancy", mine: "WFM-0036", theirs: "WFM-0092", out: "WFM-0036", tag: "yours kept", col: C.bad, note: "You differ. Yours stays; the difference is listed." },
    { item: "Occupancy without wrap", theirs: "their own", out: "their own", tag: "added, origin kept", col: C.yours, note: "Their own calculation, marked with its origin." },
  ];
  rows.forEach((r, i) => {
    const y = 190 + i * 96;
    const cell = (ci: number, v: string | undefined, col: string) => v === undefined
      ? box(colX[ci], y, CW, 80, { fill: "#fff", stroke: C.line, dash: "5 4", r: 10 }) + T(colX[ci] + CW / 2, y + 46, "not in this model", { size: 12.5, anchor: "middle", fill: C.faint, italic: true })
      : box(colX[ci], y, CW, 80, { fill: "#fff", stroke: col, r: 10 }) + T(colX[ci] + 16, y + 30, r.item, { size: 15, weight: 700 }) + chip(colX[ci] + 16, y + 42, v, { mono: v.startsWith("WFM"), size: 11.5, fill: C.mist }).svg;
    b += cell(0, r.mine, C.tax) + cell(1, r.theirs, C.kg);
    b += box(colX[2], y, CW, 80, { fill: "#fff", stroke: r.col, sw: 2, r: 10 }) + T(colX[2] + 16, y + 26, r.item, { size: 15, weight: 700 });
    const c1 = chip(colX[2] + 16, y + 34, r.out, { mono: r.out.startsWith("WFM"), size: 11.5, fill: C.mist }); b += c1.svg;
    b += chip(colX[2] + 22 + c1.w, y + 34, r.tag, { size: 11.5, fill: r.col, color: "#fff", weight: 700 }).svg;
    b += T(colX[2] + 16, y + 73, r.note, { size: 11.5, fill: C.soft });
    b += arrow([[colX[1] + CW + 6, y + 40], [colX[2] - 6, y + 40]], { color: r.col, sw: 2 });
  });
  b += box(40, 584, 1120, 46, { fill: C.mist, stroke: "none", r: 10 }) + T(60, 612, "A model is the words, the terms in use and the calculations. It carries no tables, no source documents and no column names, so none of that travels with it.", { size: 13 });
  save("06-joining-models", 1200, 680, "Joining someone else's model into yours", "A model arrives as a file, a link or a gallery entry. Joining adds what you lack and never changes what you chose.", b, "The identifiers for service level and shrinkage are shown as examples of published calculations.");
}

// ---------------------------------------------------------------- 7. The files and who reads them
{
  let b = "";
  const lanes: { who: string; why: string; files: string[]; col: string; tint: string; note?: string }[] = [
    { who: "A colleague or a partner", why: "Reads what each number means, or joins your model into theirs.", files: ["my-ontology.ttl", "model.json"], col: C.tax, tint: C.taxT },
    { who: "Your data team", why: "Gets the query for each measure, computed your way, and a comment for each column.", files: ["overlay.json", "column-comments.sql"], col: C.kg, tint: C.kgT, note: "only when you named columns in step 3" },
    { who: "A graph store or a validator", why: "Loads your records and runs the checks that find the ones breaking a rule.", files: ["data.ttl", "shapes.ttl", "checks.rq", "rules.rq"], col: C.ont, tint: C.ontT },
    { who: "An AI agent's tool loop", why: "Validates each tool call before it runs and each result before it is used.", files: ["schema.json", "models.py", "hook scripts"], col: C.guard, tint: C.guardT },
    { who: "You, later", why: "Load it back into the builder and keep editing.", files: ["project.json"], col: C.out, tint: C.outT },
  ];
  b += box(40, 250, 170, 150, { fill: C.ink, stroke: "none", r: 14 }) + T(125, 300, "Step 5", { size: 14, fill: "#D5DBDF", anchor: "middle" }) + T(125, 330, "Export", { size: 26, weight: 700, fill: "#fff", anchor: "middle" }) + T(125, 360, "one download", { size: 13, fill: "#D5DBDF", anchor: "middle" });
  hot("export", 40, 250, 170, 150);
  lanes.forEach((l, i) => {
    const y = 112 + i * 96, mid = y + 41;
    hot((["models", "graph", "standards", "guardrails", "export"] as Key[])[i], 290, y, 870, 82);
    b += arrow([[210, 325], [250, 325], [250, mid], [288, mid]], { color: l.col, sw: 2 });
    b += box(290, y, 870, 82, { fill: l.tint, stroke: l.col, r: 12 });
    b += chips(306, y + 14, 330, l.files, { mono: true, size: 12.5, fill: "#fff", stroke: l.col }).svg;
    if (l.note) b += T(306, y + 70, l.note, { size: 11.5, fill: C.soft, italic: true });
    b += arrow([[640, mid], [684, mid]], { color: l.col, sw: 2 });
    b += T(700, y + 32, l.who, { size: 16, weight: 700, fill: l.col }) + T(700, y + 52, l.why, { size: 12.5, max: 440, lh: 16 });
  });
  save("07-files-and-readers", 1200, 620, "What comes out, and who it is for", "One export gives each reader the form they can use. The same model is behind every file.", b);
}

// ---------------------------------------------------------------- 8. Guardrails around an agent
{
  let b = "";
  const Y = 190, H = 120;
  const node = (x: number, w: number, t: string, s: string, col: string, fill = "#fff") => box(x, Y, w, H, { fill, stroke: col, sw: 2, r: 12 }) + T(x + w / 2, Y + 44, t, { size: 16.5, weight: 700, anchor: "middle", fill: fill === "#fff" ? C.ink : "#fff" }) + T(x + w / 2, Y + 68, s, { size: 12.5, anchor: "middle", fill: fill === "#fff" ? C.soft : "#fff", max: w - 24, lh: 16 });
  const gate = (x: number, n: string, q: string, files: string[]) => {
    hot("guardrails", x, Y - 26, 220, H + 52);
    let s = box(x, Y - 26, 220, H + 52, { fill: C.guardT, stroke: C.guard, sw: 2.5, r: 12 });
    s += T(x + 110, Y + 4, "GATE " + n, { size: 13, weight: 700, anchor: "middle", fill: C.guard }) + T(x + 110, Y + 34, q, { size: 13.5, weight: 600, anchor: "middle", max: 200, lh: 17 });
    s += chips(x + 12, Y + 102, 210, files, { mono: true, size: 11, fill: "#fff", stroke: C.guard, gap: 4 }).svg;
    return s;
  };
  b += node(40, 150, "AI agent", "proposes an action, as a tool call", C.ink);
  b += gate(222, "1", "Is the call well formed, with every field the model requires?", ["schema.json", "models.py"]);
  b += node(474, 150, "The tool runs", "a query, a schedule change, a report", C.ink);
  b += gate(656, "2", "Does what came back fit the model and pass its checks?", ["shapes.ttl", "checks.rq"]);
  b += box(908, Y, 252, H, { fill: C.ok, stroke: C.ok, r: 12 }) + T(1034, Y + 40, "The agent may use", { size: 16.5, weight: 700, anchor: "middle", fill: "#fff" }) + T(1034, Y + 62, "the result", { size: 16.5, weight: 700, anchor: "middle", fill: "#fff" }) + T(1034, Y + 88, "and say which rule it followed", { size: 12.5, anchor: "middle", fill: "#fff" });
  [[190, 222], [442, 474], [624, 656], [876, 908]].forEach(([a, c]) => { b += arrow([[a + 2, Y + 60], [c - 3, Y + 60]], { color: C.ink, sw: 2.5 }); });
  // refusals
  const refuse = (gx: number, eg: string) => arrow([[gx + 110, Y + H + 26], [gx + 110, 400]], { color: C.bad, sw: 2 }) + box(gx - 25, 402, 270, 92, { fill: C.badT, stroke: C.bad, r: 10 }) + T(gx + 110, 428, "Stopped, with the reason", { size: 14, weight: 700, anchor: "middle", fill: C.bad }) + T(gx + 110, 450, eg, { size: 12.5, anchor: "middle", max: 246, lh: 16 });
  b += refuse(222, "For example: a field is missing, or a value is the wrong kind.");
  b += refuse(656, "For example: a record lacks a link the model says it must have.");
  b += arrow([[197, 448], [130, 448], [130, Y + H + 4]], { color: C.bad, dash: "6 4" });
  b += arrow([[631, 470], [560, 470], [560, 530], [95, 530], [95, Y + H + 4]], { color: C.bad, dash: "6 4" });
  b += T(343, 548, "the agent is told why, and can correct the action", { size: 12, fill: C.bad, anchor: "middle" });
  hot("guardrails", 936, 402, 224, 112, "app");
  b += box(936, 402, 224, 112, { fill: C.mist, stroke: "none", r: 10 }) + T(952, 426, "Where the gates come from", { size: 12.5, weight: 700 }) + T(952, 446, "The builder generates all four files from your model in step 4. Nobody writes them by hand.", { size: 12, fill: C.soft, max: 196, lh: 15.5 });
  b += T(40, 132, "Two gates stand between an agent and your operation. Both are read from the same model people read.", { size: 14.5, weight: 600 });
  save("08-guardrails", 1200, 600, "How an AI agent's actions are checked", "The fourth rung. The agent does not need to be trusted to know the definitions, because every action passes through them.", b, "The builder supplies the files and hook scripts. It does not run an agent or call an AI model itself.");
}
