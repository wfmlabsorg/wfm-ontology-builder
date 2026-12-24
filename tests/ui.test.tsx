// Renders the whole app in a simulated DOM and walks all five steps with the example project.
import { afterAll, expect, mock, test } from "bun:test";
import { Window } from "happy-dom";

const win = new Window({ url: "http://localhost/#taxonomy" });
Object.assign(globalThis, {
  window: win, document: win.document, navigator: win.navigator, location: win.location, history: win.history,
  localStorage: win.localStorage, HTMLElement: win.HTMLElement, Node: win.Node, Event: win.Event, MouseEvent: win.MouseEvent,
  getComputedStyle: win.getComputedStyle.bind(win), confirm: () => true, alert: () => {}, scrollTo: () => {},
  IS_REACT_ACT_ENVIRONMENT: true, __COMMIT__: "test",
});
(win as unknown as { scrollTo: () => void }).scrollTo = () => {};

const ttl = await Bun.file(new URL("../src/data/wfm-ontology.ttl", import.meta.url)).text();
mock.module("../src/data/wfm-ontology.ttl?raw", () => ({ default: ttl }));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { default: App } = await import("../src/App");

const root = document.createElement("div");
document.body.appendChild(root);
const r = createRoot(root as unknown as Element);
afterAll(() => act(() => r.unmount()));

const text = () => root.textContent ?? "";
const click = async (label: string, sel = "button") => {
  const b = [...root.querySelectorAll(sel)].find(x => x.textContent?.includes(label));
  if (!b) throw new Error(`no ${sel} with "${label}"`);
  await act(async () => { (b as unknown as { click(): void }).click(); });
};
const until = async (f: () => boolean, ms = 20000) => {
  const t0 = Date.now();
  while (!f()) { if (Date.now() - t0 > ms) throw new Error("timed out"); await act(async () => { await new Promise(res => setTimeout(res, 50)); }); }
};

test("all five steps render with the example and the guardrails run", async () => {
  await act(async () => { r.render(<App />); });
  expect(text()).toContain("Suggested terms");
  expect(text()).toContain("AUX 3 Training");
  expect(text()).toMatch(/Paid time: what you track \(10 of 34\)/);
  expect(text()).toContain("How this step works: A controlled vocabulary");
  expect(text()).toContain("customer-questions.txt");
  expect(text()).toMatch(/appears in customer-questions\.txt/);
  await click("Group by idea", "label");
  expect(text()).toContain("What work arrives");

  await click("Ontology", "nav button");
  expect(text()).toContain("How this step works: The kinds of thing");
  expect(text()).toContain("Measures: which calculation you use");
  expect(text()).toContain("recommended");
  expect(text()).toContain("Line of business");
  expect(text()).toContain("carries through a chain");

  await click("Knowledge graph", "nav button");
  expect(text()).toContain("occupancy.csv");
  expect(text()).toMatch(/\d+ statements from 9 tables/);
  expect(text()).not.toContain("Notes while building");
  await click("Run rules");
  await until(() => text().includes("facts inferred"));
  expect(text()).toContain("+6 inferred");
  expect(text()).not.toMatch(/\berror\b/);

  await click("Guardrails", "nav button");
  expect(text()).toContain("Model checks (1)");
  await click("Run");
  await until(() => text().includes("SHACL violations"));
  expect(text()).toContain("0 SHACL violations");
  expect(text()).toContain("Contacts handled by an agent without the skill the queue requires");

  await click("Export", "nav button");
  await until(() => text().includes("models.py"));
  for (const f of ["my-ontology.ttl", "data.ttl", "shapes.ttl", "checks.rq", "rules.rq", "schema.json", "project.json", "pre_tool_use.py", "settings.example.json"]) expect(text()).toContain(f);

  // The Start page walks the ladder and holds the method and credits.
  await click("Start here", "nav button");
  expect(text()).toContain("Begin step 1");
  for (const n of [1, 2, 3, 4, 5]) expect(text()).toContain(`Go to step ${n}`);
  expect(text()).toContain("SHACL");
  expect(text()).toContain("About this method");
  await click("Go to step 4");
  expect(text()).toContain("How this step works: Checks that data");

  // Closing a step's guide is remembered in this browser.
  const d = root.querySelector("details.card") as unknown as { open: boolean; dispatchEvent(e: unknown): void };
  await act(async () => { d.open = false; d.dispatchEvent(new win.Event("toggle")); });
  expect(JSON.parse(localStorage.getItem("wfm-ontology-builder:guide-hidden")!)).toEqual(["guardrails"]);

  // The project is kept in this browser.
  expect(JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!).name).toBe("Example Contact Centre");
}, 60000);

