// Synthesised score and effects, scheduled against the edit. Everything is generated:
// oscillators, filtered noise, a noise-built reverb. Works on any BaseAudioContext, so the
// same code renders offline for the MP4 and plays live in the interactive build.
import { TIMELINE, DURATION, seg } from '../film/timeline.js';

const midi = n => 440 * Math.pow(2, (n - 69) / 12);
function rnd(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function buildScore(ctx, dest = ctx.destination, extras = {}) {
  const sr = ctx.sampleRate, R = rnd(2026);
  // ---- buffers
  const noiseBuf = (secs, brown) => { const b = ctx.createBuffer(2, sr * secs, sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const w = R() * 2 - 1; if (brown) { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; } else d[i] = w; } } return b; };
  const white = noiseBuf(4, false), brown = noiseBuf(6, true);
  const impulse = (secs, decay) => { const b = ctx.createBuffer(2, sr * secs, sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / d.length, decay); } return b; };

  // ---- buses
  const master = ctx.createGain(); master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.01; comp.release.value = 0.3;
  master.connect(comp); comp.connect(dest);
  const hall = ctx.createConvolver(); hall.buffer = impulse(5.5, 2.6); const hallG = ctx.createGain(); hallG.gain.value = 0.5; hall.connect(hallG); hallG.connect(master);
  const dry = ctx.createGain(); dry.connect(master);
  const delay = ctx.createDelay(2); delay.delayTime.value = 0.4167; const fb = ctx.createGain(); fb.gain.value = 0.42; const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2600;
  delay.connect(dlp); dlp.connect(fb); fb.connect(delay); dlp.connect(master); dlp.connect(hall);
  const out = (node, { rev = 0.3, pan = 0, echo = 0 } = {}) => { const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); p.connect(dry); if (rev) { const g = ctx.createGain(); g.gain.value = rev; p.connect(g); g.connect(hall); } if (echo) { const g = ctx.createGain(); g.gain.value = echo; p.connect(g); g.connect(delay); } return p; };
  const env = (param, pts) => { param.setValueAtTime(pts[0][1], Math.max(0, pts[0][0])); for (let i = 1; i < pts.length; i++) param.linearRampToValueAtTime(pts[i][1], Math.max(0, pts[i][0])); };

  // ---- instruments
  function pad(t0, dur, notes, gain = 0.1, bright = 1400, pan = 0) {
    const g = ctx.createGain(); env(g.gain, [[t0, 0], [t0 + Math.min(3, dur * 0.35), gain], [t0 + dur - Math.min(3, dur * 0.3), gain * 0.9], [t0 + dur + 1.5, 0]]);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7; env(lp.frequency, [[t0, bright * 0.3], [t0 + dur * 0.6, bright], [t0 + dur + 1.5, bright * 0.4]]);
    for (const n of notes) for (const det of [-7, 0, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = det + (R() - 0.5) * 4; o.connect(lp); o.start(t0); o.stop(t0 + dur + 1.6); }
    lp.connect(g); out(g, { rev: 0.6, pan });
  }
  function sub(t0, dur, note, gain = 0.22) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = midi(note); const g = ctx.createGain(); env(g.gain, [[t0, 0], [t0 + 1.2, gain], [t0 + dur - 1, gain], [t0 + dur + 0.5, 0]]); o.connect(g); out(g, { rev: 0 }); o.start(t0); o.stop(t0 + dur + 0.6); }
  function pluck(t, note, gain = 0.12, pan = 0) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = midi(note); const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = midi(note) * 2.001; const g = ctx.createGain(); env(g.gain, [[t, 0], [t + 0.006, gain], [t + 0.25, gain * 0.25], [t + 1.4, 0]]); const g2 = ctx.createGain(); g2.gain.value = 0.3; o.connect(g); o2.connect(g2); g2.connect(g); out(g, { rev: 0.35, echo: 0.35, pan }); o.start(t); o2.start(t); o.stop(t + 1.5); o2.stop(t + 1.5); }
  function bell(t, note, gain = 0.07, pan = 0) { const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(); c.frequency.value = midi(note); m.frequency.value = midi(note) * 3.51; env(mg.gain, [[t, midi(note) * 2.2], [t + 2.5, 0]]); m.connect(mg); mg.connect(c.frequency); env(g.gain, [[t, 0], [t + 0.004, gain], [t + 0.6, gain * 0.3], [t + 4, 0]]); c.connect(g); out(g, { rev: 0.8, echo: 0.2, pan }); c.start(t); m.start(t); c.stop(t + 4.1); m.stop(t + 4.1); }
  function piano(t, note, gain = 0.14, pan = 0) { const g = ctx.createGain(); env(g.gain, [[t, 0], [t + 0.008, gain], [t + 0.5, gain * 0.3], [t + 4.5, 0]]); [1, 2, 3, 4.02].forEach((h, i) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = midi(note) * h; const hg = ctx.createGain(); hg.gain.value = [1, 0.35, 0.12, 0.05][i]; o.connect(hg); hg.connect(g); o.start(t); o.stop(t + 4.6); }); out(g, { rev: 0.7, pan }); }
  function noise(buf, t0, dur, { type = 'bandpass', f = [[0, 800]], q = 1, g = [[0, 0.2]], pan = [[0, 0]], rev = 0.2 } = {}) {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q; env(fl.frequency, f.map(([a, b]) => [t0 + a, b]));
    const gn = ctx.createGain(); env(gn.gain, g.map(([a, b]) => [t0 + a, b])); const p = ctx.createStereoPanner(); env(p.pan, pan.map(([a, b]) => [t0 + a, b]));
    s.connect(fl); fl.connect(gn); gn.connect(p); p.connect(dry); if (rev) { const rg = ctx.createGain(); rg.gain.value = rev; p.connect(rg); rg.connect(hall); } s.start(t0, R() * 2); s.stop(t0 + dur);
  }
  const hit = (t, gain = 0.6) => { const o = ctx.createOscillator(); env(o.frequency, [[t, 95], [t + 1.6, 30]]); const g = ctx.createGain(); env(g.gain, [[t, 0], [t + 0.01, gain], [t + 2.6, 0]]); o.connect(g); out(g, { rev: 0.5 }); o.start(t); o.stop(t + 2.7); noise(white, t, 2.5, { type: 'lowpass', f: [[0, 3000], [2, 200]], g: [[0, gain * 0.5], [0.05, gain * 0.25], [2.4, 0]], rev: 0.7 }); };
  const riser = (t0, dur, gain = 0.2) => noise(white, t0, dur + 0.1, { f: [[0, 300], [dur, 6000]], q: 2.5, g: [[0, 0], [dur * 0.9, gain], [dur, 0]], rev: 0.5 });
  const whoosh = (t, dur = 1.6, dir = 1, gain = 0.4) => { noise(white, t, dur, { f: [[0, 500], [dur * 0.45, 2600], [dur, 300]], q: 1.2, g: [[0, 0], [dur * 0.45, gain], [dur, 0]], pan: [[0, -dir], [dur, dir]], rev: 0.4 }); noise(brown, t, dur, { type: 'lowpass', f: [[0, 120], [dur * 0.45, 420], [dur, 80]], g: [[0, 0], [dur * 0.45, gain * 1.6], [dur, 0]], pan: [[0, -dir], [dur, dir]], rev: 0.2 }); };
  const engine = (t0, pts) => { const dur = pts[pts.length - 1][0]; noise(brown, t0, dur, { type: 'lowpass', f: pts.map(([a, v]) => [a, 70 + v * 520]), g: pts.map(([a, v]) => [a, v * 0.75]), rev: 0.15 }); noise(white, t0, dur, { type: 'bandpass', q: 0.8, f: pts.map(([a, v]) => [a, 900 + v * 2600]), g: pts.map(([a, v]) => [a, v * v * 0.1]), rev: 0.3 });
    const o = ctx.createOscillator(); o.type = 'sawtooth'; env(o.frequency, pts.map(([a, v]) => [t0 + a, 38 + v * 70])); const lp = ctx.createBiquadFilter(); lp.frequency.value = 300; const g = ctx.createGain(); env(g.gain, pts.map(([a, v]) => [t0 + a, v * 0.09])); o.connect(lp); lp.connect(g); out(g, { rev: 0.2 }); o.start(t0); o.stop(t0 + dur); };

  // ---- the piece (72 bpm, D minor rising to D major at the end)
  const S = n => seg(n), beat = 60 / 72;
  const chords = { Dm9: [50, 57, 60, 64, 65], Bb: [46, 53, 58, 62, 65], F: [41, 53, 57, 60, 64], C: [48, 55, 60, 62, 64], Gm: [43, 55, 58, 62, 65], A: [45, 52, 57, 61, 64], D: [50, 57, 62, 66, 69], Em: [52, 59, 62, 64, 67] };
  const plan = { spaceport: ['Dm9', 'Bb'], orbit: ['F', 'C'], fleet: ['Gm', 'Bb'], asteroids: ['Dm9', 'A'], city: ['Bb', 'C'], ring: ['Gm', 'A'], rain: ['D', 'D'], fightA: ['Dm9', 'Gm'], fightB: ['Bb', 'D'] };
  for (const s of TIMELINE) {
    const cs = plan[s.name] || ['Dm9', 'Bb'], half = (s.end - s.start) / 2, loud = { spaceport: 0.05, orbit: 0.07, fleet: 0.085, asteroids: 0.06, city: 0.08, ring: 0.095, rain: 0.045, fightA: 0.085, fightB: 0.09 }[s.name] || 0.06;
    cs.forEach((c, i) => { pad(s.start + i * half, half, chords[c], loud, s.name === 'ring' ? 2600 : 1500, i ? 0.2 : -0.2); sub(s.start + i * half, half, chords[c][0] - 12, s.name === 'rain' ? 0.1 : 0.2); });
    if (s.start > 0) { riser(s.start - 2.2, 2.2, 0.14); if (s.name !== 'rain') hit(s.start, s.name === 'fleet' || s.name === 'ring' ? 0.75 : 0.5); }
    // arpeggio: sparse at first, driving through the middle of the film
    if (!['spaceport', 'rain'].includes(s.name)) { const step = beat / 2; for (let k = 0, t = s.start + 0.02; t < s.end - 0.3; t += step, k++) { const c = chords[cs[t - s.start < half ? 0 : 1]]; const n = c[[1, 2, 3, 4, 3, 2, 4, 2][k % 8]] + 12; if (s.name === 'asteroids' && k % 2) continue; pluck(t, n, 0.055 + 0.02 * ((k % 8) === 0), ((k % 4) - 1.5) / 3); } }
  }
  // spaceport: ambience, radio blips, engines spooling up into the launch
  { const s = S('spaceport'); noise(brown, s.start, s.end - s.start, { type: 'lowpass', f: [[0, 180]], g: [[0, 0], [2, 0.22], [s.end - s.start, 0.2]], rev: 0.3 });
    for (const t of [2.4, 2.75, 6.1, 9.3, 9.6]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 1320; const g = ctx.createGain(); env(g.gain, [[s.start + t, 0], [s.start + t + 0.01, 0.012], [s.start + t + 0.12, 0.012], [s.start + t + 0.13, 0]]); o.connect(g); out(g, { rev: 0.5, pan: 0.4 }); o.start(s.start + t); o.stop(s.start + t + 0.2); }
    for (const [t, n] of [[1, 62], [4.3, 65], [7.6, 69], [11, 72], [14.2, 74]]) piano(s.start + t, n, 0.09, -0.2);
    engine(s.start + 10.5, [[0, 0], [3, 0.25], [6, 0.6], [7.4, 1.0], [10.5, 0.8], [13, 0.35], [16, 0.12], [22, 0.1]]); }
  { const s = S('orbit'); for (const [t, n] of [[6.5, 81], [8, 84], [10.5, 88], [13, 86]]) bell(s.start + t, n, 0.05, 0.3); }
  { const s = S('fleet'); whoosh(s.start + 7.5, 2.2, 1, 0.45); whoosh(s.start + 11.5, 1.6, -1, 0.35); engine(s.start, [[0, 0.1], [7, 0.25], [9, 0.5], [16, 0.15]]); }
  { const s = S('asteroids'); whoosh(s.start + 5, 1.8, -1, 0.4); whoosh(s.start + 12.5, 2.0, 1, 0.45); for (let t = 1; t < 16; t += 3.2) bell(s.start + t, 93, 0.06, Math.sin(t)); noise(white, s.start, 16, { type: 'highpass', f: [[0, 5000]], g: [[0, 0], [2, 0.02], [16, 0.015]], rev: 0.6 }); }
  // ---- the battle: driving pulse, drums, and sound effects placed from the real simulation log (local battle time + film start)
  {
    const A = S('fightA'), B = S('fightB'), t0 = A.start, L = B.end - A.start, bt = beat / 2;
    for (let t = t0; t < B.end - 12; t += beat) { hit(t, 0.16); if (Math.round((t - t0) / beat) % 2) noise(white, t, 0.16, { type: 'bandpass', f: [[0, 2200]], q: 0.8, g: [[0, 0.16], [0.14, 0]], rev: 0.25 }); }
    for (let t = t0; t < B.end - 12; t += bt) noise(white, t + 0.02, 0.05, { type: 'highpass', f: [[0, 7500]], g: [[0, 0.03], [0.05, 0]], rev: 0.05 });
    for (let t = t0; t < B.end - 12; t += beat * 2) sub(t, beat * 2, 38 + ([0, 0, 3, 5][Math.round((t - t0) / (beat * 2)) % 4]), 0.22);
    const zap = (t, pan, hi, gain, saw) => { const o = ctx.createOscillator(); o.type = saw ? 'sawtooth' : 'square'; env(o.frequency, [[t, hi], [t + 0.16, hi * 0.13]]); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = saw ? 6000 : 3200; const g = ctx.createGain(); env(g.gain, [[t, 0], [t + 0.004, gain], [t + 0.18, 0]]); o.connect(f); f.connect(g); out(g, { rev: 0.18, pan }); o.start(t); o.stop(t + 0.22); };
    const boomFx = (t, size, pan) => { noise(white, t, 2.2, { type: 'lowpass', f: [[0, 4200], [2, 70]], q: 0.7, g: [[0, 0], [0.008, 0.18 + 0.28 * size], [2, 0]], pan: [[0, pan]], rev: 0.5 }); const o = ctx.createOscillator(); env(o.frequency, [[t, 85], [t + 1.4, 24]]); const g = ctx.createGain(); env(g.gain, [[t, 0], [t + 0.01, 0.3 + 0.4 * size], [t + 1.8, 0]]); o.connect(g); out(g, { rev: 0.4 }); o.start(t); o.stop(t + 1.9); };
    const ev = extras.fight || [];
    for (const [lt, kind, val] of ev) { const t = t0 + lt; if (t > B.end) continue; const pan = Math.sin(lt * 7.3) * 0.7;
      if (kind === 'shot') zap(t, pan * 0.4, 2300, 0.045, true);
      else if (kind === 'eshot') zap(t, pan, 1100 + (lt * 977 % 400), 0.035 * Math.min(1, 0.4 + val), false);
      else if (kind === 'hit') noise(white, t, 0.12, { type: 'bandpass', f: [[0, 3000]], q: 2, g: [[0, 0.05], [0.1, 0]], pan: [[0, pan]], rev: 0.15 });
      else if (kind === 'boom') boomFx(t, Math.min(1, val), pan);
      else if (kind === 'capdie') { riser(t - 0.1, 0.1, 0.1); hit(t, 0.9); }
    }
    // wingmen and distant fire fill (their shots are not in the log)
    for (let t = t0 + 1; t < B.end - 14; t += 0.09 + R() * 0.25) if (R() < 0.55) zap(t, R() * 1.6 - 0.8, 1700 + R() * 900, 0.022, true);
    const cd = ev.find(e => e[1] === 'capdie');
    if (cd) { const t = t0 + cd[0]; boomFx(t + 2.8, 1, 0); noise(brown, t, 6, { type: 'lowpass', f: [[0, 400], [6, 60]], g: [[0, 0.25], [6, 0]], rev: 0.6 }); riser(t + 0.2, 2.6, 0.18); }
    // after the battle: the pad resolves and a short melody
    const e0 = (cd ? t0 + cd[0] + 2.4 : B.end - 12); const mel = [[0, 62], [1.6, 66], [3.2, 69], [5.4, 74], [7.2, 73], [9, 69]]; for (const [d, n] of mel) if (e0 + d < B.end - 0.8) piano(e0 + d, n, 0.12, (n - 66) / 30);
    engine(t0, [[0, 0.4], [10, 0.5], [26, 0.6], [36, 0.5], [52, 0.2]]);
  }
  return DURATION;
}

// 16-bit stereo WAV from an AudioBuffer
export function toWav(buf) {
  const n = buf.length, a = new DataView(new ArrayBuffer(44 + n * 4)), L = buf.getChannelData(0), Rr = buf.getChannelData(1), ws = (o, s) => { for (let i = 0; i < s.length; i++) a.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); a.setUint32(4, 36 + n * 4, true); ws(8, 'WAVEfmt '); a.setUint32(16, 16, true); a.setUint16(20, 1, true); a.setUint16(22, 2, true); a.setUint32(24, buf.sampleRate, true); a.setUint32(28, buf.sampleRate * 4, true); a.setUint16(32, 4, true); a.setUint16(34, 16, true); ws(36, 'data'); a.setUint32(40, n * 4, true);
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); const k = peak > 0.97 ? 0.97 / peak : 1;
  for (let i = 0; i < n; i++) { a.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i] * k)) * 32767, true); a.setInt16(46 + i * 4, Math.max(-1, Math.min(1, Rr[i] * k)) * 32767, true); }
  return a.buffer;
}
export async function renderScore(extras = {}) {
  const ctx = new OfflineAudioContext(2, 48000 * DURATION, 48000); buildScore(ctx, ctx.destination, extras); return ctx.startRendering();
}
