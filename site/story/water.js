// Water: the things that make a scene read as under water rather than as a dark room.
//   caustics   the moving net of light that a rippled surface throws on everything below it
//   the dome   water that is brighter overhead and darker below, with the bright patch of the surface above
//   shafts     beams of light coming down from the surface, drifting
//   bubbles    rising, wobbling, spreading as they go
import * as THREE from 'three';
import { FullScreenQuad } from '../vendor/three-0.187/jsm/postprocessing/Pass.js';
import { calm } from './common.js?v=9b2a15b7';

// The net of light is drawn once a frame into a small picture that tiles, and every surface in the scene looks it
// up: one cheap lookup per pixel in place of working the pattern out again for every pixel of every surface.
const TILE = 6;
const PATTERN = `
  uniform float uTime; varying vec2 vUv;
  vec2 hash2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
  // Light gathers along the edges between drifting cells, as it does under a rippled surface: the value is small on
  // an edge (where the two nearest cell centres are equally far) and large in the middle of a cell. The cells repeat
  // every "wrap" cells, so the picture tiles.
  float edge(vec2 p, float t, float wrap){
    vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
      vec2 g = vec2(float(x), float(y)); vec2 o = 0.5 + 0.42 * sin(t + 6.2831 * hash2(mod(i + g, wrap)));
      float d = length(g + o - f);
      if (d < d1){ d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return d2 - d1;
  }
  void main(){
    float T = ${TILE.toFixed(1)}; vec2 u = vUv * 6.2831;
    // the water bends the net (in whole waves across the tile, so the bending tiles too)
    vec2 warp = 0.36 * vec2(sin(u.y * 2.0 + uTime * 0.7 + 1.3 * sin(u.x + uTime * 0.3)), cos(u.x * 2.0 - uTime * 0.6 + 1.1 * sin(u.y - uTime * 0.25)))
              + 0.12 * vec2(sin(u.y * 5.0 - uTime * 0.9), cos(u.x * 4.0 + uTime * 0.8));
    float a = edge(vUv * T + warp, uTime * 0.9, T), b = edge(vUv * T * 1.6667 + warp * 1.3 + 3.1, uTime * 1.25 + 2.0, T * 1.6667);
    float la = pow(1.0 - smoothstep(0.0, 0.26, a), 4.0), lb = pow(1.0 - smoothstep(0.0, 0.24, b), 4.0);
    // thin lines from each layer, and brighter knots where the two cross
    gl_FragColor = vec4(vec3((la * 0.5 + lb * 0.3 + la * lb * 2.2) * 0.4), 1.0);
  }`;

// One of these per scene. Call draw(renderer, seconds) once a frame, before the scene is drawn.
export function makeCaustics(scale = 0.3, size = 512) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false });
  rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping; rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter; rt.texture.anisotropy = 4;
  const uTime = { value: 0 };
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { uTime }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: PATTERN }));
  return {
    uCausMap: { value: rt.texture }, uCausGain: { value: 0 }, uCausScale: { value: scale / TILE },
    draw(renderer, t) {
      uTime.value = calm ? 0 : t;
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt); quad.render(renderer); renderer.setRenderTarget(prev);
    },
  };
}

const CAUSTIC_GLSL = `
uniform sampler2D uCausMap; uniform float uCausGain, uCausScale;
varying vec3 vCausW;
// two looks at the same picture, at different sizes, so the repeat never shows and the light comes in patches
float caustic(vec3 w){
  vec2 p = (w.xz + w.y * 0.3) * uCausScale;
  float a = texture2D(uCausMap, p).r, b = texture2D(uCausMap, p * 0.37 + vec2(0.31, 0.57)).r;
  return (a * 0.8 + a * b * 1.5) * 2.5;
}`;

