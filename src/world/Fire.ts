import * as THREE from 'three';
import { clamp } from '../core/math';
import { C, MeshBuilder } from '../gen/MeshBuilder';
import { ash, fireRing } from '../gen/props';
import { glow, shared, solid } from '../gen/materials';

/** A place that gives off light. The nearest few get a real light each frame. */
export interface Emitter { pos: THREE.Vector3; color: string; power: number; range: number; flicker: number }

let flameGeo: THREE.BufferGeometry | null = null;
const flame = () => {
  if (flameGeo) return flameGeo;
  const b = new MeshBuilder(3); b.vary = 0.1;
  for (const [x, z, r, h, c] of [[0, 0, 0.2, 0.85, '#ff8a24'], [0.12, 0.08, 0.12, 0.55, '#ff6a1c'], [-0.12, 0.04, 0.12, 0.6, '#ff7a1f'], [0, 0.03, 0.11, 0.5, '#ffd866']] as const)
    b.loft([{ p: [x, 0.03, z], rx: r * 0.7 }, { p: [x, h * 0.3, z], rx: r }, { p: [x * 0.6, h * 0.65, z * 0.6], rx: r * 0.55 }, { p: [x * 0.3, h, z * 0.3], rx: 0.01 }], { segs: 5, color: C(c), capA: false });
  return (flameGeo = b.build());
};
const smokeMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { t: shared.time, w: shared.wind, big: { value: 1 } },
  vertexShader: `uniform float t,w; attribute float s; varying float a; varying float e; void main(){ float k = fract(t*(.16+s*.07)+s*7.); e = step(.72,fract(s*13.)); vec3 p = vec3(sin(s*40.+k*3.)*(.1+k*.5)+k*k*w*2.6, .3+k*mix(5.5,2.6,e), cos(s*31.+k*2.)*(.1+k*.4));
    a = (1.-k)*smoothstep(0.,.12,k); vec4 m = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*m; gl_PointSize = mix(620.*(.16+k*.75), 34., e)/max(-m.z,1.)*length(modelMatrix[0].xyz); }`,
  fragmentShader: 'varying float a; varying float e; void main(){ vec2 p=gl_PointCoord-.5; if(abs(p.x)+abs(p.y)>.5) discard; gl_FragColor = mix(vec4(.42,.4,.38,a*.16), vec4(1.,.55,.15,a), e); }',
});

export function makeSmoke(n = 26): THREE.Points {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => (i * 0.618) % 1), 1));
  const p = new THREE.Points(g, smokeMat); p.frustumCulled = false; return p;
}
/** A camp fire with fuel. Burning fires warm the player and keep animals back. */
export class Fire {
  readonly group = new THREE.Group();
  readonly emitter: Emitter;
  lit = false;
  private flames: THREE.Mesh; private smoke: THREE.Points; private base: THREE.Mesh; private ashMesh: THREE.Mesh;
  /** `fuel` is in game hours. */
  constructor(readonly x: number, readonly y: number, readonly z: number, public fuel = 0, readonly size = 1, readonly endless = false) {
    this.group.position.set(x, y, z); this.group.scale.setScalar(size);
    this.base = new THREE.Mesh(fireRing().geo, solid); this.ashMesh = new THREE.Mesh(ash().geo, solid);
    this.flames = new THREE.Mesh(flame(), glow);
    this.smoke = makeSmoke();
    this.group.add(this.base, this.ashMesh, this.flames, this.smoke);
    this.emitter = { pos: new THREE.Vector3(x, y + 0.9 * size, z), color: '#ff9a4a', power: 0, range: 24 * size, flicker: 1 };
    this.lit = fuel > 0 || endless;
    this.update(0, 0);
  }
  /** 0 dead, 1 blazing. */
  get strength() { return !this.lit ? 0 : this.endless ? 1 : clamp(0.35 + this.fuel * 0.4); }
  add(hours: number) { this.fuel = Math.min(9, this.fuel + hours); if (hours > 0) this.lit = true; }
  update(hours: number, time: number) {
    if (this.lit && !this.endless) { this.fuel -= hours; if (this.fuel <= 0) { this.fuel = 0; this.lit = false; } }
    const s = this.strength, f = 1 + Math.sin(time * 11 + this.x) * 0.1 + Math.sin(time * 17.3) * 0.08;
    this.flames.visible = this.smoke.visible = s > 0; this.base.visible = this.lit || this.fuel > 0; this.ashMesh.visible = !this.base.visible;
    this.flames.scale.set(0.6 + s * 0.6, (0.5 + s * 0.8) * f, 0.6 + s * 0.6); this.flames.rotation.y = Math.sin(time * 3.1) * 0.3; this.flames.rotation.z = Math.sin(time * 4.7) * 0.06;
    this.emitter.power = s * 34 * this.size;
  }
  dispose() { this.base.geometry.dispose(); this.ashMesh.geometry.dispose(); this.smoke.geometry.dispose(); this.group.removeFromParent(); }
}
