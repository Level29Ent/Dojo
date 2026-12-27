import { isBackground, registerAudio } from "./mobile-lifecycle";

type AudioWindow = Window & { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
type Bus = "music" | "sfx";

let context: AudioContext | null = null;
let master: DynamicsCompressorNode | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
const active = new Set<AudioScheduledSourceNode>();
const recent = new Map<string, number>();

export function getAudioContext(): AudioContext {
  if (context && context.state !== "closed") return context;
  const w = window as AudioWindow;
  const AC = w.AudioContext || w.webkitAudioContext;
  if (!AC) throw new Error("Web Audio is unavailable");
  const ctx = registerAudio(new AC());
  context = ctx;
  master = null; musicBus = null; sfxBus = null;
  if (typeof ctx.createDynamicsCompressor === "function") {
    master = ctx.createDynamicsCompressor();
    master.threshold.setValueAtTime(-12, ctx.currentTime);
    master.knee.setValueAtTime(12, ctx.currentTime);
    master.ratio.setValueAtTime(8, ctx.currentTime);
    master.attack.setValueAtTime(.003, ctx.currentTime);
    master.release.setValueAtTime(.2, ctx.currentTime);
    master.connect(ctx.destination);
    musicBus = ctx.createGain(); sfxBus = ctx.createGain();
    musicBus.gain.setValueAtTime(.9, ctx.currentTime);
    sfxBus.gain.setValueAtTime(1, ctx.currentTime);
    musicBus.connect(master); sfxBus.connect(master);
  }
  return ctx;
}

export function audioOutput(ctx: AudioContext, bus: Bus): AudioNode {
  if (ctx !== context) return ctx.destination;
  return (bus === "music" ? musicBus : sfxBus) ?? ctx.destination;
}

export function resumeAudio(ctx?: AudioContext): Promise<void> {
  const c = ctx ?? context;
  if (!c || c.state === "closed" || isBackground()) return Promise.resolve();
  try {
    if (c.state === "running") return Promise.resolve();
    return Promise.resolve(c.resume());
  } catch (e) {
    return Promise.reject(e);
  }
}

/** Must run synchronously inside a user gesture for iOS Safari and WKWebView. */
export function unlockAudio(): AudioContext | null {
  if (isBackground()) return null;
  try {
    const c = getAudioContext();
    void resumeAudio(c).catch(() => {});
    if (typeof c.createBuffer === "function" && typeof c.createBufferSource === "function" && c.state !== "running") {
      const source = c.createBufferSource();
      source.buffer = c.createBuffer(1, 1, c.sampleRate || 22050);
      source.connect(c.destination);
      source.onended = () => { try { source.disconnect(); } catch { /* released */ } };
      source.start(0);
    }
    return c;
  } catch {
    return null;
  }
}

export function installAudioUnlock(onUnlock: () => void): () => void {
  const unlock = () => {
    if (isBackground()) return;
    unlockAudio();
    onUnlock();
  };
  const events = ["pointerup", "touchend", "click", "keydown"] as const;
  for (const e of events) window.addEventListener(e, unlock, { capture: true, passive: true });
  const foreground = () => { void resumeAudio().catch(() => {}); };
  document.addEventListener("dojo:foreground", foreground);
  return () => {
    for (const e of events) window.removeEventListener(e, unlock, true);
    document.removeEventListener("dojo:foreground", foreground);
  };
}

export function trackSound(source: AudioScheduledSourceNode, ...nodes: AudioNode[]): void {
  active.add(source);
  source.onended = () => {
    active.delete(source);
    try { source.disconnect(); } catch { /* already disconnected */ }
    for (const n of nodes) { try { n.disconnect(); } catch { /* already disconnected */ } }
  };
}

/** Drop duplicate effects and avoid piling up sounds while the context is locked. */
export function allowEffect(key: string, ctx: AudioContext): boolean {
  if (isBackground()) return false;
  if (ctx.state && ctx.state !== "running") {
    void resumeAudio(ctx).catch(() => {});
    return false;
  }
  const now = ctx.currentTime || 0;
  const last = recent.get(key);
  if (last !== undefined && now >= last && now - last < .025) return false;
  recent.set(key, now);
  return active.size < 48;
}

export function duckMusic(ctx: AudioContext, seconds = .35): void {
  if (!musicBus || ctx !== context) return;
  const g = musicBus.gain, t = ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setValueAtTime(.45, t);
  g.linearRampToValueAtTime(.9, t + seconds);
}

export function releaseAudio(ctx?: AudioContext | null): void {
  const c = ctx ?? context;
  if (!c) return;
  if (c === context) {
    for (const s of active) { try { s.stop(); } catch { /* already stopped */ } }
    active.clear(); recent.clear();
    context = null; master = null; musicBus = null; sfxBus = null;
  }
  try { void Promise.resolve(c.close()).catch(() => {}); } catch { /* already closed */ }
}

export function currentAudioContext(): AudioContext | null { return context; }
