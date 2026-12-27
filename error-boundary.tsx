import { Component, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { clearMatch } from "./match-save";

export function downloadSave(text: string): void {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = "dojo-progress.json";
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface Props { children: ReactNode; name?: string; onRecover?: () => void; }
export class ScreenBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error("Dojo screen failed:", this.props.name ?? "Game", error); }
  render() {
    if (!this.state.failed) return this.props.children;
    const root = !this.props.onRecover;
    const content = <section className="expansion-screen pause-dialog error-recovery" role="alert" aria-label="Game recovery">
      <h1>{root ? "The dojo stopped unexpectedly" : (this.props.name ?? "This screen") + " could not open"}</h1>
      <p>Your saved progress has not been cleared. {root ? "Reload to return to your saved profile." : "Return to the dojo or try opening this screen again."}</p>
      <div className="dojo-actions">
        {!root && <button type="button" className="dojo-primary" onClick={() => this.props.onRecover?.()}>BACK TO DOJO</button>}
        {!root && <button type="button" onClick={() => this.setState({ failed: false })}>TRY AGAIN</button>}
        <button type="button" onClick={() => window.location.reload()}>RELOAD DOJO</button>
        {root && <button type="button" onClick={() => {
          try { const saved = localStorage.getItem("dojo-profile-v1"); if (saved) downloadSave(saved); } catch { /* storage unavailable */ }
        }}>EXPORT SAVED PROGRESS</button>}
        {root && <button type="button" onClick={() => { clearMatch(); window.location.reload(); }}>RELOAD WITHOUT ACTIVE MATCH</button>}
      </div>
    </section>;
    return typeof document === "undefined" ? content : createPortal(content, document.body);
  }
}
