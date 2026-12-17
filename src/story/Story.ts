import * as THREE from 'three';
import { dist2, headingTo } from '../core/math';
import type { Game } from '../Game';
import type { ItemId } from '../systems/items';
import { Person } from '../entities/Person';
import { Animal, Snake } from '../entities/Animal';
import type { QuadKind } from '../gen/animals';
import type { Interactable } from '../world/World';
import { CAST, type CastId } from './cast';
import type { PaperId } from './papers';

export interface Beat {
  id: string;
  /** Shown in the save list. */
  title: string;
  run: (s: Story) => Promise<void>;
}
export class Aborted extends Error {}
interface Wait { test: (dt: number) => boolean; ok: () => void; no: (e: Error) => void }

/**
 * The tools a story beat can use. Beats are plain async functions, so they read in the order they happen.
 * Every wait ends at once if the player loads another save, so no old scene can leak into a new one.
 */
export class Story {
  private waits: Wait[] = []; private dead = false;
  readonly people = new Map<string, Person>(); readonly snakes: Snake[] = [];
  /** Automatic play, used by tests to prove that every beat can be finished. */
  auto = false;
  /** Where the player should be going, for the journal and tests. Never drawn as a marker in the world. */
  goal: { x: number; z: number; r: number } | null = null;
  scene = false;
  /** True while the interact key is used for something else. */
  hands = false;
  constructor(readonly g: Game) {}
  get w() { return this.g.world!; } get p() { return this.g.player; } get v() { return this.g.vitals; } get bag() { return this.g.bag; } get clock() { return this.g.clock; } get flags() { return this.g.flags; }
  get sfx() { return this.g.audio; }

  update(dt: number) { for (const w of this.waits.slice()) if (w.test(dt)) { this.waits.splice(this.waits.indexOf(w), 1); w.ok(); } }
  abort() { this.dead = true; const e = new Aborted(); this.waits.splice(0).forEach((w) => w.no(e)); }
  until(test: (dt: number) => boolean): Promise<void> { if (this.dead) return Promise.reject(new Aborted()); return new Promise((ok, no) => this.waits.push({ test, ok, no })); }
  wait(sec: number) { let t = this.auto ? Math.min(sec, 0.05) : sec; return this.until((dt) => (t -= dt) <= 0); }
  /** Waits for something that is not driven by the story, and stays abortable. */
  async both<T>(p: Promise<T>): Promise<T> { let done = false, v: T | undefined; p.then((r) => { v = r; done = true; }, () => { done = true; }); await this.until(() => done); return v as T; }

  // ---- words
  objective(text: string, hint = '') { this.g.setObjective(text, hint); }
  journal(text: string) { this.g.write(text); }
  /** A spoken line. The speaker turns and gestures. `who` of '' is narration. */
  async say(who: CastId | 'shankar' | 'think' | '', text: string) {
    const c = who && who !== 'shankar' && who !== 'think' ? CAST[who] : null, pr = who ? this.people.get(who) : undefined, time = 1.3 + text.length * 0.052;
    if (pr) pr.talking = time; if (this.auto) { await this.wait(0.01); return; }
    this.g.hud.say(c ? c.name : who === 'shankar' ? 'Shankar' : '', text, who === 'think' ? 'think' : who === '' ? 'narrate' : 'speech');
    let t = time / this.g.settings.textSpeed, early = 0.25; this.g.skip = false;
    await this.until((dt) => { t -= dt; early -= dt; if (this.g.skip) { this.g.skip = false; if (early < 0) return true; } return t <= 0; });
    this.g.hud.say('', '', 'speech'); if (pr) pr.talking = 0;
  }
  async choose(prompt: string, options: string[]): Promise<number> { if (this.auto) return 0; return this.both(this.g.hud.choose(prompt, options)); }
  /** Opens a document and waits until it is put away. */
  async read(id: PaperId) { if (this.auto) return; this.sfx.play('page'); this.g.openMenu(() => this.g.menus.paper(id, () => this.g.resume())); await this.until(() => this.g.state === 'play'); }
  /** Full-screen words on black: chapter names and passages of time. */
  async card(title: string, lines: string[] = [], hold = 3.2) { if (this.auto) return; await this.fade(1, 0.8); this.g.hud.card(title, lines); let t = hold + lines.join('').length * 0.045, early = 0.6; this.g.skip = false; await this.until((dt) => { t -= dt; early -= dt; if (this.g.skip && early < 0) { this.g.skip = false; return true; } return t <= 0; }); this.g.hud.card('', []); }
  async fade(to: number, sec = 1) { this.g.hud.fade(to, this.auto ? 0 : sec); await this.wait(sec); }

