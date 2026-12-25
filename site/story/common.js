// Shared pieces of the scroll stories: maths helpers, the scroll clock, scene windows for the type, the page colour
// track, and the renderer. Every effect reads one smoothed value, s (0 at the top of the story, 1 at its end), so
// scrolling back up plays everything in reverse.
import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js?v=1592f672';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const seg = (v, a, b) => clamp((v - a) / (b - a));
export const sstep = (t) => t * t * (3 - 2 * t);
export const eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const eout = (t) => 1 - Math.pow(1 - t, 3);
export const lerp = (a, b, t) => a + (b - a) * t;
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const narrow = () => innerWidth <= 832;

export function webglOK() {
  try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

// The scroll clock: s follows the scroll with an exponential glide (none under reduced motion).
export function storyClock(track) {
  let goal = 0, s = 0;
  const read = () => {
    const r = track.getBoundingClientRect(), len = track.offsetHeight - innerHeight;
    goal = len > 0 ? clamp(-r.top / len) : 0;
  };
  addEventListener('scroll', read, { passive: true });
  addEventListener('resize', read);
  read(); s = goal;
  return {
    get s() { return s; },
    tick(dt) { s = calm ? goal : s + (goal - s) * (1 - Math.exp(-dt / 140)); if (Math.abs(goal - s) < 1e-5) s = goal; return s; },
    // scroll the page so the story sits at story position p
    to(p) { const top = track.getBoundingClientRect().top + scrollY; scrollTo({ top: top + p * (track.offsetHeight - innerHeight), behavior: calm ? 'auto' : 'smooth' }); },
  };
}

// Type windows: data-win="in0,in1,out0,out1" on any element. Opacity rises over in0→in1 and falls over out0→out1,
// with a short lift, so every line arrives and leaves with the scroll.
export function bindWindows(root) {
  const els = [...root.querySelectorAll('[data-win]')].map((el) => {
    const [a, b, c, d] = el.dataset.win.split(',').map(Number);
    return { el, a, b, c, d, last: -1 };
  });
  return (s) => {
    for (const w of els) {
      const i = sstep(seg(s, w.a, w.b)), o = sstep(seg(s, w.c, w.d));
      const op = i * (1 - o);
      if (Math.abs(op - w.last) < 0.002) continue;
      w.last = op;
      w.el.style.opacity = op.toFixed(3);
      w.el.style.visibility = op < 0.01 ? 'hidden' : 'visible';
      w.el.style.translate = `0 ${((1 - i) * 26 - o * 26).toFixed(1)}px`;
    }
  };
}

// The page colour: a list of [s, '#rrggbb', '#ink'] stops. Returns the colour at s and writes it to the stage.
export function colourTrack(stage, stops) {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const st = stops.map(([s, bg, ink]) => [s, rgb(bg), ink]);
  const nav = document.querySelector('.nav');
  return (s) => {
    let i = 0;
    while (i < st.length - 2 && s > st[i + 1][0]) i++;
    const [s0, c0, k0] = st[i], [s1, c1, k1] = st[i + 1];
    const t = sstep(seg(s, s0, s1));
    const c = c0.map((v, k) => Math.round(lerp(v, c1[k], t)));
    const ink = t < 0.5 ? k0 : k1;
    stage.style.setProperty('--stage-bg', `rgb(${c.join(' ')})`);
    stage.style.setProperty('--stage-ink', ink);
    if (nav) nav.style.setProperty('--stage-ink', ink);
    return c;
  };
}

export function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.setClearColor(0x000000, 0);
  return r;
}

export function studioEnv(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return tex;
}

// World point → stage pixels.
const tmp = new THREE.Vector3();
export function toScreen(v, camera, w, h) {
  tmp.copy(v).project(camera);
  return { x: (tmp.x * 0.5 + 0.5) * w, y: (-tmp.y * 0.5 + 0.5) * h, behind: tmp.z > 1 };
}

// Light that adds to whatever is behind the canvas (the page colour shows through a transparent canvas): add colour,
// never write alpha, so glows read as light on any background instead of dark specks.
export function glowBlend(mat) {
  mat.blending = THREE.CustomBlending;
  mat.blendEquation = THREE.AddEquation; mat.blendSrc = THREE.SrcAlphaFactor; mat.blendDst = THREE.OneFactor;
  mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor;
  mat.transparent = true; mat.depthWrite = false;
  return mat;
}

// A soft round glow texture for sprites and sparks.
export function glowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,170,90,0.55)') {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(0.18, mid); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Sparks: a pool of points thrown from an emitter, falling under gravity, drawn additively.
export function makeSparks(count = 700, size = 0.06) {
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3), life = new Float32Array(count), max = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = glowBlend(new THREE.PointsMaterial({ size, map: glowTexture('rgba(255,255,255,1)', 'rgba(255,190,120,0.6)'), vertexColors: true, sizeAttenuation: true }));
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  let head = 0;
  for (let i = 0; i < count; i++) { life[i] = 1; max[i] = 1; pos[i * 3 + 1] = -999; }
  return {
    points,
    emit(origin, n, spread = 1, up = new THREE.Vector3(0, 1, 0)) {
      for (let k = 0; k < n; k++) {
        const i = head; head = (head + 1) % count;
        pos[i * 3] = origin.x; pos[i * 3 + 1] = origin.y; pos[i * 3 + 2] = origin.z;
        const a = Math.random() * Math.PI * 2, r = Math.random() * spread, sp = 1.5 + Math.random() * 4.5;
        vel[i * 3] = (Math.cos(a) * r + up.x) * sp; vel[i * 3 + 1] = (Math.abs(up.y) * 0.6 + Math.random() * 0.9) * sp; vel[i * 3 + 2] = (Math.sin(a) * r + up.z) * sp;
        life[i] = 0; max[i] = 0.25 + Math.random() * 0.8;
      }
    },
    step(dt, floorY = -Infinity) {
      for (let i = 0; i < count; i++) {
        if (life[i] >= max[i]) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
        life[i] += dt;
        vel[i * 3 + 1] -= 9.8 * dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (pos[i * 3 + 1] < floorY) { pos[i * 3 + 1] = floorY; vel[i * 3 + 1] *= -0.3; vel[i * 3] *= 0.6; vel[i * 3 + 2] *= 0.6; }
        const k = 1 - life[i] / max[i];
        col[i * 3] = 1.0 * k; col[i * 3 + 1] = (0.45 + 0.5 * k) * k; col[i * 3 + 2] = 0.18 * k * k;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
  };
}

// One animation loop that stops while the tab is hidden.
export function loop(fn) {
  let last = performance.now();
  const f = (now) => { const dt = Math.min(50, now - last); last = now; if (!document.hidden) fn(dt, now); requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
