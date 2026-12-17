import * as THREE from 'three';
import { clamp, dampAngle, dist2, headingTo, TAU } from '../core/math';
import { buildBird, buildQuad, buildSnake, poseBird, poseQuad, poseSnake, QUADS, type QuadKind, type QuadPose } from '../gen/animals';
import type { Rig } from '../gen/Rig';
import type { World } from '../world/World';
import { advance, steer, type Mover } from './steer';

type Nature = 'prey' | 'giant' | 'predator' | 'scavenger' | 'primate' | 'tame' | 'story';
interface Species { walk: number; top: number; nature: Nature; /** Distance at which it reacts to a person. */ wary: number; active: 'day' | 'night' | 'dusk' | 'any'; health: number; damage: number; voice?: string; name: string; swims?: boolean }
export const SPECIES: Record<QuadKind, Species> = {
  lion: { walk: 1.3, top: 10, nature: 'predator', wary: 26, active: 'night', health: 3, damage: 34, voice: 'lion', name: 'Lion' },
  lioness: { walk: 1.4, top: 11, nature: 'predator', wary: 26, active: 'night', health: 2, damage: 28, voice: 'lion', name: 'Lioness' },
  leopard: { walk: 1.2, top: 11, nature: 'predator', wary: 18, active: 'night', health: 2, damage: 24, voice: 'leopard', name: 'Leopard' },
  zebra: { walk: 1.2, top: 11.5, nature: 'prey', wary: 24, active: 'any', health: 2, damage: 0, voice: 'zebra', name: 'Zebra' },
  giraffe: { walk: 1.5, top: 9, nature: 'prey', wary: 28, active: 'day', health: 4, damage: 0, name: 'Giraffe' },
  antelope: { walk: 1.1, top: 13, nature: 'prey', wary: 30, active: 'any', health: 1, damage: 0, voice: 'snort', name: 'Gazelle' },
  buffalo: { walk: 1.0, top: 8.5, nature: 'giant', wary: 12, active: 'any', health: 4, damage: 38, voice: 'snort', name: 'Buffalo', swims: true },
  elephant: { walk: 1.3, top: 7, nature: 'giant', wary: 16, active: 'any', health: 8, damage: 55, voice: 'elephant', name: 'Elephant', swims: true },
  hyena: { walk: 1.4, top: 9, nature: 'scavenger', wary: 16, active: 'night', health: 2, damage: 16, voice: 'hyena', name: 'Hyena' },
  jackal: { walk: 1.5, top: 9, nature: 'scavenger', wary: 14, active: 'night', health: 1, damage: 7, voice: 'jackal', name: 'Jackal' },
  wilddog: { walk: 1.8, top: 11, nature: 'scavenger', wary: 14, active: 'dusk', health: 1, damage: 12, voice: 'dog', name: 'Wild dog' },
  baboon: { walk: 1.1, top: 8, nature: 'primate', wary: 13, active: 'day', health: 1, damage: 12, voice: 'baboon', name: 'Baboon' },
  colobus: { walk: 1.0, top: 7, nature: 'primate', wary: 12, active: 'day', health: 1, damage: 0, voice: 'monkey', name: 'Colobus monkey' },
  mule: { walk: 1.6, top: 6.5, nature: 'tame', wary: 0, active: 'any', health: 2, damage: 0, voice: 'mule', name: 'Mule' },
  creature: { walk: 1.6, top: 7, nature: 'story', wary: 0, active: 'night', health: 99, damage: 60, name: 'Unknown' },
};
export type State = 'graze' | 'roam' | 'rest' | 'drink' | 'watch' | 'flee' | 'stalk' | 'circle' | 'charge' | 'warn' | 'leave' | 'eat' | 'dead' | 'scripted';
/** What the animals can sense about the player. */
export interface Sense { x: number; y: number; z: number; noise: number; crouching: boolean; inWater: boolean; light: number; /** Facing heading. */ facing: number; speed: number; safe: boolean; weak: number }
export interface AnimalHost { world: World; hour: number; night: boolean; voice(kind: string, x: number, y: number, z: number, loud?: number): void; bite(a: Animal, damage: number): void; calm: boolean }

