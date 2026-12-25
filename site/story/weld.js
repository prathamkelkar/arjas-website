// The robotic welding story, one fixed stage scrubbed by the scroll:
//   1 hero       a robot's torch waits at the start of a seam between two steel plates, the arc crackling
//   2 the weld   scrolling drives the torch along the seam; the bead forms behind it, white-hot, then cools
//   3 blueprint  the camera looks straight down; a blueprint of the joint covers the screen, and the pointer
//                (or the scroll, on touch screens) wipes it away to show the weld; three labels pin to the bead
//   4 the ask    the page floods signal orange: help shape the dataset
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three-0.187/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from '../vendor/three-0.187/jsm/environments/RoomEnvironment.js';
import { makeHD, makeSparks } from './hd.js?v=969878f9';
import { clamp, seg, sstep, eio, lerp, calm, narrow, webglOK, storyClock, bindWindows, toScreen, glowTexture, noiseTexture, loop } from './common.js?v=a53535b6';

const root = document.documentElement;
window.__story = true; root.classList.add('story-on');
const track = document.querySelector('.story');
const stage = track.querySelector('.stage');
const ui = stage.querySelector('.ui');
const nav = document.querySelector('.nav');
const clock = storyClock(track);
const windows = bindWindows(ui);
const bar = stage.querySelector('.progress i');
const bp = stage.querySelector('.blueprint');
const hint = stage.querySelector('.wipe-hint');
if (hint && matchMedia('(hover: none)').matches) hint.textContent = 'Scroll to wipe away the blueprint';
if (calm) root.classList.add('calm');

// the page colour, scene by scene: [story position, background, ink]
const STOPS = [[0, '#0a0d13', '#f2f1ed'], [0.14, '#0a0d13', '#f2f1ed'], [0.5, '#150c08', '#f2f1ed'], [0.57, '#0a1a2b', '#f2f1ed'], [0.8, '#0a1a2b', '#f2f1ed'], [0.88, '#ff4f12', '#0d0f12'], [1, '#ff4f12', '#0d0f12']]
  .map(([s, bg, ink]) => [s, new THREE.Color(bg), ink]);
const pageColour = new THREE.Color();
function paint(s) {
  let i = 0;
  while (i < STOPS.length - 2 && s > STOPS[i + 1][0]) i++;
  const t = sstep(seg(s, STOPS[i][0], STOPS[i + 1][0]));
  pageColour.copy(STOPS[i][1]).lerp(STOPS[i + 1][1], t);
  const ink = t < 0.5 ? STOPS[i][2] : STOPS[i + 1][2];
  stage.style.setProperty('--stage-ink', ink); if (nav) nav.style.setProperty('--stage-ink', ink);
  stage.style.setProperty('--stage-bg', `#${pageColour.getHexString()}`);
  return pageColour;
}

const pointer = { x: innerWidth / 2, y: innerHeight / 2, on: false };
stage.addEventListener('pointermove', (e) => { const r = stage.getBoundingClientRect(); pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.on = true; });
stage.addEventListener('pointerleave', () => { pointer.on = false; });
const bpWindow = (s) => sstep(seg(s, 0.55, 0.6)) * (1 - sstep(seg(s, 0.8, 0.84)));
const wipeR = (s, W, H) => sstep(seg(s, 0.63, 0.78)) * Math.hypot(W, H);

if (!webglOK()) {
  root.classList.add('no-gl');
  stage.querySelector('canvas.gl').remove();
  if (bp) bp.remove();
  loop((dt) => { const s = clock.tick(dt); windows(s); paint(s); if (bar) bar.style.width = `${s * 100}%`; });
} else start();

