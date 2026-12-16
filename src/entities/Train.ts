import * as THREE from 'three';
import { carriage, locomotive, track } from '../gen/props';
import { glow, solid } from '../gen/materials';
import { makeSmoke } from '../world/Fire';
import type { World } from '../world/World';
import type { AudioEngine } from '../audio/Audio';
import type { Path } from '../regions/shape';

/** Lays rails along a path and runs a steam train on them. */
export class Train {
  readonly group = new THREE.Group(); private cars: THREE.Object3D[] = []; private cum: number[] = [0]; readonly length: number;
  /** Distance of the engine along the line, speed, and where to stop. */
  at = 0; speed = 0; target: number | null = null; dir = 1; private chuff = 0; private smoke = makeSmoke(); private done: (() => void) | null = null;
  constructor(private w: World, private path: Path, private y: number, private audio: AudioEngine, kinds: ('coach' | 'wagon' | 'tank')[] = ['tank', 'wagon', 'coach']) {
    for (let i = 1; i < path.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])); this.length = this.cum[this.cum.length - 1];
    const n = Math.floor(this.length / 6), rails = new THREE.InstancedMesh(track().geo, solid, n), o = new THREE.Object3D(); rails.receiveShadow = true; rails.frustumCulled = false;
    for (let i = 0; i < n; i++) { const [x, z, h] = this.point(i * 6 + 3); o.position.set(x, w.y(x, z) + 0.02, z); o.rotation.y = h; o.updateMatrix(); rails.setMatrixAt(i, o.matrix); } w.group.add(rails); w.disposers.push(() => { rails.geometry.dispose(); rails.dispose(); });
    const add = (p: ReturnType<typeof locomotive>) => { const m = new THREE.Mesh(p.geo, solid); m.castShadow = m.receiveShadow = true; if (p.glow) m.add(new THREE.Mesh(p.glow, glow)); this.group.add(m); this.cars.push(m); }; add(locomotive()); kinds.forEach((k) => add(carriage(k))); this.smoke.position.set(0, 3.1, 3); this.cars[0].add(this.smoke); this.group.visible = false; w.group.add(this.group);
    w.updaters.push((dt) => this.update(dt)); w.disposers.push(() => this.cars.forEach((c) => (c as THREE.Mesh).geometry.dispose()));
  }
  point(s: number): [number, number, number] { let i = 1; while (i < this.cum.length - 1 && this.cum[i] < s) i++; const a = this.path[i - 1], b = this.path[i], k = (s - this.cum[i - 1]) / (this.cum[i] - this.cum[i - 1]); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[0] - a[0], b[1] - a[1])]; }
  get engine() { return this.cars[0].position; }
  place(s: number, dir = 1) { this.at = s; this.dir = dir; this.speed = 0; this.target = null; this.group.visible = true; this.pose(); }
  run(to: number) { this.target = to; this.dir = to > this.at ? 1 : -1; this.group.visible = true; return new Promise<void>((r) => { this.done = r; }); }
  hide() { this.group.visible = false; this.target = null; this.speed = 0; }
  private pose() { this.cars.forEach((c, i) => { const [x, z, h] = this.point(Math.max(0, Math.min(this.length, this.at - this.dir * i * 8.1))); c.position.set(x, this.w.y(x, z) + 0.3, z); c.rotation.y = h + (this.dir < 0 ? Math.PI : 0); }); void this.y; }
  private update(dt: number) {
    if (!this.group.visible) return; const left = this.target === null ? 0 : Math.abs(this.target - this.at), want = this.target === null ? 0 : Math.min(11, 0.5 + Math.sqrt(left * 1.5)); this.speed += Math.max(-2.2 * dt, Math.min(1.5 * dt, want - this.speed)); if (this.target !== null) this.speed = Math.min(this.speed, want);
    if (this.speed > 0.02) { this.at += this.dir * this.speed * dt; this.pose(); this.chuff += this.speed * dt; if (this.chuff > 2.1) { this.chuff = 0; const p = this.engine; this.audio.play('chuff', { at: [p.x, p.y + 3, p.z] }); } }
    if (this.target !== null && left < 0.25) { this.at = this.target; this.target = null; this.speed = 0; this.pose(); this.done?.(); this.done = null; }
  }
  whistle() { const p = this.engine; this.audio.play('whistle', { at: [p.x, p.y + 3, p.z] }); }
}