  // ---- things to do
  near(x: number, z: number, r: number) { return dist2(this.p.pos.x, this.p.pos.z, x, z) < r; }
  async reach(x: number, z: number, r = 6) { this.goal = { x, z, r }; if (this.auto) { await this.wait(0.02); this.p.teleport(x, z + Math.min(r * 0.5, 2), Math.PI, this.w); } await this.until(() => this.near(x, z, r)); this.goal = null; }
  /** Adds something to use and waits until it is used. */
  async use(o: { id: string; x: number; z: number; y?: number; label: string; hold?: number; radius?: number; object?: THREE.Object3D; keep?: boolean; enabled?: () => boolean }) {
    let done = false; const w = this.w, i = this.spot(o, () => { done = true; }); this.goal = { x: o.x, z: o.z, r: 3 };
    if (this.auto) { await this.wait(0.02); if (!o.enabled || o.enabled()) done = true; }
    try { await this.until(() => done); } finally { this.goal = null; if (o.keep) w.items.delete(i.id); else w.removeItem(i.id); }
  }
  spot(o: { id: string; x: number; z: number; y?: number; label: string; hold?: number; radius?: number; object?: THREE.Object3D; enabled?: () => boolean }, act: () => void): Interactable {
    const wet = this.w.water(o.x, o.z), y = o.y ?? (wet ? this.w.floor(o.x, o.z, wet.body.level + 1.2) : this.w.y(o.x, o.z)) + 0.6; // over water, people stand on the jetty
    if (o.object && !o.object.parent) { o.object.position.set(o.x, o.object.position.y || (o.y ?? this.w.y(o.x, o.z)), o.z); }
    return this.w.addItem({ id: o.id, pos: new THREE.Vector3(o.x, y, o.z), radius: o.radius ?? 2.3, label: o.label, hold: o.hold, act, enabled: o.enabled, object: o.object });
  }
  /** Talk to someone by walking up and pressing the interact key. */
  async talk(id: CastId, label = `Talk to ${CAST[id].name}`) { const n = this.people.get(id)!; let done = false; const i = this.spot({ id: 'talk-' + id, x: n.x, z: n.z, label, radius: 2.6 }, () => { done = true; }); this.goal = { x: n.x, z: n.z, r: 2.5 }; if (this.auto) { await this.wait(0.02); done = true; } await this.until(() => { i.pos.set(n.x, n.y + 1.2, n.z); if (this.goal) { this.goal.x = n.x; this.goal.z = n.z; } return done; }); this.w.items.delete(i.id); this.goal = null; if (dist2(n.x, n.z, this.p.pos.x, this.p.pos.z) < 6 && n.pose === 'stand') n.face(this.p.pos.x, this.p.pos.z); }

  // ---- time and place
  /** Let the clock run to an hour. In company there is a pot on the fire and water in the can: hours the player cannot act in do not starve them. */
  async timelapse(hour: number, sec = 5) { const c = this.clock, v = this.v, kept = this.people.has('alvarez') ? [Math.min(v.water, 45), Math.min(v.food, 40)] : null, need = (hour - c.hour + 24) % 24; if (need < 0.02) return; if (this.auto) { c.advance(need); return; } const end = c.t + need; c.rate = (need * 60) / sec; this.g.hud.timeFlies(true); try { await this.until(() => { if (kept) { v.water = Math.max(v.water, kept[0]); v.food = Math.max(v.food, kept[1]); } return c.t >= end; }); } finally { c.rate = 1; this.g.hud.timeFlies(false); } }
  jump(hour: number) { if (Math.abs(((hour - this.clock.hour + 36) % 24) - 12) > 0.05) this.clock.skipTo(hour); this.g.weather.snap(this.clock); }
  /** True between two hours, across midnight if needed. */
  between(a: number, b: number) { const h = this.clock.hour; return a < b ? h >= a && h < b : h >= a || h < b; }
  /** Puts the player near a place if they are nowhere close, as when a chapter is started in the middle. */
  ensure(x: number, z: number, r: number, lookX = x, lookZ = z + 10) { if (!this.near(x, z, r)) this.place(x, z, lookX, lookZ); }
  place(x: number, z: number, lookX?: number, lookZ?: number, y?: number) { this.p.teleport(x, z, lookX === undefined ? this.p.facing : headingTo(x, z, lookX, lookZ!), this.w, y); this.g.camera.snap(); }
  /** Holds the player still for a scene, with an optional fixed camera. */
  stage(from?: [number, number, number], to?: [number, number, number], ease = 2) { this.scene = true; this.p.locked = true; this.g.hud.bars(true); this.g.camera.shot = from && to ? { from: new THREE.Vector3(...from), to: new THREE.Vector3(...to), ease } : null; }
  unstage() { this.scene = false; this.p.locked = this.p.carried = false; this.p.pose = null; this.g.camera.shot = null; this.g.hud.bars(false); }
  shake(k: number) { this.g.camera.shake = Math.max(this.g.camera.shake, k); }

  // ---- characters and animals
  npc(id: CastId, x?: number, z?: number, heading = 0, y?: number): Person { let n = this.people.get(id); if (!n) { n = new Person(id, CAST[id].name, CAST[id].look); this.people.set(id, n); if (x === undefined) { x = this.p.pos.x + 2; z = this.p.pos.z + 2; } } if (x !== undefined) n.put(x, z!, heading, this.w, y); return n; }
  dismiss(id: CastId) { const n = this.people.get(id); if (n) { n.dispose(); this.people.delete(id); } }
  animal(kind: QuadKind, x: number, z: number, heading = 0): Animal { const a = new Animal(kind, 3).put(x, z, this.w, heading); this.g.wild!.add(a); return a; }
  unanimal(a: Animal) { this.g.wild!.remove(a); }
  snake(kind: Snake['kind'], x: number, y: number, z: number, heading = 0) { const n = new Snake(kind).put(x, y, z, heading, this.w); this.snakes.push(n); return n; }
  give(id: ItemId, n = 1) { return this.bag.add(id, n); }
  flag(k: string, v: number | string | boolean = true) { this.flags[k] = v; }
  dispose() { this.abort(); this.people.forEach((n) => n.dispose()); this.people.clear(); this.snakes.forEach((n) => n.dispose()); this.snakes.length = 0; }
}
