// The high-definition picture: a linear HDR render with multisampling, soft shadows, bloom on anything brighter
// than white, then one finishing pass (filmic tone mapping, vignette, a little grain, a trace of lens fringing).
// Looks come first: the picture is drawn at the screen's full sharpness (up to two device pixels per CSS pixel).
// Only if a machine cannot hold about 55 frames a second does it give up some sharpness, a step at a time, and it
// takes it back when there is time to spare.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/three-0.187/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from '../vendor/three-0.187/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../vendor/three-0.187/jsm/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from '../vendor/three-0.187/jsm/postprocessing/Pass.js';
import { HDRLoader } from '../vendor/three-0.187/jsm/loaders/HDRLoader.js';
import { CAPTURE, glowTexture } from './common.js?v=9b2a15b7';

const Finish = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.42 }, uGrain: { value: 0.028 }, uFringe: { value: 0.0012 }, uFade: { value: 1 }, uWater: { value: 0 }, toneMappingExposure: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    #include <tonemapping_pars_fragment>
    uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain, uFringe, uFade, uWater; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d, d);
      // under water the picture swims a little, most at the edges, and the fringing is stronger
      vec2 uv = vUv + uWater * (0.0011 + r2 * 0.006) * vec2(sin(vUv.y * 21.0 + uTime * 1.6), cos(vUv.x * 17.0 + uTime * 1.25));
      vec2 off = d * r2 * uFringe * 4.0 * (1.0 + uWater * 1.6);
      vec3 c = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
      // from light as it is to light as a screen shows it: filmic tone mapping, then the sRGB curve
      c = ACESFilmicToneMapping(max(c, vec3(0.0)));
      c = sRGBTransferOETF(vec4(c, 1.0)).rgb;
      c *= 1.0 - uVig * smoothstep(0.12, 0.62, r2) * (1.0 + uWater * 0.35);
      c += (h(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5) * uGrain;
      gl_FragColor = vec4(c * uFade, 1.0);
    }`,
};

// Draws the scene once into its own multisampled picture, then hands a plain copy to the passes that follow, so the
// costly step of resolving the multisampling happens once a frame and not after every pass.
class ScenePass extends Pass {
  constructor(scene, camera, samples) {
    super();
    this.scene = scene; this.camera = camera; this.needsSwap = false;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: this.rt.texture } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv); }',
    }));
  }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer); this.quad.render(renderer);
  }
}

export function makeHD(canvas, scene, camera, { bloom = [0.6, 0.72, 0.95], exposure = 1.0 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const small = innerWidth <= 832;
  const q = new URLSearchParams(location.search);
  const forced = Number(q.get('dpr')) || 0;
  const CAP = Math.min(devicePixelRatio || 1, 2), FLOOR = small ? 1 : 0.75;
  let dpr = forced || CAP;
  // on a dense screen two samples a pixel smooth an edge as well as four do on a plain one
  const samples = Number(q.get('msaa')) || ((CAPTURE && !q.has('bench')) || CAP < 1.5 ? 4 : 2);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
  const scenePass = new ScenePass(scene, camera, samples);
  composer.addPass(scenePass);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(4, 4), bloom[0], bloom[1], bloom[2]);
  composer.addPass(bloomPass);
  const finish = new ShaderPass(Finish);
  finish.material.toneMapped = false; // the pass does its own tone mapping, so the renderer must not add a second one
  finish.uniforms.toneMappingExposure.value = exposure;
  composer.addPass(finish);
  if (CAPTURE) finish.uniforms.uGrain.value = 0; // a film encoder turns grain into blocks; the live page keeps it

  let W = 4, H = 4, ema = 14, fastest = 40, frames = 0, failedAt = 9, failedTime = -1e9;
  let last = 0; const gaps = [];
  // (the glow is soft by nature, so it is worked out at half the size of the picture)
  // a very large window is held to about six million pixels, which is as many as a 15-inch laptop screen shows in full
  const apply = () => { const d = forced || Math.min(dpr, Math.max(1, Math.sqrt(6.2e6 / (W * H)))); renderer.setPixelRatio(d); renderer.setSize(W, H, false); composer.setPixelRatio(d); composer.setSize(W, H); bloomPass.setSize(Math.round(W * d * 0.5), Math.round(H * d * 0.5)); };
  return {
    renderer, composer, bloomPass, finish,
    get dpr() { return dpr; },
    // the picture the scene is drawn into, and a way to draw it there without showing it
    get target() { return scenePass.rt; },
    drawUnseen() { const was = renderer.getRenderTarget(); renderer.setRenderTarget(scenePass.rt); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(was); },
    setSize(w, h) { W = Math.max(4, w); H = Math.max(4, h); apply(); },
    render(dt, time) {
      finish.uniforms.uTime.value = time / 1000;
      composer.render();
      if (CAPTURE || forced) return;
      // A machine that is far too slow for this much sharpness is helped at once, straight to the level it can hold,
      // rather than a step at a time over half a minute. The middle of the last 20 frames is what counts, so a few
      // long frames never do it. (Real time between frames: dt is capped for the animation.)
      const clockNow = performance.now(), gap = clockNow - last; last = clockNow;
      if (gap > 1500) gaps.length = 0; else gaps.push(gap);
      if (time > 700 && gaps.length >= 20) {
        const mid = gaps.sort((a, b) => a - b)[10]; gaps.length = 0;
        if (mid > 30 && dpr > FLOOR) { failedAt = dpr; failedTime = time; dpr = Math.max(FLOOR, Math.round(dpr * Math.min(0.85, Math.max(0.5, Math.sqrt(17 / mid))) * 8) / 8); frames = 0; ema = 14; apply(); return; }
      }
      // Adaptive sharpness. "rate" is how long the screen itself gives a frame (a 120 Hz screen about 8 ms, a 60 Hz
      // screen about 17 ms), judged from the quickest frames seen. Sharpness is given up only when frames average
      // slower than about 55 a second, quickly if they are very slow; it is taken back after a spell of frames that
      // arrive with time to spare, but not to a level that proved too much in the last minute.
      // (a few long frames while a new scene's shaders are built are not slowness: each frame counts for little, long
      // ones are capped, and the first seconds of the page are left out)
      if (dt > 3 && dt < 120) { ema += (Math.min(dt, 26) - ema) * 0.035; fastest = Math.min(fastest * 1.0004, dt); }
      frames += 1;
      if (time < 3000) { frames = 0; ema = 14; return; }
      if (frames < 45) return;
      const rate = fastest < 11.5 ? 8.34 : 16.67;
      if (ema > 18.2 && dpr > FLOOR) { failedAt = dpr; failedTime = time; dpr = Math.max(FLOOR, dpr - 0.25); frames = 0; ema = 14; apply(); }
      else if (frames > 260 && ema < (rate < 10 ? 11.8 : rate * 1.06) && dpr < CAP && !(dpr + 0.25 >= failedAt && time - failedTime < 60000)) { dpr = Math.min(CAP, dpr + 0.25); frames = 0; apply(); }
    },
  };
}

// One maker of image-based light per renderer, so that its own programs are built once and not again for every light.
const makers = new WeakMap();
const lightMaker = (renderer) => { if (!makers.has(renderer)) makers.set(renderer, new THREE.PMREMGenerator(renderer)); return makers.get(renderer); };

// Image-based light from a small scene of glowing shapes: gives every glossy surface something real to reflect.
export function bakeEnv(renderer, build) {
  const s = new THREE.Scene();
  build(s, (color, intensity, geo, pos, scale = 1) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos); if (Array.isArray(scale)) m.scale.set(...scale); else m.scale.setScalar(scale);
    s.add(m); return m;
  });
  return lightMaker(renderer).fromScene(s, 0.03, 0.1, 400).texture;
}

// Real-world light: a photograph of a real room that keeps the full brightness of every lamp and window (an HDRI),
// turned into image-based light. Steel and glossy shells then reflect a real place. Resolves to the light, or rejects
// if the file cannot be had, so each scene keeps the light it was built with.
export const WORKSHOP = new URL('../assets/light/workshop.hdr', import.meta.url).href;
export function loadEnv(renderer, url) {
  return new HDRLoader().loadAsync(url).then((tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    const env = lightMaker(renderer).fromEquirectangular(tex).texture;
    tex.dispose();
    return env;
  });
}

// Sparks: a pool of bright streaks thrown from an emitter, falling under gravity (or drifting, under water).
export function makeSparks(count = 900, size = 0.07, { gravity = 9.8, drag = 0, color = [1.0, 0.55, 0.16] } = {}) {
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3), life = new Float32Array(count), max = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size, map: glowTexture('rgba(255,255,255,1)', 'rgba(255,210,150,0.7)', 64), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  let head = 0;
  for (let i = 0; i < count; i++) { life[i] = 1; max[i] = 1; pos[i * 3 + 1] = -999; }
  return {
    points,
    emit(origin, n, spread = 1, up = { x: 0, y: 1, z: 0 }, speed = 1) {
      for (let k = 0; k < n; k++) {
        const i = head; head = (head + 1) % count;
        pos[i * 3] = origin.x; pos[i * 3 + 1] = origin.y; pos[i * 3 + 2] = origin.z;
        const a = Math.random() * Math.PI * 2, r = Math.random() * spread, sp = (1.5 + Math.random() * 4.5) * speed;
        vel[i * 3] = (Math.cos(a) * r + up.x) * sp; vel[i * 3 + 1] = (Math.abs(up.y) * 0.6 + Math.random() * 0.9) * sp; vel[i * 3 + 2] = (Math.sin(a) * r + up.z) * sp;
        life[i] = 0; max[i] = 0.25 + Math.random() * 0.8;
      }
    },
    step(dt, floorY = -Infinity) {
      const damp = Math.exp(-drag * dt);
      for (let i = 0; i < count; i++) {
        if (life[i] >= max[i]) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
        life[i] += dt;
        vel[i * 3 + 1] -= gravity * dt;
        vel[i * 3] *= damp; vel[i * 3 + 1] *= damp; vel[i * 3 + 2] *= damp;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (pos[i * 3 + 1] < floorY) { pos[i * 3 + 1] = floorY; vel[i * 3 + 1] *= -0.3; vel[i * 3] *= 0.6; vel[i * 3 + 2] *= 0.6; }
        const k = 1 - life[i] / max[i];
        col[i * 3] = color[0] * 6 * k; col[i * 3 + 1] = (color[1] * 0.6 + 0.5 * k) * 5 * k; col[i * 3 + 2] = color[2] * 5 * k * k;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
  };
}