test("a starter pack loads from the Start page and the model is drawn as a graph", async () => {
  await click("Start here");
  expect(text()).toContain("Quick start: adopt the standard language");
  expect(text()).toMatch(/Core contact-centre language · \d\d terms/);
  expect(text()).toMatch(/The full WFM Ontology · \d\d\d terms/);
  const start = [...root.querySelectorAll("button")].filter(x => x.textContent?.includes("Start a new project with it"));
  expect(start.length).toBe(2);
  await act(async () => { (start[1] as unknown as { click(): void }).click(); });
  expect(text()).toContain("Your model as a graph");
  expect(text()).toMatch(/1\d\d nodes and \d+ edges/);
  expect(root.querySelector('svg[aria-label^="Graph of your model"]')).not.toBeNull();
  // Click a measure: its definition and its links appear.
  const node = [...root.querySelectorAll('svg[aria-label^="Graph of your model"] g[role="button"]')].find(x => x.getAttribute("aria-label") === "Occupancy, Measures");
  expect(node).toBeDefined();
  await act(async () => { node!.dispatchEvent(new win.MouseEvent("click", { bubbles: true }) as unknown as Event); });
  expect(text()).toContain("computed as →");
});

test("a calculation of your own is built from a standard one and becomes the one in use", async () => {
  await click("Load example");
  await click("Ontology", "nav button");
  await click("Make your own version");
  expect(text()).toContain("Your own version of");
  const save = () => [...root.querySelectorAll("button")].find(x => x.textContent?.includes("Save and use this calculation")) as unknown as { disabled: boolean };
  expect(save().disabled).toBe(true); // no name yet
  const name = root.querySelector('input[aria-label="Name of your calculation"]') as unknown as { value: string; dispatchEvent(e: unknown): void };
  const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value")!.set!;
  await act(async () => { setter.call(name, "Our way"); name.dispatchEvent(new win.Event("input", { bubbles: true })); });
  // Unchanged, it matches the standard calculation: a note, not a refusal.
  expect(text()).toContain("Use the standard calculation");
  // Untick the first quantity on top: it is marked as left out, and the note goes.
  const box = root.querySelector('.max-h-56 input[type="checkbox"]:checked') as unknown as { click(): void };
  await act(async () => { box.click(); });
  expect(text()).toContain("left out");
  expect(text()).not.toContain("Use the standard calculation");
  expect(save().disabled).toBe(false);
  await click("Save and use this calculation");
  expect(text()).toContain("yours");
  expect(text()).toContain("A local calculation, not part of the WFM Ontology");
  const saved = JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!);
  expect(saved.hybrids.map((h: { id: string }) => h.id)).toEqual(["our-way"]);
  expect(Object.values(saved.variants)).toContain(saved.base + "calculation/our-way");
  // It can be proposed to the WFM Ontology: the text is shown, with a warning that the issue is public.
  await click("propose as a standard");
  expect(text()).toContain("The issue is public");
  const link = [...root.querySelectorAll("a")].find(x => x.textContent?.includes("Open the proposal on GitHub"))!;
  expect(link.getAttribute("href")).toContain("github.com/wfmlabsorg/wfm-ontology/issues/new?title=Proposed%20calculation");
  // Copying says whether it worked: a browser that refuses the clipboard is told to the person, not swallowed.
  const clip = (f: () => Promise<void>) => Object.defineProperty(navigator, "clipboard", { value: { writeText: f }, configurable: true });
  clip(() => Promise.reject(new Error("NotAllowedError")));
  await click("Copy the text");
  await until(() => text().includes("Your browser did not allow the copy"));
  clip(() => Promise.resolve());
  await click("Copy the text");
  await until(() => text().includes("Copied."));
  expect(text()).not.toContain("Your browser did not allow the copy");
  await click("propose as a standard");
  // Taking it away puts the measure back on a standard calculation.
  await click("remove");
  const after = JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!);
  expect(after.hybrids).toEqual([]);
  expect(Object.values(after.variants).some((v: unknown) => String(v).includes("calculation/"))).toBe(false);
});

