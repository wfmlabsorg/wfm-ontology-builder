// A model carried in a link. The model is packed into the part of the address after the #, which a
// browser never sends to a server, so opening such a link still sends nothing anywhere. Only the
// model travels: tables, source documents and column names are taken out before it is packed, and
// again after it is unpacked, so a link made elsewhere cannot bring them in either.
import { emptyProject, parseProject, type Project } from "./project";
import { MODEL_MAX_BYTES, modelOnly, stamp } from "./travel";

/** What marks a share link, and the version of the packing. */
export const SHARE_MARK = "#m=1.";
/** Above this, some email and chat programs cut a link short. */
export const SHARE_SAFE_LENGTH = 2000;
/** Nothing longer than this is read as a link at all. */
const SHARE_MAX_LENGTH = 400_000;

const b64url = (b: Uint8Array) => { let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), ch => ch.charCodeAt(0));

async function through(data: Uint8Array, stream: { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array> }, most: number): Promise<Uint8Array> {
  const w = stream.writable.getWriter();
  // Written without waiting: the reading below is what lets the writing finish.
  const wrote = w.write(data).then(() => w.close()).catch(() => { /* the read reports it */ });
  const r = stream.readable.getReader(), parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    n += value.length;
    if (n > most) { await r.cancel(); throw new Error("too large"); }
    parts.push(value);
  }
  await wrote;
  const out = new Uint8Array(n); let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

/** The model as the text that goes after the # in a link. */
export async function packModel(p: Project): Promise<string> {
  const m = stamp(modelOnly(p)) as unknown as Record<string, unknown>, e = emptyProject() as unknown as Record<string, unknown>;
  // What is as it would be in an empty project is left out; reading puts it back.
  const lean = Object.fromEntries(Object.entries(m).filter(([k, v]) => k === "version" || k === "name" || k === "adopted" || JSON.stringify(v) !== JSON.stringify(e[k])));
  const bytes = new TextEncoder().encode(JSON.stringify(lean));
  // The same limit as on reading, applied to the same thing, so a link that is made can always be opened.
  if (bytes.length > MODEL_MAX_BYTES) throw new Error("This model is too large to put in a link. Send model.json instead.");
  const packed = await through(bytes, new CompressionStream("deflate-raw") as never, MODEL_MAX_BYTES);
  return SHARE_MARK + b64url(packed);
}

/** Whether an address's # part is a share link. */
export const isShare = (hash: string) => hash.startsWith(SHARE_MARK);

/** The model a link carries. Throws, in words a person can read, when the link is cut short or is not one. */
export async function unpackModel(hash: string): Promise<Project> {
  const no = new Error("That link does not hold a model. It may have been cut short on the way; ask for the model.json file instead.");
  if (!isShare(hash) || hash.length > SHARE_MAX_LENGTH) throw no;
  try {
    const raw = await through(unb64url(hash.slice(SHARE_MARK.length)), new DecompressionStream("deflate-raw") as never, MODEL_MAX_BYTES);
    return modelOnly(parseProject(JSON.parse(new TextDecoder().decode(raw))));
  } catch { throw no; }
}