/** One mammal. Each weighs hunger, fear, time of day and the herd before acting. */
export class Animal implements Mover {
  x = 0; y = 0; z = 0; heading = Math.random() * TAU; speed = 0; radius: number; height: number;
  state: State = 'graze'; pose: QuadPose = 'stand';
  health: number; readonly sp: Species; readonly rig: Rig;
  home: [number, number] = [0, 0]; range = 40; leader: Animal | null = null;
  /** Scripted animals do only what the story tells them. */
  script: { x: number; z: number; speed: number; done?: () => void } | null = null;
  scale = 1;
  /** A scripted animal turns toward this point while standing. */
  face: [number, number] | null = null;
  onKilled: (() => void) | null = null;
  /** Set once its meat has been taken. */
  butchered = false;
  private clock = Math.random() * 6; private tx = 0; private tz = 0; private phase = Math.random() * 6; private voiceAt = 4 + Math.random() * 26; private cool = 0; private fear = 0; private side = Math.random() < 0.5 ? 1 : -1; private look = 0; private skip = 0;
  constructor(readonly kind: QuadKind, seed = 1) {
    this.sp = SPECIES[kind]; this.health = this.sp.health; this.rig = buildQuad(kind, seed); const q = QUADS[kind];
    this.radius = Math.min(1.1, q.len * 0.32); this.height = q.shoulder * 1.2; this.scale = 0.92 + ((seed * 37) % 17) / 100; this.rig.group.scale.setScalar(this.scale);
  }
  put(x: number, z: number, w: World, heading = this.heading) { this.hostWorld = w; this.x = x; this.z = z; this.y = w.floor(x, z, w.y(x, z) + 0.5); this.heading = heading; this.home = [x, z]; this.tx = x; this.tz = z; if (!this.rig.group.parent) w.group.add(this.rig.group); return this; }
  go(x: number, z: number, speed = this.sp.walk) { this.state = 'scripted'; return new Promise<void>((done) => { this.script = { x, z, speed, done }; }); }
  hold(pose: QuadPose = 'stand') { this.state = 'scripted'; this.script = null; this.pose = pose; }
  free() { this.state = 'roam'; this.script = null; this.clock = 0; this.home = [this.x, this.z]; }
  get dangerous() { return this.state === 'charge' || this.state === 'stalk' || this.state === 'circle'; }
  scare(k: number) { if (this.state === 'dead' || this.state === 'scripted' || this.sp.nature === 'story') return; this.fear = Math.max(this.fear, k); if (this.sp.nature !== 'tame') this.set(this.sp.nature === 'prey' || this.sp.nature === 'primate' ? 'flee' : 'leave', 7 + k * 6); }
  hurt(n: number) { if (this.state === 'dead') return; this.health -= n; if (this.health <= 0) { this.die(); return; } if (this.sp.nature === 'story') return; if (this.sp.nature === 'giant' && this.health > 2) this.set('charge', 9); else if (this.state !== 'scripted') this.set('flee', 14); }
  die() { this.state = 'dead'; this.pose = 'dead'; this.speed = 0; this.script = null; this.onKilled?.(); }
  set(s: State, t: number) { this.state = s; this.clock = t; }

