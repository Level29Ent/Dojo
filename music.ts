import { isBackground } from "./mobile-lifecycle";
import { allowEffect, audioOutput, currentAudioContext, duckMusic, getAudioContext, releaseAudio, resumeAudio, trackSound } from "./audio-manager";

// Synthesized dojo soundtrack with separate menu, duel, and boss arrangements.
const M = { ctx: null as AudioContext | null, timer: 0, step: 0, intensity: 0, muted: false, started: false, volume: 1 };
const FLUTE = [293.66, 329.63, 392, 440, 523.25, 587.33];
const MENU = [293.66, 440, 392, 329.63, 392, 523.25, 440, 329.63];
const BOSS = [146.83, 155.56, 196, 220, 233.08, 293.66];
export type MusicTheme = "menu" | "duel" | "boss";
let theme: MusicTheme = "duel";

function play(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0): void {
  if (isBackground()) return;
  if (!M.ctx || M.muted || M.volume === 0) return;
  const ctx = M.ctx;
  if (ctx.state && ctx.state !== "running") return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
  g.gain.setValueAtTime(vol * M.volume, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  o.connect(g).connect(audioOutput(ctx, "music"));
  trackSound(o, g);
  o.start();
  o.stop(ctx.currentTime + dur);
}

function tick(): void {
  window.clearTimeout(M.timer);
  try {
    const s = M.step % 16;
    if (s % 8 === 0) play(90, 0.35, "sine", theme === "menu" ? .12 : 0.18, -50);
    if (s === 4 || s === 12) play(140, 0.2, "triangle", 0.1, -60);
    if (M.intensity > 0.4 && s % 2 === 0) play(220, 0.08, "square", 0.025);
    if (M.intensity > 0.75 && s % 4 === 2) play(70, 0.2, "sine", 0.14, -30);
    if (theme === "boss") {
      if (s % 2 === 0) play(BOSS[(M.step >> 1) % BOSS.length]!, .22, "triangle", .065);
      if (s === 7 || s === 15) play(110, .18, "sine", .13, -40);
    } else if (theme === "menu") {
      if (s % 4 === 0) play(MENU[(M.step >> 2) % MENU.length]!, .9, "sine", .04);
      if (s === 0) play(146.83, 1.4, "triangle", .025);
    } else if (s % 4 === 0 && ((M.step >> 2) + (M.step >> 4)) % 3 !== 2) {
      const n = FLUTE[(M.step * 7 + (M.step >> 3) * 3) % FLUTE.length] as number;
      play(n, 0.55, "sine", 0.045);
    }
    M.step += 1;
    M.timer = window.setTimeout(tick, (theme === "menu" ? 240 : 190) - M.intensity * 80);
  } catch {
    // A missing/disconnected audio device must not break game timers.
    stopMusic();
  }
}

export function startMusic(): void {
  if (M.started) {
    if (M.ctx && M.ctx.state !== "closed") { void resumeAudio(M.ctx).catch(() => {}); return; }
    stopMusic();
  }
  try {
    M.ctx = getAudioContext();
    const context = M.ctx;
    void resumeAudio(context).catch(() => {
      // A blocked autoplay attempt can be retried by the next user gesture.
      // Keep the shared context alive for that gesture.
      if (M.ctx === context && context.state === "closed") stopMusic();
    });
    M.started = true;
    M.step = 0;
    tick();
  } catch {
    stopMusic();
  }
}

export function setMusicTheme(t: MusicTheme): void { theme = t; }
export function setMusicIntensity(v: number): void {
  M.intensity = Math.max(0, Math.min(1, v));
}

export function setMusicMuted(m: boolean): void {
  M.muted = m;
}
export function setMusicVolume(volume: number) { M.volume = Math.max(0, Math.min(1, volume)); }
export function stopMusic() {
  window.clearTimeout(M.timer);
  const context = M.ctx;
  M.ctx = null; M.started = false;
  if (context) releaseAudio(context);
}
let effectsVolume = 1;
export function setEffectsVolume(volume: number) { effectsVolume = Math.max(0, Math.min(1, volume)); }
export function getEffectsVolume() { return effectsVolume; }

export function playEffect(freq: number, dur = .25, type: OscillatorType = "sine", vol = .15, slide = 0, delay = 0): void {
  try {
    if (effectsVolume === 0 || isBackground()) return;
    const ctx = getAudioContext();
    if (!allowEffect([freq, dur, type, slide, delay].join(":"), ctx)) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol * effectsVolume, t);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(audioOutput(ctx, "sfx"));
    trackSound(o, g);
    o.start(t);
    o.stop(t + dur);
  } catch { /* audio unavailable */ }
}

export function playNoise(dur = .12, vol = .12, frequency = 1200): void {
  try {
    if (effectsVolume === 0 || isBackground()) return;
    const ctx = getAudioContext();
    if (typeof ctx.createBuffer !== "function" || !allowEffect("noise:" + frequency, ctx)) return;
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
    source.buffer = buffer;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(frequency, ctx.currentTime);
    g.gain.setValueAtTime(vol * effectsVolume, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + dur);
    source.connect(filter).connect(g).connect(audioOutput(ctx, "sfx"));
    trackSound(source, filter, g);
    source.start(); source.stop(ctx.currentTime + dur);
    duckMusic(ctx, Math.max(.25, dur));
  } catch { /* audio unavailable */ }
}

export { currentAudioContext };
