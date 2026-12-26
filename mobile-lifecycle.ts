import { App as NativeApp } from "@capacitor/app";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";

export const PAUSE_EVENT = "dojo:background";
export const BACK_EVENT = "dojo:back";
export const INFO_EVENT = "dojo:info";

let background = false;
const contexts = new Set<AudioContext>();
const suspended = new Set<AudioContext>();

export function isBackground() { return background; }

export function registerAudio(ctx: AudioContext): AudioContext {
  for (const old of contexts) if (old.state === "closed") { contexts.delete(old); suspended.delete(old); }
  contexts.add(ctx);
  if (background) suspend(ctx);
  return ctx;
}

function suspend(ctx: AudioContext) {
  if (ctx.state === "closed") return;
  suspended.add(ctx);
  try { void ctx.suspend().catch(() => {}); } catch { /* audio unavailable */ }
}

export function enterBackground() {
  if (background) return;
  background = true;
  for (const ctx of contexts) suspend(ctx);
  document.documentElement.classList.add("dojo-background");
  document.dispatchEvent(new Event(PAUSE_EVENT));
}

export function enterForeground() {
  if (!background) return;
  background = false;
  document.documentElement.classList.remove("dojo-background");
  for (const ctx of suspended) {
    if (ctx.state !== "closed") {
      try { void ctx.resume().catch(() => {}); } catch { /* audio unavailable */ }
    }
  }
  suspended.clear();
  document.dispatchEvent(new Event("dojo:foreground"));
  // Gameplay remains paused until the player chooses to resume.
}

export function onBackground(pause: () => void) {
  document.addEventListener(PAUSE_EVENT, pause);
  return () => document.removeEventListener(PAUSE_EVENT, pause);
}

export function installMobileLifecycle() {
  const native = Capacitor.isNativePlatform();
  if (native) document.documentElement.classList.add("dojo-native");
  const visibility = () => {
    if (document.hidden) enterBackground();
    else enterForeground();
  };
  document.addEventListener("visibilitychange", visibility);
  const handles: PluginListenerHandle[] = [];
  let disposed = false;
  const keep = (p: Promise<PluginListenerHandle>) => {
    void p.then(h => { if (disposed) void h.remove(); else handles.push(h); }).catch(() => {});
  };
  if (native) {
    keep(NativeApp.addListener("appStateChange", ({ isActive }) => {
      if (!isActive) enterBackground();
      else if (!document.hidden) enterForeground();
    }));
    keep(NativeApp.addListener("pause", enterBackground));
    keep(NativeApp.addListener("resume", () => { if (!document.hidden) enterForeground(); }));
    if (Capacitor.getPlatform() === "android") {
      keep(NativeApp.addListener("backButton", () => {
        const event = new Event(BACK_EVENT, { cancelable: true });
        document.dispatchEvent(event);
        if (!event.defaultPrevented) void NativeApp.minimizeApp();
      }));
    }
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    try { void orientation?.lock?.("landscape").catch(() => {}); } catch { /* native manifest controls orientation */ }
  }
  return () => {
    disposed = true;
    document.removeEventListener("visibilitychange", visibility);
    for (const h of handles) void h.remove();
  };
}
