import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';
import { Rng } from '../core/rng';
import { MeshBuilder, C } from '../gen/MeshBuilder';
import { air, SKY_GLSL } from '../gen/materials';
import { BRIGHT, CONSTELLATIONS } from './stars';
import type { SkyTint } from './types';
import type { WorldClock } from './WorldClock';
import type { Weather } from './Weather';

const R = 900;
const col = (h: string) => new THREE.Color(h);
const NIGHT_ZENITH = col('#0a1330'), DUSK_ZENITH = col('#3b4273');

/** Sky dome, sun, moon, stars, clouds and the two scene lights. */
export class Sky {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight('#fff', 3);
  readonly hemi = new THREE.HemisphereLight('#fff', '#888', 1);
  readonly fog = new THREE.FogExp2('#fff', 0.002);
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  readonly moonDir = new THREE.Vector3(0, 1, 0);
  private dome: THREE.ShaderMaterial;
  private stars: THREE.Points; private starMat: THREE.ShaderMaterial; private lines: THREE.LineSegments;
  private starRot = new THREE.Matrix4();
  private moon: THREE.Mesh; private sunMesh: THREE.Mesh;
  private clouds: THREE.InstancedMesh; private cloudMat: THREE.MeshLambertMaterial; private cloudSeeds: number[][] = [];
  private tint: Record<keyof SkyTint, THREE.Color> = { zenith: col('#4d8fd0'), horizon: col('#dfe3cf'), dusk: col('#f08a4b'), night: col('#18233f'), ground: col('#8a7a55') };
  latitude = -1; fogBase = 0.002;
  /** Story light such as a volcano or a lightning flash: colour and strength. */
  readonly flash = { color: new THREE.Color('#ff7a3a'), k: 0 };
  /** How strongly constellation lines show, raised by the field glass. */
  lineAlpha = 0;
  /** 0 in the open, 1 deep underground. The sky itself stays, so it can be seen through the mouth of a cave. */
  dark = 0;
  private horizon = new THREE.Color(); private zenith = new THREE.Color(); private tmp = new THREE.Color();

