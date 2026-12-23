// One visual language for every figure: same palette, type sizes, boxes and arrows.
export const C = {
  ink: "#2C3E50", soft: "#5D6D7E", faint: "#95A5A6", line: "#C5CED6", paper: "#FFFFFF", mist: "#F4F6F8",
  tax: "#2E86C1", taxT: "#E8F2FA",
  ont: "#7D3C98", ontT: "#F3EAF7",
  kg: "#138D75", kgT: "#E4F4F0",
  guard: "#CA6F1E", guardT: "#FBEFE3",
  out: "#2C3E50", outT: "#E9ECEF",
  def: "#707B7C", defT: "#EEF0F0",
  yours: "#B7770D", yoursT: "#FEF5E0",
  ok: "#1E8449", okT: "#E6F4EA", bad: "#C0392B", badT: "#FBEAE8",
};
const FONT = "'IBM Plex Sans', 'Segoe UI', Helvetica, Arial, sans-serif";
const MONO = "'IBM Plex Mono', 'DejaVu Sans Mono', Menlo, Consolas, monospace";
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export interface TO { size?: number; weight?: number; fill?: string; anchor?: "start" | "middle" | "end"; mono?: boolean; italic?: boolean; lh?: number; max?: number }
const cw = (o: TO) => (o.size ?? 15) * (o.mono ? 0.61 : (o.weight ?? 400) >= 600 ? 0.59 : 0.545);
export function wrap(s: string, o: TO): string[] {
  if (!o.max) return s.split("\n");
  const per = Math.max(4, Math.floor(o.max / cw(o))), out: string[] = [];
  for (const para of s.split("\n")) {
    let line = "";
    for (const w of para.split(" ")) {
      if (line && (line + " " + w).length > per) { out.push(line); line = w; } else line = line ? line + " " + w : w;
    }
    out.push(line);
  }
  return out;
}
/** Text, wrapped to o.max pixels when given. y is the first baseline. */
export function T(x: number, y: number, s: string, o: TO = {}): string {
  const size = o.size ?? 15, lh = o.lh ?? Math.round(size * 1.35), lines = wrap(s, o);
  return `<text x="${x}" y="${y}" font-family="${o.mono ? MONO : FONT}" font-size="${size}" font-weight="${o.weight ?? 400}" fill="${o.fill ?? C.ink}" text-anchor="${o.anchor ?? "start"}"${o.italic ? ' font-style="italic"' : ""}>` +
    lines.map((l, i) => `<tspan x="${x}" dy="${i ? lh : 0}">${esc(l)}</tspan>`).join("") + `</text>`;
}
export const height = (s: string, o: TO = {}) => wrap(s, o).length * (o.lh ?? Math.round((o.size ?? 15) * 1.35));

export function box(x: number, y: number, w: number, h: number, o: { fill?: string; stroke?: string; r?: number; sw?: number; dash?: string } = {}): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r ?? 10}" fill="${o.fill ?? C.paper}" stroke="${o.stroke ?? C.line}" stroke-width="${o.sw ?? 1.5}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ""}/>`;
}
/** A pill with centred text. Returns the markup and its width. */
export function chip(x: number, y: number, s: string, o: { fill?: string; stroke?: string; color?: string; size?: number; mono?: boolean; w?: number; weight?: number; h?: number } = {}): { svg: string; w: number } {
  const size = o.size ?? 13, w = o.w ?? Math.ceil(s.length * cw({ size, mono: o.mono, weight: o.weight ?? 500 }) + 22), h = o.h ?? size + 13;
  return { w, svg: `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${o.fill ?? C.mist}" stroke="${o.stroke ?? "none"}" stroke-width="1.25"/>` + T(x + w / 2, y + h / 2 + size * 0.35, s, { size, anchor: "middle", fill: o.color ?? C.ink, mono: o.mono, weight: o.weight ?? 500 }) };
}
/** Chips laid out left to right, wrapping at maxW. Returns markup and the y after the last row. */
export function chips(x: number, y: number, maxW: number, items: (string | { s: string; fill?: string; stroke?: string; color?: string })[], o: { fill?: string; stroke?: string; color?: string; size?: number; mono?: boolean; gap?: number } = {}): { svg: string; y: number } {
  const size = o.size ?? 13, rowH = size + 13 + 7, gap = o.gap ?? 6;
  let cx = x, cy = y, svg = "";
  for (const it of items) {
    const i = typeof it === "string" ? { s: it } : it;
    const c = chip(0, 0, i.s, { ...o, ...i });
    if (cx > x && cx + c.w > x + maxW) { cx = x; cy += rowH; }
    svg += chip(cx, cy, i.s, { ...o, ...i }).svg; cx += c.w + gap;
  }
  return { svg, y: cy + rowH };
}
export function circle(x: number, y: number, r: number, s: string, fill: string): string {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>` + T(x, y + r * 0.36, s, { size: Math.round(r * 1.05), weight: 700, fill: "#fff", anchor: "middle" });
}
let uid = 0;
/** A line through the given points ending in an arrowhead. */
export function arrow(pts: [number, number][], o: { color?: string; dash?: string; sw?: number; both?: boolean } = {}): string {
  const color = o.color ?? C.soft, id = `a${uid++}`;
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0]} ${p[1]}`).join(" ");
  return `<defs><marker id="${id}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${color}"/></marker></defs>` +
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${o.sw ?? 2}" stroke-linejoin="round"${o.dash ? ` stroke-dasharray="${o.dash}"` : ""} marker-end="url(#${id})"${o.both ? ` marker-start="url(#${id})"` : ""}/>`;
}
export const line = (x1: number, y1: number, x2: number, y2: number, color = C.line, sw = 1.5, dash = "") =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;

