// The robotic welding story, one fixed stage scrubbed by the scroll:
//   1 hero       on a dark welding table, a robot's torch waits at the start of a seam between two steel plates
//   2 the weld   scrolling drives the torch along the seam; wire feeds into a molten pool and the bead swells up out
//                of it, white-hot, then sets and cools, and the steel beside it takes its heat colours
//   3 blueprint  the torch lifts away and the camera looks straight down; a blueprint of the joint covers the screen
//                and marks a flaw the eye cannot see; the pointer (or the scroll, on touch screens) wipes it away to
//                show the weld, which looks sound; three notes pin to the bead
//   4 the ask    the camera pulls back over the finished weld: help shape the dataset
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three-0.187/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from '../vendor/three-0.187/jsm/environments/RoomEnvironment.js';
import { makeHD, makeSparks, loadEnv, WORKSHOP } from './hd.js?v=96a1cace';
import { clamp, seg, sstep, eio, lerp, calm, narrow, webglOK, storyClock, bindWindows, toScreen, glowTexture, loop, CAPTURE } from './common.js?v=9b2a15b7';

const root = document.documentElement;
window.__story = true; root.classList.add('story-on');
const track = document.querySelector('.story');
const stage = track.querySelector('.stage');
const ui = stage.querySelector('.ui');
const clock = storyClock(track);
const windows = bindWindows(ui);
const bar = stage.querySelector('.progress i');
const bp = stage.querySelector('.blueprint');
const hint = stage.querySelector('.wipe-hint');
if (hint && matchMedia('(hover: none)').matches) hint.textContent = 'Scroll to wipe away the blueprint';
if (calm) root.classList.add('calm');

// the page colour, scene by scene: [story position, background]. It ends on the colour of the sections below.
const STOPS = [[0, '#07090d'], [0.14, '#07090d'], [0.5, '#110a07'], [0.57, '#0a1a2b'], [0.8, '#0a1a2b'], [0.9, '#0c0e12'], [1, '#0c0e12']].map(([s, bg]) => [s, new THREE.Color(bg)]);
const pageColour = new THREE.Color();
function paint(s) {
  let i = 0;
  while (i < STOPS.length - 2 && s > STOPS[i + 1][0]) i++;
  pageColour.copy(STOPS[i][1]).lerp(STOPS[i + 1][1], sstep(seg(s, STOPS[i][0], STOPS[i + 1][0])));
  stage.style.setProperty('--stage-bg', `#${pageColour.getHexString()}`);
  return pageColour;
}

const pointer = { x: innerWidth / 2, y: innerHeight / 2, on: false };
stage.addEventListener('pointermove', (e) => { const r = stage.getBoundingClientRect(); pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.on = true; });
stage.addEventListener('pointerleave', () => { pointer.on = false; });
const bpWindow = (s) => sstep(seg(s, 0.555, 0.6)) * (1 - sstep(seg(s, 0.8, 0.84)));
const wipeR = (s, W, H) => sstep(seg(s, 0.66, 0.79)) * Math.hypot(W, H);

if (!webglOK()) {
  root.classList.add('no-gl');
  stage.querySelector('canvas.gl').remove();
  if (bp) bp.remove();
  loop((dt) => { const s = clock.tick(dt); windows(s); paint(s); if (bar) bar.style.width = `${s * 100}%`; });
} else start();

// Brushed steel: long fine streaks along the plate, drawn once at full size so it never shimmers.
function brushed() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, 1024, 1024);
  let r = 11; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 2600; i++) {
    const y = rnd() * 1024, x = rnd() * 1024, len = 200 + rnd() * 900, v = 110 + rnd() * 60;
    g.strokeStyle = `rgba(${v},${v},${v},${0.1 + rnd() * 0.25})`; g.lineWidth = 0.6 + rnd() * 1.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (rnd() - 0.5) * 3); g.stroke();
    if (x + len > 1024) { g.beginPath(); g.moveTo(x - 1024, y); g.lineTo(x + len - 1024, y); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t;
}
// The welding table: a matt slab with a grid of fixture holes.
function tableTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#0a0a0a'; g.beginPath(); g.arc(128, 128, 34, 0, 7); g.fill();
  g.strokeStyle = '#9a9a9a'; g.lineWidth = 4; g.beginPath(); g.arc(128, 128, 38, 0, 7); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t;
}

const ENV_TURN = 4.7, ENV_GAIN = 2.2; // which way the machine shop faces, and how strongly the steel reflects it