  update(dt: number, time: number, host: AnimalHost, p: Sense, frame: number) {
    const w = host.world, d = dist2(this.x, this.z, p.x, p.z);
    const vis = d < 260; this.rig.group.visible = vis;
    if (!vis && this.state !== 'scripted') return;
    this.skip += dt; if (d > 110 && frame % 4 !== 0) return; dt = Math.min(0.2, this.skip); this.skip = 0;
    if (this.state !== 'dead') {
      this.clock -= dt; this.cool -= dt; this.fear = Math.max(0, this.fear - dt * 0.05);
      if (this.state === 'scripted') this.scripted(dt, w); else this.think(dt, host, p, d);
      if (this.sp.voice && (this.voiceAt -= dt) < 0) { this.voiceAt = 14 + Math.random() * 46; if (d < 220 && this.state !== 'scripted' && (this.sp.active === 'any' || host.night === (this.sp.active !== 'day'))) host.voice(this.sp.voice, this.x, this.y + 1, this.z, 0.5); }
    }
    this.phase += dt * (this.speed < this.sp.top * 0.35 ? this.speed * (2.5 / QUADS[this.kind].hip) : (5 + this.speed * 0.65) / Math.sqrt(QUADS[this.kind].hip));
    poseQuad(this.rig, this.kind, this.pose, this.speed, this.phase, time + this.phase * 0.1, this.sp.top, this.look); this.rig.apply(dt, this.pose === 'dead' ? 4 : 10);
    const n = w.terrain.normal(this.x, this.z, _n), g = this.rig.group; g.position.set(this.x, this.y, this.z); g.rotation.set(0, this.heading, 0);
    g.rotateX(clamp(Math.atan2(n.x * Math.sin(this.heading) + n.z * Math.cos(this.heading), n.y), -0.6, 0.6));
  }
  private scripted(dt: number, w: World) {
    const s = this.script; if (!s) { this.speed *= Math.exp(-8 * dt); if (this.face) this.heading = dampAngle(this.heading, headingTo(this.x, this.z, ...this.face), 3, dt); this.y += (w.floor(this.x, this.z, this.y, 0.8) - this.y) * (1 - Math.exp(-12 * dt)); return; }
    if (this.pose === 'lie' || this.pose === 'sit' || this.pose === 'graze') this.pose = 'stand';
    if (steer(this, w, s.x, s.z, s.speed, dt, { climb: 3, swims: true }) < 1) { this.script = null; s.done?.(); }
  }
  private think(dt: number, host: AnimalHost, p: Sense, d: number) {
    const w = host.world, sp = this.sp, awake = sp.active === 'any' || (sp.active === 'day' ? !host.night : sp.active === 'night' ? host.night || host.hour < 8 : host.hour < 9 || host.hour > 16);
    const fire = w.fireNear(this.x, this.z, 16), sensed = sp.wary * (p.crouching ? 0.5 : 1) * (0.55 + p.noise * 0.9);
    const away = (k: number) => { const h = headingTo(p.x, p.z, this.x, this.z) + this.side * 0.35; this.tx = this.x + Math.sin(h) * k; this.tz = this.z + Math.cos(h) * k; };
    const wander = (r: number) => { const a = Math.random() * TAU, k = Math.random() * r, o = this.leader ?? { x: this.home[0], z: this.home[1] }; this.tx = o.x + Math.cos(a) * k; this.tz = o.z + Math.sin(a) * k; };
    this.look = d < 45 ? clamp(((headingTo(this.x, this.z, p.x, p.z) - this.heading + Math.PI * 5) % TAU) - Math.PI, -1, 1) * (this.state === 'watch' || this.state === 'sit' as State ? 1 : 0.25) : 0;

    // React to the player.
    if (this.cool < 0 && !host.calm) switch (sp.nature) {
      case 'prey': case 'primate':
        if (d < sensed * 0.55 && this.state !== 'flee') { this.set('flee', 5 + Math.random() * 4); if (sp.voice && Math.random() < 0.4) host.voice(sp.voice, this.x, this.y + 1, this.z, 0.8); }
        else if (d < sensed && this.state !== 'flee' && this.state !== 'watch') this.set('watch', 2 + Math.random() * 3); break;
      case 'giant': if (d < sensed * 0.5 && this.state !== 'charge') { this.set('charge', 6); if (sp.voice) host.voice(sp.voice, this.x, this.y + 2, this.z, 1); } else if (d < sensed && this.state !== 'warn' && this.state !== 'charge') { this.set('warn', 4); if (sp.voice) host.voice(sp.voice, this.x, this.y + 2, this.z, 0.8); } break;
      case 'predator': if (awake && this.fear < 0.3 && d < 60 && !p.safe && p.light < 0.35 && !fire && !['stalk', 'charge', 'leave'].includes(this.state)) this.set('stalk', 24); else if (!awake && d < 9 && this.state !== 'charge') { this.set('charge', 5); } else if (!awake && d < 20 && this.state === 'rest') this.set('warn', 3); break;
      case 'scavenger': if (awake && this.fear < 0.4 && d < 45 && !['circle', 'charge', 'leave'].includes(this.state)) this.set('circle', 20 + Math.random() * 20); else if (!awake && d < 10) this.set('flee', 6); break;
    }
    const seen = Math.abs(clamp(((headingTo(p.x, p.z, this.x, this.z) - p.facing + Math.PI * 5) % TAU) - Math.PI, -3.2, 3.2)) < 0.8;
    switch (this.state) {
      case 'flee': away(30); this.pose = 'stand'; steer(this, w, this.tx, this.tz, sp.top * 0.9, dt, { turn: 6, swims: sp.swims }); if (this.clock < 0) { this.home = [this.x, this.z]; this.set('watch', 3); } return;
      case 'leave': away(30); this.pose = 'stand'; steer(this, w, this.tx, this.tz, sp.top * 0.5, dt); if (this.clock < 0) { this.cool = 25; this.set('roam', 5); } return;
      case 'watch': this.pose = 'alert'; this.slow(dt); this.heading = dampAngle(this.heading, headingTo(this.x, this.z, p.x, p.z), 1.6, dt); if (this.clock < 0) this.set('graze', 4); return;
      case 'warn': this.pose = sp.nature === 'predator' ? 'roar' : 'alert'; this.slow(dt); this.heading = dampAngle(this.heading, headingTo(this.x, this.z, p.x, p.z), 3, dt); if (this.clock < 0) { this.set('roam', 5); this.cool = 2; } return;
      case 'stalk': {
        if (p.safe || p.light > 0.5 || fire) { this.set('circle', 12); return; }
        this.pose = 'stalk'; const k = d > 16 ? sp.walk * 1.6 : sp.walk; steer(this, w, p.x, p.z, seen && p.speed < 2 && d < 22 ? sp.walk * 0.35 : k, dt);
        // A person who runs is prey. One who stands and faces it may be left alone.
        if (d < (p.speed > 3.4 ? 22 : 10) || p.weak > 0.7 && d < 14) { if (seen && p.speed < 1.8 && Math.random() < dt * 0.5) { host.voice(sp.voice ?? 'lion', this.x, this.y + 1, this.z, 1); this.fear = 1; this.set('leave', 10); } else if (!seen || p.speed > 1.8 || d < 5) { this.set('charge', 5); host.voice(sp.voice ?? 'lion', this.x, this.y + 1, this.z, 1); } }
        if (this.clock < 0) this.set('leave', 8); return;
      }
      case 'circle': {
        const bold = sp.nature === 'scavenger' && !fire && p.light < 0.3 && (p.weak > 0.45 || p.speed > 4), r = fire ? 15 : bold ? 7 : 12 + p.light * 8, a = headingTo(p.x, p.z, this.x, this.z) + this.side * 0.5; this.pose = 'stand';
        steer(this, w, p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, sp.walk * 1.4, dt); if (Math.random() < dt * 0.07) this.side *= -1; if (bold && d < 11 && Math.random() < dt * 0.3) this.set('charge', 3); if (this.clock < 0) this.set(awake && d < 50 ? 'circle' : 'roam', 12); return;
      }
      case 'charge': this.pose = d < 3.4 && sp.nature === 'predator' ? 'pounce' : 'stand'; steer(this, w, p.x, p.z, sp.top * (sp.nature === 'giant' ? 0.75 : 0.82), dt, { turn: 4 });
        if (fire && sp.nature !== 'giant') { this.set('leave', 8); this.fear = 0.8; return; }
        if (d < 1.1 + this.radius && Math.abs(p.y - this.y) < 1.6 && !p.safe) { host.bite(this, sp.damage * (0.8 + Math.random() * 0.4)); this.cool = 6; this.set(sp.nature === 'predator' && p.weak > 0.55 ? 'charge' : 'leave', 7); if (this.state === 'charge') this.clock = 2.5; }
        if (this.clock < 0 || p.safe) { this.cool = 8; this.set('leave', 7); } return;
    }
    if (this.clock < 0) {
      const r = Math.random(); this.clock = 5 + Math.random() * 11;
      if (!awake) this.state = r < 0.75 ? 'rest' : 'roam';
      else if (sp.nature === 'predator') this.state = r < 0.3 ? 'rest' : 'roam';
      else { const wt = r > 0.9 ? w.nearWater(this.x, this.z, 26) : null; this.state = wt ? 'drink' : r < 0.6 ? 'graze' : r < 0.88 ? 'roam' : 'rest'; if (wt) { this.tx = clamp(this.x, wt.x - wt.w / 2, wt.x + wt.w / 2); this.tz = clamp(this.z, wt.z - wt.d / 2, wt.z + wt.d / 2); } }
      if (this.state === 'roam') wander(this.leader ? 13 : this.range);
      if (this.leader && dist2(this.x, this.z, this.leader.x, this.leader.z) > 20) { this.state = 'roam'; wander(8); }
    }
    switch (this.state) {
      case 'roam': this.pose = 'stand'; if (steer(this, w, this.tx, this.tz, sp.walk, dt, { turn: 2, swims: sp.swims }) < 1.5) this.clock = -1; break;
      case 'drink': { const wet = w.nearWater(this.x + Math.sin(this.heading) * 1.2, this.z + Math.cos(this.heading) * 1.2, 0.6); if (wet) { this.pose = 'graze'; this.slow(dt); } else { this.pose = 'stand'; steer(this, w, this.tx, this.tz, sp.walk, dt); } break; }
      case 'rest': this.pose = this.speed < 0.2 ? (sp.nature === 'primate' ? 'sit' : 'lie') : 'stand'; this.slow(dt); break;
      default: this.pose = this.speed < 0.2 ? (sp.nature === 'predator' ? 'sit' : 'graze') : 'stand'; this.slow(dt);
    }
  }
  private slow(dt: number) { this.speed *= Math.exp(-4 * dt); advance(this, this.hostWorld!, dt); }
  hostWorld: World | null = null;
  dispose() { this.rig.dispose(); }
}
const _n = new THREE.Vector3();

