// The high-definition picture: a linear HDR render with 4x multisampling, soft shadows, bloom on anything brighter
// than white, filmic tone mapping, then a light finish (vignette, a little grain, a trace of lens fringing).
// The sharpness adapts: it starts at up to 2 device pixels per CSS pixel and steps down only if frames run slow.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/three-0.187/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/three-0.187/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three-0.187/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/three-0.187/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from '../vendor/three-0.187/jsm/postprocessing/ShaderPass.js';
import { HDRLoader } from '../vendor/three-0.187/jsm/loaders/HDRLoader.js';
import { CAPTURE, glowTexture } from './common.js?v=a53535b6';

const Finish = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.42 }, uGrain: { value: 0.028 }, uFringe: { value: 0.0012 }, uFade: { value: 1 }, uWater: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain, uFringe, uFade, uWater; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d, d);
      // under water the picture swims a little, most at the edges, and the fringing is stronger
      vec2 uv = vUv + uWater * (0.0011 + r2 * 0.006) * vec2(sin(vUv.y * 21.0 + uTime * 1.6), cos(vUv.x * 17.0 + uTime * 1.25));
      vec2 off = d * r2 * uFringe * 4.0 * (1.0 + uWater * 1.6);
      vec3 c = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
      c *= 1.0 - uVig * smoothstep(0.12, 0.62, r2) * (1.0 + uWater * 0.35);
      c += (h(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5) * uGrain;
      gl_FragColor = vec4(c * uFade, 1.0);
    }`,
};

export function makeHD(canvas, scene, camera, { bloom = [0.6, 0.72, 0.95], exposure = 1.0 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const small = innerWidth <= 832;
  const forced = Number(new URLSearchParams(location.search).get('dpr')) || 0;
  let dpr = forced || Math.min(devicePixelRatio || 1, small ? 2 : 2);
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(4, 4), bloom[0], bloom[1], bloom[2]);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  const finish = new ShaderPass(Finish);
  composer.addPass(finish);
  if (CAPTURE) finish.uniforms.uGrain.value = 0; // a film encoder turns grain into blocks; the live page keeps it

  let W = 4, H = 4, ema = 16, frames = 0;
  const apply = () => { renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); composer.setPixelRatio(dpr); composer.setSize(W, H); };
  return {
    renderer, composer, bloomPass, finish,
    get dpr() { return dpr; },
    setSize(w, h) { W = Math.max(4, w); H = Math.max(4, h); apply(); },
    render(dt, time) {
      finish.uniforms.uTime.value = time / 1000;
      composer.render();
      if (CAPTURE || forced) return;
      // adaptive sharpness: if frames average slower than about 48 a second, render fewer pixels
      ema += (dt - ema) * 0.05; frames += 1;
      if (frames > 50 && ema > 21 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); frames = 0; ema = 16; apply(); }
    },
  };
}

// Image-based light from a small scene of glowing shapes: gives every glossy surface something real to reflect.
export function bakeEnv(renderer, build) {
  const s = new THREE.Scene();
  build(s, (color, intensity, geo, pos, scale = 1) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos); if (Array.isArray(scale)) m.scale.set(...scale); else m.scale.setScalar(scale);
    s.add(m); return m;
  });
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.03, 0.1, 400).texture;
  pm.dispose();
  return tex;
}

// Real-world light: a photograph of a real room that keeps the full brightness of every lamp and window (an HDRI),
// turned into image-based light. Steel and glossy shells then reflect a real place. Resolves to the light, or rejects
// if the file cannot be had, so each scene keeps the light it was built with.
export const WORKSHOP = new URL('../assets/light/workshop.hdr', import.meta.url).href;
export function loadEnv(renderer, url) {
  return new HDRLoader().loadAsync(url).then((tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromEquirectangular(tex).texture;
    pm.dispose(); tex.dispose();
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
