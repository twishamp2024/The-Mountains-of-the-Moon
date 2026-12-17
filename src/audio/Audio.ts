import { clamp } from '../core/math';
import type { Surface } from '../world/types';
import type { Settings } from '../core/settings';

export type Mood = 'none' | 'calm' | 'wonder' | 'dread' | 'grief' | 'journey';
/** How the surroundings should sound this moment. Values 0..1. */
export interface Ambience { wind: number; rain: number; night: number; insects: number; birds: number; water: number; fire: number; cave: number; heart: number; heat: number }
const SCALES: Record<Exclude<Mood, 'none'>, { root: number; notes: number[]; gap: [number, number]; drone: number }> = {
  calm: { root: 196, notes: [0, 2, 4, 7, 9, 12, 14], gap: [26, 50], drone: 0.5 }, journey: { root: 220, notes: [0, 2, 5, 7, 9, 12, 14], gap: [18, 36], drone: 0.6 },
  wonder: { root: 174.6, notes: [0, 2, 6, 7, 11, 12, 14], gap: [16, 30], drone: 0.8 }, dread: { root: 110, notes: [0, 1, 5, 6, 8, 12], gap: [12, 24], drone: 1 }, grief: { root: 164.8, notes: [0, 1, 4, 5, 7, 8, 12], gap: [10, 18], drone: 0.8 },
};

