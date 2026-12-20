import { describe, expect, test } from "bun:test";
import { Parser } from "n3";
import { buildCatalog } from "../src/model/catalog";
import { WFM } from "../src/model/model";
import { checkModel, uncovered } from "../src/core/checks";
import { parseCsv } from "../src/core/csv";
import { generateGate1 } from "../src/core/gate1";
import { match, resolveTerm } from "../src/core/match";
import { generateChecks } from "../src/core/queries";
import { dataQuads, ontologyQuads, toTurtle } from "../src/core/rdf";
import { sampleProject, SAMPLE_DESCRIPTION } from "../src/core/sample";
import { effective } from "../src/core/schema";
import { generateShapes } from "../src/core/shapes";
import { runChecks, runShacl } from "../src/core/validate";

const ttl = await Bun.file(new URL("../src/data/wfm-ontology.ttl", import.meta.url)).text();
const c = buildCatalog(ttl);
const ontoQuads = new Parser().parse(ttl);
const w = (id: string) => WFM + id;

describe("catalog: parity with the upstream checker", () => {
  test("loads without problems", () => expect(c.model.problems).toEqual([]));
  test("duration totals are terms, and a calculation built on one names it", () => {
    expect(c.terms.filter(t => t.kind === "DurationTotal").length).toBe(8);
    const asa = c.variants.get(w("WFM-0141"))!;
    expect(asa.numerator).toEqual([w("WFM-0241")]);
    expect(asa.denominator).toEqual([w("WFM-0056"), w("WFM-0057")]); // answered contacts, as its leaves
    expect(asa.formula).toEqual([]);
  });
  test("counts", () => {
    expect(c.terms.filter(t => /^WFM-\d{4}$/.test(t.id)).length).toBe(247);
    expect(c.variants.size).toBe(76);
    expect(c.model.components.length).toBe(34);
    expect(c.measures.length).toBe(26);
    expect(c.entityTypes.length).toBe(18);
    expect(c.relationships.length).toBe(21);
  });
  test("variant sides resolve to leaves", () => {
    const occ = c.variants.get(w("WFM-0036"))!;
    expect(occ.recommended).toBe(true);
    expect(occ.numerator.map(x => c.byIri.get(x)!.id)).toEqual(["WFM-0029", "WFM-0030", "WFM-0031", "WFM-0032", "WFM-0033"]);
    expect(occ.denominator).toContain(w("WFM-0026"));
    const aht = c.variants.get(w("WFM-0051"))!;
    expect(aht.numerator.map(x => c.byIri.get(x)!.id)).toEqual(["WFM-0029", "WFM-0030", "WFM-0031"]);
    const occ2 = c.variants.get(w("WFM-0037"))!;
    expect(occ2.numerator).not.toContain(w("WFM-0030"));
  });
});

describe("taxonomy: keyword matching", () => {
  const found = match(SAMPLE_DESCRIPTION, [...c.byIri.values()]);
  const ids = found.map(m => m.term.id);
  test("finds the obvious terms", () => {
    for (const id of ["WFM-0035", "WFM-0050", "WFM-0064", "WFM-0077", "WFM-0031", "WFM-0030", "WFM-0104", "WFM-0108", "WFM-0099", "WFM-0100"]) expect(ids).toContain(id);
  });
  test("every match carries a reason", () => expect(found.every(m => m.reason.length > 0)).toBe(true));
  test("resolves by id, by your label, by a term's label", () => {
    const terms = [...c.byIri.values()];
    expect(resolveTerm("WFM-0029", terms, [])).toBe(w("WFM-0029"));
    expect(resolveTerm("wrap", terms, [{ text: "Wrap", term: w("WFM-0031") }])).toBe(w("WFM-0031"));
    expect(resolveTerm("Lunch", terms, [])).toBe(w("WFM-0017"));
    expect(resolveTerm("no such thing", terms, [])).toBeUndefined();
  });
});

describe("csv", () => {
  test("quotes, doubled quotes, embedded commas and newlines", () => {
    const t = parseCsv('a,b\n"x, y","say ""hi""\nthere"\r\n1,\n');
    expect(t.header).toEqual(["a", "b"]);
    expect(t.rows).toEqual([{ a: "x, y", b: 'say "hi"\nthere' }, { a: "1", b: "" }]);
  });
});

