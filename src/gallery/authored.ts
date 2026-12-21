// The models WFM Labs writes for the gallery. Each is worked out from the catalogue, so it stays
// right when the ontology is synced; only the choice of measures and the floor words are written
// by hand. Every operation here is invented: no name, word or number comes from a real one.
import type { Catalog } from "../model/catalog";
import { WFM } from "../model/model";
import { measuresOnFrame } from "../core/packs";
import { emptyProject, type Hybrid, type LocalLabel, type MatchStrength, type Project } from "../core/project";
import { hybridIri } from "../core/hybrid";
import { MODEL_LICENCE, stamp } from "../core/travel";

const AUTHOR = "WFM Labs";
type Word = [text: string, term: string, match?: MatchStrength];

function model(c: Catalog, slug: string, name: string, description: string, measures: string[], words: Word[], more: Partial<Project> = {}): { slug: string; project: Project } {
  const { adopted, variants } = measuresOnFrame(c, measures);
  const labels: LocalLabel[] = words.map(([text, term, match]) => {
    if (!c.byIri.has(WFM + term)) throw new Error(`${slug}: ${term} is not in the WFM Ontology`);
    return { text, term: WFM + term, ...(match && match !== "exact" ? { match } : {}) };
  });
  for (const m of measures) if (!variants[WFM + m]) throw new Error(`${slug}: ${m} has no recommended calculation`);
  const project: Project = { ...emptyProject(), name, description, base: `https://example.org/${slug}/`,
    adopted: [...new Set([...adopted, ...labels.map(l => l.term)])].sort(), variants, labels, ...more,
    meta: { author: AUTHOR, licence: MODEL_LICENCE } };
  return { slug, project: stamp(project) };
}

const VOICE_WORDS: Word[] = [
  ["Ready", "WFM-0026"], ["On call", "WFM-0029"], ["Hold", "WFM-0030"], ["Wrap", "WFM-0031"], ["ACW", "WFM-0031"],
  ["Break", "WFM-0016"], ["Lunch", "WFM-0017"], ["Training", "WFM-0018"], ["Coaching", "WFM-0019"], ["Team meeting", "WFM-0020"],
];

export function authored(c: Catalog): { slug: string; project: Project }[] {
  const voice = model(c, "voice-core", "Voice centre: the core five",
    "An invented single-channel voice centre that reports the five measures most centres start with: service level, average speed of answer, abandonment, average handle time and occupancy. Each uses the calculation the WFM Ontology recommends. A good first model to open, and a plain base to join your own words into.",
    ["WFM-0064", "WFM-0140", "WFM-0068", "WFM-0050", "WFM-0035"], VOICE_WORDS);

  const blended = model(c, "voice-and-chat", "Voice and chat, blended",
    "An invented centre that handles calls, chats and cases with the same agents. Its own words for chat and case work are tied to the standard working-time terms, some as close matches and not exact ones, and it reports the ten headline measures. Open it to see how a second channel shows up in the words and in what a measure is made of.",
    ["WFM-0064", "WFM-0050", "WFM-0035", "WFM-0045", "WFM-0077", "WFM-0079", "WFM-0068", "WFM-0140", "WFM-0082", "WFM-0145"],
    [...VOICE_WORDS, ["In chat", "WFM-0032"], ["Chat wrap", "WFM-0032", "close"], ["Email and cases", "WFM-0033", "close"]]);

  const planning = model(c, "planning-and-scheduling", "Planning and scheduling",
    "An invented planning team's view: shrinkage, absenteeism, schedule adherence and conformance, forecast accuracy and occupancy. It has only a few floor words; the weight is in the planning measures. Open it if you forecast and schedule more than you manage the floor.",
    ["WFM-0045", "WFM-0145", "WFM-0077", "WFM-0079", "WFM-0082", "WFM-0035"],
    [["Break", "WFM-0016"], ["Lunch", "WFM-0017"], ["Training", "WFM-0018"], ["1:1", "WFM-0019", "close"], ["Huddle", "WFM-0020", "close"]]);

  // The same voice centre, with one calculation of its own: after-contact work is left out of the top of occupancy.
  const std = c.variants.get(voice.project.variants[WFM + "WFM-0035"])!;
  const h: Hybrid = { id: "occupancy-without-wrap", label: "Occupancy without wrap", basedOn: std.iri,
    numerator: std.numerator.filter(q => q !== WFM + "WFM-0031"), denominator: std.denominator,
    definition: "In-work time without after-contact work, over productive time. An illustration of a local calculation; it reads lower than the standard one on the same data." };
  if (h.numerator.length === std.numerator.length) throw new Error("own-occupancy: the standard occupancy no longer counts after-contact work on top");
  const base = "https://example.org/own-occupancy/";
  const own = model(c, "own-occupancy", "A centre with its own occupancy",
    "The voice centre again, but it computes occupancy its own way: after-contact work is left out of the top. The calculation is marked as local and says where it differs from the standard. Open it to see what a calculation of your own looks like before you make one.",
    ["WFM-0064", "WFM-0140", "WFM-0068", "WFM-0050", "WFM-0035"], VOICE_WORDS, { hybrids: [h] });
  own.project = { ...own.project, base, variants: { ...own.project.variants, [WFM + "WFM-0035"]: hybridIri(base, h.id) } };

  return [voice, blended, planning, own];
}