  constructor() {
    this.dome = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: air,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w; }',
      fragmentShader: `varying vec3 d; ${SKY_GLSL}
        void main(){ gl_FragColor = vec4(skyAt(normalize(d)),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(R, 4), this.dome);
    dome.renderOrder = -10; dome.frustumCulled = false;

    const pos: number[] = [], size: number[] = [], lp: number[] = [], rng = new Rng(1909);
    const eq = (ra: number, dec: number) => { const a = (ra / 12) * Math.PI, d = (dec / 180) * Math.PI; return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)].map((v) => v * R * 0.95); };
    const add = (s: [number, number, number]) => { pos.push(...eq(s[0], s[1])); size.push(1.6 + s[2] * 3); };
    CONSTELLATIONS.forEach((c) => { c.stars.forEach(add); c.lines.forEach(([a, b]) => lp.push(...eq(c.stars[a][0], c.stars[a][1]), ...eq(c.stars[b][0], c.stars[b][1]))); });
    BRIGHT.forEach(add);
    for (let i = 0; i < 1700; i++) {
      const milky = i % 3 === 0, z = rng.sym(), a = rng.range(0, 24);
      let ra = a, dec = (Math.asin(z) * 180) / Math.PI;
      if (milky) { ra = a; dec = 62 * Math.sin(((a - 18.5) / 12) * Math.PI + Math.PI / 2 * 0) * -1 + rng.sym(9); }
      pos.push(...eq(ra, clamp(dec, -89, 89))); size.push(rng.range(0.5, milky ? 1.3 : 2));
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
    this.starMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, t: { value: 0 }, px: { value: 1 } },
      vertexShader: `attribute float size; varying float v; varying float y; uniform float t,px;
        void main(){ vec4 w = modelMatrix*vec4(position,1.); y = (w.y-cameraPosition.y)/${R.toFixed(1)}; v = min(size/3.,1.)*(.8+.2*sin(t*3.+position.x));
        gl_Position = projectionMatrix*viewMatrix*w; gl_Position.z = gl_Position.w*.9999; gl_PointSize = (size*1.35+.7)*px; }`,
      fragmentShader: 'varying float v; varying float y; uniform float a; void main(){ vec2 p = gl_PointCoord-.5; float d = 1.-smoothstep(.15,.5,length(p)); gl_FragColor = vec4(vec3(.86,.91,1.), d*v*a*smoothstep(0.,.18,y)); }',
    });
    this.stars = new THREE.Points(sg, this.starMat); this.stars.matrixAutoUpdate = false; this.stars.frustumCulled = false; this.stars.renderOrder = -9;
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#9fb6e8', transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.lines.matrixAutoUpdate = false; this.lines.frustumCulled = false; this.lines.renderOrder = -9;

    const mb = new MeshBuilder(7); mb.vary = 0.03;
    mb.blob([0, 0, 0], 22, (_, n) => (Math.sin(n[0] * 5 + 1) * Math.sin(n[1] * 6) > 0.35 ? C('#b9bdc9') : C('#eceadb')), { detail: 2, jitter: 0.01 });
    this.moon = new THREE.Mesh(mb.build(), new THREE.ShaderMaterial({
      vertexColors: true, uniforms: { lit: { value: new THREE.Vector3(0, 0, 1) }, a: { value: 1 } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 c; varying vec3 n; void main(){ c=color; n=normalize(mat3(viewMatrix)*mat3(modelMatrix)*position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.9998; }',
      fragmentShader: 'varying vec3 c; varying vec3 n; uniform vec3 lit; uniform float a; void main(){ float l=smoothstep(-.08,.12,dot(normalize(n),lit)); gl_FragColor=vec4(c*(.04+l*1.05), a*(.12+l*.88));\n#include <colorspace_fragment>\n}',
    }));
    this.sunMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(26, 2), new THREE.MeshBasicMaterial({ color: '#fff3d0', fog: false, transparent: true, depthWrite: false }));
    this.moon.renderOrder = this.sunMesh.renderOrder = -8; this.moon.frustumCulled = this.sunMesh.frustumCulled = false;

    const cb = new MeshBuilder(11);
    for (let i = 0; i < 7; i++) cb.blob([rng.sym(1.5), rng.range(0, 0.25), rng.sym(0.7)], [rng.range(0.5, 0.95), rng.range(0.22, 0.42), rng.range(0.4, 0.7)], C('#ffffff'), { detail: 1, flatBottom: 0.35, jitter: 0.12 });
    this.cloudMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.9, fog: false, depthWrite: false });
    this.clouds = new THREE.InstancedMesh(cb.build(), this.cloudMat, 26); this.clouds.frustumCulled = false; this.clouds.renderOrder = -7;
    for (let i = 0; i < 26; i++) this.cloudSeeds.push([rng.next() * 6.283, rng.range(380, 760), rng.range(150, 260), rng.range(45, 100), rng.range(0.6, 1.6)]);

    this.sun.castShadow = true; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.06;
    const s = this.sun.shadow.camera; s.left = s.bottom = -62; s.right = s.top = 62; s.near = 1; s.far = 320;
    this.group.add(dome, this.stars, this.lines, this.sunMesh, this.moon, this.clouds, this.sun, this.sun.target, this.hemi);
  }
  setTint(t: SkyTint) { (Object.keys(t) as (keyof SkyTint)[]).forEach((k) => this.tint[k].set(t[k])); }
  setShadow(size: number) { this.sun.castShadow = size > 0; if (size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } }

  /** Name of the constellation nearest the centre of view, if any. */
  constellationAt(dir: THREE.Vector3): (typeof CONSTELLATIONS)[number] | null {
    if (this.starMat.uniforms.a.value < 0.3) return null;
    let best: (typeof CONSTELLATIONS)[number] | null = null, bd = 0.965;
    for (const c of CONSTELLATIONS) {
      const v = new THREE.Vector3();
      for (const s of c.stars) { const a = (s[0] / 12) * Math.PI, d = (s[1] / 180) * Math.PI; v.add(new THREE.Vector3(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d))); }
      v.normalize().transformDirection(this.starRot);
      const k = v.dot(dir);
      if (v.y > 0.08 && k > bd) { bd = k; best = c; }
    }
    return best;
  }

  update(clock: WorldClock, w: Weather, cam: THREE.Vector3, focus: THREE.Vector3, time: number, pixel: number) {
    const a = clock.sunAngle, h = clock.sunHeight, day = clock.daylight;
    this.sunDir.set(Math.cos(a), Math.sin(a), -0.28).normalize();
    const ma = a - (clock.moonAge / 28) * Math.PI * 2;
    this.moonDir.set(Math.cos(ma), Math.sin(ma), 0.22).normalize();
    const dusk = smooth(-0.22, 0.02, h) * (1 - smooth(0.06, 0.36, h)), cloud = w.cloud, moonUp = smooth(-0.05, 0.25, this.moonDir.y) * clock.moonlight;

    this.zenith.copy(NIGHT_ZENITH).lerp(DUSK_ZENITH, dusk * 0.7).lerp(this.tint.zenith, day);
    this.horizon.copy(this.tint.night).lerp(this.tint.horizon, day).lerp(this.tint.dusk, dusk * 0.72 * (1 - cloud * 0.6));
    this.zenith.offsetHSL(0, 0, moonUp * (1 - day) * 0.035);
    const grey = this.tmp.set('#8b949b').multiplyScalar(lerp(0.1, 0.95, day) * lerp(1, 0.42, w.gloom));
    this.zenith.lerp(grey, cloud * lerp(0.75, 0.97, w.gloom)); this.horizon.lerp(grey, cloud * lerp(0.62, 0.86, w.gloom));
    if (w.tintK > 0) { this.horizon.lerp(this.tmp.copy(w.tint).multiplyScalar(lerp(0.12, 1, day)), w.tintK); this.zenith.lerp(this.tmp, w.tintK * 0.8); }
    if (this.flash.k > 0) { this.horizon.lerp(this.tmp.copy(this.flash.color), clamp(this.flash.k * 0.55)); this.zenith.lerp(this.tmp, clamp(this.flash.k * 0.22)); }
    this.fog.color.copy(this.horizon).lerp(_black, this.dark); this.fog.density = lerp(this.fogBase * w.fog * lerp(1.15, 1, day), 0.03, this.dark);

    air.zen.value.copy(this.zenith); air.hor.value.copy(this.horizon); air.sunD.value.copy(this.sunDir); air.dark.value = this.dark; air.thick.value = w.fog;
    air.glow.value.copy(this.tint.dusk).lerp(this.tmp.set('#fff1c8'), smooth(0.1, 0.5, h)); air.gk.value = smooth(-0.2, 0.05, h) * (1 - cloud * 0.8);
    const night = (1 - smooth(-0.16, 0.02, h)) * (1 - clamp(cloud * 1.15)) * (1 - w.tintK);
    this.starMat.uniforms.a.value = night * (1 - moonUp * 0.35); this.starMat.uniforms.t.value = time; this.starMat.uniforms.px.value = pixel;
    (this.lines.material as THREE.LineBasicMaterial).opacity = night * this.lineAlpha * 0.6;
    const lst = a + Math.PI * 1.15 + clock.day * 0.0172, phi = (this.latitude / 180) * Math.PI, cl = Math.cos(lst), sl = Math.sin(lst), cp = Math.cos(phi), sp = Math.sin(phi);
    this.starRot.set(-sl, cl, 0, cam.x, cp * cl, cp * sl, sp, cam.y, sp * cl, sp * sl, -cp, cam.z, 0, 0, 0, 1);
    this.stars.matrix.copy(this.starRot); this.lines.matrix.copy(this.starRot); this.stars.matrixWorldNeedsUpdate = this.lines.matrixWorldNeedsUpdate = true;

    this.group.children[0].position.copy(cam); this.group.children[0].visible = this.dark < 0.995; // no daylight through cracks deep in a cave
    this.sunMesh.position.copy(cam).addScaledVector(this.sunDir, R * 0.9); this.sunMesh.visible = h > -0.12;
    (this.sunMesh.material as THREE.MeshBasicMaterial).opacity = clamp(1 - cloud * 0.95);
    (this.sunMesh.material as THREE.MeshBasicMaterial).color.copy(this.tint.dusk).lerp(this.tmp.set('#fffaf0'), smooth(0, 0.35, h)).multiplyScalar(4); // brighter than its own glow
    this.moon.position.copy(cam).addScaledVector(this.moonDir, R * 0.88); this.moon.visible = this.moonDir.y > -0.1; this.moon.rotation.y = 0.6;
    const mu = (this.moon.material as THREE.ShaderMaterial).uniforms; mu.a.value = lerp(1, 0.25, day) * (1 - cloud * 0.9);
    mu.lit.value.copy(this.sunDir).transformDirection(_view);

    // Clouds drift slowly with the wind, and thicken with the weather.
    const cc = _m, p = _p, q = _q, sc = _s;
    const cover = clamp(0.28 + cloud * 0.9); 
    this.cloudSeeds.forEach((s, i) => {
      const an = s[0] + time * 0.0016 * s[4] * (0.5 + w.wind), on = smooth(i / 26, i / 26 + 0.12, cover);
      p.set(cam.x + Math.cos(an) * s[1], cam.y * 0.7 + s[2], cam.z + Math.sin(an) * s[1]); q.setFromAxisAngle(_up, -an + Math.PI / 2);
      const k = s[3] * on * lerp(1, 1.5, cloud); sc.set(k * 1.2, k * lerp(0.7, 0.45, cloud), k); this.clouds.setMatrixAt(i, cc.compose(p, q, sc));
    });
    this.clouds.instanceMatrix.needsUpdate = true;
    this.cloudMat.color.copy(this.horizon).lerp(this.tmp.set('#ffffff'), 0.45 * day * (1 - w.gloom)).multiplyScalar(lerp(1, 0.5, w.gloom)); this.cloudMat.emissive.copy(this.horizon).multiplyScalar(0.3 + dusk * 0.25); this.cloudMat.opacity = lerp(0.42, 0.88, Math.max(day, dusk * 0.8));

    // One shadow-casting light serves as sun or moon, whichever is up.
    const moonTime = h < -0.06, dir = moonTime ? this.moonDir : this.sunDir, up = clamp(dir.y * 1.2 + 0.05);
    const k = moonTime ? 0.15 + moonUp * 0.95 : 3.5 * smooth(-0.06, 0.28, h);
    this.sun.color.copy(moonTime ? this.tmp.set('#9db8f2') : this.tmp.copy(this.tint.dusk).lerp(_white, smooth(0.02, 0.42, h)));
    this.sun.intensity = (1 - this.dark) * (moonTime && dir.y < 0.02 ? 0 : k) * lerp(1, 0.22, cloud) * (moonTime ? up : 1) * lerp(1, 0.4, w.canopy);
    const t = _t.copy(focus), texel = 124 / Math.max(this.sun.shadow.mapSize.x, 1);
    t.set(Math.round(t.x / texel) * texel, Math.round(t.y / texel) * texel, Math.round(t.z / texel) * texel);
    this.sun.target.position.copy(t); this.sun.position.copy(t).addScaledVector(dir.y < 0.06 ? _p.set(dir.x, 0.06, dir.z).normalize() : dir, 160);
    this.hemi.color.copy(this.zenith).lerp(this.horizon, 0.45).lerp(_white, 0.22 * day); this.hemi.groundColor.copy(this.tint.ground).multiplyScalar(lerp(0.25, 0.8, day));
    // Cloud hides the moon but never the whole night: eyes used to the dark still find the ground.
    const hc = this.hemi.color, gc = this.hemi.groundColor, g = _gloam; hc.setRGB(Math.max(hc.r, g.r), Math.max(hc.g, g.g), Math.max(hc.b, g.b)); gc.setRGB(Math.max(gc.r, g.r * 0.45), Math.max(gc.g, g.g * 0.45), Math.max(gc.b, g.b * 0.45));
    this.hemi.color.lerp(_rock, this.dark); this.hemi.groundColor.lerp(_rock, this.dark);
    this.hemi.intensity = lerp(lerp(2.2 + Math.max(moonUp * 0.8, smooth(-0.34, -0.1, h) * 1.5), 1.9, day) * lerp(1, 0.62, w.gloom * day) * lerp(1, 0.62, w.canopy * day) + this.flash.k * 0.9, 2.1, this.dark);
    if (this.flash.k > 0.01) this.hemi.color.lerp(this.flash.color, clamp(this.flash.k * 0.6));
  }
  /** The view matrix must be supplied before `update` so the moon's phase faces the right way. */
  setView(cam: THREE.Camera) { _view.copy(cam.matrixWorldInverse); }
}
const _view = new THREE.Matrix4(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _white = new THREE.Color('#fff4e0'), _black = new THREE.Color('#040407'), _rock = new THREE.Color('#5c6b86'), _gloam = new THREE.Color('#566a96');