describe("model checks", () => {
  test("a leaf is covered by itself or by a tracked total used whole", () => {
    const voice = [w("WFM-0029"), w("WFM-0030"), w("WFM-0031")];
    expect(uncovered(c, new Set([w("WFM-0028")]), voice)).toEqual([]);
    expect(uncovered(c, new Set([w("WFM-0028")]), [w("WFM-0029"), w("WFM-0031")])).toEqual([w("WFM-0029"), w("WFM-0031")]);
  });
  test("the sample flags the one gap it has", () => {
    const f = checkModel(sampleProject(), c);
    expect(f.filter(x => x.severity === "Error")).toEqual([]);
    expect(f.some(x => x.where === "Occupancy" && /Asynchronous in-work time/.test(x.message))).toBe(true);
  });
  test("a word with two meanings is an error; a word that names another term is a warning", () => {
    const p = sampleProject();
    p.labels.push({ text: "Talk", term: w("WFM-0027") }, { text: "Utilization", term: w("WFM-0035") });
    const f = checkModel(p, c);
    expect(f.some(x => x.severity === "Error" && x.where === '"talk"')).toBe(true);
    expect(f.some(x => x.severity === "Warning" && x.where === '"Utilization"')).toBe(true);
  });
  test("an adopted measure with no calculation is an error", () => {
    const p = sampleProject();
    delete p.variants[w("WFM-0050")];
    expect(checkModel(p, c).some(x => x.severity === "Error" && x.where === "Average handle time")).toBe(true);
  });
});

describe("guardrails on the sample", async () => {
  const p = sampleProject();
  const e = effective(p, c);
  const model = ontologyQuads(p, c, e);
  const data = dataQuads(p, c, e);
  const shapes = generateShapes(p, c, e);

  test("records are built and every link resolves", () => {
    expect(data.notes).toEqual([]);
    expect(data.counts[w("WFM-0176")]).toBe(4);
    expect(data.counts[p.base + "OccupancyResult"]).toBe(3);
  });
  test("exports parse back", async () => {
    for (const t of [await toTurtle(model, p.base), await toTurtle(data.quads, p.base), shapes.ttl]) expect(() => new Parser().parse(t)).not.toThrow();
  });
  test("SHACL: the sample conforms", async () => {
    const r = await runShacl(shapes.ttl, [ontoQuads, model, data.quads]);
    expect(r.filter(x => x.severity === "Violation")).toEqual([]);
  });
  test("SHACL: one bad occupancy is exactly one violation, and also outside the band", async () => {
    const q = structuredClone(p);
    const occ = q.datasets.find(d => d.name === "occupancy.csv")!;
    occ.csv += "\nq-tech,2026-W49,1.4";
    const d2 = dataQuads(q, c);
    const r = await runShacl(shapes.ttl, [ontoQuads, model, d2.quads]);
    const v = r.filter(x => x.severity === "Violation");
    expect(v.length).toBe(1);
    expect(v[0].message).toMatch(/between 0 and 1/);
    expect(r.some(x => x.severity === "Warning" && /target band/.test(x.message))).toBe(true);
  });
  test("SHACL: an agent state counted as an untracked component is caught", async () => {
    const q = structuredClone(p);
    const st = q.datasets.find(d => d.name === "agent-states.csv")!;
    st.csv += "\n9,Outage,Unscheduled system outage";
    const r = await runShacl(shapes.ttl, [ontoQuads, model, dataQuads(q, c).quads]);
    expect(r.filter(x => x.severity === "Violation").length).toBe(1);
  });
  test("SPARQL: the sample passes; a contact handled without the skill is caught", async () => {
    const checks = generateChecks(p);
    expect(checks.map(k => k.id)).toContain("skill-gap");
    const t = [ttl, await toTurtle(model, p.base), await toTurtle(data.quads, p.base)];
    const ok = await runChecks(checks, t);
    expect(ok.filter(r => r.error)).toEqual([]);
    expect(ok.filter(r => r.check.severity === "Violation" && r.rows.length)).toEqual([]);
    const q = structuredClone(p);
    q.datasets.find(d => d.name === "contacts.csv")!.csv += "\nc-1005,q-tech,a03";
    const bad = await runChecks(checks, [ttl, await toTurtle(model, p.base), await toTurtle(dataQuads(q, c).quads, p.base)]);
    const gap = bad.find(r => r.check.id === "skill-gap")!;
    expect(gap.rows.length).toBe(1);
    expect(gap.rows[0].focus).toContain("c-1005");
  });
  test("Gate 1: JSON Schema and Pydantic carry the taxonomy and the ranges", () => {
    const g = generateGate1(p, c, e);
    const s = JSON.parse(g.json);
    expect(s.$defs.AgentState.properties.isCountedAs.items.enum).toContain("Wrap");
    expect(s.$defs.OccupancyResult.properties.value.maximum).toBe(1);
    expect(s.$defs.OccupancyResult.properties.variant.const).toBe("WFM-0036");
    expect(s.$defs.HumanAgent.properties.tenureBand.enum).toEqual(["New", "Proficient", "Expert"]);
    expect(g.py).toContain("class OccupancyResult(BaseModel):");
    expect(g.py).toContain("value: float = Field(..., ge=0, le=1)");
    // "is a member of" is functional in the example: one team, not a list.
    expect(g.py).toContain('isAMemberOf: str = Field(..., description="is a member of: identifier of a Team")');
    expect(g.py).toContain("hasSkill: List[str] = []");
    expect(s.$defs.HumanAgent.required).toEqual(["id", "isAMemberOf", "fte"]);
  });
});

