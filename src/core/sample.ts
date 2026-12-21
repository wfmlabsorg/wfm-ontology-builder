// A fictional operation to show every step working. Every name and number here is made up.
import { WFM } from "../model/model";
import type { Dataset, Project } from "./project";
import { RESULT_BY, RESULT_ON, RESULT_PERIOD, RESULT_VALUE } from "./project";

const w = (id: string) => WFM + id;
const BASE = "https://example.org/example-contact-centre/";

export const SAMPLE_DESCRIPTION =
  "We run a voice and chat contact centre across two sites. Agents sit in teams, and each team is based at a site. " +
  "Every queue requires a skill, and agents have skills. Our agent states (AUX codes) record talk time, hold time, " +
  "after call work, ready time, breaks, lunch, training, coaching and team meetings. We report occupancy, " +
  "average handle time and service level for each queue, and we watch schedule adherence.";

// Bottom up: the words customers and agents actually use, as Coyle suggests.
export const SAMPLE_QUESTIONS = [
  "Why was I on hold so long before anyone answered?",
  "Can I get help in web chat instead of calling?",
  "My bill is wrong; who handles billing disputes?",
  "The agent transferred me to technical support and I waited in the queue again.",
  "What are your opening hours at the weekend?",
].join("\n");

const IMPORTED = "2026-12-01T09:00:00Z";

