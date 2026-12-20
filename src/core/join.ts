// Joining someone else's model into yours. Nothing of yours is overwritten: what they have and you
// lack is added, and wherever the two disagree yours is kept and the difference is listed, so a
// person decides each one knowingly. Their own classes, properties and calculations move into your
// namespace, and a calculation of theirs keeps a note of the address it came from.
import type { Catalog } from "../model/catalog";
import { hybridIri, newHybridId, sameQuantities, withHybrids } from "./hybrid";
import { strength, type Hybrid, type Project } from "./project";

export interface Joined { project: Project; added: string[]; differences: string[] }

const count = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export function joinProjects(mine: Project, theirs: Project, cat: Catalog): Joined {
  const c = cat.standard ?? cat, them = theirs.name || "the other model";
  const differences: string[] = [], n = { terms: 0, calcs: 0, hybrids: 0, words: 0, classes: 0, props: 0, required: 0, traits: 0, targets: 0 };

  // Their calculations first: other things point at them.
  const hybrids: Hybrid[] = [...mine.hybrids], moved = new Map<string, string>(); // their address → the address here
  for (const h of theirs.hybrids) {
    const was = hybridIri(theirs.base, h.id);
    const twin = hybrids.find(x => x.basedOn === h.basedOn && sameQuantities(x.numerator, h.numerator) && sameQuantities(x.denominator, h.denominator));
    if (twin) { moved.set(was, hybridIri(mine.base, twin.id)); continue; }
    if (!c.variants.has(h.basedOn)) { differences.push(`Their calculation "${h.label}" starts from a calculation this builder does not know, and was left out.`); continue; }
    const clash = hybrids.some(x => x.id === h.id || x.label.trim().toLowerCase() === h.label.trim().toLowerCase());
    const label = clash ? `${h.label} (${them})` : h.label, id = hybrids.some(x => x.id === h.id) ? newHybridId({ hybrids }, label) : h.id;
    if (clash) differences.push(`Their calculation "${h.label}" has the same name as one of yours but counts different quantities. Both are kept; theirs is named "${label}".`);
    hybrids.push({ ...h, id, label, origin: h.origin ?? was });
    moved.set(was, hybridIri(mine.base, id)); n.hybrids++;
  }
  // An address in their namespace becomes the same name in yours.
  const here = (iri: string) => moved.get(iri) ?? (iri.startsWith(theirs.base) ? mine.base + iri.slice(theirs.base.length) : iri);
  const cc = withHybrids(c, { base: mine.base, hybrids });

  const adopted = [...mine.adopted];
  for (const t of theirs.adopted) if (c.byIri.has(t) && !adopted.includes(t)) { adopted.push(t); n.terms++; }

  const variants = { ...mine.variants };
  for (const [m, v0] of Object.entries(theirs.variants)) {
    const v = here(v0);
    if (!theirs.adopted.includes(m) || !cc.variants.has(v)) continue;
    const had = mine.adopted.includes(m) ? variants[m] : undefined;
    if (!had) { variants[m] = v; n.calcs++; }
    else if (had !== v) differences.push(`${c.label(m)}: you compute it as ${cc.label(had)}; ${them} computes it as ${cc.label(v)}. Yours is kept. Both are in step 2 if you want to change.`);
  }

  const labels = [...mine.labels], key = (s: string) => s.trim().toLowerCase();
  for (const l of theirs.labels) {
    if (!c.byIri.has(l.term)) continue;
    if (labels.some(x => key(x.text) === key(l.text) && x.term === l.term && strength(x) === strength(l))) continue;
    const exact = strength(l) === "exact" ? labels.find(x => key(x.text) === key(l.text) && strength(x) === "exact" && x.term !== l.term) : undefined;
    if (exact) { differences.push(`"${l.text}" means ${c.label(exact.term)} for you and ${c.label(l.term)} for ${them}. Yours is kept: a word can only mean one thing exactly.`); continue; }
    labels.push(l); n.words++;
  }

  const classes = [...mine.classes];
  for (const k0 of theirs.classes) {
    const k = { ...k0, ...(k0.parent ? { parent: here(k0.parent) } : {}) }, had = classes.find(x => x.id === k.id);
    if (!had) { classes.push(k); n.classes++; }
    else if (had.label !== k.label || (had.parent ?? "") !== (k.parent ?? "") || (had.definition ?? "") !== (k.definition ?? ""))
      differences.push(`You both have a class called ${had.label}, described differently. Yours is kept.`);
  }
  const properties = [...mine.properties];
  for (const x0 of theirs.properties) {
    const x = { ...x0, domain: here(x0.domain), range: here(x0.range) }, had = properties.find(y => y.id === x.id);
    if (!had) { properties.push(x); n.props++; }
    else if (had.domain !== x.domain || had.range !== x.range || had.required !== x.required || (had.values ?? []).join("\u0001") !== (x.values ?? []).join("\u0001"))
      differences.push(`You both have a property called ${had.label}, set up differently. Yours is kept.`);
  }

  const required = [...mine.required];
  for (const r0 of theirs.required) { const r = { cls: here(r0.cls), prop: here(r0.prop) }; if (!required.some(x => x.cls === r.cls && x.prop === r.prop)) { required.push(r); n.required++; } }

  const traits = { ...mine.traits };
  for (const [rel, t] of Object.entries(theirs.traits)) {
    const had = traits[rel], flat = (x: typeof t) => `${!!x.functional}|${!!x.transitive}|${x.inverse?.trim() ?? ""}`;
    if (!had) { traits[rel] = t; n.traits++; }
    else if (flat(had) !== flat(t)) differences.push(`The relationship "${c.label(rel)}" has different traits in the two models. Yours are kept.`);
  }

  const targets = { ...mine.targets };
  for (const [v0, t] of Object.entries(theirs.targets)) {
    const v = here(v0), had = targets[v];
    if (!cc.variants.has(v)) continue;
    if (!had) { targets[v] = t; n.targets++; }
    else if (had.min !== t.min || had.max !== t.max) differences.push(`${cc.label(v)}: your target band is ${had.min ?? "…"} to ${had.max ?? "…"}; theirs is ${t.min ?? "…"} to ${t.max ?? "…"}. Yours is kept.`);
  }

  const added = [
    n.terms && count(n.terms, "term") + " adopted", n.calcs && count(n.calcs, "calculation") + " chosen for measures you had not set",
    n.hybrids && count(n.hybrids, "calculation") + ` of ${them}'s own, kept as theirs`, n.words && count(n.words, "word"),
    n.classes && count(n.classes, "class", "classes"), n.props && count(n.props, "property", "properties"),
    n.required && count(n.required, "required link"), n.traits && count(n.traits, "relationship") + " given traits", n.targets && count(n.targets, "target band"),
  ].filter((x): x is string => !!x);
  return { project: { ...mine, hybrids, adopted, variants, labels, classes, properties, required, traits, targets }, added, differences };
}