/** The frame every figure shares: white ground, title, one-line subtitle, and a foot note. */
export function figure(w: number, h: number, title: string, sub: string, body: string, foot = "", over = ""): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="${over ? "group" : "img"}" aria-label="${esc(title)}. ${esc(sub)}">
<title>${esc(title)}</title><desc>${esc(sub)}</desc>
<rect width="${w}" height="${h}" fill="#fff"/>
${T(40, 50, title, { size: 26, weight: 700 })}
${T(40, 78, sub, { size: 15.5, fill: C.soft, max: w - 80 })}
${body}
${foot ? T(40, h - 20, foot, { size: 12.5, fill: C.faint, max: w - 80 }) : ""}
${over}
</svg>
`;
}

// ---------------------------------------------------------------- Places a figure can link to
import { DEST, WIKI, APP, type Key, type Target } from "../../src/figures/links";
export type { Key, Target };

export interface Region { key: Key; x: number; y: number; w: number; h: number; href: string; inApp: boolean; title: string }
let regions: { key: Key; x: number; y: number; w: number; h: number; prefer?: Target }[] = [];
/** Mark a rectangle of the figure being drawn as selectable. Returns nothing to draw: the overlay is added by `figure`. */
export function hot(key: Key, x: number, y: number, w: number, h: number, prefer?: Target): string { regions.push({ key, x, y, w, h, prefer }); return ""; }

/** Resolve the marked areas for one home. Inside the builder a step is opened in place; everywhere else links are full addresses. */
export function resolve(target: Target): Region[] {
  const out = regions.map(r => {
    const d = DEST[r.key], want = r.prefer ?? target, side: Target = want === "app" && d.app ? "app" : "wiki";
    const inApp = side === "app" && target === "app";
    const href = side === "app" ? (inApp ? "#" + d.app : APP + "#" + d.app) : WIKI + d.wiki;
    const title = side === "app" ? (d.app === r.key || r.key === "start" || r.key === "path" ? `Open ${d.label} in the builder` : `In the builder: ${d.label}`) : `Read about ${d.label} on the wiki`;
    return { key: r.key, x: r.x, y: r.y, w: r.w, h: r.h, href, inApp, title };
  });
  regions = [];
  return out;
}
/** The selectable overlay: an outline that appears on hover or focus, and a small arrow so the areas can be found without hovering. */
export function overlay(rs: Region[]): string {
  if (!rs.length) return "";
  const css = `<style>.hot rect{fill:#3498DB;fill-opacity:0;stroke:#3498DB;stroke-opacity:0;stroke-width:3;cursor:pointer}.hot:hover rect,.hot:focus rect{fill-opacity:.08;stroke-opacity:.95}.hot:focus{outline:none}.hot .go{pointer-events:none}</style>`;
  return css + rs.map(r => {
    const mx = r.x + r.w - 15, my = r.y + Math.min(15, r.h / 2);
    return `<a class="hot" href="${esc(r.href)}"${r.inApp ? ` data-go="${r.href.slice(1)}"` : ` target="_blank" rel="noopener"`} aria-label="${esc(r.title)}"><title>${esc(r.title)}</title>` +
      `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="10"/>` +
      `<g class="go"><circle cx="${mx}" cy="${my}" r="8" fill="#fff" stroke="#3498DB" stroke-width="1.5"/><path d="M${mx - 2.5} ${my - 4} L${mx + 2} ${my} L${mx - 2.5} ${my + 4}" fill="none" stroke="#3498DB" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></g></a>`;
  }).join("");
}