describe("provenance (PROV-O)", () => {
  const p = sampleProject();
  const built = dataQuads(p, c);
  const PROV = "http://www.w3.org/ns/prov#";
  test("every record says where it came from; results say who produced them", () => {
    const agents = built.quads.filter(q => q.predicate.value.endsWith("rdf-syntax-ns#type") && q.object.value === w("WFM-0176")).map(q => q.subject.value);
    for (const a of agents) expect(built.quads.some(q => q.subject.value === a && q.predicate.value === PROV + "wasDerivedFrom")).toBe(true);
    const ai = built.quads.find(q => q.predicate.value.endsWith("#type") && q.object.value === PROV + "SoftwareAgent");
    expect(ai?.subject.value).toContain("producer/reporting-agent-ai");
    expect(built.quads.filter(q => q.predicate.value === PROV + "wasAttributedTo").length).toBe(3);
  });
  test("a record with no source is a violation; an agent in two teams breaks the functional link", async () => {
    const shapes = generateShapes(p, c).ttl;
    const strip = built.quads.filter(q => !(q.subject.value.endsWith("/human-agent/a01") && q.predicate.value === PROV + "wasDerivedFrom"));
    const r1 = await runShacl(shapes, [ontoQuads, ontologyQuads(p, c), strip]);
    expect(r1.filter(x => x.severity === "Violation").map(x => x.message)).toEqual([
      "Every Agent must say where it came from (prov:wasDerivedFrom).",
      "Every Human agent must say where it came from (prov:wasDerivedFrom).",
    ]);
    const q = structuredClone(p);
    q.datasets.find(d => d.name === "agents.csv")!.csv += "\na05,Emery,t-voice-1;t-chat-1,north,billing,New,1.0";
    const r2 = await runShacl(shapes, [ontoQuads, ontologyQuads(q, c), dataQuads(q, c).quads]);
    expect(r2.filter(x => x.severity === "Violation").length).toBe(1);
    expect(r2.find(x => x.severity === "Violation")!.message).toMatch(/at most one value/);
  });
});

describe("rules that derive facts", async () => {
  const p = sampleProject();
  const { generateRules } = await import("../src/core/rules");
  const { runRules } = await import("../src/core/validate");
  const rules = generateRules(p, c);
  const t = [ttl, await toTurtle(ontologyQuads(p, c), p.base), await toTurtle(dataQuads(p, c).quads, p.base)];
  const out = await runRules(rules, t);
  const by = (id: string) => out.find(r => r.rule.id === id)!;
  test("all rules run", () => expect(out.filter(r => r.error)).toEqual([]));
  test("eligibility: an agent qualifies only with every required skill", () => {
    const pairs = by("eligible").facts.map(f => f.s.split("/").pop() + "→" + f.o.split("/").pop()).sort();
    expect(pairs).toEqual(["a01→q-billing", "a01→q-tech", "a02→q-billing", "a03→q-chat", "a04→q-billing", "a04→q-chat"]);
  });
  test("inverse: agents handle the contacts that were handled by them", () => {
    expect(by("inverse-handles").facts.length).toBe(4);
    expect(by("inverse-handles").facts.every(f => f.p === p.base + "handles")).toBe(true);
  });
  test("part-of is transitive: a break counts toward every total above it", () => {
    const brk = by("counts-toward").facts.filter(f => f.s.endsWith("/agent-state/1")).map(f => c.label(f.o)).sort();
    expect(brk).toContain("Non-productive state time");
    expect(brk).toContain("Logged-in time");
    expect(brk).toContain("Paid time");
  });
  test("subclass: results are measure results; lines of business are organizational units", () => {
    expect(by("subclass").facts.filter(f => f.o === p.base + "MeasureResult").length).toBe(3);
    expect(by("subclass").facts.filter(f => f.o === "http://www.w3.org/ns/org#OrganizationalUnit").length).toBe(2);
  });
  test("a switched-off rule is left out", async () => {
    const { activeRules } = await import("../src/core/rules");
    const q = { ...p, rulesOff: ["eligible"] };
    const ids = activeRules(q, generateRules(q, c)).map(r => r.id);
    expect(ids).not.toContain("eligible");
    expect(ids).toContain("counts-toward");
  });
});