/** Snakes: the mamba, the cobra, the python and the viper. They hold ground, warn, and strike if crowded. */
export class Snake {
  readonly rig: Rig; private n: number; raise = 0; wantRaise = 0; moving = 0; x = 0; y = 0; z = 0; heading = 0; target: [number, number] | null = null; speed = 1.4; gone = false; sway = 0; strike = 0;
  constructor(readonly kind: 'mamba' | 'cobra' | 'python' | 'viper') { const s = { mamba: [2.7, 0.032, '#2c2a26', '#8d887a', false], cobra: [1.9, 0.035, '#8a6a3c', '#d2b777', true], python: [5.2, 0.13, '#7c6236', '#c8b27a', false], viper: [0.95, 0.045, '#a48a5c', '#d8c79c', false] }[kind] as [number, number, string, string, boolean]; const b = buildSnake(...s); this.rig = b.rig; this.n = b.n; }
  put(x: number, y: number, z: number, heading: number, w: World) { this.x = x; this.y = y; this.z = z; this.heading = heading; w.group.add(this.rig.group); return this; }
  crawl(x: number, z: number, speed = 1.4) { this.target = [x, z]; this.speed = speed; this.wantRaise = 0; }
  update(dt: number, time: number, w: World) {
    if (this.target) { const [tx, tz] = this.target, d = dist2(this.x, this.z, tx, tz); if (d < 0.3) this.target = null; else { this.heading = dampAngle(this.heading, headingTo(this.x, this.z, tx, tz), 4, dt); this.x += Math.sin(this.heading) * this.speed * dt; this.z += Math.cos(this.heading) * this.speed * dt; this.y = w.floor(this.x, this.z, this.y, 0.4); } }
    this.raise += (this.wantRaise - this.raise) * (1 - Math.exp(-5 * dt)); this.strike = Math.max(0, this.strike - dt * 3);
    poseSnake(this.rig, this.n, time, this.target ? this.speed : 0, this.raise, this.sway); this.rig.apply(dt, 12);
    const g = this.rig.group; g.position.set(this.x + Math.sin(this.heading) * this.strike * 0.5, this.y, this.z + Math.cos(this.heading) * this.strike * 0.5); g.rotation.y = this.heading; g.visible = !this.gone;
  }
  dispose() { this.rig.dispose(); }
}