function start() {
  const canvas = stage.querySelector('canvas.gl');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07090d);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 100);
  const hd = makeHD(canvas, scene, camera, { bloom: [0.3, 0.55, 1.0], exposure: 1.0 });
  { const pm = new THREE.PMREMGenerator(hd.renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
  scene.environmentIntensity = 0.3;
  // what the steel reflects: a real machine shop, once its light has loaded; until then (or if it never does) the
  // plain studio above stands in
  let envGain = 1;
  const realLight = loadEnv(hd.renderer, WORKSHOP).then((env) => { scene.environment = env; scene.environmentRotation.y = ENV_TURN; envGain = ENV_GAIN; }).catch(() => {});
  const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(-5, 9, 6);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -7, right: 7, top: 5, bottom: -5, near: 1, far: 30 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  const rim = new THREE.DirectionalLight(0xff8a4a, 0.5); rim.position.set(6, 3, -6);
  scene.add(key, rim);

  // ---------- Table and plates ----------
  const holes = tableTexture(); holes.repeat.set(26, 14);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(26, 14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x23262b, map: holes, metalness: 0.6, roughness: 0.62 }));
  table.receiveShadow = true; scene.add(table);
  const streak = brushed(); streak.repeat.set(1, 1);
  const steel = new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.9, roughness: 0.5, bumpMap: streak, bumpScale: 0.25, roughnessMap: streak });
  const PL = 7.2, PT = 0.3, PW = 2.2, GAP = 0.05;
  for (const sz of [-1, 1]) { const p = new THREE.Mesh(new RoundedBoxGeometry(PL, PT, PW, 4, 0.02), steel); p.position.set(0, PT / 2, sz * (PW / 2 + GAP)); p.receiveShadow = true; p.castShadow = true; scene.add(p); }
  const TOP = PT, X0 = -3.0, X1 = 3.0;

  // heat colours on the steel beside the weld: straw, purple, blue, appearing behind the torch
  const heatU = { uX: { value: X0 }, uGain: { value: 1 } };
  const heat = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 0.3, 1.5).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: heatU, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uX, uGain; varying vec3 vP;
      void main(){ float d = abs(vP.z);
        vec3 c = mix(vec3(0.5, 0.36, 0.12), vec3(0.3, 0.14, 0.34), smoothstep(0.16, 0.32, d));
        c = mix(c, vec3(0.1, 0.2, 0.5), smoothstep(0.3, 0.5, d));
        float a = smoothstep(0.6, 0.36, d) * smoothstep(0.1, 0.19, d) * 0.4;
        a *= 1.0 - smoothstep(uX - 0.5, uX + 0.1, vP.x);
        a *= smoothstep(-3.2, -2.9, vP.x) * (1.0 - smoothstep(2.95, 3.15, vP.x));
        gl_FragColor = vec4(c, a * uGain); }`,
  }));
  heat.position.set(0, TOP + 0.002, 0); scene.add(heat);

  // ---------- The bead: overlapping ripples, leaning into each other like a stack of coins ----------
  const NB = 240;
  const rip = new THREE.SphereGeometry(1, 28, 16);
  const beadMetal = new THREE.InstancedMesh(rip, new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.88, roughness: 0.36 }), NB);
  const beadGlow = new THREE.InstancedMesh(rip, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), NB);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color(), eu = new THREE.Euler();
  let seed = 5; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const RIP = [];
  for (let i = 0; i < NB; i++) {
    const u = i / (NB - 1), x = lerp(X0, X1, u);
    const end = Math.min(1, Math.min(i, NB - 1 - i) / 6) * 0.35 + 0.65;
    q.setFromEuler(eu.set(0, (rnd() - 0.5) * 0.12, -0.5));
    mtx.compose(ps.set(x, TOP + 0.004, (rnd() - 0.5) * 0.012), q, sc.set(0.1, 0.05 * end, (0.15 + rnd() * 0.012) * end));
    RIP.push({ p: ps.clone(), q: q.clone(), s: sc.clone() });
    beadMetal.setMatrixAt(i, mtx); beadGlow.setMatrixAt(i, mtx);
    const l = 0.56 + rnd() * 0.07; beadMetal.setColorAt(i, col.setRGB(l, l * 1.01, l * 1.04));
    beadGlow.setColorAt(i, col.setRGB(0, 0, 0));
  }
  beadMetal.count = 0; beadGlow.count = 0; beadMetal.receiveShadow = true; beadMetal.castShadow = true;
  beadMetal.frustumCulled = false; beadGlow.frustumCulled = false; // their size is measured once, while empty, so they must never be culled
  scene.add(beadMetal, beadGlow);

  // ---------- The torch on a robot's wrist: a graphite nozzle and copper tip, white shells, dark joints with a thin
  // orange ring. The arm rises away to the right, ahead of the travel. ----------
  const torch = new THREE.Group(); scene.add(torch);
  const shell = new THREE.MeshPhysicalMaterial({ color: 0xf2f1ed, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.14 });
  const accent = new THREE.MeshPhysicalMaterial({ color: 0xff4f12, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.18 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x191c21, roughness: 0.36, metalness: 0.85 });
  const copper = new THREE.MeshStandardMaterial({ color: 0xc8794a, roughness: 0.3, metalness: 1 });
  const add = (geo, mat, pos, rot) => { const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); m.castShadow = true; m.receiveShadow = true; torch.add(m); return m; };
  const HP = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.03, 0.024, 0.14, 24), copper, [0, 0.11, 0]);
  add(new THREE.CylinderGeometry(0.125, 0.08, 0.5, 64), metal, [0, 0.42, 0]);
  add(new THREE.TorusGeometry(0.124, 0.011, 12, 64), copper, [0, 0.66, 0], [HP, 0, 0]);
  add(new THREE.CylinderGeometry(0.105, 0.125, 0.5, 64), metal, [0, 0.92, 0]);
  for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.114, 0.007, 8, 64), metal, [0, 0.76 + i * 0.07, 0], [HP, 0, 0]);
  add(new THREE.CylinderGeometry(0.27, 0.27, 0.5, 72), metal, [0, 1.36, 0], [HP, 0, 0]);
  for (const k of [-1, 1]) add(new THREE.TorusGeometry(0.272, 0.014, 12, 72), accent, [0, 1.36, k * 0.2]);
  add(new THREE.CapsuleGeometry(0.25, 1.5, 16, 64), shell, [0, 2.3, 0]);
  add(new THREE.TorusGeometry(0.252, 0.006, 8, 96), metal, [0, 2.05, 0], [HP, 0, 0]);
  add(new THREE.CylinderGeometry(0.36, 0.36, 0.7, 72), metal, [0, 3.25, 0], [HP, 0, 0]);
  for (const k of [-1, 1]) add(new THREE.TorusGeometry(0.362, 0.016, 12, 72), accent, [0, 3.25, k * 0.3]);
  add(new THREE.CapsuleGeometry(0.31, 3.2, 16, 64), shell, [1.55, 4.15, 0], [0, 0, -1.05]);
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.04, 1.05, 0.12), new THREE.Vector3(-0.2, 1.6, 0.28), new THREE.Vector3(-0.08, 2.6, 0.3), new THREE.Vector3(0.3, 3.4, 0.4)]), 48, 0.028, 12), metal);
  // the filler wire feeding out of the tip into the pool, white hot at its end
  const wire = add(new THREE.CylinderGeometry(0.0075, 0.0075, 0.2, 12), new THREE.MeshStandardMaterial({ color: 0xd9a57a, roughness: 0.3, metalness: 1 }), [0, -0.055, 0]); wire.castShadow = false;
  const wireHot = add(new THREE.SphereGeometry(0.014, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 6.5, 4), toneMapped: false }), [0, -0.15, 0]); wireHot.castShadow = false;
  const LEAN = 0.24; // tilted into the direction of travel

  // ---------- Arc, pool, flare and sparks at the tip ----------
  const arc = new THREE.PointLight(0xa8dcff, 0, 7, 1.6); scene.add(arc);
  const glowMap = glowTexture('rgba(255,255,255,1)', 'rgba(140,200,255,0.65)');
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: new THREE.Color(1.5, 1.8, 2.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const pool = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.6, 1.6), toneMapped: false }));
  pool.scale.set(0.11, 0.03, 0.12); scene.add(flare, pool);
  // drops of molten metal crossing from the wire to the pool
  const drops = [0, 1, 2].map(() => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 4.6, 1.8), toneMapped: false })); scene.add(d); return d; });
  const sparks = makeSparks(1800, 0.045);
  scene.add(sparks.points);

  // ---------- Notes on the bead in the blueprint view ----------
  const labs = [...ui.querySelectorAll('.lab')].map((el) => ({ el, x: Number(el.dataset.x), line: null, dot: null }));
  const wires = stage.querySelector('.wires');
  labs.forEach((l) => {
    l.line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l.dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); l.dot.setAttribute('r', '3.5');
    wires.append(l.line, l.dot);
  });
  const bpSvg = bp && bp.querySelector('svg');
  const part = (k) => bpSvg.querySelector(`[data-p="${k}"]`);
  const bpParts = bpSvg ? { plateA: part('a'), plateB: part('b'), seam: part('seam'), beadA: part('ba'), beadB: part('bb'), dim: part('dim'), dimT: part('dimt'), tickA: part('ta'), tickB: part('tb'), flaw: part('flaw'), flawR: part('flawr'), flawT: part('flawt') } : null;
  const FLAW = 0.35;

  let W = 1, H = 1;
  const size = () => { W = stage.clientWidth; H = stage.clientHeight; hd.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); wires.setAttribute('viewBox', `0 0 ${W} ${H}`); if (bpSvg) bpSvg.setAttribute('viewBox', `0 0 ${W} ${H}`); };
  size(); addEventListener('resize', size);

  const camPos = new THREE.Vector3(), camAt = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), tip = new THREE.Vector3();
  const P = (x, y, z) => toScreen(w.set(x, y, z), camera, W, H);
  const poly = (pts) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const setLine = (el, a, b) => { el.setAttribute('x1', a.x.toFixed(1)); el.setAttribute('y1', a.y.toFixed(1)); el.setAttribute('x2', b.x.toFixed(1)); el.setAttribute('y2', b.y.toFixed(1)); };

  loop((dt, now) => {
    const s = clock.tick(dt);
    const t = now / 1000;
    const sm = narrow();
    windows(s);
    scene.background.copy(paint(s));
    if (bar) bar.style.width = `${(s * 100).toFixed(2)}%`;
    hd.finish.uniforms.uFade.value = calm ? 1 : sstep(clamp(now / 900));

    // ---------- Torch: along the seam, then up and away before the camera looks down ----------
    const run = eio(seg(s, 0.14, 0.52));
    const lift = eio(seg(s, 0.515, 0.6));
    const tx = lerp(X0 - 0.04, X1, run);
    torch.position.set(tx + 0.04 + lift * 1.6, TOP + 0.185 + lift * 7.5, lift * -0.5);
    torch.rotation.z = -LEAN - lift * 0.5;
    torch.visible = lift < 0.995;
    tip.set(tx, TOP + 0.035, 0);

    // ---------- Bead up to the torch, glowing with the heat left behind it ----------
    // the newest ripples are still liquid: they swell up out of the pool, wobble, then set
    const STEPX = (X1 - X0) / (NB - 1), SOFT = 9;
    const n = Math.max(0, Math.min(NB, Math.ceil((tx - X0) / STEPX)));
    beadMetal.count = n; beadGlow.count = n;
    const cool = 1 - sstep(seg(s, 0.52, 0.6));
    for (let i = Math.max(0, n - SOFT - 2); i < n; i++) {
      const R = RIP[i], g = sstep(clamp((tx - R.p.x) / (STEPX * SOFT))), wob = calm ? 0 : Math.sin(t * 23 + i * 1.7) * 0.07 * (1 - g);
      mtx.compose(ps.copy(R.p), R.q, sc.set(R.s.x * (0.7 + 0.3 * g), R.s.y * (0.25 + 0.75 * g) * (1 + wob), R.s.z * (0.55 + 0.45 * g) * (1 - wob * 0.5)));
      beadMetal.setMatrixAt(i, mtx); beadGlow.setMatrixAt(i, mtx);
    }
    beadMetal.instanceMatrix.needsUpdate = true; beadGlow.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < n; i++) {
      const d = Math.max(0, tx - RIP[i].p.x);
      const h = Math.exp(-d / 0.62) * cool, w = Math.exp(-d / 0.1) * cool;
      beadGlow.setColorAt(i, col.setRGB(h * 2.2 + w * 5, Math.pow(h, 1.9) * 1.1 + w * 3.6, Math.pow(h, 4) * 0.5 + w * 1.8));
    }
    if (beadGlow.instanceColor) beadGlow.instanceColor.needsUpdate = true;
    heatU.uX.value = tx;

    // ---------- The arc burns while the torch travels; before that it is a pilot flicker ----------
    const welding = run > 0.001 && run < 0.999;
    const arcOn = s < 0.53;
    const flick = calm ? 1 : 0.72 + Math.random() * 0.56;
    const power = welding ? 1 : 0.38;
    arc.position.copy(tip).y += 0.1; arc.intensity = arcOn ? 0.9 * flick * power : 0;
    flare.position.copy(tip).y += 0.015; flare.visible = arcOn; flare.scale.setScalar((sm ? 0.15 : 0.17) * flick * (0.55 + 0.45 * power));
    const breathe = calm ? 1 : 1 + Math.sin(t * 17) * 0.1 + Math.sin(t * 29) * 0.05;
    pool.position.set(tx - 0.07, TOP + 0.016, 0); pool.scale.set(0.15 * breathe, 0.034, 0.13 / breathe); pool.visible = arcOn && welding;
    wire.visible = wireHot.visible = arcOn;
    drops.forEach((d, i) => { const ph = ((t * 7 + i / 3) % 1); d.visible = arcOn && welding && !calm; d.position.set(tx - 0.012 * ph, TOP + 0.05 - ph * 0.035, 0); d.scale.setScalar(0.5 + ph * 0.8); });
    if (arcOn && !calm) sparks.emit(tip, welding ? 18 : 3, 0.8, v.set(0.25, 1, 0));
    sparks.step(dt / 1000, TOP);

    // ---------- Camera ----------
    // beside the torch for the opening, low and close while it travels, straight down for the blueprint, then back
    const kTrack = eio(seg(s, 0.09, 0.19));
    const kTop = eio(seg(s, 0.52, 0.6));
    const kEnd = eio(seg(s, 0.8, 0.9));
    const drift = calm ? 0 : Math.sin(t * 0.3) * 0.12;
    camAt.set(tx + (sm ? 0.3 : 0.5), sm ? 1.2 : 0.95, 0); camPos.set(tx + (sm ? 1.2 : 1.9) + drift, sm ? 3.0 : 2.3, sm ? 11.5 : 7.6);
    camPos.lerp(v.set(tx + (sm ? 0.9 : 1.7), sm ? 1.7 : 1.2, sm ? 6.4 : 4.1), kTrack); camAt.lerp(w.set(tx + (sm ? 0.1 : 0.1), sm ? 0.5 : 0.36, 0), kTrack);
    camPos.lerp(v.set(0, sm ? 19 : 12.6, 0.001), kTop); camAt.lerp(w.set(0, 0, 0), kTop);
    camPos.lerp(v.set(sm ? 2.6 : 3.4, sm ? 6.2 : 3.4, sm ? 11.5 : 7.2), kEnd); camAt.lerp(w.set(sm ? 0.4 : 0.5, 0.2, 0), kEnd);
    camera.position.copy(camPos); camera.lookAt(camAt);
    // where the work sits in the frame: right of the copy on wide screens, above it on phones
    const side = (1 - kTop) + kEnd;
    const fx = sm ? 0 : lerp(lerp(0.13, -0.15, kTrack), 0.2, kEnd) * Math.min(1, side);
    const fy = (sm ? lerp(lerp(-0.2, -0.17, kTrack), -0.2, kEnd) * Math.min(1, side) : 0) + kTop * (1 - kEnd) * (sm ? -0.04 : 0.07);
    camera.setViewOffset(W, H, -fx * W, -fy * H, W, H);
    key.intensity = lerp(1.1, 0.5, kTop * (1 - kEnd)); scene.environmentIntensity = lerp(0.3, 0.16, kTop * (1 - kEnd)) * envGain;
    heatU.uGain.value = 1;

    // ---------- Blueprint overlay: aligned to the plates, wiped by the pointer and the scroll ----------
    if (bp) {
      const o = bpWindow(s);
      bp.style.opacity = o; bp.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      if (o > 0.01 && bpParts) {
        const hover = pointer.on && !sm ? 170 : 0;
        const r = Math.max(hover, wipeR(s, W, H));
        const cx = pointer.on && !sm ? pointer.x : W / 2, cy = pointer.on && !sm ? pointer.y : H / 2;
        bp.style.setProperty('--r', `${r.toFixed(0)}px`); bp.style.setProperty('--mx', `${cx}px`); bp.style.setProperty('--my', `${cy}px`);
        const zA = PW + GAP, zB = GAP;
        bpParts.plateA.setAttribute('points', poly([P(-PL / 2, TOP, -zA), P(PL / 2, TOP, -zA), P(PL / 2, TOP, -zB), P(-PL / 2, TOP, -zB)]));
        bpParts.plateB.setAttribute('points', poly([P(-PL / 2, TOP, zB), P(PL / 2, TOP, zB), P(PL / 2, TOP, zA), P(-PL / 2, TOP, zA)]));
        setLine(bpParts.seam, P(-PL / 2 - 0.3, TOP, 0), { ...P(PL / 2 + 0.3, TOP, 0) });
        setLine(bpParts.beadA, P(X0, TOP, -0.16), { ...P(X1, TOP, -0.16) });
        setLine(bpParts.beadB, P(X0, TOP, 0.16), { ...P(X1, TOP, 0.16) });
        const g = { ...P(X0, TOP, zA + 0.4) }, h = { ...P(X1, TOP, zA + 0.4) };
        setLine(bpParts.dim, g, h);
        setLine(bpParts.tickA, { x: g.x, y: g.y - 7 }, { x: g.x, y: g.y + 7 }); setLine(bpParts.tickB, { x: h.x, y: h.y - 7 }, { x: h.x, y: h.y + 7 });
        bpParts.dimT.setAttribute('x', ((g.x + h.x) / 2).toFixed(1)); bpParts.dimT.setAttribute('y', (g.y - 10).toFixed(1));
        // the flaw the eye cannot see
        const f = P(FLAW, TOP, 0), fo = sstep(seg(s, 0.6, 0.64));
        const pulse = calm ? 0.5 : (t * 0.7) % 1;
        bpParts.flaw.setAttribute('cx', f.x.toFixed(1)); bpParts.flaw.setAttribute('cy', f.y.toFixed(1)); bpParts.flaw.style.opacity = fo;
        bpParts.flawR.setAttribute('cx', f.x.toFixed(1)); bpParts.flawR.setAttribute('cy', f.y.toFixed(1)); bpParts.flawR.setAttribute('r', (10 + pulse * 26).toFixed(1)); bpParts.flawR.style.opacity = fo * (1 - pulse);
        bpParts.flawT.setAttribute('x', (f.x + 22).toFixed(1)); bpParts.flawT.setAttribute('y', (f.y - 22).toFixed(1)); bpParts.flawT.style.opacity = fo;
      }
    }
    if (hint) { const o = sstep(seg(s, 0.61, 0.64)) * (1 - sstep(seg(s, 0.7, 0.74))); hint.style.opacity = o; hint.style.visibility = o < 0.01 ? 'hidden' : 'visible'; }

    // ---------- Notes pinned to the bead (blueprint view): one row of cards under the plates ----------
    const show = sstep(seg(s, 0.64, 0.7)) * (1 - sstep(seg(s, 0.79, 0.83)));
    // On a narrow screen the cards stack. Each one sits under the one before it, whatever its height, and the whole
    // stack moves up if it would otherwise run off the bottom of the screen.
    let stack = 0, top0 = 0;
    if (sm && show > 0.01) { const total = labs.reduce((a, l) => a + l.el.offsetHeight + 8, -8); top0 = Math.min(P(0, TOP, PW + GAP).y + 22, H - 16 - total); }
    labs.forEach((l, i) => {
      const o = show * sstep(seg(s, 0.64 + i * 0.02, 0.69 + i * 0.02));
      if (o < 0.01) { l.el.style.visibility = 'hidden'; l.line.style.opacity = 0; l.dot.style.opacity = 0; return; }
      const p = P(l.x * (sm ? 0.5 : 1), TOP + 0.05, 0);
      const lw = l.el.offsetWidth, lh = l.el.offsetHeight;
      let x, y;
      if (sm) { x = (W - lw) / 2; y = top0 + stack; stack += lh + 8; } else { x = W / 2 + (i - 1) * (lw + 22) - lw / 2; y = p.y + 58; }
      l.el.style.visibility = 'visible'; l.el.style.opacity = o; l.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      setLine(l.line, p, sm ? { x: p.x, y: y }  : { x: clamp(p.x, x + 16, x + lw - 16), y });
      l.dot.setAttribute('cx', p.x.toFixed(1)); l.dot.setAttribute('cy', p.y.toFixed(1));
      l.line.style.opacity = o * 0.8; l.dot.style.opacity = o;
    });

    hd.render(dt, now);
  });
  if (CAPTURE) { window.__ready = false; Promise.race([realLight, new Promise((r) => setTimeout(r, 6000))]).then(() => { window.__ready = true; }); }
}
