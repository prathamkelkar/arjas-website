// The robotic welding story, one fixed stage scrubbed by the scroll:
//   1 hero       a robot's torch waits at the start of a seam between two steel plates, the arc crackling
//   2 the weld   scrolling drives the torch along the seam; the bead forms behind it, white-hot, then cools
//   3 blueprint  the camera looks straight down; a blueprint of the joint covers the screen, and the pointer
//                (or the scroll, on touch screens) wipes it away to show the weld; three labels pin to the bead
//   4 the ask    the page floods signal orange: help shape the dataset
import * as THREE from 'three';
import { clamp, seg, sstep, eio, eout, lerp, calm, narrow, webglOK, storyClock, bindWindows, colourTrack, makeRenderer, studioEnv, toScreen, makeSparks, glowTexture, glowBlend, loop } from './common.js?v=7251207b';

const root = document.documentElement;
const track = document.querySelector('.story');
const stage = track.querySelector('.stage');
const ui = stage.querySelector('.ui');
const clock = storyClock(track);
const windows = bindWindows(ui);
const paint = colourTrack(stage, [
  [0, '#0b0e14', '#f2f1ed'], [0.14, '#0b0e14', '#f2f1ed'], [0.5, '#170d08', '#f2f1ed'], [0.57, '#0a1a2b', '#f2f1ed'],
  [0.8, '#0a1a2b', '#f2f1ed'], [0.88, '#ff4f12', '#0d0f12'], [1, '#ff4f12', '#0d0f12'],
]);
const bar = stage.querySelector('.progress i');
const bp = stage.querySelector('.blueprint');
const hint = stage.querySelector('.wipe-hint');
if (hint && matchMedia('(hover: none)').matches) hint.textContent = 'Scroll to wipe away the blueprint';
if (calm) root.classList.add('calm');

const pointer = { x: innerWidth / 2, y: innerHeight / 2, on: false };
stage.addEventListener('pointermove', (e) => { const r = stage.getBoundingClientRect(); pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.on = true; });
stage.addEventListener('pointerleave', () => { pointer.on = false; });

const bpWindow = (s) => sstep(seg(s, 0.55, 0.6)) * (1 - sstep(seg(s, 0.8, 0.84)));
const wipeR = (s, W, H) => sstep(seg(s, 0.63, 0.78)) * Math.hypot(W, H);

if (!webglOK()) {
  root.classList.add('no-gl');
  stage.querySelector('canvas.gl').remove();
  if (bp) bp.remove();
  loop(() => { const s = clock.tick(16); windows(s); paint(s); if (bar) bar.style.width = `${s * 100}%`; });
} else start();

