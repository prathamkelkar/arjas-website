// The home page story, one fixed stage scrubbed by the scroll:
//   1 hero      the robot assembles out of a cloud of particles on a light studio floor
//   2 parts     the page turns graphite, the arm opens into its parts, each labelled; one socket stays empty
//   3 snap      the missing part (a glowing diamond: an expert's judgement) flies in and the arm snaps shut on it
//   4 tunnel    the camera dives through a tunnel of skilled tasks (the atlas drawings)
//   5 welding   the page floods signal orange and the robot is at the end of the tunnel, welding: next page
import * as THREE from 'three';
import { MeshSurfaceSampler } from '../vendor/MeshSurfaceSampler.js?v=b674b923';
import { buildRobot } from './robot.js?v=c17ce659';
import { TASKS } from './tasks.js?v=bd7723d9';
import { clamp, seg, sstep, eio, eout, lerp, calm, narrow, webglOK, storyClock, bindWindows, colourTrack, makeRenderer, studioEnv, toScreen, makeSparks, glowTexture, glowBlend, loop } from './common.js?v=7251207b';

const root = document.documentElement;
const track = document.querySelector('.story');
const stage = track.querySelector('.stage');
const ui = stage.querySelector('.ui');
const clock = storyClock(track);
const windows = bindWindows(ui);
const paint = colourTrack(stage, [
  [0, '#e6e7e9', '#0d0f12'], [0.1, '#e6e7e9', '#0d0f12'], [0.19, '#0c0e12', '#f2f1ed'], [0.52, '#0c0e12', '#f2f1ed'],
  [0.6, '#050609', '#f2f1ed'], [0.83, '#050609', '#f2f1ed'], [0.91, '#ff4f12', '#0d0f12'], [1, '#ff4f12', '#0d0f12'],
]);
const bar = stage.querySelector('.progress i');
const passing = stage.querySelector('.passing');
const passingName = passing && passing.querySelector('b');
document.querySelectorAll('[data-to]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); clock.to(Number(a.dataset.to)); }));
if (calm) root.classList.add('calm');

if (!webglOK()) {
  root.classList.add('no-gl');
  stage.querySelector('canvas.gl').remove();
  loop(() => { const s = clock.tick(16); windows(s); paint(s); if (bar) bar.style.width = `${s * 100}%`; });
} else start();

function start() {
  const canvas = stage.querySelector('canvas.gl');
  const renderer = makeRenderer(canvas);
  const scene = new THREE.Scene();
  scene.environment = studioEnv(renderer);
  scene.environmentIntensity = 0.9;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(5, 9, 7); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fd4ff, 0.9); rim.position.set(-6, 4, -5); scene.add(rim);

  // Floor: a soft contact shadow under the robot on the studio floor.
  const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(0,0,0,0.38)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); })();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002;

  const bot = buildRobot();
  const rig = new THREE.Group(); rig.add(bot.root, shadow); scene.add(rig);
  scene.add(bot.core);
  bot.halo.material.map = glowTexture('rgba(255,240,220,1)', 'rgba(255,106,42,0.5)'); glowBlend(bot.halo.material);

  // ---------- 1. Particle cloud that assembles into the robot ----------
  rig.updateMatrixWorld(true);
  const N = narrow() ? 5000 : 9000;
  const target = new Float32Array(N * 3), from = new Float32Array(N * 3), delay = new Float32Array(N);
  {
    const areas = bot.meshes.map((mesh) => { mesh.geometry.computeBoundingSphere(); return mesh.geometry.boundingSphere.radius ** 2; });
    const total = areas.reduce((a, b) => a + b, 0);
    const v = new THREE.Vector3();
    let i = 0;
    bot.meshes.forEach((mesh, k) => {
      const n = k === bot.meshes.length - 1 ? N - i : Math.round((areas[k] / total) * N);
      const sampler = new MeshSurfaceSampler(mesh).build();
      for (let j = 0; j < n && i < N; j++, i++) {
        sampler.sample(v); v.applyMatrix4(mesh.matrixWorld);
        target.set([v.x, v.y, v.z], i * 3);
        const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 9, h = (Math.random() - 0.3) * 9;
        from.set([Math.cos(a) * r, 2.5 + h, Math.sin(a) * r * 0.6], i * 3);
        delay[i] = Math.random() * 0.7 + (v.y / 7) * 0.35;
      }
    });
  }
  const cloudGeo = new THREE.BufferGeometry();
  const cloudPos = new Float32Array(from);
  cloudGeo.setAttribute('position', new THREE.BufferAttribute(cloudPos, 3));
  const cloud = new THREE.Points(cloudGeo, new THREE.PointsMaterial({ color: 0x111318, size: 0.032, transparent: true, opacity: 0.85, depthWrite: false }));
  cloud.frustumCulled = false;
  rig.add(cloud);
  const shells = [bot.mats.shell, bot.mats.joint, bot.mats.metal, bot.mats.glass, bot.mats.lens];
  shells.forEach((mt) => { mt.transparent = true; });
  const t0 = performance.now();
  const INTRO = calm ? 0 : 3.0;

  // ---------- 4. Tunnel of skilled tasks ----------
  const tunnel = new THREE.Group(); scene.add(tunnel);
  const R = 3.1, RING = 6, GAP = 2.3, TZ = 1.5, TY = 2.6;
  const cards = [];
  const cardMat = (task, n) => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 360;
    const g = c.getContext('2d');
    g.fillStyle = '#111318'; g.fillRect(0, 0, 320, 360);
    g.strokeStyle = 'rgba(242,241,237,0.18)'; g.lineWidth = 2; g.strokeRect(1, 1, 318, 358);
    g.fillStyle = '#ff4f12'; g.font = '500 15px ui-monospace, Menlo, monospace'; g.fillText(`FIG. ${String(n + 1).padStart(2, '0')}`, 20, 34);
    g.fillStyle = 'rgba(242,241,237,0.85)'; g.font = '600 17px "Schibsted Grotesk", system-ui, sans-serif';
    const words = task.name.split(' '); let line = '', y = 316; const lines = [];
    words.forEach((w) => { if (g.measureText(line + w).width > 280) { lines.push(line.trim()); line = ''; } line += w + ' '; }); lines.push(line.trim());
    lines.slice(-2).forEach((l, k, arr) => g.fillText(l, 20, y - (arr.length - 1 - k) * 22));
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${task.vb}" width="240" height="240"><style>
      *{stroke-linejoin:round;stroke-linecap:round}.w{fill:#1d2129;stroke:#f2f1ed;stroke-width:1.6}.m{fill:#111318;stroke:#f2f1ed;stroke-width:1.6}
      .k{fill:#f2f1ed;stroke:#f2f1ed;stroke-width:1.6}.l{fill:none;stroke:#f2f1ed;stroke-width:1.6}.t{fill:none;stroke:#9aa1ab;stroke-width:1}
      .arm{fill:none;stroke:#f2f1ed;stroke-width:2.6}.tube-o{fill:none;stroke:#f2f1ed}.tube-i{fill:none;stroke:#1d2129}.tw{fill:none;stroke:#111318;stroke-width:.9}
      .c{fill:none;stroke:#9aa1ab;stroke-width:.75;stroke-dasharray:9 2.4 2 2.4}.h{fill:none;stroke:#9aa1ab;stroke-width:.9;stroke-dasharray:2.6 2}.x{fill:none;stroke:#9aa1ab;stroke-width:.7}
      .a{fill:none;stroke:#f2f1ed;stroke-width:1.05}.ah{fill:#f2f1ed}.band{fill:none;stroke:#f2f1ed;stroke-width:2.6}
      .act .l,.act .w,.act .k,.act .arm,.act .m{stroke:#ff6a2a}</style>${task.body}</svg>`;
    const img = new Image();
    img.onload = () => { g.drawImage(img, 40, 46, 240, 240); tex.needsUpdate = true; };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    return new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true });
  };
  const rings = Math.ceil(TASKS.length / RING) + 1;
  for (let r = 0; r < rings; r++) {
    const ring = new THREE.Group(); ring.position.set(0, TY, TZ - r * GAP); ring.userData.spin = (r % 2 ? 1 : -1) * 0.05; tunnel.add(ring);
    for (let k = 0; k < RING; k++) {
      const n = (r * RING + k) % TASKS.length;
      const a = (k / RING) * Math.PI * 2 + r * 0.5;
      const card = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.63), cardMat(TASKS[n], n));
      card.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
      card.lookAt(0, 0, 0);
      card.userData.name = TASKS[n].name;
      ring.add(card); cards.push(card);
    }
  }
  tunnel.visible = false;
  const tunnelEnd = TZ - (rings - 1) * GAP;

  // ---------- 5. Sparks for the welding finale ----------
  const sparks = makeSparks(1400, 0.13);
  const flare = new THREE.Sprite(glowBlend(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(150,210,255,0.6)') })));
  flare.scale.setScalar(1.4); scene.add(flare);
  scene.add(sparks.points);
  const arc = new THREE.PointLight(0xa8dcff, 0, 6, 2); scene.add(arc);
  const workpiece = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 1.2), new THREE.MeshStandardMaterial({ color: 0x8e949c, metalness: 0.9, roughness: 0.42 }));
  scene.add(workpiece); workpiece.visible = false;
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1, 0.7), new THREE.MeshStandardMaterial({ color: 0x23262c, metalness: 0.6, roughness: 0.5 }));
  scene.add(stand); stand.visible = false;

  // ---------- Labels and leader lines ----------
  const labs = [...ui.querySelectorAll('.lab')].map((el) => ({ el, a: el.dataset.anchor, line: null, dot: null }));
  const wires = stage.querySelector('.wires');
  labs.forEach((l) => {
    l.line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l.dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); l.dot.setAttribute('r', '3.5');
    wires.append(l.line, l.dot);
  });
  const anchorOf = { eye: bot.anchors.eye, hand: bot.anchors.hand, fore: bot.anchors.fore, socket: bot.anchors.socket };

  // ---------- Size ----------
  let W = 1, H = 1;
  const size = () => {
    W = stage.clientWidth; H = stage.clientHeight;
    renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
    wires.setAttribute('viewBox', `0 0 ${W} ${H}`);
  };
  size(); addEventListener('resize', size);
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', (e) => { pointer.tx = e.clientX / innerWidth - 0.5; pointer.ty = e.clientY / innerHeight - 0.5; }, { passive: true });

  const camPos = new THREE.Vector3(), camAt = new THREE.Vector3(), v = new THREE.Vector3(), w2 = new THREE.Vector3();
  const coreHome = new THREE.Vector3();
  const L = (a, b, t) => lerp(a, b, t);
  let sparkClock = 0;

  loop((dt, now) => {
    const s = clock.tick(dt);
    const t = (now - t0) / 1000;
    const sm = narrow();
    pointer.x += (pointer.tx - pointer.x) * 0.05; pointer.y += (pointer.ty - pointer.y) * 0.05;
    windows(s); const bg = paint(s);
    if (bar) bar.style.width = `${(s * 100).toFixed(2)}%`;

    // Scene weights
    const kEx = eio(seg(s, 0.1, 0.22)) * (1 - eio(seg(s, 0.42, 0.5)));     // arm opens
    const kOpen = eio(seg(s, 0.12, 0.24)) * (1 - eio(seg(s, 0.43, 0.48))); // head opens
    const kFly = eio(seg(s, 0.35, 0.44));                                   // core flies in
    const kGone = eio(seg(s, 0.55, 0.62));                                  // robot leaves for the tunnel
    const kTun = seg(s, 0.58, 0.86);                                        // travel through the tunnel
    const kEnd = eio(seg(s, 0.82, 0.92));                                   // finale at the tunnel's end

    // Intro: particles gather into the robot, then the solid robot fades in over them.
    const intro = INTRO ? clamp(t / INTRO) : 1;
    if (intro < 1 || cloud.visible) {
      for (let i = 0; i < N; i++) {
        const u = INTRO ? eout(clamp((t - delay[i]) / 1.7)) : 1;
        const j = i * 3;
        cloudPos[j] = L(from[j], target[j], u); cloudPos[j + 1] = L(from[j + 1], target[j + 1], u); cloudPos[j + 2] = L(from[j + 2], target[j + 2], u);
      }
      cloudGeo.attributes.position.needsUpdate = true;
    }
    const solid = INTRO ? sstep(seg(t, 1.7, 2.6)) : 1;
    cloud.material.opacity = 0.85 * (1 - sstep(seg(t, 2.1, 3.0))) * (1 - seg(s, 0, 0.05));
    cloud.visible = cloud.material.opacity > 0.01;
    shells.forEach((mt) => { mt.opacity = solid; mt.transparent = solid < 1; mt.depthWrite = solid > 0.5; });

    // Pose: rest (hero) → straight up (parts) → rest (snap) → bent over the workpiece (finale)
    const wobble = calm ? 0 : Math.sin(t * 0.6) * 0.04;
    const yawHero = -0.35 + pointer.x * 0.5 + (calm ? 0 : Math.sin(t * 0.25) * 0.15);
    const yaw = L(L(yawHero, -0.55, kEx), -0.45, kEnd);
    const sh = L(L(bot.rest.sh + wobble, 0, kEx), -0.6, kEnd);
    const el = L(L(bot.rest.el - wobble, 0, kEx), -1.6 + (calm ? 0 : Math.sin(t * 1.3) * 0.05), kEnd);
    const wr = L(L(bot.rest.wr, 0, kEx), -0.94, kEnd);
    const grip = kEnd;
    bot.apply({ yaw, sh, el, wr, explode: kEx, open: kOpen, grip });

    // Where the rig is: on the studio floor, then away down the tunnel, then at its end for the finale
    rig.position.set(0, 0, L(0, tunnelEnd - 6, kEnd));
    rig.scale.setScalar(L(1, 0.2, kGone * (1 - kEnd)) || 0.0001);
    rig.visible = !(kGone > 0.99 && kEnd < 0.01);
    shadow.material.opacity = (1 - kEx) * (1 - kGone) * 0.9;

    // The core: hidden at first, floating beside the open head, then flown into the socket; it then glows in the head
    bot.socket.material.opacity = kOpen * (1 - kFly) * (0.6 + 0.4 * Math.sin(t * 4));
    bot.root.updateMatrixWorld(true);
    bot.socket.getWorldPosition(coreHome);
    const flyFrom = w2.set(coreHome.x + 5, coreHome.y + 1.2, coreHome.z + 6);
    bot.core.visible = kFly > 0.001 && rig.visible;
    bot.core.position.lerpVectors(flyFrom, coreHome, eout(kFly));
    bot.core.scale.set(1, 1.35, 1).multiplyScalar(L(2.2, 1, kFly) * rig.scale.x);
    bot.core.rotation.y = t * (calm ? 0 : 1.6) + (1 - kFly) * 6;
    const lit = sstep(seg(s, 0.43, 0.48));
    bot.mats.core.emissiveIntensity = 1.2 + lit * 2.2;
    bot.coreLight.intensity = lit * 6 * (1 - kGone);
    bot.mats.seam.opacity = lit;
    bot.halo.material.opacity = (0.35 + lit * 0.65) * (1 - kGone);
    bot.mats.joint.color.setRGB(L(1, 0.11, kEnd), L(0.31, 0.12, kEnd), L(0.07, 0.15, kEnd));

    // Camera path
    const exX = sm ? 0 : -1.4;
    if (sm) {
      camPos.set(0, L(2.8, 4.6, kEx), L(23, 25, kEx)); camAt.set(0, L(2.6, 4.3, kEx), 0);
    } else {
      camPos.set(L(0, -1.2, kEx), L(2.6, 4.9, kEx), L(12.5, 21.5, kEx));
      camAt.set(L(-1.6, -3.4, kEx), L(2.2, 4.5, kEx), 0);
    }
    const snapIn = eio(seg(s, 0.44, 0.52)) * (1 - kGone);
    camPos.lerp(v.set(sm ? 0 : 1.2, 4.0, sm ? 19 : 10.5), snapIn * 0.8);
    camAt.lerp(w2.set(sm ? 0 : -1.6, sm ? 4.2 : 3.4, 0), snapIn * 0.8);
    // Into and through the tunnel
    const dive = eio(seg(s, 0.55, 0.62));
    if (dive > 0) {
      const z = L(TZ + 9, tunnelEnd + 2.5, sstep(kTun));
      camPos.lerp(v.set(0, TY, z), dive);
      camAt.lerp(w2.set(0, TY, z - 10), dive);
    }
    if (kEnd > 0) {
      const ez = tunnelEnd - 6;
      camPos.lerp(v.set(sm ? 1.5 : 1.0, 3.4, ez + (sm ? 21 : 11)), kEnd);
      camAt.lerp(w2.set(sm ? 1.2 : -0.6, sm ? 2.6 : 2.0, ez), kEnd);
    }
    camera.position.copy(camPos); camera.lookAt(camAt);
    // Phones: slide the picture up or sideways so the type below or beside it never sits on the robot
    const shY = sm ? L(L(L(L(0.26, -0.03, kEx), 0.2, snapIn), 0, dive), 0.24, kEnd) : 0;
    const shX = sm ? L(0, 0.2, kEx) * (1 - snapIn) * (1 - dive) : 0;
    camera.setViewOffset(W, H, -shX * W, shY * H, W, H);
    camera.position.x += pointer.x * 0.25 * (1 - dive); camera.position.y -= pointer.y * 0.15 * (1 - dive);

    // Tunnel: visible while we pass through it, rings turning gently
    tunnel.visible = s > 0.5 && s < 0.95;
    if (tunnel.visible) {
      tunnel.children.forEach((ring, i) => { ring.rotation.z = (calm ? 0 : t * ring.userData.spin) + s * (i % 2 ? 2 : -2); });
      let best = null, bd = Infinity;
      for (const c of cards) { c.getWorldPosition(v); const d = camera.position.z - v.z; if (d > 0.8 && d < bd) { bd = d; best = c; } c.material.opacity = clamp((camera.position.z - v.z + 1) / 3) * clamp((v.z - camera.position.z + 26) / 8); }
      if (passingName && best) passingName.textContent = best.userData.name;
    }
    if (passing) { const o = sstep(seg(s, 0.6, 0.64)) * (1 - sstep(seg(s, 0.8, 0.84))); passing.style.opacity = o; passing.style.visibility = o < 0.01 ? 'hidden' : 'visible'; }

    // Finale: the robot welds a seam on a plate; the arc lights it blue-white; sparks fly
    workpiece.visible = kEnd > 0.01;
    bot.tipPoint.getWorldPosition(v);
    workpiece.position.set(v.x, v.y - 0.1, v.z);
    stand.position.set(v.x, (v.y - 0.19) / 2, v.z); stand.scale.y = Math.max(0.01, v.y - 0.19); stand.visible = workpiece.visible;
    const welding = kEnd > 0.6 && rig.visible;
    arc.position.copy(v);
    flare.position.copy(v); flare.visible = welding; flare.scale.setScalar(1.1 + Math.random() * 0.6);
    arc.intensity = welding ? 4 + Math.random() * 3 : 0;
    sparkClock += dt;
    if (welding && !calm) sparks.emit(v, 16 + (Math.random() * 14 | 0), 1.1);
    sparks.step(dt / 1000, workpiece.position.y + 0.09);

    // Labels follow their parts in the open view
    const show = sstep(seg(s, 0.17, 0.23)) * (1 - sstep(seg(s, 0.34, 0.39)));
    labs.forEach((l, i) => {
      const o = show * sstep(seg(s, 0.17 + i * 0.012, 0.21 + i * 0.012));
      if (o < 0.01) { l.el.style.visibility = 'hidden'; l.line.style.opacity = 0; l.dot.style.opacity = 0; return; }
      anchorOf[l.a].getWorldPosition(v);
      const p = toScreen(v, camera, W, H);
      const lw = l.el.offsetWidth;
      const x = sm ? 16 : W * 0.36, y = (sm ? [0.3, 0.44, 0.58, 0.72] : [0.31, 0.46, 0.61, 0.76])[i] * H;
      l.el.style.visibility = 'visible'; l.el.style.opacity = o;
      l.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      l.line.setAttribute('x1', p.x); l.line.setAttribute('y1', p.y); l.line.setAttribute('x2', x + lw + 10); l.line.setAttribute('y2', y + 10);
      l.dot.setAttribute('cx', p.x); l.dot.setAttribute('cy', p.y);
      l.line.style.opacity = o; l.dot.style.opacity = o;
    });

    renderer.render(scene, camera);
  });
}
