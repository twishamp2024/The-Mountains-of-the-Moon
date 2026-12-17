import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import { fbm, Rng } from '../core/rng';
import { C, MeshBuilder, mix } from '../gen/MeshBuilder';
import { air, distant, glow, shared } from '../gen/materials';
import type { Kit } from '../regions/types';

/**
 * A far peak with a bite out of its top. Quiet, it is a landmark with a little cloud on it.
 * `fury` from 0 to 1 opens it: lava on the slopes, a burning column, and stones falling around the player.
 */
export class Volcano {
  fury = 0;
  private now = 0; private stones: { m: THREE.Mesh; v: THREE.Vector3; y: number }[] = []; private next = 0;
  constructor(private k: Kit, readonly x: number, readonly z: number, height = 330, radius = 380, level = 60) {
    const n = 34, rows = 9, pos: number[] = [], col: number[] = [], hot: number[] = [], hc: number[] = [], sun = new THREE.Vector3(0.6, 0.6, -0.5).normalize(), u = new THREE.Vector3(), v = new THREE.Vector3();
    const at = (i: number, j: number): [number, number, number] => { const a = (i / n) * Math.PI * 2, t = j / rows, bite = clamp(1 - Math.abs(((a - 4.4 + 9.42) % 6.283) - 3.1415) / 0.9), rib = fbm(Math.cos(a) * 3, Math.sin(a) * 3 + t * 1.5, 3, 7), r = radius * (1 - t) ** 1.35 + 62 + rib * 46 * (1 - t), h = height * t * (1 - bite * 0.24 * t * t) + rib * 26 * t; return [Math.cos(a) * r, h, Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) for (const tri of [[[i, j], [i + 1, j], [i, j + 1]], [[i + 1, j], [i + 1, j + 1], [i, j + 1]]]) {
      const p = tri.map(([a, b]) => at(a, b)); u.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]); v.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]); u.cross(v).normalize(); if (u.y < 0) u.negate(); const s = 0.82 + u.dot(sun) * 0.3, c = mix(C('#7f98a0'), C('#6b6a78'), j / rows);
      for (const q of p) { pos.push(...q); col.push(c[0] * s, c[1] * s, c[2] * s); }
    }
    // Rivers of lava follow the ribs down the side that faces the plateau.
    const r = new Rng(5); for (let s = 0; s < 7; s++) { let a = (4.05 + s * 0.22 + r.sym(0.05)) / 6.283 * n; for (let j = rows; j > 1 + r.next() * 4; j--) { const w = 0.16 + r.next() * 0.22, b = a + r.sym(0.5), q = (i: number, jj: number) => { const i0 = Math.floor(i), f = i - i0, A = at(i0, jj), B = at(i0 + 1, jj); return A.map((e, d) => (e + (B[d] - e) * f) * (d === 1 ? 1 : 1.012) + (d === 1 ? 2 : 0)); }; const A = q(a - w, j), B = q(a + w, j), D = q(b - w, j - 1), E = q(b + w, j - 1); hot.push(...A, ...D, ...B, ...B, ...D, ...E); const c0 = mix(C('#e01c04'), C('#ff8a26'), j / rows), c1 = mix(C('#e01c04'), C('#ff8a26'), (j - 1) / rows); hc.push(...c0, ...c1, ...c0, ...c0, ...c1, ...c1); a = b; } }
    const geo = (p: number[], c: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
    const rock = distant(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }), level + height * 0.04, level + height * 0.5), lava = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, transparent: true }), G = new THREE.Group(), cone = new THREE.Mesh(geo(pos, col), rock), flow = new THREE.Mesh(geo(hot, hc), lava);
    const count = 150, plume = new THREE.BufferGeometry(); plume.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3)); plume.setAttribute('s', new THREE.Float32BufferAttribute(Array.from({ length: count }, (_, i) => (i * 0.618) % 1), 1));
    const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: shared.time, f: { value: 0 }, day: { value: 1 }, thick: air.thick },
      vertexShader: `attribute float s; uniform float t,f; varying float k; varying float e; void main(){ e = step(.45,fract(s*17.)); k = fract(t*mix(.03,.11+e*.12,f)+s*9.); float h = mix(60.,mix(520.,330.,e),f); vec3 p = vec3(sin(s*43.)*(18.+k*mix(40.,190.,f))+k*k*70., ${height.toFixed(1)}*.86+k*h-e*k*k*210.*f, cos(s*37.)*(18.+k*mix(40.,190.,f)));
        vec4 m = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*m; gl_PointSize = mix(60.+k*160., 14., e*f)*900./max(-m.z,1.); }`,
      fragmentShader: `uniform float f,day,thick; varying float k; varying float e; void main(){ vec2 p=gl_PointCoord-.5; if(abs(p.x)+abs(p.y)>.5) discard; vec3 ash = mix(vec3(.06,.05,.06),vec3(.5,.47,.47),day); vec3 c = mix(ash, vec3(1.,.34,.08), f*(1.-smoothstep(.0,.42,k))); if(e*f>.5) gl_FragColor = vec4(1.,.62-.4*k,.15,1.-k); else gl_FragColor = vec4(c, mix(exp(-max(0.,thick-1.15)*.75),1.,f)*(1.-k)*mix(.12,.5,f)*step(e*(1.-f),.5)); }` });
    const gm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { f: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform float f; void main(){ float d=1.-clamp(length(u*vec2(1.,1.25))*2.,0.,1.); gl_FragColor=vec4(vec3(1.,.24,.06)*f*d*d*.8,1.); }' }), halo = new THREE.Mesh(new THREE.PlaneGeometry(2300, 1500), gm); halo.position.set(0, height * 0.95, 90); halo.frustumCulled = false; G.add(halo);
    const smoke = new THREE.Points(plume, pm); for (const m of [cone, flow, smoke]) { m.frustumCulled = false; G.add(m); } G.position.set(x, level, z); k.w.group.add(G);
    const b = new MeshBuilder(8); b.vary = 0.2; b.blob([0, 0, 0], 0.5, C('#ffb347'), { detail: 0, jitter: 0.3 }); const sg = b.build(); for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(sg, glow); m.visible = false; k.w.group.add(m); this.stones.push({ m, v: new THREE.Vector3(), y: 0 }); }
    const light = k.w.light([x, 0, z], '#ff5a22', 0, 130, 1);
    k.w.updaters.push((dt, time) => {
      this.now += (this.fury - this.now) * (1 - Math.exp(-dt * 1.4)); const f = this.now, d = k.g.clock.daylight, pulse = 0.75 + Math.sin(time * 3.1) * 0.13 + Math.sin(time * 7.7) * 0.1, p = k.g.player.pos;
      rock.color.setRGB(lerp(0.045, 1, d) + f * 0.2 * pulse, lerp(0.06, 1, d) + f * 0.05, lerp(0.11, 1, d)); flow.visible = f > 0.02; lava.opacity = f * pulse; pm.uniforms.f.value = f; pm.uniforms.day.value = d;
      gm.uniforms.f.value = f * pulse * lerp(1, 0.25, d); halo.visible = f > 0.02; light.power = f * 520 * pulse; const l = Math.hypot(x - p.x, z - p.z) || 1; light.pos.set(p.x + ((x - p.x) / l) * 22, p.y + 17, p.z + ((z - p.z) / l) * 22);
      for (const s of this.stones) if (s.m.visible) { s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += dt * 5; if (s.m.position.y < s.y) this.land(s.m); }
      if (f > 0.6 && (this.next -= dt) < 0) { this.next = 0.5 + Math.random() * 1.1; const s = this.stones.find((q) => !q.m.visible); if (s) this.hurl(s); }
    });
    k.w.disposers.push(() => { cone.geometry.dispose(); flow.geometry.dispose(); plume.dispose(); sg.dispose(); rock.dispose(); lava.dispose(); pm.dispose(); halo.geometry.dispose(); gm.dispose(); });
  }
  /** A burning stone, aimed to land somewhere around the player but never on top of them. */
  private hurl(s: { m: THREE.Mesh; v: THREE.Vector3; y: number }) {
    const p = this.k.g.player, a = Math.random() * 6.283, r = 5 + Math.random() * 34, tx = p.pos.x + p.vel.x * 2 + Math.cos(a) * r, tz = p.pos.z + p.vel.z * 2 + Math.sin(a) * r, l = Math.hypot(this.x - tx, this.z - tz) || 1, fall = 2.6, dx = (this.x - tx) / l, dz = (this.z - tz) / l;
    s.y = this.k.w.y(tx, tz); s.m.scale.setScalar(0.5 + Math.random() * 1.1); s.m.position.set(tx + dx * 60, s.y + 75, tz + dz * 60); s.v.set((-dx * 60) / fall, (-75 + 4.9 * fall * fall) / fall, (-dz * 60) / fall); s.m.visible = true;
  }
  private land(m: THREE.Mesh) {
    const g = this.k.g, p = m.position, d = Math.hypot(p.x - g.player.pos.x, p.z - g.player.pos.z); m.visible = false; g.audio.play('stone', { at: [p.x, p.y, p.z] }); g.camera.shake = Math.max(g.camera.shake, clamp(0.7 - d / 40));
    if (d < 2.6) { g.vitals.damage(9, 'Burning stones'); g.hud.hurt(0.6); } if (this.k.w.fires.length < 12) { const f = this.k.w.addFire(p.x, p.z, 0.12, 0.8); f.group.position.y = this.k.w.y(p.x, p.z) - 0.05; }
  }
}
