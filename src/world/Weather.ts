import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { hash } from '../core/rng';
import { shared } from '../gen/materials';
import type { WeatherKind } from './types';
import type { WorldClock } from './WorldClock';

interface Look { cloud: number; gloom: number; fog: number; rain: number; wind: number; dust: number; ash: number; tint?: string; tintK: number }
const LOOK: Record<WeatherKind, Look> = {
  clear: { cloud: 0.05, gloom: 0, fog: 1, rain: 0, wind: 0.35, dust: 0, ash: 0, tintK: 0 },
  cloudy: { cloud: 0.55, gloom: 0.15, fog: 1.2, rain: 0, wind: 0.6, dust: 0, ash: 0, tintK: 0 },
  haze: { cloud: 0.05, gloom: 0, fog: 1.7, rain: 0, wind: 0.2, dust: 0.1, ash: 0, tint: '#f2dcae', tintK: 0.25 },
  rain: { cloud: 0.9, gloom: 0.6, fog: 2.4, rain: 0.7, wind: 0.8, dust: 0, ash: 0, tintK: 0 },
  storm: { cloud: 1, gloom: 1, fog: 3.2, rain: 1, wind: 1.7, dust: 0, ash: 0, tintK: 0 },
  mist: { cloud: 0.6, gloom: 0.1, fog: 6, rain: 0, wind: 0.15, dust: 0, ash: 0, tintK: 0 },
  dust: { cloud: 0.2, gloom: 0.1, fog: 9, rain: 0, wind: 2, dust: 1, ash: 0, tint: '#c98d52', tintK: 0.8 },
  ash: { cloud: 0.8, gloom: 0.7, fog: 3, rain: 0, wind: 0.4, dust: 0, ash: 1, tint: '#6b4a42', tintK: 0.45 },
};

/** Weather state, blended over time, with falling rain, dust and ash around the camera. */
export class Weather {
  kind: WeatherKind = 'clear';
  /** Story weather overrides the region's own. */
  forced: WeatherKind | null = null;
  table: [WeatherKind, number][] = [['clear', 1]];
  cloud = 0; gloom = 0; fog = 1; rain = 0; wind = 0.35; dust = 0; ash = 0; tintK = 0;
  readonly tint = new THREE.Color('#f2dcae');
  readonly group = new THREE.Group();
  /** Set when lightning strikes, for sound and light. */
  onLightning: ((distance: number) => void) | null = null;
  /** 0..1: how far a closed canopy overhead shuts out the light. Set by the region. */
  canopy = 0;
  /** Covered places such as tents keep the rain out. */
  sheltered = false;
  private drops: THREE.LineSegments; private motes: THREE.Points;
  private dm: THREE.ShaderMaterial; private mm: THREE.ShaderMaterial;
  private bolt = 8;

  constructor() {
    const n = 2200, p: number[] = [], e: number[] = [];
    for (let i = 0; i < n; i++) { const a = [hash(i, 1), hash(i, 2), hash(i, 3)]; p.push(...a, ...a); e.push(0, 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('end', new THREE.Float32BufferAttribute(e, 1));
    const wrap = `vec3 box = vec3(34.,22.,34.); vec3 q = position*box; q += vec3(wind*t*.6, -t*spd, wind*t*.25);
      vec3 c = cameraPosition; vec3 w = mod(q - c + box*.5, box) - box*.5 + c;`;
    this.dm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: shared.time, a: { value: 0 }, wind: { value: 0 }, spd: { value: 17 }, col: { value: new THREE.Color('#c9d6e4') } },
      vertexShader: `attribute float end; uniform float t,wind,spd,a; varying float v; void main(){ ${wrap} w += vec3(wind*.04,-.55,wind*.02)*-end; v = (1.-end*.7)*step(position.x*.999, a); gl_Position = projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: 'varying float v; uniform vec3 col; uniform float a; void main(){ if(v<.01) discard; gl_FragColor = vec4(col, v*.34); }',
    });
    this.drops = new THREE.LineSegments(g, this.dm); this.drops.frustumCulled = false;
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(p.filter((_, i) => i % 6 < 3).slice(0, 2700), 3));
    this.mm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: shared.time, a: { value: 0 }, wind: { value: 0 }, spd: { value: 0.8 }, col: { value: new THREE.Color() }, sz: { value: 30 } },
      vertexShader: `uniform float t,wind,spd,a,sz; varying float v; void main(){ ${wrap} w.x += sin(t+position.z*40.)*.5; v = step(position.y, a); vec4 m = viewMatrix*vec4(w,1.); gl_Position = projectionMatrix*m; gl_PointSize = sz*(.4+position.x)/max(-m.z,1.); }`,
      fragmentShader: 'varying float v; uniform vec3 col; void main(){ vec2 p=gl_PointCoord-.5; if(v<.5||abs(p.x)+abs(p.y)>.5) discard; gl_FragColor = vec4(col,.6); }',
    });
    this.motes = new THREE.Points(mg, this.mm); this.motes.frustumCulled = false;
    this.group.add(this.drops, this.motes);
  }
  /** Picks the weather for each three-hour block. The same day always has the same weather. */
  scheduled(clock: WorldClock): WeatherKind {
    let r = hash(Math.floor(clock.t / 3), 77) * this.table.reduce((s, [, w]) => s + w, 0);
    for (const [k, w] of this.table) if ((r -= w) <= 0) return k;
    return this.table[0][0];
  }
  snap(clock: WorldClock) { this.kind = this.forced ?? this.scheduled(clock); Object.assign(this, { ...LOOK[this.kind], tint: this.tint }); if (LOOK[this.kind].tint) this.tint.set(LOOK[this.kind].tint!); }

  update(dt: number, clock: WorldClock) {
    this.kind = this.forced ?? this.scheduled(clock);
    const l = LOOK[this.kind], k = this.forced ? 0.5 : 0.16;
    for (const f of ['cloud', 'gloom', 'fog', 'rain', 'wind', 'dust', 'ash', 'tintK'] as const) this[f] = damp(this[f], l[f], k, dt);
    if (l.tint) this.tint.lerp(_c.set(l.tint), 1 - Math.exp(-k * dt));
    shared.wind.value = this.wind;
    this.drops.visible = this.rain > 0.03 && !this.sheltered;
    this.dm.uniforms.a.value = this.rain; this.dm.uniforms.wind.value = this.wind * 3;
    const mote = Math.max(this.dust, this.ash); this.motes.visible = mote > 0.03 && !this.sheltered;
    this.mm.uniforms.a.value = clamp(mote); this.mm.uniforms.wind.value = this.dust > this.ash ? this.wind * 9 : 0.5; this.mm.uniforms.spd.value = this.ash > this.dust ? 1.2 : 0.3;
    this.mm.uniforms.col.value.set(this.ash > this.dust ? '#9a928e' : '#d9a868');
    if (this.rain > 0.85 && (this.bolt -= dt) < 0) { this.bolt = 5 + Math.random() * 12; this.onLightning?.(300 + Math.random() * 2200); }
  }
}
const _c = new THREE.Color();