test("your words say how firmly they match, and the export step offers to join another model", async () => {
  await click("Load example");
  await click("Taxonomy", "nav button");
  const how = root.querySelector('select[aria-label="How firmly it matches"]');
  expect([...how!.querySelectorAll("option")].map(o => o.textContent)).toEqual(["means exactly", "is close to", "could mean"]);
  // Changing a word to "is close to" is saved with the project.
  const first = [...root.querySelectorAll('select[aria-label^="How firmly "]')][1] as unknown as { value: string; dispatchEvent(e: unknown): void };
  await act(async () => { first.value = "close"; first.dispatchEvent(new win.Event("change", { bubbles: true })); });
  expect(JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!).labels[0].match).toBe("close");
  await click("Export", "nav button");
  expect(text()).toContain("Join someone else's model into yours");
  const input = root.querySelector('input[aria-label="Join a my-ontology.ttl or project.json into this project"]');
  expect(input).not.toBeNull();
  // Choosing a colleague's project.json joins it: their word is added, and the page says what came in.
  const mine = JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!);
  const theirs = { ...mine, name: "Colleague model", labels: [...mine.labels, { ...mine.labels[0], text: "Zz colleague word", match: "exact" }] };
  const file = new win.File([JSON.stringify(theirs)], "project.json", { type: "application/json" });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => { (input as unknown as { dispatchEvent(e: unknown): void }).dispatchEvent(new win.Event("change", { bubbles: true })); });
  await until(() => text().includes("Joined Colleague model."));
  const after = JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!);
  expect(after.name).toBe(mine.name);
  const came = after.labels.find((l: { text: string }) => l.text === "Zz colleague word");
  expect([came.term, came.match]).toEqual([mine.labels[0].term, "exact"]);
  expect(after.labels.length).toBe(mine.labels.length + 1);
  // A file that is not a project is refused and nothing changes.
  const said: string[] = [];
  (globalThis as unknown as { alert: (m: string) => void }).alert = m => { said.push(m); };
  Object.defineProperty(input, "files", { value: [new win.File(["not json"], "notes.json")], configurable: true });
  await act(async () => { (input as unknown as { dispatchEvent(e: unknown): void }).dispatchEvent(new win.Event("change", { bubbles: true })); });
  await until(() => said.length > 0);
  expect(said[0]).toContain("not a project.json");
  expect(JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!).labels.length).toBe(mine.labels.length + 1);
  (globalThis as unknown as { alert: () => void }).alert = () => {};
});

test("step 3 asks where quantities live, answers a question on invented numbers, and step 5 adds the overlay", async () => {
  await click("Load example");
  await click("Knowledge graph", "nav button");
  expect(text()).toMatch(/Where it lives in your data \(optional\) \(0 of \d+\)/);
  expect(text()).toContain("“What was occupancy last week?”");
  expect(text()).toMatch(/Answer on the invented week: \d\d\.\d%/);
  expect(text()).toContain("Name a column above for");
  const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value")!.set!;
  const type = async (label: string, v: string) => {
    const el = root.querySelector(`input[aria-label="${label}"]`) as unknown as { dispatchEvent(e: unknown): void };
    await act(async () => { setter.call(el, v); el.dispatchEvent(new win.Event("input", { bubbles: true })); });
  };
  await type("Table that holds In-work time", "agent_time");
  await type("Column that holds In-work time", "in_work_seconds");
  await type("Table that holds Productive time", "agent_time");
  await type("Column that holds Productive time", "not a name");
  expect(text()).toContain("Use the plain name as the database has it");
  await type("Column that holds Productive time", "productive_seconds");
  expect(text()).toContain("SELECT SUM(in_work_seconds)::numeric / NULLIF(SUM(productive_seconds)::numeric, 0) AS occupancy FROM agent_time");
  await click("Export", "nav button");
  await until(() => text().includes("overlay.json"));
  expect(text()).toContain("column-comments.sql");
});

test("the guided path takes one measure from its definition to an answered question", async () => {
  await click("Start blank");
  await click("Start here", "nav button");
  await click("Start with one measure →");
  expect(text()).toContain("Follow one measure, end to end");
  expect(text()).toContain("0 of 5 stages done");
  for (const t of ["A. Definitions", "B. Taxonomy", "C. Ontology", "D. Knowledge graph", "E. Answer"]) expect(text()).toContain(t);
  expect(text()).toContain("WFM Labs wiki"); // what a publisher says occupancy means
  await click("Use Occupancy in my model");
  expect(text()).toContain("4 of 5 stages done");
  expect(text()).toContain("✓ tracked");
  expect(text()).toContain("(In-work time) ÷ (Productive time)");
  expect(text()).toMatch(/Answer on the invented week: \d\d\.\d%/);
  // Stage 4, typed a letter at a time: the field must keep its place while the page updates.
  const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value")!.set!;
  const type = async (label: string, v: string) => {
    for (let i = 1; i <= v.length; i++) {
      const el = root.querySelector(`input[aria-label="${label}"]`) as unknown as { dispatchEvent(e: unknown): void };
      await act(async () => { setter.call(el, v.slice(0, i)); el.dispatchEvent(new win.Event("input", { bubbles: true })); });
    }
  };
  const field = root.querySelector('input[aria-label="Table that holds In-work time"]');
  await type("Table that holds In-work time", "t");
  expect(root.querySelector('input[aria-label="Table that holds In-work time"]')).toBe(field); // the same field, not a rebuilt one
  await type("Column that holds In-work time", "in_work");
  await type("Table that holds Productive time", "t");
  await type("Column that holds Productive time", "productive");
  expect(text()).toContain("5 of 5 stages done");
  expect(text()).toContain("SELECT SUM(in_work)::numeric / NULLIF(SUM(productive)::numeric, 0) AS occupancy FROM t");
  // Changing the calculation in stage 3 is saved, and the path leads on into the numbered steps.
  const calc = root.querySelector("#path-calculation") as unknown as { value: string; options: { value: string }[]; dispatchEvent(e: unknown): void };
  const other = [...calc.options].map(o => o.value).find(x => x && x !== calc.value)!;
  await act(async () => { calc.value = other; calc.dispatchEvent(new win.Event("change", { bubbles: true })); });
  expect(Object.values(JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!).variants)).toContain(other);
  await click("Take the files with you in step 5");
  await until(() => text().includes("overlay.json"));
});