describe("hook templates", async () => {
  const p = sampleProject();
  const { generateHooks } = await import("../src/core/hooks");
  const { generateGate1 } = await import("../src/core/gate1");
  const { generateChecks } = await import("../src/core/queries");
  const files = generateHooks(p, c, generateChecks(p), { models: generateGate1(p, c).py, shapes: generateShapes(p, c).ttl, ontology: "", data: "", wfm: ttl });
  const f = (n: string) => files.find(x => x.name === n)!.text;
  test("settings register both gates on the same matcher", () => {
    const s = JSON.parse(f("settings.example.json"));
    expect(s.hooks.PreToolUse[0].hooks[0].command).toContain("pre_tool_use.py");
    expect(s.hooks.PostToolUse[0].matcher).toBe(s.hooks.PreToolUse[0].matcher);
  });
  test("the config maps records the way data.ttl does", () => {
    const cfg = JSON.parse(f("config.json"));
    expect(cfg.classes.HumanAgent.slug).toBe("human-agent");
    expect(cfg.classes.HumanAgent.fields.isAMemberOf).toEqual({ iri: w("WFM-0118"), kind: "link", ranges: ["team"], home: "team" });
    // A link to an Agent accepts a human agent's record: a narrower kind is in range.
    expect(cfg.classes.Contact.fields.isHandledBy).toEqual({ iri: w("WFM-0124"), kind: "link", ranges: ["agent", "human-agent"], home: "agent" });
    expect(cfg.results.OccupancyResult.variant).toBe(w("WFM-0036"));
    expect(cfg.vocab["aux 3 training"]).toBe(w("WFM-0018"));
  });
  test("hooks use the documented decision forms, and fail closed", () => {
    expect(f("pre_tool_use.py")).toContain('"permissionDecision": "deny"');
    expect(f("post_tool_use.py")).toContain('"decision": "block"');
    expect(f("pre_tool_use.py")).toContain("except Exception");
    expect(f("post_tool_use.py")).toContain("except Exception");
  });
  test("Gate 2 reads MCP results as Claude Code passes them (captured from a live session)", () => {
    const py = Bun.which("python3");
    if (!py) return;
    const fs = require("node:fs");
    const dir = fs.mkdtempSync(require("node:os").tmpdir() + "/hooks-");
    fs.writeFileSync(dir + "/guardrails.py", f("guardrails.py").replace("TOOLS: dict[str, dict] = {", 'TOOLS: dict[str, dict] = {"mcp__wfm__get_occupancy": {"output": "OccupancyResult"},'));
    fs.writeFileSync(dir + "/config.json", f("config.json"));
    const block = JSON.stringify([{ type: "text", text: JSON.stringify([{ on: "q-tech", period: "2026-W49", value: 0.81 }]) }]);
    const code = `import json,sys; sys.path.insert(0, ${JSON.stringify(dir)}); from guardrails import records_from as r
img = {"type": "image", "data": "", "mimeType": "image/png"}
for resp in (json.loads(sys.argv[1]), {"content": json.loads(sys.argv[1])}, {"structuredContent": [{"on": "q-tech", "value": 0.81}]}, json.loads(sys.argv[1]) + [img]):
    print(json.dumps([[x["type"], x["on"]] for x in r("mcp__wfm__get_occupancy", resp)[0]]))
# A guarded tool must return readable, typed records; an unguarded one is left alone.
print(json.dumps(r("mcp__wfm__get_occupancy", "not json")[1]))
print(json.dumps(r("mcp__wfm__get_occupancy", [{"type": ["OccupancyResult"], "value": 2}])[1]))
print(json.dumps(r("mcp__other__tool", "not json")))`;
    const out = Bun.spawnSync([py, "-c", code, block]);
    expect(out.stderr.toString()).toBe("");
    const lines = out.stdout.toString().trim().split("\n");
    expect(lines.slice(0, 4)).toEqual(Array(4).fill('[["OccupancyResult", "q-tech"]]'));
    expect(lines[4]).toContain("not JSON records");
    expect(lines[5]).toContain("invalid type");
    expect(lines[6]).toBe("[[], []]");
  });
  test("the Python compiles", () => {
    const py = Bun.which("python3");
    if (!py) return;
    const dir = require("node:fs").mkdtempSync(require("node:os").tmpdir() + "/hooks-");
    for (const n of ["guardrails.py", "pre_tool_use.py", "post_tool_use.py", "models.py"]) require("node:fs").writeFileSync(dir + "/" + n, f(n));
    const r = Bun.spawnSync([py, "-m", "py_compile", ...["guardrails.py", "pre_tool_use.py", "post_tool_use.py", "models.py"].map(n => dir + "/" + n)]);
    expect(r.stderr.toString()).toBe("");
    expect(r.exitCode).toBe(0);
  });
});