/** All sound is synthesised while the game runs. Nothing is loaded from a file. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private amb!: GainNode; private sfx!: GainNode; private mus!: GainNode; private echo!: ConvolverNode; private echoIn!: GainNode;
  private white!: AudioBuffer; private brown!: AudioBuffer;
  private beds = new Map<string, { g: GainNode; f: BiquadFilterNode }>();
  private chirpAt = 2; private cricketAt = 0; private dripAt = 1; private beatAt = 0; private musicAt = 8; private droneG: GainNode | null = null; private drones: OscillatorNode[] = [];
  mood: Mood = 'calm'; private last: Mood = 'none';
  constructor(private settings: Settings) {}
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }
  /** Browsers only allow sound after a click or key press. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, g = (to: AudioNode) => { const n = c.createGain(); n.connect(to); return n; }, comp = c.createDynamicsCompressor(); comp.connect(c.destination);
    this.master = g(comp); this.amb = g(this.master); this.sfx = g(this.master); this.mus = g(this.master);
    const len = c.sampleRate * 4; this.white = c.createBuffer(1, len, c.sampleRate); this.brown = c.createBuffer(1, len, c.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0); let v = 0; for (let i = 0; i < len; i++) { w[i] = Math.random() * 2 - 1; v = (v + 0.02 * w[i]) / 1.02; b[i] = v * 3.5; }
    const ir = c.createBuffer(2, c.sampleRate * 2.6, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
    this.echo = c.createConvolver(); this.echo.buffer = ir; this.echoIn = c.createGain(); this.echoIn.gain.value = 0.25; this.echoIn.connect(this.echo); this.echo.connect(this.master);
    const bed = (name: string, buf: AudioBuffer, type: BiquadFilterType, freq: number, q = 0.6) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const k = g(this.amb); k.gain.value = 0; s.connect(f); f.connect(k); s.start(0, Math.random() * 3); this.beds.set(name, { g: k, f }); };
    bed('wind', this.brown, 'lowpass', 420); bed('whistle', this.white, 'bandpass', 700, 6); bed('rain', this.white, 'highpass', 1400); bed('rainlow', this.brown, 'lowpass', 900); bed('water', this.white, 'bandpass', 620, 0.5); bed('fire', this.brown, 'bandpass', 480, 0.6); bed('cave', this.brown, 'lowpass', 140); bed('cicada', this.white, 'bandpass', 5200, 14);
    this.volumes();
  }
  volumes() { if (!this.ctx) return; const t = this.ctx.currentTime, s = this.settings; this.master.gain.setTargetAtTime(s.master, t, 0.05); this.amb.gain.setTargetAtTime(s.ambience, t, 0.05); this.sfx.gain.setTargetAtTime(1, t, 0.05); this.mus.gain.setTargetAtTime(s.music, t, 0.05); }
  suspend(on: boolean) { if (!this.ctx) return; this.master.gain.setTargetAtTime(on ? 0 : this.settings.master, this.ctx.currentTime, 0.15); }
  listener(x: number, y: number, z: number, fx: number, fz: number) { const l = this.ctx?.listener; if (!l || !this.ctx) return; const t = this.ctx.currentTime; if (l.positionX) { l.positionX.setTargetAtTime(x, t, 0.03); l.positionY.setTargetAtTime(y, t, 0.03); l.positionZ.setTargetAtTime(z, t, 0.03); l.forwardX.setTargetAtTime(fx, t, 0.03); l.forwardZ.setTargetAtTime(fz, t, 0.03); } else { l.setPosition(x, y, z); l.setOrientation(fx, 0, fz, 0, 1, 0); } }

  update(dt: number, a: Ambience) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime, set = (n: string, v: number, f?: number) => { const b = this.beds.get(n)!; b.g.gain.setTargetAtTime(v, t, 0.4); if (f) b.f.frequency.setTargetAtTime(f, t, 0.8); }, gust = 0.7 + 0.3 * Math.sin(t * 0.31) * Math.sin(t * 0.17 + 1);
    const open = 1 - a.cave;
    set('wind', (0.05 + a.wind * 0.22) * gust * open, 280 + a.wind * 260 * gust); set('whistle', Math.max(0, a.wind - 0.7) * 0.06 * gust * open, 500 + 300 * gust); set('rain', a.rain * 0.12 * open); set('rainlow', a.rain * 0.3 * open); set('water', a.water * 0.16, 560 + 60 * Math.sin(t * 1.7)); set('fire', a.fire * 0.5); set('cave', a.cave * 0.35); set('cicada', a.heat * 0.05 * (0.6 + 0.4 * Math.sin(t * 0.7)) * open);
    if (a.fire > 0.1 && Math.random() < dt * 7 * a.fire) this.noise(0.02 + Math.random() * 0.03, 1800 + Math.random() * 2500, 0.12 * a.fire, 'bandpass');
    if ((this.cricketAt -= dt) < 0) { this.cricketAt = 0.28 + Math.random() * 0.5; if (a.insects > 0.05 && open > 0.5) this.cricket(a.insects * 0.035, 3600 + Math.random() * 1300, Math.random() * 2 - 1); }
    if ((this.chirpAt -= dt) < 0) { this.chirpAt = 1.2 + Math.random() * 5; if (a.birds > 0.05 && open > 0.5) this.chirp(a.birds * 0.06); }
    if ((this.dripAt -= dt) < 0) { this.dripAt = 1 + Math.random() * 5; if (a.cave > 0.3) this.tone(900 + Math.random() * 900, 0.09, 0.06, 'sine', { to: 500, pan: Math.random() * 2 - 1, echo: 1 }); }
    if (a.heart > 0.05 && (this.beatAt -= dt) < 0) { this.beatAt = 1.05 - a.heart * 0.45; this.tone(58, 0.14, 0.5 * a.heart, 'sine', { to: 38 }); setTimeout(() => this.tone(52, 0.12, 0.35 * a.heart, 'sine', { to: 36 }), 170); }
    this.music(dt);
  }

  // ---- building blocks
  private out(pan?: number, echo = 0, at?: [number, number, number], ref = 9): AudioNode {
    const c = this.ctx!; let n: AudioNode = this.sfx;
    if (at) { const p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.1; p.maxDistance = 900; p.positionX.value = at[0]; p.positionY.value = at[1]; p.positionZ.value = at[2]; p.connect(this.sfx); n = p; } else if (pan) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(this.sfx); n = p; }
    if (echo) { const g = c.createGain(), e = c.createGain(); e.gain.value = echo; g.connect(n); g.connect(e); e.connect(this.echoIn); return g; } return n;
  }
  tone(f: number, dur: number, vol: number, type: OscillatorType = 'sine', o: { to?: number; pan?: number; attack?: number; at?: [number, number, number]; echo?: number; delay?: number; vib?: number; out?: AudioNode; filter?: number; ref?: number } = {}) {
    if (!this.ready) return; const c = this.ctx!, t = c.currentTime + (o.delay ?? 0), s = c.createOscillator(), g = c.createGain(); s.type = type; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    if (o.vib) { const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 5.2; vg.gain.value = f * o.vib; v.connect(vg); vg.connect(s.frequency); v.start(t + dur * 0.25); v.stop(t + dur); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.attack ?? 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n: AudioNode = s; if (o.filter) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = o.filter; s.connect(q); n = q; } n.connect(g); g.connect(o.out ?? this.out(o.pan, o.echo, o.at, o.ref)); s.start(t); s.stop(t + dur + 0.05);
  }
  noise(dur: number, freq: number, vol: number, type: BiquadFilterType = 'lowpass', o: { to?: number; q?: number; attack?: number; at?: [number, number, number]; pan?: number; echo?: number; delay?: number; brown?: boolean; ref?: number } = {}) {
    if (!this.ready) return; const c = this.ctx!, t = c.currentTime + (o.delay ?? 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = o.brown ? this.brown : this.white; s.loop = true; f.type = type; f.Q.value = o.q ?? 0.8; f.frequency.setValueAtTime(freq, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.attack ?? 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(this.out(o.pan, o.echo, o.at, o.ref)); s.start(t, Math.random() * 3); s.stop(t + dur + 0.05);
  }
  private cricket(v: number, f: number, pan: number) { for (let i = 0; i < 3; i++) this.tone(f, 0.028, v, 'sine', { pan, delay: i * 0.045 }); }
  private chirp(v: number) { const b = 1700 + Math.random() * 2200, n = 2 + Math.floor(Math.random() * 4), pan = Math.random() * 2 - 1, up = Math.random() < 0.5 ? 1.35 : 0.72; for (let i = 0; i < n; i++) this.tone(b * (1 + i * 0.05), 0.08 + Math.random() * 0.06, v, 'sine', { to: b * up, pan, delay: i * (0.12 + Math.random() * 0.04) }); }

  step(s: Surface, loud: number) {
    const v = loud * 0.2, r = 0.85 + Math.random() * 0.3;
    if (s === 'wood') { this.tone(110 * r, 0.09, v * 1.3, 'triangle', { to: 70 }); this.noise(0.05, 900, v * 0.5); }
    else if (s === 'water') { this.noise(0.22, 900 * r, v, 'bandpass', { to: 400 }); }
    else if (s === 'rock') { this.noise(0.05, 2400 * r, v * 0.6, 'bandpass'); this.tone(150 * r, 0.05, v * 0.5, 'sine', { to: 90 }); }
    else if (s === 'sand') this.noise(0.17, 1300 * r, v * 1.05, 'bandpass', { to: 700, attack: 0.03 });
    else if (s === 'mud') this.noise(0.15, 420 * r, v * 2.1, 'lowpass', { to: 180 });
    else if (s === 'snow') this.noise(0.16, 3200 * r, v * 1.1, 'bandpass', { q: 2 });
    else { this.noise(0.13, (s === 'leaf' ? 2900 : 1900) * r, v * 0.5, 'bandpass', { attack: 0.02 }); this.tone(85 * r, 0.06, v * 0.45, 'sine', { to: 55 }); }
  }
  /** Animal voices, placed in the world. */
  voice(kind: string, x: number, y: number, z: number, loud = 1) {
    if (!this.ready) return; const at: [number, number, number] = [x, y, z], v = loud;
    const growl = (f: number, d: number, vol: number, delay = 0, cut = 520) => { for (const m of [1, 1.51, 2.02]) this.tone(f * m, d, (vol * v) / m, 'sawtooth', { to: f * m * 0.62, attack: d * 0.22, at, delay, echo: 0.5, filter: cut, ref: 22 }); this.noise(d, cut * 1.2, vol * v * 0.5, 'lowpass', { to: cut * 0.4, attack: d * 0.2, at, delay, brown: true, ref: 22 }); };
    switch (kind) {
      case 'lion': growl(96, 2.1, 0.5); growl(88, 1.1, 0.4, 2.2); growl(84, 0.8, 0.3, 3.4); growl(80, 0.7, 0.24, 4.3); break;
      case 'snarl': growl(150, 0.8, 0.5, 0, 1100); break;
      case 'leopard': for (let i = 0; i < 5; i++) growl(120, 0.24, 0.35, i * 0.42, 800); break;
      case 'hyena': this.tone(330, 1.3, 0.2 * v, 'triangle', { to: 880, attack: 0.7, at, echo: 0.6, ref: 26 }); if (Math.random() < 0.4) for (let i = 0; i < 6; i++) this.tone(620 + (i % 2) * 160, 0.12, 0.13 * v, 'sawtooth', { at, delay: 1.8 + i * 0.15, filter: 1600, ref: 20 }); break;
      case 'jackal': for (let i = 0; i < 4; i++) this.tone(720 + i * 60, 0.42, 0.13 * v, 'triangle', { to: 1150, attack: 0.1, at, delay: i * 0.46, echo: 0.6, ref: 22 }); break;
      case 'dog': for (let i = 0; i < 5; i++) this.tone(980, 0.11, 0.12 * v, 'triangle', { to: 1500, at, delay: i * 0.17, ref: 18 }); break;
      case 'baboon': for (let i = 0; i < 2; i++) { this.tone(260, 0.2, 0.3 * v, 'sawtooth', { to: 150, at, delay: i * 0.4, filter: 1200, ref: 18 }); this.noise(0.15, 900, 0.2 * v, 'bandpass', { at, delay: i * 0.4 }); } break;
      case 'monkey': for (let i = 0; i < 9; i++) this.tone(190 + (i % 2) * 25, 0.09, 0.2 * v, 'sawtooth', { at, delay: i * 0.1, filter: 800, ref: 20, echo: 0.4 }); break;
      case 'zebra': for (let i = 0; i < 4; i++) this.tone(900, 0.2, 0.13 * v, 'sawtooth', { to: 480, at, delay: i * 0.26, filter: 1900, ref: 16 }); break;
      case 'snort': this.noise(0.3, 900, 0.4 * v, 'bandpass', { to: 400, at, ref: 10 }); break;
      case 'elephant': this.tone(410, 1.5, 0.3 * v, 'sawtooth', { to: 560, attack: 0.15, at, vib: 0.03, filter: 2300, echo: 0.6, ref: 28 }); this.tone(206, 1.5, 0.22 * v, 'square', { to: 280, attack: 0.15, at, filter: 1200, ref: 28 }); break;
      case 'mule': for (let i = 0; i < 4; i++) { this.tone(520, 0.4, 0.2 * v, 'sawtooth', { to: 640, at, delay: i * 0.75, filter: 1700 }); this.tone(230, 0.3, 0.22 * v, 'sawtooth', { to: 170, at, delay: i * 0.75 + 0.4, filter: 900 }); } break;
      case 'hiss': this.noise(1.1, 5200, 0.2 * v, 'highpass', { attack: 0.2, at, ref: 3 }); break;
      /** The book describes a cough in the dark, so that is all it gives away. */
      case 'cough': for (let i = 0; i < 2; i++) { this.noise(0.42, 520, 1.1 * v, 'bandpass', { to: 150, at, delay: i * 0.85, brown: true, ref: 26, echo: 0.8, q: 1.6 }); this.tone(92, 0.36, 0.5 * v, 'sawtooth', { to: 48, at, delay: i * 0.85, filter: 340, ref: 26, echo: 0.8 }); } break;
      case 'bellow': growl(62, 2.6, 0.8, 0, 420); this.noise(2.4, 260, 0.8 * v, 'bandpass', { at, brown: true, echo: 0.8, ref: 30 }); break;
      case 'heavystep': this.tone(46, 0.4, 0.8 * v, 'sine', { to: 26, at, ref: 14 }); this.noise(0.2, 500, 0.2 * v, 'lowpass', { at, ref: 10 }); break;
      case 'scream': this.tone(620, 1.1, 0.2 * v, 'sawtooth', { to: 340, attack: 0.05, at, vib: 0.05, filter: 1500, echo: 0.7, ref: 24 }); break;
    }
  }
  /** Named one-shot sounds. */
  play(n: 'shot' | 'empty' | 'reload' | 'thunder' | 'whistle' | 'chuff' | 'page' | 'pick' | 'drink' | 'eat' | 'match' | 'bolt' | 'chime' | 'thud' | 'splash' | 'hurt' | 'find' | 'rustle' | 'crack' | 'stone' | 'boom' | 'plane' | 'click' | 'bandage' | 'tear' | 'wing' | 'gurgle', o: { at?: [number, number, number]; v?: number; delay?: number } = {}) {
    if (!this.ready) return; const at = o.at, v = o.v ?? 1, delay = o.delay ?? 0;
    switch (n) {
      case 'shot': this.noise(0.5, 3600, 1 * v, 'lowpass', { to: 200, at, echo: 1, ref: 40, delay }); this.tone(130, 0.22, 0.8 * v, 'triangle', { to: 38, at, ref: 40, delay }); this.noise(2.4, 700, 0.14 * v, 'lowpass', { to: 120, delay: delay + 0.16, at, ref: 60, brown: true }); break;
      case 'empty': this.noise(0.03, 3200, 0.25, 'bandpass'); break;
      case 'reload': [0, 0.17, 0.42, 0.56].forEach((d, i) => this.noise(0.045, 2200 + i * 350, 0.28, 'bandpass', { delay: d, q: 3 })); break;
      case 'thunder': this.noise(3.6, 420, 0.95 * v, 'lowpass', { to: 60, attack: 0.05, brown: true, delay }); this.noise(5, 110, 0.6 * v, 'lowpass', { brown: true, delay: delay + 0.5, attack: 0.5 }); break;
      case 'whistle': for (const f of [520, 655, 780]) this.tone(f, 1.7, 0.13 * v, 'triangle', { attack: 0.1, at, vib: 0.012, echo: 0.8, ref: 50, delay }); this.noise(1.7, 2600, 0.07 * v, 'bandpass', { attack: 0.1, at, ref: 50, delay }); break;
      case 'chuff': this.noise(0.24, 700, 0.42 * v, 'bandpass', { to: 320, at, ref: 22, delay }); break;
      case 'page': this.noise(0.2, 2600, 0.13, 'bandpass', { to: 4300, attack: 0.05 }); break;
      case 'pick': this.noise(0.08, 1700, 0.13, 'bandpass'); this.tone(420, 0.09, 0.05, 'triangle', { to: 560 }); break;
      case 'drink': for (let i = 0; i < 3; i++) this.tone(260 + i * 30, 0.13, 0.15, 'sine', { to: 420, delay: i * 0.27 }); break;
      case 'eat': for (let i = 0; i < 3; i++) this.noise(0.07, 1200, 0.14, 'bandpass', { delay: i * 0.22 }); break;
      case 'match': this.noise(0.55, 5200, 0.2, 'bandpass', { to: 1700, attack: 0.02 }); break;
      case 'bolt': this.tone(190, 0.08, 0.35, 'square', { to: 90, filter: 1100, at }); this.noise(0.09, 1700, 0.35, 'bandpass', { q: 3, at }); break;
      case 'chime': for (const [f, k] of [[880, 1], [1760, 0.4], [2637, 0.2]]) this.tone(f, 1.6, 0.14 * k * v, 'sine', { at, echo: 0.4, delay }); break;
      case 'thud': this.tone(78, 0.28, 0.7 * v, 'sine', { to: 38, at, delay }); this.noise(0.14, 500, 0.3 * v, 'lowpass', { at, delay }); break;
      case 'splash': this.noise(0.7, 1500, 0.4, 'bandpass', { to: 480 }); break;
      case 'hurt': this.tone(170, 0.28, 0.28, 'sawtooth', { to: 105, filter: 900 }); this.noise(0.1, 420, 0.5); break;
      case 'find': [0, 4, 7, 11].forEach((s, i) => this.tone(392 * 2 ** (s / 12), 1.5, 0.075, 'sine', { delay: i * 0.13, echo: 0.8, attack: 0.02, out: undefined })); break;
      case 'rustle': this.noise(0.5, 2600, 0.2 * v, 'bandpass', { attack: 0.1, at, delay }); this.noise(0.35, 3100, 0.16 * v, 'bandpass', { attack: 0.1, at, delay: delay + 0.45 }); break;
      case 'crack': this.noise(0.06, 2300, 0.7 * v, 'bandpass', { at, q: 2, delay }); this.tone(210, 0.07, 0.3 * v, 'square', { to: 100, at, filter: 1400, delay }); break;
      case 'stone': this.noise(0.05, 3000, 0.25, 'bandpass', { q: 4, at }); this.tone(760, 0.05, 0.08, 'sine', { to: 520, at }); break;
      case 'boom': this.noise(7, 260, 1.2 * v, 'lowpass', { to: 40, brown: true, attack: 0.06, echo: 1, delay }); this.tone(44, 4, 0.8 * v, 'sine', { to: 22, delay }); break;
      case 'plane': this.tone(86, 0.5, 0.2 * v, 'sawtooth', { at, filter: 620, ref: 45 }); this.tone(129, 0.5, 0.12 * v, 'square', { at, filter: 500, ref: 45 }); break;
      case 'gurgle': for (let i = 0; i < 3; i++) this.tone(300 + Math.random() * 260, 0.11, 0.2 * v, 'sine', { to: 520 + Math.random() * 240, at, delay: delay + i * (0.13 + Math.random() * 0.1), echo: 0.8, ref: 9 }); this.noise(0.6, 700, 0.05 * v, 'bandpass', { at, attack: 0.15, delay, ref: 9 }); break;
      case 'click': this.noise(0.025, 2600, 0.12, 'bandpass', { q: 3 }); break;
      case 'bandage': this.noise(0.5, 1500, 0.16, 'bandpass', { to: 2600, attack: 0.1 }); break;
      case 'tear': this.noise(0.35, 3600, 0.2, 'bandpass', { to: 1900 }); break;
      case 'wing': this.noise(0.22, 420, 0.3 * v, 'bandpass', { at, attack: 0.06 }); break;
    }
  }

  // ---- music: slow phrases on a breathy flute over an open drone
  private music(dt: number) {
    const c = this.ctx!, t = c.currentTime;
    if (this.mood !== this.last) {
      this.last = this.mood; const old = this.droneG, od = this.drones; if (old) { old.gain.setTargetAtTime(0, t, 1.5); od.forEach((o) => o.stop(t + 8)); } this.droneG = null; this.drones = []; this.musicAt = 3;
      if (this.mood !== 'none') { const s = SCALES[this.mood], g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = this.mood === 'dread' ? 260 : 520; g.gain.value = 0; g.gain.setTargetAtTime(0.028 * s.drone, t, 4); f.connect(g); g.connect(this.mus); const r = s.root / 2; this.drones = [r, r * (this.mood === 'dread' ? 1.414 : 1.498), r * 2.003].map((h, i) => { const o = c.createOscillator(); o.type = i === 2 ? 'triangle' : 'sawtooth'; o.frequency.value = h; o.detune.value = i * 4 - 4; o.connect(f); o.start(); return o; }); this.droneG = g; }
    }
    if (this.mood === 'none' || (this.musicAt -= dt) > 0) return;
    const s = SCALES[this.mood]; this.musicAt = s.gap[0] + Math.random() * (s.gap[1] - s.gap[0]); let k = Math.floor(Math.random() * 4), d = 0; const n = 4 + Math.floor(Math.random() * 5);
    for (let i = 0; i < n; i++) { const l = [0.7, 1, 1.5, 2.2][Math.floor(Math.random() * 4)] * (i === n - 1 ? 1.7 : 1), f = s.root * 2 ** (s.notes[k] / 12) * (this.mood === 'dread' ? 1 : 1); this.tone(f, l * 1.5, 0.075, 'sine', { attack: 0.16, vib: 0.008, delay: d, echo: 0, out: this.mus }); this.tone(f * 2, l * 1.1, 0.016, 'triangle', { attack: 0.2, delay: d, out: this.mus }); d += l * 0.92; k = clamp(k + Math.round((Math.random() - 0.48) * 3.4), 0, s.notes.length - 1); }
  }
}