function start() {
  const canvas = stage.querySelector('canvas.gl');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0d13);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 100);
  const hd = makeHD(canvas, scene, camera, { bloom: [0.34, 0.6, 1.0], exposure: 1.0 });
  { const pm = new THREE.PMREMGenerator(hd.renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
  scene.environmentIntensity = 0.42;
  const key = new THREE.DirectionalLight(0xffffff, 1.25); key.position.set(-5, 9, 6);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 1, far: 30 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  scene.add(key);

  // Two steel plates with a narrow gap: the seam runs along x. Brushed steel: fine streaks along the plate.
  const streak = noiseTexture(512, 5, 5); streak.repeat.set(1.2, 46);
  const steel = new THREE.MeshStandardMaterial({ color: 0x9da3ab, metalness: 0.92, roughness: 0.4, bumpMap: streak, bumpScale: 0.35, roughnessMap: streak });
  const PL = 7.2, PT = 0.32, PW = 2.3, GAP = 0.06;
  for (const sz of [-1, 1]) { const p = new THREE.Mesh(new RoundedBoxGeometry(PL, PT, PW, 4, 0.025), steel); p.position.set(0, PT / 2, sz * (PW / 2 + GAP)); p.receiveShadow = true; p.castShadow = true; scene.add(p); }
  const TOP = PT, X0 = -3.0, X1 = 3.0;

  // The bead: overlapping ripples. A metal layer, plus a glow layer whose colour is the heat left behind.
  const NB = 220;
  const rip = new THREE.SphereGeometry(0.15, 28, 16);
  const beadMetal = new THREE.InstancedMesh(rip, new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.8, roughness: 0.3 }), NB);
  const beadGlow = new THREE.InstancedMesh(rip, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), NB);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < NB; i++) {
    const x = lerp(X0, X1, i / (NB - 1));
    q.setFromEuler(new THREE.Euler(0, (Math.random() - 0.5) * 0.15, 0));
    mtx.compose(ps.set(x, TOP + 0.005, 0), q, sc.set(1.0, 0.62, 1.55));
    beadMetal.setMatrixAt(i, mtx); beadGlow.setMatrixAt(i, mtx);
    const u = i / (NB - 1); beadMetal.setColorAt(i, col.setHSL(lerp(0.11, 0.58, sstep(u)), 0.16, 0.5 + (i % 2 ? 0.03 : 0)));
    beadGlow.setColorAt(i, col.setRGB(0, 0, 0));
  }
  beadMetal.count = 0; beadGlow.count = 0; beadMetal.receiveShadow = true; beadMetal.castShadow = true;
  scene.add(beadMetal, beadGlow);

  // The torch on a robot's wrist: white shells, orange joints, a graphite nozzle and a copper contact tip.
  const torch = new THREE.Group(); scene.add(torch);
  const shell = new THREE.MeshPhysicalMaterial({ color: 0xf5f4f0, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 });
  const joint = new THREE.MeshPhysicalMaterial({ color: 0xff4f12, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.18 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x1c1f25, roughness: 0.34, metalness: 0.85 });
  const copper = new THREE.MeshStandardMaterial({ color: 0xc8794a, roughness: 0.3, metalness: 1 });
  const add = (geo, mat, pos, rot) => { const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); m.castShadow = true; m.receiveShadow = true; torch.add(m); return m; };
  const HP = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.03, 0.026, 0.14, 24), copper, [0, 0.11, 0]);
  add(new THREE.CylinderGeometry(0.13, 0.085, 0.5, 64), metal, [0, 0.42, 0]);
  add(new THREE.TorusGeometry(0.128, 0.012, 12, 64), copper, [0, 0.66, 0], [HP, 0, 0]);
  add(new THREE.CylinderGeometry(0.11, 0.13, 0.5, 64), metal, [0, 0.92, 0]);
  for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.118, 0.008, 8, 64), metal, [0, 0.76 + i * 0.07, 0], [HP, 0, 0]);
  add(new THREE.CylinderGeometry(0.3, 0.3, 0.56, 72), joint, [0, 1.38, 0], [HP, 0, 0]);
  add(new THREE.CylinderGeometry(0.18, 0.18, 0.6, 48), metal, [0, 1.38, 0], [HP, 0, 0]);
  add(new THREE.CapsuleGeometry(0.27, 1.6, 16, 64), shell, [0, 2.35, 0]);
  add(new THREE.TorusGeometry(0.272, 0.006, 8, 96), metal, [0, 2.1, 0], [HP, 0, 0]);
  add(new THREE.CylinderGeometry(0.4, 0.4, 0.8, 72), joint, [0, 3.35, 0], [HP, 0, 0]);
  add(new THREE.CylinderGeometry(0.24, 0.24, 0.86, 48), metal, [0, 3.35, 0], [HP, 0, 0]);
  add(new THREE.CapsuleGeometry(0.34, 2.0, 16, 64), shell, [-1.05, 3.85, 0], [0, 0, 1.1]);
  // gas hose along the arm
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.05, 1.05, 0.13), new THREE.Vector3(0.22, 1.6, 0.3), new THREE.Vector3(0.1, 2.6, 0.33), new THREE.Vector3(-0.3, 3.5, 0.42)]), 48, 0.03, 12), metal);
  torch.rotation.z = -0.28; // leaning back along the travel: a push angle

  // Arc, flare and sparks at the tip
  const arc = new THREE.PointLight(0xa8dcff, 0, 7, 1.6); scene.add(arc);
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(140,200,255,0.65)'), color: new THREE.Color(1.5, 1.8, 2.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  scene.add(flare);
  const sparks = makeSparks(1800, 0.05);
  scene.add(sparks.points);

  // Labels on the bead in the blueprint view
  const labs = [...ui.querySelectorAll('.lab')].map((el) => ({ el, x: Number(el.dataset.x), line: null, dot: null }));
  const wires = stage.querySelector('.wires');
  labs.forEach((l) => {
    l.line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l.dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); l.dot.setAttribute('r', '3.5');
    wires.append(l.line, l.dot);
  });
  const bpSvg = bp && bp.querySelector('svg');
  const part = (k) => bpSvg.querySelector(`[data-p="${k}"]`);
  const bpParts = bpSvg ? { plateA: part('a'), plateB: part('b'), seam: part('seam'), beadA: part('ba'), beadB: part('bb'), dim: part('dim'), dimT: part('dimt') } : null;

  let W = 1, H = 1;
  const size = () => { W = stage.clientWidth; H = stage.clientHeight; hd.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); wires.setAttribute('viewBox', `0 0 ${W} ${H}`); if (bpSvg) bpSvg.setAttribute('viewBox', `0 0 ${W} ${H}`); };
  size(); addEventListener('resize', size);

  const camPos = new THREE.Vector3(), camAt = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), tip = new THREE.Vector3();
  const P = (x, y, z) => toScreen(w.set(x, y, z), camera, W, H);
  const L3 = (a, b, k1, c, k2, d, k3) => lerp(lerp(lerp(a, b, k1), c, k2), d, k3);
  const poly = (pts) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const setLine = (el, a, b) => { el.setAttribute('x1', a.x); el.setAttribute('y1', a.y); el.setAttribute('x2', b.x); el.setAttribute('y2', b.y); };

  loop((dt, now) => {
    const s = clock.tick(dt);
    const sm = narrow();
    windows(s);
    scene.background.copy(paint(s));
    if (bar) bar.style.width = `${(s * 100).toFixed(2)}%`;
    hd.finish.uniforms.uFade.value = calm ? 1 : sstep(clamp(now / 900));

    // Torch travel: from the start of the seam to its end over the weld scene
    const run = eio(seg(s, 0.15, 0.55));
    const tx = lerp(X0 - 0.05, X1, run);
    torch.position.set(tx, TOP + 0.04, 0);
    tip.set(tx + 0.03, TOP + 0.03, 0);

    // Bead up to the torch, glowing with the heat left behind it
    const n = Math.max(0, Math.min(NB, Math.floor(((tx - X0) / (X1 - X0)) * NB)));
    beadMetal.count = n; beadGlow.count = n;
    const live = s > 0.12 && s < 0.6;
    for (let i = Math.max(0, n - 110); i < n; i++) {
      const x = lerp(X0, X1, i / (NB - 1)), d = Math.max(0, tx - x);
      const heat = live ? Math.exp(-d / 0.9) : 0;
      beadGlow.setColorAt(i, col.setRGB(heat * 2.6, Math.pow(heat, 1.7) * 1.5, Math.pow(heat, 4) * 1.0));
    }
    if (!live) for (let i = 0; i < n; i++) beadGlow.setColorAt(i, col.setRGB(0, 0, 0));
    if (beadGlow.instanceColor) beadGlow.instanceColor.needsUpdate = true;

    // The arc burns while the torch is near the plate in the hero and the weld scenes
    const arcOn = s < 0.56;
    const flick = calm ? 1 : 0.7 + Math.random() * 0.6;
    arc.position.copy(tip).y += 0.05; arc.intensity = arcOn ? 2.6 * flick : 0;
    flare.position.copy(tip); flare.visible = arcOn; flare.scale.setScalar((sm ? 0.5 : 0.62) * flick);
    if (arcOn && !calm) sparks.emit(tip, run > 0 && run < 1 ? 24 : 9, 0.85, v.set(-0.3, 1, 0));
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
    key.intensity = lerp(1.25, 0.4, kTop); scene.environmentIntensity = lerp(0.42, 0.16, kTop);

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
        setLine(bpParts.seam, { ...P(-PL / 2 - 0.3, TOP, 0) }, { ...P(PL / 2 + 0.3, TOP, 0) });
        setLine(bpParts.beadA, { ...P(X0, TOP, -0.2) }, { ...P(X1, TOP, -0.2) });
        setLine(bpParts.beadB, { ...P(X0, TOP, 0.2) }, { ...P(X1, TOP, 0.2) });
        const g = { ...P(X0, TOP, zA + 0.5) }, h = { ...P(X1, TOP, zA + 0.5) };
        setLine(bpParts.dim, g, h);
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
      const lw = l.el.offsetWidth;
      const drop = (sm ? [60, 150, 240] : [80, 190, 80])[i];
      const x = clamp(p.x - lw / 2, 12, W - lw - 12), y = p.y + drop;
      l.el.style.visibility = 'visible'; l.el.style.opacity = o; l.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      setLine(l.line, p, { x: p.x, y: y - 8 });
      l.dot.setAttribute('cx', p.x); l.dot.setAttribute('cy', p.y);
      l.line.style.opacity = o; l.dot.style.opacity = o;
    });

    hd.render(dt, now);
  });
}