const csv = (rows: string[][]) => rows.map(r => r.map(v => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(",")).join("\n");

export function sampleProject(): Project {
  return {
    version: 1,
    name: "Example Contact Centre",
    base: BASE,
    description: SAMPLE_DESCRIPTION,
    labels: [
      { text: "AUX 1 Break", term: w("WFM-0016") },
      { text: "AUX 2 Lunch", term: w("WFM-0017") },
      { text: "AUX 3 Training", term: w("WFM-0018") },
      { text: "AUX 4 Coaching", term: w("WFM-0019") },
      { text: "AUX 5 Team meeting", term: w("WFM-0020") },
      { text: "Ready", term: w("WFM-0026") },
      { text: "Talk", term: w("WFM-0029") },
      { text: "Hold", term: w("WFM-0030") },
      { text: "Wrap", term: w("WFM-0031") },
      { text: "Chat handling", term: w("WFM-0032") },
    ],
    adopted: [
      // Kinds of thing and the links between them.
      "WFM-0104", "WFM-0176", "WFM-0105", "WFM-0106", "WFM-0107", "WFM-0108", "WFM-0109", "WFM-0112",
      "WFM-0118", "WFM-0119", "WFM-0120", "WFM-0121", "WFM-0122", "WFM-0123", "WFM-0124", "WFM-0130",
      // Channels.
      "WFM-0099", "WFM-0100",
      // Time components the agent states record.
      "WFM-0016", "WFM-0017", "WFM-0018", "WFM-0019", "WFM-0020", "WFM-0026", "WFM-0029", "WFM-0030", "WFM-0031", "WFM-0032",
      // Measures.
      "WFM-0035", "WFM-0050", "WFM-0064",
    ].map(w).concat(["http://www.w3.org/ns/org#OrganizationalUnit"]),
    variants: { [w("WFM-0035")]: w("WFM-0036"), [w("WFM-0050")]: w("WFM-0051"), [w("WFM-0064")]: w("WFM-0067") },
    hybrids: [],
    columns: [],
    targets: { [w("WFM-0036")]: { min: 0.75, max: 0.88 } },
    required: [{ cls: w("WFM-0104"), prop: w("WFM-0118") }, { cls: w("WFM-0108"), prop: w("WFM-0122") }, { cls: w("WFM-0112"), prop: w("WFM-0130") }],
    classes: [
      { id: "LineOfBusiness", label: "Line of business", parent: "http://www.w3.org/ns/org#OrganizationalUnit", definition: "A part of the business with its own clients and service targets." },
    ],
    properties: [
      { id: "servesLineOfBusiness", label: "serves line of business", domain: w("WFM-0108"), range: BASE + "LineOfBusiness", required: true },
      { id: "tenureBand", label: "tenure band", domain: w("WFM-0104"), range: "string", required: false, values: ["New", "Proficient", "Expert"] },
      { id: "fte", label: "FTE", domain: w("WFM-0104"), range: "decimal", required: true },
    ],
    sources: [{ name: "customer-questions.txt", text: SAMPLE_QUESTIONS }],
    traits: {
      [w("WFM-0118")]: { functional: true }, // an agent is a member of one team
      [w("WFM-0124")]: { inverse: "handles" }, // contact is handled by agent ⇔ agent handles contact
    },
    rulesOff: [],
    datasets: ([
      { name: "sites.csv", kind: "entities", cls: w("WFM-0106"), idColumn: "site", columns: { site: "", name: "label" },
        csv: csv([["site", "name"], ["north", "North Hub"], ["south", "South Hub"]]) },
      { name: "teams.csv", kind: "entities", cls: w("WFM-0105"), idColumn: "team", columns: { team: "", name: "label", site: w("WFM-0119") },
        csv: csv([["team", "name", "site"], ["t-voice-1", "Voice Team 1", "north"], ["t-chat-1", "Chat Team 1", "south"]]) },
      { name: "skills.csv", kind: "entities", cls: w("WFM-0107"), idColumn: "skill", columns: { skill: "", name: "label" },
        csv: csv([["skill", "name"], ["billing", "Billing"], ["tech", "Technical support"], ["chat", "Chat"]]) },
      { name: "lines-of-business.csv", kind: "entities", cls: BASE + "LineOfBusiness", idColumn: "lob", columns: { lob: "", name: "label" },
        csv: csv([["lob", "name"], ["consumer", "Consumer"], ["business", "Business"]]) },
      { name: "queues.csv", kind: "entities", cls: w("WFM-0108"), idColumn: "queue",
        columns: { queue: "", name: "label", channel: w("WFM-0122"), requires: w("WFM-0121"), lob: BASE + "servesLineOfBusiness" },
        csv: csv([["queue", "name", "channel", "requires", "lob"],
          ["q-billing", "Billing voice", "Voice", "billing", "consumer"],
          ["q-tech", "Tech voice", "Voice", "tech", "business"],
          ["q-chat", "Web chat", "Chat", "chat", "consumer"]]) },
      { name: "agents.csv", kind: "entities", cls: w("WFM-0176"), idColumn: "agent",
        columns: { agent: "", name: "label", team: w("WFM-0118"), site: w("WFM-0119"), skills: w("WFM-0120"), tenure: BASE + "tenureBand", fte: BASE + "fte" },
        csv: csv([["agent", "name", "team", "site", "skills", "tenure", "fte"],
          ["a01", "Avery", "t-voice-1", "north", "billing;tech", "Expert", "1.0"],
          ["a02", "Blake", "t-voice-1", "north", "billing", "Proficient", "1.0"],
          ["a03", "Casey", "t-chat-1", "south", "chat", "New", "0.5"],
          ["a04", "Drew", "t-chat-1", "south", "chat;billing", "Proficient", "0.8"]]) },
      { name: "agent-states.csv", kind: "entities", cls: w("WFM-0112"), idColumn: "code",
        columns: { code: "", name: "label", counted_as: w("WFM-0130") },
        csv: csv([["code", "name", "counted_as"],
          ["0", "Ready", "Ready"], ["1", "AUX 1 Break", "Break"], ["2", "AUX 2 Lunch", "Lunch"], ["3", "AUX 3 Training", "Training"],
          ["4", "AUX 4 Coaching", "Coaching"], ["5", "AUX 5 Team meeting", "Meeting"], ["TALK", "Talk", "Talk"],
          ["HOLD", "Hold", "Hold"], ["ACW", "Wrap", "Wrap"], ["CHAT", "Chat handling", "Chat in-work time"]]) },
      { name: "contacts.csv", kind: "entities", cls: w("WFM-0109"), idColumn: "contact",
        columns: { contact: "", queue: w("WFM-0123"), agent: w("WFM-0124") },
        csv: csv([["contact", "queue", "agent"], ["c-1001", "q-billing", "a02"], ["c-1002", "q-tech", "a01"], ["c-1003", "q-chat", "a03"], ["c-1004", "q-billing", "a04"]]) },
      { name: "occupancy.csv", kind: "results", variant: w("WFM-0036"), idColumn: "",
        columns: { queue: RESULT_ON, week: RESULT_PERIOD, occupancy: RESULT_VALUE, by: RESULT_BY },
        csv: csv([["queue", "week", "occupancy", "by"],
          ["q-billing", "2026-W48", "82%", "WFM analyst"], ["q-tech", "2026-W48", "0.79", "WFM analyst"], ["q-chat", "2026-W48", "0.86", "Reporting agent (AI)"]]) },
    ] as Dataset[]).map(d => ({ ...d, importedAt: IMPORTED })),
  };
}

const canon = (x: unknown): unknown => Array.isArray(x) ? x.map(canon) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, canon(v)])) : x;
let untouched: string | undefined;
/** True while the project is the example exactly as it loads: nothing in it is the person's own work. */
export const isExample = (p: Project): boolean => p.name === "Example Contact Centre" && JSON.stringify(canon(p)) === (untouched ??= JSON.stringify(canon(sampleProject())));