/** Birds that circle high up, or perch in trees. */
export class Bird {
  readonly rig: Rig; private a = Math.random() * TAU; private t = Math.random() * 9; private perch: [number, number, number] | null = null;
  constructor(readonly kind: 'vulture' | 'parrot' | 'weaver', public cx: number, public cz: number, public r = 40, public alt = 34) { this.rig = buildBird(kind); }
  settle(x: number, y: number, z: number) { this.perch = [x, y, z]; }
  startle() { this.perch = null; }
  update(dt: number, w: World) {
    this.t += dt; const g = this.rig.group;
    if (this.perch) { g.position.set(...this.perch); poseBird(this.rig, 'perch', this.t); g.rotation.y = this.a; this.rig.apply(dt); return; }
    const v = this.kind === 'vulture' ? 7 : 9; this.a += (v / this.r) * dt; const x = this.cx + Math.cos(this.a) * this.r, z = this.cz + Math.sin(this.a) * this.r;
    g.position.set(x, w.y(this.cx, this.cz) + this.alt + Math.sin(this.t * 0.3) * 3, z); g.rotation.y = -this.a; poseBird(this.rig, this.kind === 'vulture' && this.t % 14 > 2 ? 'soar' : 'flap', this.t); this.rig.apply(dt);
  }
  dispose() { this.rig.dispose(); }
}
