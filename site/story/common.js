// Shared pieces of the scroll stories: maths helpers, the scroll clock, scene windows for the type and the animation
// loop. Every effect reads one smoothed value, s (0 at the top of the story, 1 at its end), so scrolling back up
// plays everything in reverse.
import * as THREE from 'three';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const seg = (v, a, b) => clamp((v - a) / (b - a));
export const sstep = (t) => t * t * (3 - 2 * t);
export const eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const eout = (t) => 1 - Math.pow(1 - t, 3);
export const lerp = (a, b, t) => a + (b - a) * t;
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const narrow = () => innerWidth <= 832;
// ?capture in the address stops the clock and the loop: a recorder then steps the story frame by frame
// (window.__setS(position), window.__step(seconds)), so a preview film is exact at any frame rate.
export const CAPTURE = new URLSearchParams(location.search).has('capture');

export function webglOK() {
  try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2')); } catch { return false; }
}

// The scroll clock: s follows the scroll with a critically damped spring (none under reduced motion), so the film
// glides to a stop instead of stepping with the wheel.
export function storyClock(track) {
  let goal = 0, s = 0, vel = 0, forced = null;
  const read = () => {
    const r = track.getBoundingClientRect(), len = track.offsetHeight - innerHeight;
    goal = len > 0 ? clamp(-r.top / len) : 0;
  };
  addEventListener('scroll', read, { passive: true });
  addEventListener('resize', read);
  read(); s = goal;
  if (CAPTURE) window.__setS = (v) => { forced = v; };
  return {
    get s() { return s; },
    tick(dt) {
      if (forced !== null) { s = forced; return s; }
      if (calm) { s = goal; return s; }
      // spring towards the goal: stiffness 60, critical damping, stepped in small slices for stability
      let h = Math.min(dt, 50) / 1000;
      while (h > 0) { const d = Math.min(h, 0.008); const a = 60 * (goal - s) - 15.5 * vel; vel += a * d; s += vel * d; h -= d; }
      if (Math.abs(goal - s) < 1e-5 && Math.abs(vel) < 1e-5) { s = goal; vel = 0; }
      return s;
    },
    to(p) { const top = track.getBoundingClientRect().top + scrollY; scrollTo({ top: top + p * (track.offsetHeight - innerHeight), behavior: calm ? 'auto' : 'smooth' }); },
  };
}

// Type windows: data-win="in0,in1,out0,out1" on any element. Opacity rises over in0→in1 and falls over out0→out1,
// with a short lift and a blur that clears, so every line arrives and leaves with the scroll.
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
      w.el.style.translate = `0 ${((1 - i) * 30 - o * 30).toFixed(1)}px`;
      w.el.style.filter = op > 0.98 || calm ? 'none' : `blur(${((1 - op) * 10).toFixed(1)}px)`;
    }
  };
}

// World point → stage pixels.
const tmp = new THREE.Vector3();
export function toScreen(v, camera, w, h) {
  tmp.copy(v).project(camera);
  return { x: (tmp.x * 0.5 + 0.5) * w, y: (-tmp.y * 0.5 + 0.5) * h, behind: tmp.z > 1 };
}

// A soft round glow texture for sprites.
export function glowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,170,90,0.55)', size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), h = size / 2, gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, inner); gr.addColorStop(0.16, mid); gr.addColorStop(0.5, mid.replace(/[\d.]+\)$/, '0.08)')); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Tileable grey noise as a texture: used for bump and roughness, so painted and metal surfaces are not perfectly flat.
export function noiseTexture(size = 512, octaves = 4, seed = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), d = img.data;
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const layers = [];
  for (let o = 0; o < octaves; o++) { const n = 8 << o, grid = new Float32Array(n * n); for (let i = 0; i < grid.length; i++) grid[i] = rnd(); layers.push({ n, grid }); }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0, amp = 0.5, tot = 0;
    for (const { n, grid } of layers) {
      const fx = (x / size) * n, fy = (y / size) * n, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = grid[(y0 % n) * n + (x0 % n)], b = grid[(y0 % n) * n + ((x0 + 1) % n)], c2 = grid[((y0 + 1) % n) * n + (x0 % n)], e = grid[((y0 + 1) % n) * n + ((x0 + 1) % n)];
      v += amp * lerp(lerp(a, b, sx), lerp(c2, e, sx), sy); tot += amp; amp *= 0.5;
    }
    const k = (y * size + x) * 4, val = Math.round((v / tot) * 255);
    d[k] = d[k + 1] = d[k + 2] = val; d[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

// One animation loop that stops while the tab is hidden. fn(dt ms, time ms since the page started).
export function loop(fn) {
  if (CAPTURE) {
    let last = 0;
    window.__step = (t) => { const dt = Math.max(0, (t - last) * 1000) || 16.7; last = t; fn(dt, t * 1000); };
    window.__ready = true;
    return;
  }
  let last = performance.now(); const t0 = last;
  const f = (now) => { const dt = Math.min(50, now - last); last = now; if (!document.hidden) fn(dt, now - t0); requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
