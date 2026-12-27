import { getEffectsVolume } from './music';
import { isBackground } from './mobile-lifecycle';
import { audioOutput, duckMusic, getAudioContext, resumeAudio, trackSound } from './audio-manager';

/** Uses the shared audio context unlocked by the player's first gesture. */
export function prepareThunder() {
 let ctx: AudioContext | null = null;
 let disposed = false;
 const sources = new Set<AudioScheduledSourceNode>();
 const dispose = () => {
  disposed = true;
  for (const s of sources) { try { s.stop(); } catch { /* already stopped */ } }
  sources.clear();
  ctx = null;
 };
 try {
  if (getEffectsVolume() > 0) {
   ctx = getAudioContext();
   void resumeAudio(ctx).catch(() => {});
  }
 } catch { dispose(); }
 return {
  strike() {
   const volume = getEffectsVolume();
   if (!ctx || disposed || volume === 0 || isBackground()) return;
   if (ctx.state && ctx.state !== "running") { void resumeAudio(ctx).catch(() => {}); return; }
   try {
    const t = ctx.currentTime;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .9), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource(); source.buffer = buffer;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, t);
    filter.frequency.exponentialRampToValueAtTime(100, t + .9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(.3 * volume, t);
    g.gain.exponentialRampToValueAtTime(.0001, t + .9);
    source.connect(filter).connect(g).connect(audioOutput(ctx, "sfx"));
    const bass = ctx.createOscillator(), bg = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(70, t);
    bass.frequency.exponentialRampToValueAtTime(28, t + .65);
    bg.gain.setValueAtTime(.22 * volume, t);
    bg.gain.exponentialRampToValueAtTime(.0001, t + .7);
    bass.connect(bg).connect(audioOutput(ctx, "sfx"));
    trackSound(source, filter, g); trackSound(bass, bg);
    sources.add(source); sources.add(bass);
    source.start(); source.stop(t + .9);
    bass.start(); bass.stop(t + .7);
    duckMusic(ctx, .9);
   } catch { dispose(); }
  },
  dispose,
 };
}