// Adds the net of light to a standard or physical material. It lights surfaces that face up, in the colour of the
// surface itself, and is skipped entirely while the gain is zero.
export function addCaustics(material, U, strength = 1) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCausMap = U.uCausMap; shader.uniforms.uCausGain = U.uCausGain; shader.uniforms.uCausScale = U.uCausScale;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCausW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 cw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ncw = instanceMatrix * cw;\n#endif\nvCausW = (modelMatrix * cw).xyz; }');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${CAUSTIC_GLSL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uCausGain > 0.001) {
          vec3 causN = inverseTransformDirection(normal, viewMatrix);
          float causUp = clamp(causN.y * 0.8 + 0.3, 0.0, 1.0);
          float causFar = 1.0 - 0.8 * smoothstep(10.0, 46.0, length(vViewPosition)); // from far off it is a shimmer, not a pattern
          totalEmissiveRadiance += (diffuseColor.rgb * 0.85 + 0.03) * vec3(0.55, 0.9, 1.0) * caustic(vCausW) * causUp * causFar * uCausGain * ${strength.toFixed(2)};
        }`);
  };
  material.customProgramCacheKey = () => `caustics-${strength.toFixed(2)}`;
  material.needsUpdate = true;
  return material;
}

// The water itself, seen from inside: a great sphere, brighter overhead, darker below.
export function makeWaterDome(radius = 170) {
  const uniforms = { uDeep: { value: 0 }, uTime: { value: 0 }, uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() } };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uDeep, uTime; uniform vec3 uTop, uMid, uLow; varying vec3 vD;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec3 d = normalize(vD); float h = d.y;
        vec3 c = mix(uLow, uMid, smoothstep(-0.7, 0.05, h)); c = mix(c, uTop, smoothstep(0.0, 0.85, h));
        // the bright window of the surface overhead, rippling; it closes as the water gets deep
        vec2 q = d.xz / max(h, 0.08);
        float rip = noise(q * 3.0 + uTime * 0.25) * 0.6 + noise(q * 7.0 - uTime * 0.4) * 0.4;
        float win = smoothstep(0.35, 0.95, h) * (1.0 - uDeep);
        c += vec3(0.55, 0.95, 1.0) * win * (0.35 + 1.1 * pow(rip, 2.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  const shallow = { top: new THREE.Color(0x2aa5cf), mid: new THREE.Color(0x0e6f9c), low: new THREE.Color(0x073f5e) };
  const deep = { top: new THREE.Color(0x08344a), mid: new THREE.Color(0x041f2e), low: new THREE.Color(0x010b12) };
  return {
    mesh, uniforms,
    // depth 0..1: sets the colours, and gives back the colour at eye level for the fog to use
    set(depth, t, camera, fogColor) {
      uniforms.uDeep.value = depth; uniforms.uTime.value = calm ? 0 : t;
      uniforms.uTop.value.copy(shallow.top).lerp(deep.top, depth); uniforms.uMid.value.copy(shallow.mid).lerp(deep.mid, depth); uniforms.uLow.value.copy(shallow.low).lerp(deep.low, depth);
      mesh.position.copy(camera.position);
      if (fogColor) fogColor.copy(uniforms.uMid.value);
    },
  };
}

// Shafts of light from the surface: tall soft blades hanging above the camera, each streaked and slowly drifting.
export function makeShafts(count = 18, spread = 46, height = 46) {
  const group = new THREE.Group();
  const uniforms = { uTime: { value: 0 }, uGain: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'varying vec2 vUv; varying float vSeed; void main(){ vUv = uv; vSeed = modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.11; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime, uGain; varying vec2 vUv; varying float vSeed;
      float hash(float x){ return fract(sin(x * 91.7) * 43758.5453); }
      float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
      void main(){
        float x = abs(vUv.x - 0.5) * 2.0;
        float streak = n1(vUv.x * 9.0 + vSeed * 13.0 + uTime * 0.12) * 0.7 + n1(vUv.x * 23.0 - uTime * 0.2 + vSeed * 5.0) * 0.3;
        float a = pow(clamp(1.0 - x, 0.0, 1.0), 1.5) * pow(clamp(vUv.y, 0.0, 1.0), 1.7) * pow(streak, 2.2);
        gl_FragColor = vec4(vec3(0.45, 0.85, 1.0) * a * 0.34 * uGain, 1.0);
      }`,
  });
  let s = 3; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3 + rnd() * 7, height), mat);
    m.position.set((rnd() - 0.5) * spread, height * 0.5 + 1.5, (rnd() - 0.5) * spread);
    m.rotation.set(0, rnd() * 3.14, (rnd() - 0.5) * 0.28);
    m.frustumCulled = false; m.renderOrder = 3; group.add(m);
  }
  return { group, uniforms };
}
