import { Capacitor } from "@capacitor/core";

export type Haptic = "select" | "strike" | "block" | "parry" | "hurt" | "win" | "lose";
const KEY = "dojo-haptics-v1";

export function readPref(key: string, fallback = false): boolean {
  try { const v = localStorage.getItem(key); return v === null ? fallback : v === "1"; } catch { return fallback; }
}
export function writePref(key: string, value: boolean): void {
  try { localStorage.setItem(key, value ? "1" : "0"); } catch { /* unavailable */ }
}
export function hapticsEnabled(): boolean { return readPref(KEY, true); }
export function setHapticsEnabled(on: boolean): void { writePref(KEY, on); }

let last = 0;
export function haptic(kind: Haptic): void {
  try {
    if (!Capacitor.isNativePlatform() || !hapticsEnabled()) return;
    const now = Date.now();
    if (kind === "select" && now - last < 60) return;
    last = now;
    void import("@capacitor/haptics").then(async ({ Haptics, ImpactStyle, NotificationType }) => {
      if (kind === "win") return Haptics.notification({ type: NotificationType.Success });
      if (kind === "lose") return Haptics.notification({ type: NotificationType.Warning });
      const style = kind === "select" ? ImpactStyle.Light
        : kind === "block" || kind === "parry" ? ImpactStyle.Medium
        : ImpactStyle.Heavy;
      return Haptics.impact({ style });
    }).catch(() => {});
  } catch { /* haptics are optional */ }
}