test("the main action leaves the example and starts a project under the operation's own name", async () => {
  await click("Load example");
  await click("Start here", "nav button");
  expect(text()).toContain("What is your operation called?");
  const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value")!.set!;
  const el = root.querySelector("#start-name") as unknown as { dispatchEvent(e: unknown): void };
  await act(async () => { setter.call(el, "North Desk"); el.dispatchEvent(new win.Event("input", { bubbles: true })); });
  await click("Start with one measure →");
  expect(text()).toContain("0 of 5 stages done");
  const saved = JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!);
  expect(saved.name).toBe("North Desk");
  expect(saved.base).toBe("https://example.org/north-desk/");
  expect(saved.labels).toEqual([]);
  // With work of their own, the same button carries on and replaces nothing.
  await click("Use Occupancy in my model");
  await click("Start here", "nav button");
  expect(text()).toContain("You are working in North Desk");
  await click("Start with one measure →");
  expect(JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!).adopted.length).toBeGreaterThan(0);
});

test("a calculation left half made is still there after leaving step 2, and goes when it is cancelled", async () => {
  await click("Load example");
  await click("Ontology", "nav button");
  await click("Make your own version");
  const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value")!.set!;
  const nameBox = () => root.querySelector('input[aria-label="Name of your calculation"]') as unknown as { value: string; dispatchEvent(e: unknown): void } | null;
  await act(async () => { setter.call(nameBox(), "Half made"); nameBox()!.dispatchEvent(new win.Event("input", { bubbles: true })); });
  const box = root.querySelector('.max-h-56 input[type="checkbox"]:checked') as unknown as { click(): void };
  await act(async () => { box.click(); });
  expect(text()).toContain("left out");
  // Back at the foot of the page leaves the step; nothing was saved to the project.
  await click("← Back");
  expect(nameBox()).toBeNull();
  expect(JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!).hybrids).toEqual([]);
  // Coming back, the editor is open with the name and the ticks as they were left.
  await click("Ontology", "nav button");
  expect(nameBox()!.value).toBe("Half made");
  expect(text()).toContain("This is as you left it");
  expect(text()).toContain("left out");
  // Cancel lets it go: the next one starts clean.
  await click("Cancel");
  await click("Knowledge graph", "nav button");
  await click("Ontology", "nav button");
  expect(nameBox()).toBeNull();
  await click("Make your own version");
  expect(nameBox()!.value).toBe("");
  expect(text()).not.toContain("This is as you left it");
  await click("Cancel");
}, 30000);

test("loading a file in step 5 holds the project it replaces, so it can be put back", async () => {
  await click("Load example");
  // Make the project the person's own, so there is something to lose.
  await act(async () => {
    const el = root.querySelector('input[aria-label="Project name"]') as unknown as { dispatchEvent(e: unknown): void };
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value")!.set!.call(el, "My own desk");
    el.dispatchEvent(new win.Event("input", { bubbles: true }));
  });
  const mine = JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!);
  expect(mine.name).toBe("My own desk");
  await click("Export", "nav button");
  const asked: string[] = [];
  (globalThis as unknown as { confirm: (m: string) => boolean }).confirm = m => { asked.push(m); return true; };
  const input = root.querySelector('input[aria-label="Load project.json or my-ontology.ttl"]')!;
  const file = new win.File([JSON.stringify({ ...mine, name: "Loaded from a file", labels: [] })], "project.json", { type: "application/json" });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => { (input as unknown as { dispatchEvent(e: unknown): void }).dispatchEvent(new win.Event("change", { bubbles: true })); });
  await until(() => text().includes("took the place of"));
  expect(asked[0]).toContain("You can put it back afterwards");
  expect(JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!).name).toBe("Loaded from a file");
  await click("Put My own desk back");
  const back = JSON.parse(localStorage.getItem("wfm-ontology-builder:project")!);
  expect(back.name).toBe("My own desk");
  expect(back.labels.length).toBe(mine.labels.length);
  (globalThis as unknown as { confirm: () => boolean }).confirm = () => true;
});