describe("bottom up", async () => {
  const { matchAll, ideaOf } = await import("../src/core/match");
  const terms = [...c.byIri.values()].filter(t => t.kind !== "MeasureVariant");
  test("documents are matched like the description, and each reason names its source", () => {
    const m = matchAll("We run voice queues.", [{ name: "faq.txt", text: "Can I get help in web chat? Who handles the queue?" }], terms);
    const queue = m.find(x => x.term.iri === w("WFM-0108"))!;
    expect(queue.found).toEqual(["your description", "faq.txt"]);
    expect(m.find(x => x.reason.includes("faq.txt"))).toBeDefined();
    expect(m[0].found.length).toBe(2); // found in more places ranks first
  });
  test("terms group by idea", () => {
    expect(ideaOf(c.byIri.get(w("WFM-0104"))!)).toBe("Who");
    expect(ideaOf(c.byIri.get(w("WFM-0112"))!)).toBe("When");
    expect(ideaOf(c.byIri.get("http://www.w3.org/ns/prov#SoftwareAgent")!)).toBe("Who");
  });
});

describe("review fixes", async () => {
  const { stem } = await import("../src/core/match");
  test("singular and plural stem alike", () => {
    for (const [a, b] of [["site", "sites"], ["case", "cases"], ["queue", "queues"], ["handle", "handling"], ["process", "processes"]]) expect(stem(a)).toBe(stem(b));
  });
  test("two tables with the same name are two sources", () => {
    const p = sampleProject();
    const d = p.datasets.find(x => x.name === "sites.csv")!;
    p.datasets.push({ ...d, csv: "site,name\nwest,West" });
    const srcs = new Set(dataQuads(p, c).quads.filter(q => q.predicate.value.endsWith("#wasDerivedFrom")).map(q => q.object.value));
    expect([...srcs].filter(s => s.includes("source/sites-csv")).sort()).toEqual([p.base + "source/sites-csv", p.base + "source/sites-csv-2"]);
  });
});

describe("guide", () => {
  test("covers every step, and docs/GUIDE.md is up to date", async () => {
    const { GUIDE } = await import("../src/ui/guide-content");
    expect(GUIDE.map(g => g.id)).toEqual(["taxonomy", "ontology", "graph", "guardrails", "export"]);
    const { guideMarkdown } = await import("../scripts/guide");
    expect(await Bun.file(new URL("../docs/GUIDE.md", import.meta.url)).text()).toBe(guideMarkdown());
  });
});

describe("result value bounds", () => {
  test("a part over its whole is in [0, 1]; another ratio is at least 0", async () => {
    const { valueBounds } = await import("../src/model/catalog");
    const b = (id: string) => valueBounds(c.variants.get(w(id))!);
    expect(b("WFM-0036")).toEqual({ min: 0, max: 1 }); // occupancy
    expect(b("WFM-0076")).toEqual({ min: 0 }); // attrition: separations over average headcount can exceed 1
  });
  test("a formula variant takes the range the ontology states, open at either end", async () => {
    const { valueBounds, boundsText, PROPORTION } = await import("../src/model/catalog");
    const b = (id: string) => valueBounds(c.variants.get(w(id))!);
    expect(b("WFM-0078")).toEqual({ min: 0, max: 1 }); // schedule adherence
    expect(b("WFM-0086")).toEqual({ min: 0, max: 2 }); // sMAPE
    expect(b("WFM-0085")).toEqual({ min: 0 }); // MAPE
    expect(b("WFM-0197")).toEqual({ min: -1 }); // percentage bias: forecast 90, actual 100 is -0.1
    expect(b("WFM-0160")).toEqual({ min: -1 }); // net staffing as a share: negative when understaffed
    expect(b("WFM-0205")).toEqual({ max: 1 }); // schedule efficiency: below zero when the mismatch exceeds the requirement
    expect(boundsText(b("WFM-0205"))).toBe(" of at most 1");
    // Every proportion now has a range, from the ontology or from its arithmetic.
    const open = [...c.variants.values()].filter(v => v.unit === PROPORTION && !Object.keys(valueBounds(v)).length);
    expect(open.map(v => v.id)).toEqual([]);
  });
});
