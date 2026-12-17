import * as THREE from 'three';

/** Shared uniforms and materials. Vertex colours carry nearly all surface detail, so there are no textures. */
export const shared = { time: { value: 0 }, wind: { value: 0.5 }, player: { value: new THREE.Vector3(0, -999, 0) } };

/** The sky's colours, shared with the ground so that far land fades into the sky that is really behind it. The sky keeps these up to date. */
export const air = { zen: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, gk: { value: 0 }, sunD: { value: new THREE.Vector3(0, 1, 0) }, dark: { value: 0 }, thick: { value: 1 } };
export const SKY_GLSL = `uniform vec3 zen,hor,sunD,glow; uniform float gk;
  vec3 skyAt(vec3 n){ float h = max(n.y,0.); vec3 c = mix(hor, zen, pow(smoothstep(0.,.75,h), .62)); float s = max(dot(n, normalize(sunD)),0.); return c + glow*(pow(s,5.)*.55*(1.-h) + pow(s,60.)*.5)*gk; }
`;
/** Swaps the single fog colour for the colour of the sky in that direction. */
function airy<T extends THREE.Material>(m: T, also?: T['onBeforeCompile']): T {
  m.onBeforeCompile = (s, r) => {
    also?.call(m, s, r);
    for (const [k, v] of Object.entries(air)) s.uniforms[k] = v;
    s.fragmentShader = `${SKY_GLSL}uniform float dark;\n` + s.fragmentShader.replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        #ifdef TONE_MAPPING
          #define TONED(c) toneMapping(c)
        #else
          #define TONED(c) (c)
        #endif
        vec3 away = normalize((vec4(-vViewPosition, 0.) * viewMatrix).xyz);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(linearToOutputTexel(vec4(TONED(skyAt(away)), 1.)).rgb, fogColor, dark), 1. - exp(-fogDensity*fogDensity*vFogDepth*vFogDepth));
      #endif`);
  };
  return m;
}

/** For painted mountains beyond the map: their feet stand in haze at height `foot`, their heads rise out of it at `head`, and thick weather hides them. */
export function distant(m: THREE.MeshBasicMaterial, foot: number, head: number) {
  m.onBeforeCompile = (s) => {
    for (const [k, v] of Object.entries(air)) s.uniforms[k] = v;
    s.vertexShader = 'varying vec3 vFar;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vFar = (modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = `varying vec3 vFar; ${SKY_GLSL}uniform float dark,thick;\n` + s.fragmentShader.replace('#include <tonemapping_fragment>', `
      float clearAir = smoothstep(${foot.toFixed(1)}, ${head.toFixed(1)}, vFar.y) * exp(-max(0., thick - 1.15) * .75);
      gl_FragColor.rgb = mix(skyAt(normalize(vFar - cameraPosition)), gl_FragColor.rgb, clearAir);
      #include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => `distant${foot.toFixed(1)},${head.toFixed(1)}`; return m;
}

const flat = { vertexColors: true, flatShading: true } as const;
export const solid = airy(new THREE.MeshLambertMaterial({ ...flat }));
export const solidDouble = airy(new THREE.MeshLambertMaterial({ ...flat, side: THREE.DoubleSide }));
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });

function swaying(amount: number, bend: boolean) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !bend }); // grass is lit like the ground it grows on
  airy(m, (s) => {
    s.uniforms.uTime = shared.time; s.uniforms.uWind = shared.wind; s.uniforms.uPlayer = shared.player;
    s.vertexShader = 'uniform float uTime; uniform float uWind; uniform vec3 uPlayer;\n' + s.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = vec3(position);
      #ifdef USE_INSTANCING
        vec3 wp = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
      #else
        vec3 wp = modelMatrix[3].xyz;
      #endif
      float h = max(position.y, 0.);
      float g = sin(uTime*1.3 + wp.x*.11 + wp.z*.07) + .5*sin(uTime*2.9 + wp.x*.31 + position.x);
      float a = h*h*${amount.toFixed(4)}*(.35+uWind);
      transformed.x += g*a; transformed.z += cos(uTime*1.1 + wp.z*.13)*a*.6;
      ${bend ? `vec2 d = wp.xz - uPlayer.xz; float q = smoothstep(1.3,.2,length(d))*step(abs(wp.y-uPlayer.y),1.6);
      transformed.y *= 1. - .62*q;` : ''}
      transformed.y *= smoothstep(.45, ${bend ? '2.1' : '1.2'}, distance(wp.xz, cameraPosition.xz)); // nothing grows into the lens`);
  });
  m.customProgramCacheKey = () => `sway${amount}${bend}`;
  return m;
}
export const treeMat = swaying(0.0016, false);
export const bushMat = swaying(0.018, false);
export const grassMat = swaying(0.05, true);
