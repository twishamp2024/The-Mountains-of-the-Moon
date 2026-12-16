import * as THREE from 'three';
import type { Game } from '../Game';
import type { Animal } from '../entities/Animal';
import { QUADS } from '../gen/animals';

/** The rifle: five rounds, slow, loud, and heard by everything for a long way. */
export class Weapon {
  private wait = 0; private flash = 0; readonly light = new THREE.PointLight('#ffd08a', 0, 18, 1.5);
  /** Story targets that are not animals, such as a coin on a post. */
  targets: { pos: THREE.Vector3; r: number; hit: () => void }[] = [];
  onShot: (() => void) | null = null;
  constructor(private g: Game) {}
  update(dt: number) {
    const g = this.g, p = g.player, i = g.input; this.wait -= dt; this.flash = Math.max(0, this.flash - dt * 12); this.light.intensity = this.flash * 60;
    const armed = g.bag.has('rifle') || g.bag.has('revolver'); p.hasRifle = g.bag.has('rifle');
    const busy = g.asleep || !!p.pose || p.mode === 'swim' || p.mode === 'climb';
    if (i.pressed('weapon') && armed && !busy) { p.hold = p.hold === 'rifle' || p.hold === 'aim' ? 'none' : 'rifle'; if (p.hold === 'rifle') g.torch = false; g.audio.play('click'); }
    if (busy || !armed) { if (p.hold === 'rifle' || p.hold === 'aim') p.hold = 'none'; }
    if (p.hold === 'rifle' || p.hold === 'aim') { p.hold = i.aim && !p.sprinting ? 'aim' : 'rifle'; if (i.pressed('reload')) this.reload(); if (i.fireHit && this.wait <= 0) this.fire(); }
    g.camera.wantZoom = g.glass ? 5 : p.hold === 'aim' ? 1.7 : 1;
  }
  reload() { const b = this.g.bag, n = Math.min(5 - b.loaded, b.count('cartridge')); if (n <= 0) { if (b.loaded < 5) this.g.think('No cartridges left.'); return; } b.take('cartridge', n); b.loaded += n; this.wait = 0.8 + n * 0.22; this.g.audio.play('reload'); }
  fire() {
    const g = this.g, b = g.bag, p = g.player; if (b.loaded <= 0) { g.audio.play('empty'); this.wait = 0.35; if (b.has('cartridge')) this.reload(); return; }
    b.loaded--; this.wait = 1.15; this.flash = 1; g.audio.play('shot'); g.camera.kick(); g.hud.hurt(0); p.pitch += 0.02; this.onShot?.();
    const o = p.hold === 'aim' ? g.camera.cam.position.clone() : new THREE.Vector3(p.pos.x, p.pos.y + 1.45, p.pos.z), d = new THREE.Vector3(0, 0, -1).applyQuaternion(g.camera.cam.quaternion); this.light.position.set(p.pos.x + d.x, p.pos.y + 1.5, p.pos.z + d.z);
    if (p.hold !== 'aim') { d.x += (Math.random() - 0.5) * 0.07; d.y += (Math.random() - 0.5) * 0.05; d.z += (Math.random() - 0.5) * 0.07; d.normalize(); }
    let wall = 240; for (let t = 1.5; t < 240; t += 0.8) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < g.world!.y(x, z) || (t > 3 && g.world!.colliders.hits(x, y, z, 0))) { wall = t; break; } }
    let best: Animal | null = null, bt = wall; const c = new THREE.Vector3();
    for (const a of g.wild!.animals) { if (a.state === 'dead') continue; const q = QUADS[a.kind]; for (const k of [-0.35, 0, 0.35, 0.62]) { c.set(a.x + Math.sin(a.heading) * q.len * k, a.y + q.hip * (k > 0.5 ? 1.15 : 0.85), a.z + Math.cos(a.heading) * q.len * k); const t = c.clone().sub(o).dot(d); if (t > 0 && t < bt && c.distanceTo(o.clone().addScaledVector(d, t)) < Math.max(q.chest[1], 0.16) * 1.15) { bt = t; best = a; } } }
    for (const t of this.targets.slice()) { const k = t.pos.clone().sub(o).dot(d); if (k > 0 && k < wall + 1 && t.pos.distanceTo(o.clone().addScaledVector(d, k)) < t.r) { t.hit(); return; } }
    if (best) best.hurt(p.hold === 'aim' ? 2 : 1); g.wild!.scare(p.pos.x, p.pos.z, 130);
  }
}
