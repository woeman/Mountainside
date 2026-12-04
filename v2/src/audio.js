// Procedural audio: everything is synthesised with Web Audio, so the game stays one file with
// no recordings. Four buses (master, music, ambience, effects) with their own volumes.
//  - Ambience: alpine wind, lake water, birds by day in the warmer months, fire crackle.
//  - Construction: hammer and saw texture while a project is being built and time is running.
//  - Music: slow generative chords in D with moods (menu, calm, tension, triumph) and a short
//    brass-like motif for milestones.
const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
const CHORDS = { // MIDI notes
  menu: [[50, 57, 62, 66], [47, 54, 62, 64], [43, 50, 59, 62], [45, 52, 57, 61]],
  calm: [[50, 57, 62, 64], [43, 55, 59, 62], [48, 55, 60, 64], [45, 52, 57, 62]],
  tension: [[50, 57, 60, 65], [46, 53, 58, 62], [48, 55, 58, 63], [45, 52, 56, 61]],
  winter: [[50, 57, 64, 69], [47, 55, 62, 66], [43, 55, 62, 67], [45, 57, 64, 69]],
};
export const AUDIO = {
  c: null, on: false, mood: 'menu', vol: { master: 0.7, music: 0.5, ambience: 0.6, effects: 0.7 }, state: { building: 0, running: 0, fire: 0, day: 1, season: 'summer' },
  init(SET) {
    if (this.c) { this.set(SET); return; } if (!SET.sound) return;
    try { const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.c; this.master = c.createGain(); this.master.connect(c.destination);
    this.bus = {}; for (const k of ['music', 'ambience', 'effects']) { const g = c.createGain(); g.connect(this.master); this.bus[k] = g; }
    // shared noise buffer (brown-ish)
    const n = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = 0.985 * b + 0.015 * (Math.random() * 2 - 1); d[i] = b * 4; } this.noise = n;
    const w = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), wd = w.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1; this.white = w;
    // wind: low-passed noise with a slow LFO on the cutoff and gain
    this.wind = this.loop(this.noise, 'lowpass', 420, 0.0); this.lfo(this.wind.f.frequency, 0.05, 260); this.lfo(this.wind.g.gain, 0.031, 0.0);
    // lake: band-passed noise, slow swell
    this.lake = this.loop(this.white, 'bandpass', 700, 0.0, 0.7);
    // fire crackle bed
    this.fire = this.loop(this.white, 'highpass', 1800, 0.0);
    this.set(SET); this.on = true;
    this.tick = setInterval(() => this.schedule(), 400); this.nextChord = c.currentTime + 0.5; this.ci = 0; this.nextBird = c.currentTime + 3; this.nextHit = 0;
  },
  loop(buf, type, freq, gain, q) { const c = this.c, s = c.createBufferSource(); s.buffer = buf; s.loop = true; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q; const g = c.createGain(); g.gain.value = gain; s.connect(f).connect(g).connect(this.bus.ambience); s.start(); return { s, f, g }; },
  lfo(param, rate, depth) { if (!depth) return; const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(param); o.start(); },
  set(SET) { if (!this.c) return; const t = this.c.currentTime; this.vol = { master: SET.sound ? SET.volume ?? 0.7 : 0, music: SET.music ?? 0.5, ambience: SET.ambience ?? 0.6, effects: SET.effects ?? 0.7 };
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.1); for (const k in this.bus) this.bus[k].gain.setTargetAtTime(this.vol[k], t, 0.1); },
  setState(st) { Object.assign(this.state, st); if (!this.c) return; const t = this.c.currentTime, s = this.state;
    const windy = s.season === 'winter' ? 0.16 : 0.08; this.wind.g.gain.setTargetAtTime((s.fire ? 0.22 : windy), t, 1.5);
    this.lake.g.gain.setTargetAtTime(s.lake ?? 0.025, t, 2); this.fire.g.gain.setTargetAtTime(s.fire ? 0.05 : 0, t, 0.8);
    const mood = s.mood || (s.fire ? 'tension' : s.season === 'winter' ? 'winter' : 'calm'); this.mood = mood; },
  schedule() { const c = this.c; if (!c || c.state !== 'running') return; const t = c.currentTime, s = this.state;
    if (t > this.nextChord - 0.3) { /* with the radio (oz-ui.js) there is one music source: the generated chords stay silent */ if (!this.radioOwnsMusic) this.chord(CHORDS[this.mood] ? CHORDS[this.mood][this.ci++ % 4] : CHORDS.calm[this.ci++ % 4], this.nextChord, this.mood === 'tension' ? 6 : 8); this.nextChord += this.mood === 'tension' ? 6 : 8; }
    if (s.day && s.season !== 'winter' && !s.fire && t > this.nextBird) { this.bird(t + Math.random()); this.nextBird = t + 2.5 + Math.random() * 7; }
    if (s.building && s.running && t > this.nextHit) { this.hammer(t + 0.05); if (Math.random() < 0.15) this.saw(t + 0.4); this.nextHit = t + 0.35 + Math.random() * 1.6; }
  },
  chord(notes, at, dur) { const c = this.c, out = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = this.mood === 'tension' ? 700 : 1100; out.connect(f).connect(this.bus.music);
    out.gain.setValueAtTime(0.0001, at); out.gain.exponentialRampToValueAtTime(0.05, at + dur * 0.35); out.gain.exponentialRampToValueAtTime(0.0001, at + dur * 1.1);
    notes.forEach((n, i) => { for (const det of [-4, 4]) { const o = c.createOscillator(); o.type = i === 0 ? 'triangle' : 'sine'; o.frequency.value = NOTE(n); o.detune.value = det; o.connect(out); o.start(at); o.stop(at + dur * 1.15); } }); },
  motif(kind = 'triumph') { const c = this.c; if (!c) return; const t = c.currentTime + 0.05, seq = kind === 'triumph' ? [62, 66, 69, 74] : kind === 'sombre' ? [62, 61, 57, 50] : [69, 74];
    seq.forEach((n, i) => { const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = NOTE(n); f.type = 'lowpass'; f.frequency.value = 1600; const at = t + i * 0.22;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.07, at + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9); o.connect(f).connect(g).connect(this.bus.music); o.start(at); o.stop(at + 1); }); },
  bird(at) { const c = this.c, o = c.createOscillator(), g = c.createGain(); const f0 = 2400 + Math.random() * 1800, n = 2 + (Math.random() * 4 | 0); o.type = 'sine'; g.gain.value = 0; o.connect(g).connect(this.bus.ambience);
    for (let i = 0; i < n; i++) { const s = at + i * 0.13; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f0 * (1.25 + Math.random() * 0.3), s + 0.07); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.018, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.1); }
    o.start(at); o.stop(at + n * 0.13 + 0.2); },
  burst(at, type, freq, q, gain, dur, bus = 'effects') { const c = this.c, s = c.createBufferSource(); s.buffer = this.white; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(f).connect(g).connect(this.bus[bus]); s.start(at, Math.random()); s.stop(at + dur + 0.05); },
  hammer(at) { this.burst(at, 'bandpass', 1200 + Math.random() * 500, 3, 0.05, 0.09, 'ambience'); this.burst(at + 0.01, 'lowpass', 220, 1, 0.04, 0.12, 'ambience'); },
  saw(at) { const c = this.c, s = c.createBufferSource(); s.buffer = this.white; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 6; const g = c.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(this.bus.ambience);
    for (let i = 0; i < 6; i++) { g.gain.setValueAtTime(0.0001, at + i * 0.16); g.gain.exponentialRampToValueAtTime(0.012, at + i * 0.16 + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, at + i * 0.16 + 0.15); } s.start(at); s.stop(at + 1.1); },
  sfx(kind) { const c = this.c; if (!c) return; if (c.state === 'suspended') c.resume(); const t = c.currentTime;
    if (kind === 'thunder') return this.burst(t + 0.25, 'lowpass', 110, 0.6, 0.4, 2.6, 'ambience');
    if (kind === 'paper') return this.burst(t, 'highpass', 3000, 0.5, 0.06, 0.35);
    if (kind === 'chime') return this.motif('chime');
    if (kind === 'milestone') return this.motif('triumph');
    const P = { good: [660, 880], buy: [520, 780], build: [300, 450], alarm: [440, 330], click: [900, 900], fire: [180, 120] }[kind] || [600, 600];
    const o = c.createOscillator(), g = c.createGain(); o.type = kind === 'alarm' || kind === 'fire' ? 'sawtooth' : 'sine'; o.frequency.setValueAtTime(P[0], t); o.frequency.linearRampToValueAtTime(P[1], t + 0.18);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === 'click' ? 0.05 : 0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'alarm' ? 0.6 : 0.3)); o.connect(g).connect(this.bus.effects); o.start(t); o.stop(t + 0.7); },
};
