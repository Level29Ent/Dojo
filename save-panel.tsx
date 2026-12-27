import { useState } from "react";
import { createPortal } from "react-dom";
import { profileSchema, type Profile } from "./economy";
import { downloadSave } from "./error-boundary";

export function SavePanel({ p, onClose }: { p: Profile; onClose(): void }) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState<Profile | null>(null);
  const exported = JSON.stringify(p);
  const copy = async () => {
    try { await navigator.clipboard.writeText(exported); setMessage("Save copied. Keep it somewhere safe."); }
    catch { setText(exported); setMessage("Select and copy the save text below."); }
  };
  const review = (value: string) => {
    try {
      const raw = JSON.parse(value);
      const parsed = profileSchema.safeParse(raw);
      if (!parsed.success || !raw || typeof raw !== "object" || !("coins" in raw) || !("xp" in raw)) throw new Error("invalid");
      setConfirm(parsed.data); setMessage("");
    } catch { setConfirm(null); setMessage("This is not a valid Dojo save. Your current progress has not changed."); }
  };
  const apply = () => {
    if (!confirm) return;
    document.dispatchEvent(new CustomEvent("dojo:import-save", { detail: confirm }));
    setConfirm(null); setText(""); setMessage("Progress imported.");
  };
  return createPortal(<section className="expansion-screen dojo-dialog" role="dialog" aria-modal="true" aria-label="Save and transfer">
    <header className="dojo-dialog-header"><h1>Save & transfer</h1><button type="button" onClick={onClose}>BACK TO DOJO</button></header>
    <div className="progress-columns">
      <div className="progress-card"><strong>Back up this device</strong><p>Progress saves automatically on this device. Copy a backup to keep it or move it to another phone.</p>
        <div className="dojo-actions"><button type="button" onClick={()=>void copy()}>COPY SAVE</button><button type="button" onClick={()=>downloadSave(JSON.stringify(p,null,2))}>DOWNLOAD SAVE</button><button type="button" onClick={()=>setText(exported)}>SHOW SAVE TEXT</button></div>
      </div>
      <div className="progress-card"><strong>Restore a backup</strong>
        <textarea aria-label="Save data" value={text} onChange={e=>{setText(e.target.value);setConfirm(null);}} placeholder="Paste a Dojo save here" rows={5}/>
        <input aria-label="Import save file" type="file" accept="application/json,.json" onChange={e=>{const f=e.target.files?.[0];if(f)void f.text().then(v=>{setText(v);review(v);});}}/>
        {!confirm ? <button type="button" disabled={!text.trim()} onClick={()=>review(text)}>REVIEW IMPORT</button> :
          <><p>Replace current progress with {confirm.name || "this fighter"}: {confirm.coins} coins, {confirm.xp} XP? Any active match will be discarded.</p><div className="dojo-actions"><button type="button" onClick={apply}>REPLACE PROGRESS</button><button type="button" onClick={()=>setConfirm(null)}>CANCEL</button></div></>}
      </div>
    </div>
    <p role="status">{message}</p>
  </section>,document.body);
}