function start() {
  const canvas = stage.querySelector('canvas.gl');
  const renderer = makeRenderer(canvas);
  const scene = new THREE.Scene();
  scene.environment = studioEnv(renderer);
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 100);
  const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(-4, 8, 5); scene.add(key);

  // Two steel plates with a narrow gap: the seam runs along x.
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.88, roughness: 0.42 });
  const PL = 7.2, PT = 0.32, PW = 2.3, GAP = 0.06;
  const plates = [-1, 1].map((sz) => { const p = new THREE.Mesh(new THREE.BoxGeometry(PL, PT, PW), steel); p.position.set(0, PT / 2, sz * (PW / 2 + GAP)); scene.add(p); return p; });
  const TOP = PT;
  const X0 = -3.0, X1 = 3.0;

  // The bead: overlapping ripples. A metal layer, plus a glow layer whose colour is the heat left behind.
  const NB = 170;
  const rip = new THREE.SphereGeometry(0.15, 20, 10);
  const beadMetal = new THREE.InstancedMesh(rip, new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.75, roughness: 0.3 }), NB);
  const beadGlow = new THREE.InstancedMesh(rip, glowBlend(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })), NB);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < NB; i++) {
    const x = lerp(X0, X1, i / (NB - 1));
    q.setFromEuler(new THREE.Euler(0, (Math.random() - 0.5) * 0.15, 0));
    mtx.compose(ps.set(x, TOP + 0.005, 0), q, sc.set(1.0, 0.62, 1.55));
    beadMetal.setMatrixAt(i, mtx); beadGlow.setMatrixAt(i, mtx);
    // Heat tint on cooled metal: straw near the middle of the run, blue and grey further away (cosmetic)
    const u = i / (NB - 1), ripple = i % 2 ? 0.03 : 0; beadMetal.setColorAt(i, col.setHSL(lerp(0.11, 0.58, sstep(u)), 0.16, 0.5 + ripple));
    beadGlow.setColorAt(i, col.setRGB(0, 0, 0));
  }
  beadMetal.count = 0; beadGlow.count = 0;
  scene.add(beadMetal, beadGlow);

  // The torch: a white robot wrist with an orange joint, a graphite nozzle and a contact tip.
  const torch = new THREE.Group(); scene.add(torch);
  const shell = new THREE.MeshPhysicalMaterial({ color: 0xf4f4f2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.16 });
  const joint = new THREE.MeshPhysicalMaterial({ color: 0xff4f12, roughness: 0.36, clearcoat: 0.7 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.3, metalness: 0.85 });
  const copper = new THREE.MeshStandardMaterial({ color: 0xc8794a, roughness: 0.35, metalness: 0.9 });
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.55, 40), metal); nozzle.position.y = 0.42; torch.add(nozzle);
  const tipM = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.14, 16), copper); tipM.position.y = 0.11; torch.add(tipM);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.5, 40), metal); neck.position.y = 0.92; torch.add(neck);
  const wristJ = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.56, 48), joint); wristJ.rotation.x = Math.PI / 2; wristJ.position.y = 1.38; torch.add(wristJ);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 1.6, 12, 40), shell); arm.position.set(0.0, 2.35, 0); torch.add(arm);
  const elbowJ = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.8, 48), joint); elbowJ.rotation.x = Math.PI / 2; elbowJ.position.y = 3.35; torch.add(elbowJ);
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 2.0, 12, 40), shell); upper.rotation.z = 1.1; upper.position.set(-1.05, 3.85, 0); torch.add(upper);
  torch.rotation.z = -0.28; // leaning back along the travel: a push angle

  // Arc, flare and sparks at the tip
  const arc = new THREE.PointLight(0xa8dcff, 0, 7, 1.6); scene.add(arc);
  const flare = new THREE.Sprite(glowBlend(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(140,200,255,0.65)') })));
  scene.add(flare);
  const sparks = makeSparks(1600, 0.07);
  scene.add(sparks.points);

  // Labels on the bead in the blueprint view
  const labs = [...ui.querySelectorAll('.lab')].map((el) => ({ el, x: Number(el.dataset.x), line: null, dot: null }));
  const wires = stage.querySelector('.wires');
  labs.forEach((l) => {
    l.line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l.dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); l.dot.setAttribute('r', '3.5');
    wires.append(l.line, l.dot);
  });

  // Blueprint: lines drawn from the same 3D points, so the drawing sits exactly on the weld
  const bpSvg = bp && bp.querySelector('svg');
  const bpParts = bpSvg ? {
    plateA: bpSvg.querySelector('[data-p="a"]'), plateB: bpSvg.querySelector('[data-p="b"]'), seam: bpSvg.querySelector('[data-p="seam"]'),
    beadA: bpSvg.querySelector('[data-p="ba"]'), beadB: bpSvg.querySelector('[data-p="bb"]'), dim: bpSvg.querySelector('[data-p="dim"]'), dimT: bpSvg.querySelector('[data-p="dimt"]'),
  } : null;

  let W = 1, H = 1;
  const size = () => { W = stage.clientWidth; H = stage.clientHeight; renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); wires.setAttribute('viewBox', `0 0 ${W} ${H}`); if (bpSvg) bpSvg.setAttribute('viewBox', `0 0 ${W} ${H}`); };
  size(); addEventListener('resize', size);

  const camPos = new THREE.Vector3(), camAt = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), tip = new THREE.Vector3();
  const P = (x, y, z) => toScreen(w.set(x, y, z), camera, W, H);
  const L3 = (a, b, k1, c, k2, d, k3) => lerp(lerp(lerp(a, b, k1), c, k2), d, k3);
  const poly = (pts) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  loop((dt, now) => {
    const s = clock.tick(dt);
    const t = now / 1000;
    const sm = narrow();
    windows(s); paint(s);
    if (bar) bar.style.width = `${(s * 100).toFixed(2)}%`;

    // Torch travel: from the start of the seam to its end over the weld scene
    const run = eio(seg(s, 0.15, 0.55));
    const tx = lerp(X0 - 0.05, X1, run);
    torch.position.set(tx, TOP + 0.04, 0);
    torch.updateMatrixWorld(true);
    tip.set(tx + 0.03, TOP + 0.03, 0);

    // Bead up to the torch, glowing with the heat left behind it
    const n = Math.max(0, Math.min(NB, Math.floor(((tx - X0) / (X1 - X0)) * NB)));
    beadMetal.count = n; beadGlow.count = n;
    const live = s > 0.12 && s < 0.6;
    for (let i = Math.max(0, n - 90); i < n; i++) {
      const x = lerp(X0, X1, i / (NB - 1)), d = Math.max(0, tx - x);
      const heat = live ? Math.exp(-d / 0.9) : 0;
      col.setRGB(heat * 1.6, Math.pow(heat, 1.7) * 1.1, Math.pow(heat, 4) * 0.9);
      beadGlow.setColorAt(i, col);
    }
    if (!live) for (let i = 0; i < n; i++) beadGlow.setColorAt(i, col.setRGB(0, 0, 0));
    if (beadGlow.instanceColor) beadGlow.instanceColor.needsUpdate = true;

    // The arc burns while the torch is near the plate in the hero and the weld scenes
    const arcOn = s < 0.56 && !calm;
    const flick = 0.7 + Math.random() * 0.6;
    arc.position.copy(tip).y += 0.05; arc.intensity = arcOn ? 5 * flick : 0;
    flare.position.copy(tip); flare.visible = arcOn || (calm && s < 0.56); flare.scale.setScalar((sm ? 1.1 : 1.4) * (calm ? 1 : flick));
    if (arcOn) sparks.emit(tip, run > 0 && run < 1 ? 22 : 8, 0.85, v.set(-0.3, 1, 0));
    sparks.step(dt / 1000, TOP);

    // Camera: low and close at the start, tracking the torch, then straight down for the blueprint, then back out
    const kTrack = eio(seg(s, 0.1, 0.2)) * (1 - eio(seg(s, 0.53, 0.6)));
    const kTop = eio(seg(s, 0.53, 0.6)) * (1 - eio(seg(s, 0.8, 0.88)));
    const kEnd = eio(seg(s, 0.8, 0.9));
    camAt.set(sm ? -3.1 : -5.2, sm ? 0.9 : 0.6, 0); camPos.set(camAt.x + (sm ? 0.6 : 1.4), sm ? 3.4 : 2.6, sm ? 9.5 : 7.6);
    camPos.lerp(v.set(tx + (sm ? 1.2 : 2.2), sm ? 2.0 : 1.5, sm ? 5.5 : 4.0), kTrack); camAt.lerp(w.set(tx - 0.3, 0.25, 0), kTrack);
    camPos.lerp(v.set(0, sm ? 15 : 8.6, 0.001), kTop); camAt.lerp(w.set(0, 0, 0), kTop);
    camPos.lerp(v.set(sm ? 3 : 5.2, sm ? 6.5 : 4.4, sm ? 11 : 7.4), kEnd); camAt.lerp(w.set(sm ? 0.6 : 1.4, 0.2, 0), kEnd);
    camera.position.copy(camPos); camera.lookAt(camAt);
    const shY = sm ? L3(0.24, 0.06, kTrack, 0, kTop, 0.24, kEnd) : 0;
    camera.setViewOffset(W, H, 0, shY * H, W, H);
    torch.visible = kTop < 0.98;

    // Blueprint overlay: aligned to the plates, wiped by the pointer and the scroll
    if (bp) {
      const o = bpWindow(s);
      bp.style.opacity = o; bp.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      if (o > 0.01 && bpParts) {
        const hover = pointer.on && !sm ? 150 : 0;
        const r = Math.max(hover, wipeR(s, W, H));
        const cx = pointer.on && !sm ? pointer.x : W / 2, cy = pointer.on && !sm ? pointer.y : H / 2;
        bp.style.setProperty('--r', `${r.toFixed(0)}px`); bp.style.setProperty('--mx', `${cx}px`); bp.style.setProperty('--my', `${cy}px`);
        const zA = PW + GAP, zB = GAP;
        bpParts.plateA.setAttribute('points', poly([P(-PL / 2, TOP, -zA), P(PL / 2, TOP, -zA), P(PL / 2, TOP, -zB), P(-PL / 2, TOP, -zB)]));
        bpParts.plateB.setAttribute('points', poly([P(-PL / 2, TOP, zB), P(PL / 2, TOP, zB), P(PL / 2, TOP, zA), P(-PL / 2, TOP, zA)]));
        const a = P(-PL / 2 - 0.3, TOP, 0), b = P(PL / 2 + 0.3, TOP, 0);
        bpParts.seam.setAttribute('x1', a.x); bpParts.seam.setAttribute('y1', a.y); bpParts.seam.setAttribute('x2', b.x); bpParts.seam.setAttribute('y2', b.y);
        const c = P(X0, TOP, -0.2), d = P(X1, TOP, -0.2), e = P(X0, TOP, 0.2), f = P(X1, TOP, 0.2);
        bpParts.beadA.setAttribute('x1', c.x); bpParts.beadA.setAttribute('y1', c.y); bpParts.beadA.setAttribute('x2', d.x); bpParts.beadA.setAttribute('y2', d.y);
        bpParts.beadB.setAttribute('x1', e.x); bpParts.beadB.setAttribute('y1', e.y); bpParts.beadB.setAttribute('x2', f.x); bpParts.beadB.setAttribute('y2', f.y);
        const g = P(X0, TOP, zA + 0.5), h = P(X1, TOP, zA + 0.5);
        bpParts.dim.setAttribute('x1', g.x); bpParts.dim.setAttribute('y1', g.y); bpParts.dim.setAttribute('x2', h.x); bpParts.dim.setAttribute('y2', h.y);
        bpParts.dimT.setAttribute('x', (g.x + h.x) / 2); bpParts.dimT.setAttribute('y', g.y + 22);
      }
    }
    if (hint) { const o = sstep(seg(s, 0.6, 0.63)) * (1 - sstep(seg(s, 0.72, 0.76))); hint.style.opacity = o; hint.style.visibility = o < 0.01 ? 'hidden' : 'visible'; }

    // Labels pinned to the bead (blueprint view)
    const show = sstep(seg(s, 0.64, 0.7)) * (1 - sstep(seg(s, 0.79, 0.83)));
    labs.forEach((l, i) => {
      const o = show * sstep(seg(s, 0.64 + i * 0.02, 0.69 + i * 0.02));
      if (o < 0.01) { l.el.style.visibility = 'hidden'; l.line.style.opacity = 0; l.dot.style.opacity = 0; return; }
      const p = P(l.x * (sm ? 0.55 : 1), TOP + 0.05, 0);
      const lw = l.el.offsetWidth, lh = l.el.offsetHeight;
      const up = false, drop = (sm ? [60, 150, 240] : [80, 190, 80])[i];
      const x = clamp(p.x - lw / 2, 12, W - lw - 12), y = p.y + drop;
      l.el.style.visibility = 'visible'; l.el.style.opacity = o; l.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      l.line.setAttribute('x1', p.x); l.line.setAttribute('y1', p.y); l.line.setAttribute('x2', p.x); l.line.setAttribute('y2', up ? y + lh + 8 : y - 8);
      l.dot.setAttribute('cx', p.x); l.dot.setAttribute('cy', p.y);
      l.line.style.opacity = o; l.dot.style.opacity = o;
    });

    renderer.render(scene, camera);
  });
}
