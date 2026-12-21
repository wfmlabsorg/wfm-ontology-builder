// How a model travels: as a file with the tables left out, stamped with what it was built on and
// where it came from, and listed in a gallery of models that is itself a folder of such files.
// Nothing here talks to a server: a gallery is static files beside the builder, and a fork of this
// repository carries its own.
import { ONTOLOGY_COMMIT } from "../data/source";
import { parseProject, type Origin, type Project } from "./project";

/** A gallery name: lower-case letters, digits and hyphens, so that it can only ever point inside the models folder. */
export const SLUG_OK = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const MODEL_LICENCE = "CC BY 4.0";
/** No gallery model is larger than this. A model is words and choices; anything bigger is carrying data. */
export const MODEL_MAX_BYTES = 200_000;

/** The model without what belongs to one operation's data: tables, source documents, and the names of its columns. */
export function modelOnly(p: Project): Project {
  return { ...p, datasets: [], sources: [], columns: [] };
}

/** Marks a project with the ontology it was built on. Done when it is exported, so the file says what it needs. */
export function stamp(p: Project): Project {
  return { ...p, meta: { ...p.meta, ontology: ONTOLOGY_COMMIT } };
}

/** Records a model this one started from or took in. The same one is not listed twice. */
export function cameFrom(p: Project, o: Origin): Project {
  const had = p.meta?.from ?? [];
  if (had.some(x => x.how === o.how && x.title === o.title && x.id === o.id)) return p;
  return { ...p, meta: { ...p.meta, from: [...had, o] } };
}

/** In plain words, where a project came from; empty when nothing is recorded. */
export function provenance(p: Project): string[] {
  const out: string[] = [];
  const started = (p.meta?.from ?? []).filter(x => x.how === "started-from"), joined = (p.meta?.from ?? []).filter(x => x.how === "joined");
  const name = (x: Origin) => x.title + (x.id ? ` (gallery model ${x.id})` : "");
  if (started.length) out.push(`Started from ${started.map(name).join(", ")}.`);
  if (joined.length) out.push(`Joined in: ${joined.map(name).join(", ")}.`);
  if (p.meta?.ontology && p.meta.ontology !== ONTOLOGY_COMMIT) out.push(`Last exported on WFM Ontology ${p.meta.ontology.slice(0, 7)}; this builder carries ${ONTOLOGY_COMMIT.slice(0, 7)}.`);
  return out;
}

export interface GalleryEntry {
  slug: string; title: string; summary: string; author: string; licence: string; ontology: string;
  terms: number; calculations: number; ownCalculations: number; words: number;
}
export interface Gallery { v: 1; models: GalleryEntry[] }

/** What the gallery lists for one model, worked out from the model itself. */
export function entry(slug: string, p: Project): GalleryEntry {
  return { slug, title: p.name, summary: p.description, author: p.meta?.author ?? "", licence: p.meta?.licence ?? "", ontology: (p.meta?.ontology ?? "").slice(0, 7),
    terms: p.adopted.length, calculations: Object.keys(p.variants).length, ownCalculations: p.hybrids.length, words: p.labels.length };
}

/** Why a file may not go into a gallery; empty when it may. A gallery is public, so it holds models only. */
export function galleryProblems(slug: string, text: string): string[] {
  const out: string[] = [];
  if (!SLUG_OK.test(slug)) out.push("its file name must be lower-case letters, digits and hyphens");
  if (new TextEncoder().encode(text).length > MODEL_MAX_BYTES) out.push(`it is larger than ${MODEL_MAX_BYTES / 1000} KB`);
  let p: Project;
  try { p = parseProject(JSON.parse(text)); } catch { return [...out, "it is not a project.json from this builder"]; }
  if (p.datasets.length) out.push("it carries tables; a gallery model holds no data");
  if (p.sources.length) out.push("it carries source documents");
  if (p.columns.length) out.push("it names tables and columns from someone's data");
  if (!p.description.trim()) out.push("it has no description to show in the gallery");
  if (!p.meta?.author) out.push("it does not say who wrote it (meta.author)");
  if (p.meta?.licence !== MODEL_LICENCE) out.push(`it is not marked ${MODEL_LICENCE} (meta.licence)`);
  return out;
}

/** Reads a gallery's list. Anything that is not one is an empty gallery, so a builder with no models folder still works. */
export function parseGallery(x: unknown): GalleryEntry[] {
  const m = (x as Gallery | null)?.models;
  if (!Array.isArray(m)) return [];
  return m.filter(e => e && typeof e.slug === "string" && SLUG_OK.test(e.slug) && typeof e.title === "string");
}
