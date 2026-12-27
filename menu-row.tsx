import type { CSSProperties } from "react";
import type { Screen } from "./meta";
const menuButton: CSSProperties = { pointerEvents:"auto", cursor:"pointer", border:"3px solid #f1c40f", background:"#7a1f14", color:"#fff6dc", fontFamily:"Georgia, serif", fontSize:20, padding:"8px 20px", borderRadius:6, letterSpacing:1 };
export function MenuRow({ onOpen }: { onOpen(screen: Screen): void }) {
  const entries: [Screen, string][] = [
    ["create", "🎨 CREATE"],
    ["shop", "🛍 SHOP"],
    ["trophies", "🏆 TROPHIES"],
    ["friends", "🐾 FRIENDS"],
  ];
  return (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
      {entries.map(([id, label]) => (
        <button key={id} type="button" style={menuButton} onClick={() => onOpen(id)}>
          <span aria-hidden="true">{label.split(' ')[0]}</span>{' '}<span>{label.split(' ').slice(1).join(' ')}</span>
        </button>
      ))}
    </div>
  );
}

