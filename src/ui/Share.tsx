// A link that carries the model. It is made in this browser and held in the part of the address
// after the #, which is never sent to a server.
import { useEffect, useState } from "react";
import { packModel, SHARE_SAFE_LENGTH } from "../core/share";
import { Section, useApp } from "./shared";

export default function Share() {
  const { p } = useApp();
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  // A link shows the model as it was when it was made, so it is put away when the model changes.
  useEffect(() => { setLink(null); setCopied(null); }, [p]);
  const make = async () => {
    const l = location.origin + location.pathname + (await packModel(p));
    setLink(l);
    // The browser can refuse the clipboard; the link is in the box to select either way.
    try { await navigator.clipboard.writeText(l); setCopied("yes"); } catch { setCopied("no"); }
  };
  return (
    <Section title="Share your model by link"
      hint="For sending a model to one person. The link holds the model itself: your terms, words and calculations. Your tables, source documents and column names are left out. Nothing is uploaded, so anyone you send the link to has the model, and nobody else does.">
      <button className="btn" onClick={make}>Make a link to this model</button>
      {link && (
        <div className="mt-2 space-y-1 text-sm">
          <input className="mono w-full rounded border border-slate-300 px-2 py-1 text-xs" readOnly value={link} aria-label="Link to this model" onFocus={ev => ev.target.select()} />
          <p className="text-slate-600" role="status">
            {copied === "yes" ? "Copied. " : copied === "no" ? "Your browser did not allow the copy. Select the link in the box and copy it yourself. " : ""}
            {link.length} characters. Opening it asks before replacing the project that is there.
          </p>
          {link.length > SHARE_SAFE_LENGTH && <p className="text-amber-700">This link is long, and some email and chat programs cut long links short. If it does not open for the other person, send them model.json from the list above.</p>}
        </div>
      )}
    </Section>
  );
}
