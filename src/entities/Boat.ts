import * as THREE from 'three';
import { dampAngle, headingTo } from '../core/math';
import { glow, solid } from '../gen/materials';
import type { Prop } from '../gen/props';
import type { Person } from './Person';
import type { Player } from './Player';
import type { World } from '../world/World';
import type { Path } from '../regions/shape';
import { makeSmoke } from '../world/Fire';

/** A vessel that follows a route and carries people on its deck. The player can look about freely. */
export class Boat {
  readonly mesh: THREE.Mesh; heading = 0; speed = 0;
  private path: Path = []; private i = 0; private top = 0; private done: (() => void) | null = null; private time = 0;
  private riders: { who: Player | Person; at: [number, number, number] }[] = [];
  constructor(w: World, p: Prop, private level: number, private deck: number, funnel?: [number, number, number]) {
    this.mesh = new THREE.Mesh(p.geo, solid); this.mesh.castShadow = true; if (p.glow) this.mesh.add(new THREE.Mesh(p.glow, glow));
    if (funnel) { const s = makeSmoke(); s.position.set(...funnel); s.scale.setScalar(1.7); this.mesh.add(s); w.disposers.push(() => s.geometry.dispose()); }
    w.group.add(this.mesh); w.updaters.push((dt) => this.update(dt)); w.disposers.push(() => p.geo.dispose());
  }
  put(x: number, z: number, heading: number) { this.mesh.position.set(x, this.level, z); this.heading = heading; this.speed = 0; this.path = []; this.update(0); return this; }
  board(who: Player | Person, x: number, z: number, y = this.deck) { this.riders.push({ who, at: [x, y, z] }); this.update(0); }
  unload() { this.riders.length = 0; }
  sail(path: Path, speed: number) { this.path = path; this.i = 0; this.top = speed; return new Promise<void>((r) => { this.done = r; }); }
  /** Ends the journey at once, at the last point of the route. */
  arrive() { const e = this.path[this.path.length - 1]; if (e) { this.mesh.position.set(e[0], this.level, e[1]); this.path = []; this.speed = 0; this.done?.(); this.done = null; this.update(0); } }
  private update(dt: number) {
    this.time += dt; const p = this.mesh.position;
    if (this.path.length) {
      const [tx, tz] = this.path[this.i], d = Math.hypot(tx - p.x, tz - p.z), last = this.i === this.path.length - 1; this.speed += (Math.min(this.top, last ? 0.4 + d * 0.22 : this.top) - this.speed) * Math.min(1, dt * 0.5);
      this.heading = dampAngle(this.heading, headingTo(p.x, p.z, tx, tz), 0.5, dt); const h = last && d < 14 ? headingTo(p.x, p.z, tx, tz) : this.heading; p.x += Math.sin(h) * this.speed * dt; p.z += Math.cos(h) * this.speed * dt;
      if (d < (last ? 0.8 : 11) && ++this.i >= this.path.length) { this.path = []; this.speed = 0; this.done?.(); this.done = null; }
    }
    p.y = this.level + Math.sin(this.time * 0.9) * 0.05; this.mesh.rotation.set(Math.sin(this.time * 0.7) * 0.008, this.heading, Math.sin(this.time * 0.8) * 0.014);
    const c = Math.cos(this.heading), q = Math.sin(this.heading);
    for (const { who, at } of this.riders) {
      const x = p.x + at[0] * c + at[2] * q, z = p.z - at[0] * q + at[2] * c, y = p.y + at[1];
      if ('pos' in who) { who.pos.set(x, y, z); who.rig.group.position.copy(who.pos); } else { who.x = x; who.y = y; who.z = z; who.rig.group.position.set(x, y, z); }
    }
  }
}
