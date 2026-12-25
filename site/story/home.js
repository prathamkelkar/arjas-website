// The home page story, one fixed stage scrubbed by the scroll:
//   1 orbit     a humanoid explorer robot floats above the Earth as the sun comes over the limb
//   2 parts     the robot opens into its parts and fades to a faint schematic; a blue brain hologram hangs above it:
//               the part that is still missing
//   3 snap      the hologram sinks into the head, the robot closes and wakes
//   4 the dive  the camera falls to the planet, through the air and into the sea
//   5 seabed    maintenance robots work on a pipeline in their own lights; one starts to weld: the next page
import * as THREE from 'three';
import { buildAndroid } from './android.js?v=32ef2520';
import { buildBrain } from './brain.js?v=fc5b1d32';
import { buildSpace } from './space.js?v=3e475fe7';
import { buildSea } from './sea.js?v=2826ea56';
import { makeHD, bakeEnv } from './hd.js?v=969878f9';
import { clamp, seg, sstep, eio, eout, lerp, calm, narrow, webglOK, storyClock, bindWindows, toScreen, loop } from './common.js?v=a53535b6';

const root = document.documentElement;
window.__story = true; root.classList.add('story-on');
const track = document.querySelector('.story');
const stage = track.querySelector('.stage');
const ui = stage.querySelector('.ui');
const clock = storyClock(track);
const windows = bindWindows(ui);
const bar = stage.querySelector('.progress i');
const veil = stage.querySelector('.veil');
document.querySelectorAll('[data-to]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); clock.to(Number(a.dataset.to)); }));
if (calm) root.classList.add('calm');

if (!webglOK()) {
  root.classList.add('no-gl');
  stage.querySelector('canvas.gl').remove();
  loop((dt) => { const s = clock.tick(dt); windows(s); if (bar) bar.style.width = `${s * 100}%`; });
} else start();

function start() {
  const canvas = stage.querySelector('canvas.gl');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 1500);
  const hd = makeHD(canvas, scene, camera, { bloom: [0.42, 0.7, 1.0], exposure: 1.0 });
  const small = narrow();

  // ---------- Orbit ----------
  const orbit = new THREE.Group(); scene.add(orbit);
  const EARTH = new THREE.Vector3(14, -63.5, -38), ER = 60;
  const space = buildSpace({ radius: ER, small });
  space.group.position.copy(EARTH);
  space.group.rotation.set(-0.9, 2.2, 0.2);
  orbit.add(space.group, space.stars, space.sunG);
  const sunDir = new THREE.Vector3(0.4, -0.052, -0.915).normalize();
  const envSpace = bakeEnv(hd.renderer, (s, glow) => {
    glow(0xfff0dc, 60, new THREE.SphereGeometry(5, 24, 16), [sunDir.x * 100, sunDir.y * 100 + 6, sunDir.z * 100]);
    glow(0x2a63ff, 0.5, new THREE.SphereGeometry(120, 32, 16), [20, -150, -40]);
    glow(0xe2eaff, 1.5, new THREE.PlaneGeometry(90, 70), [-70, 30, 50]).lookAt(0, 0, 0);
    glow(0xffffff, 0.7, new THREE.PlaneGeometry(60, 30), [10, 80, 30]).lookAt(0, 0, 0);
  });
  const sunLight = new THREE.DirectionalLight(0xfff0de, 5.2);
  sunLight.castShadow = true; sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { left: -4, right: 4, top: 4.5, bottom: -4.5, near: 1, far: 60 });
  sunLight.shadow.bias = -0.0005; sunLight.shadow.normalBias = 0.03;
  const fill = new THREE.DirectionalLight(0xe4ecff, 1.0); fill.position.set(-6, 3, 8);
  const bounce = new THREE.HemisphereLight(0x05070c, 0x5f86ff, 0.3);
  orbit.add(sunLight, sunLight.target, fill, bounce);

  const bot = buildAndroid();
  const rig = new THREE.Group(); rig.add(bot.root); orbit.add(rig);
  const brain = buildBrain();
  brain.group.scale.setScalar(0.52);
  rig.add(brain.group);
  const shock = new THREE.Mesh(new THREE.TorusGeometry(1, 0.0028, 8, 160), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  rig.add(shock);

  // ---------- Seabed ----------
  const sea = buildSea({ small });
  sea.group.visible = false; scene.add(sea.group);
  const envSea = bakeEnv(hd.renderer, (s, glow) => {
    glow(0x0f4f73, 0.9, new THREE.PlaneGeometry(300, 300), [0, 90, 0]).lookAt(0, 0, 0);
    glow(0xdff6ff, 14, new THREE.SphereGeometry(4, 16, 12), [-10, 14, 40]);
    glow(0xdff6ff, 10, new THREE.SphereGeometry(3, 16, 12), [30, 10, 30]);
    glow(0x06202e, 1, new THREE.SphereGeometry(200, 16, 12), [0, 0, 0]);
  });
  const seaFog = new THREE.FogExp2(0x02202e, 0.04);

  // ---------- Labels ----------
  const labs = [...ui.querySelectorAll('.lab')].map((el) => ({ el, a: el.dataset.anchor, line: null, dot: null }));
  const wires = stage.querySelector('.wires');
  labs.forEach((l) => {
    l.line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l.dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); l.dot.setAttribute('r', '3');
    wires.append(l.line, l.dot);
  });
  const brainAnchor = new THREE.Object3D(); brain.group.add(brainAnchor); brainAnchor.position.set(-0.85, 0.1, 0);
  const anchorOf = { eye: bot.anchors.eye, hand: bot.anchors.hand, core: bot.anchors.core, brain: brainAnchor };

  let W = 1, H = 1;
  const size = () => { W = stage.clientWidth; H = stage.clientHeight; hd.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); wires.setAttribute('viewBox', `0 0 ${W} ${H}`); };
  size(); addEventListener('resize', size);
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', (e) => { pointer.tx = e.clientX / innerWidth - 0.5; pointer.ty = e.clientY / innerHeight - 0.5; }, { passive: true });

  const cp = new THREE.Vector3(), ca = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), headW = new THREE.Vector3();
  const L = lerp;
  const diveTo = new THREE.Vector3();
  // build the seabed's shaders now, behind the opening scene, so the crossing into the water does not stutter
  scene.environment = envSea; sea.group.visible = true; hd.renderer.compile(scene, camera); sea.group.visible = false; scene.environment = envSpace;
  let mode = 'orbit';

  loop((dt, now) => {
    const s = clock.tick(dt);
    const t = now / 1000;
    const sm = narrow();
    pointer.x += (pointer.tx - pointer.x) * 0.05; pointer.y += (pointer.ty - pointer.y) * 0.05;
    windows(s);
    if (bar) bar.style.width = `${(s * 100).toFixed(2)}%`;

    // ---------- Story weights ----------
    const intro = calm ? 1 : eout(clamp(t / 2.6));
    const kSplit = eio(seg(s, 0.09, 0.2)) * (1 - eio(seg(s, 0.37, 0.45)));
    const kHolo = sstep(seg(s, 0.13, 0.2)) * (1 - sstep(seg(s, 0.425, 0.455)));
    const kDrop = eio(seg(s, 0.34, 0.445));
    const boot = sstep(seg(s, 0.435, 0.47));
    const kBust = eio(seg(s, 0.41, 0.5)) * (1 - eio(seg(s, 0.505, 0.555)));
    const kDive = eio(seg(s, 0.515, 0.62));
    const under = s >= 0.625;
    const veilO = sstep(seg(s, 0.602, 0.625)) * (1 - sstep(seg(s, 0.627, 0.665)));
    if (veil) { veil.style.opacity = veilO.toFixed(3); veil.style.visibility = veilO < 0.005 ? 'hidden' : 'visible'; veil.style.setProperty('--k', sstep(seg(s, 0.602, 0.665)).toFixed(3)); }

    // ---------- Switch worlds behind the veil ----------
    if (under && mode !== 'sea') { mode = 'sea'; orbit.visible = false; sea.group.visible = true; scene.environment = envSea; scene.fog = seaFog; hd.bloomPass.strength = 0.5; }
    if (!under && mode !== 'orbit') { mode = 'orbit'; orbit.visible = true; sea.group.visible = false; scene.fog = null; hd.bloomPass.strength = 0.42; }
    if (mode === 'orbit' && scene.environment !== envSpace) { scene.environment = envSpace; scene.background.set(0x000000); }

    if (mode === 'orbit') {
      // The robot: floating pose, straightening and opening for the parts view
      bot.pose(calm ? 0 : t, kSplit, pointer);
      bot.setExplode(kSplit);
      bot.setGhost(kSplit);
      const pulse = 0.85 + 0.15 * Math.sin(t * 2.2);
      bot.setGlow((0.9 + boot * 2.2) * pulse * (1 - kSplit * 0.75) * intro, (1.0 + boot * 2.6) * pulse * (1 - kSplit * 0.7) * intro, kDive * 1.6 + (calm ? 0 : Math.max(0, Math.sin(t * 0.9)) ** 12 * 0.9));
      rig.rotation.set(L(0.08, 0, kSplit) + (calm ? 0 : Math.sin(t * 0.21) * 0.03) * (1 - kSplit), L(-0.52 + (calm ? 0 : Math.sin(t * 0.17) * 0.1), -0.38, kSplit) + L(0, 0.25, kBust), L(-0.12 + (calm ? 0 : Math.sin(t * 0.13) * 0.03), 0, kSplit));
      rig.position.set(0, (calm ? 0 : Math.sin(t * 0.4) * 0.06) * (1 - kSplit) - (1 - intro) * 0.9, 0);

      // The hologram: above the head, then down into it
      bot.anchors.crown.getWorldPosition(headW); rig.worldToLocal(headW);
      const hover = 1.18 + (calm ? 0 : Math.sin(t * 0.8) * 0.04);
      brain.group.position.set(headW.x, headW.y + L(hover, -0.38, kDrop), headW.z);
      brain.group.scale.setScalar(L(0.82, 0.3, kDrop));
      brain.group.rotation.y = (calm ? 0.5 : t * 0.25) + s * 6;
      brain.update(t, kHolo, hd.dpr, L(1.35, 0.6, kDrop));
      // the pulse of light when it lands
      const ring = seg(s, 0.44, 0.5);
      shock.visible = ring > 0 && ring < 1;
      shock.position.set(headW.x, headW.y - 0.38, headW.z); shock.rotation.x = Math.PI / 2;
      shock.scale.setScalar(0.2 + eout(ring) * 3.4);
      { const f = (1 - ring) * (1 - ring) * 1.6; shock.material.color.setRGB(0.3 * f, 0.8 * f, 1.0 * f); }

      // Light: the sun rises over the limb as the page opens
      const rise = L(-0.075, -0.018, intro);
      v.set(sunDir.x, rise, sunDir.z).normalize();
      // on the way down the daylight comes round, so the fall is into a bright blue planet
      space.uniforms.uSun.value.copy(v).lerp(w.copy(camera.position).sub(EARTH).normalize(), eio(seg(s, 0.515, 0.565)) * 0.8).normalize();
      space.sunG.position.copy(v).multiplyScalar(420).add(camera.position);
      space.stars.position.copy(camera.position);
      sunLight.position.copy(v).multiplyScalar(30); sunLight.intensity = 5.2 * intro * (1 - kSplit * 0.45);
      fill.intensity = 1.0 * (0.4 + 0.6 * intro);
      space.uniforms.uHaze.value = sstep(seg(s, 0.598, 0.624));
      space.uniforms.uAir.value = 1 - sstep(seg(s, 0.53, 0.57));
      space.starMat.uniforms.uFade.value = 1 - sstep(seg(s, 0.54, 0.58));
      space.update(t, hd.dpr);

      // Camera: beside the robot, back for the parts, close for the wake, then down to the planet
      if (sm) { cp.set(0, 0.2, 18.5); ca.set(0, 0.2, 0); } else { cp.set(-0.5, 0.5, 8.4); ca.set(-0.5, 0.42, 0); }
      cp.lerp(v.set(sm ? 0 : -0.4, 1.0, sm ? 23 : 14.6), kSplit); ca.lerp(w.set(sm ? 0 : -0.4, 1.0, 0), kSplit);
      cp.lerp(v.set(sm ? 0 : -0.9, 1.25, sm ? 8.2 : 5.6), kBust); ca.lerp(w.set(sm ? 0 : -0.5, 1.1, 0), kBust);
      diveTo.copy(cp).sub(EARTH).normalize().multiplyScalar(ER + 13).add(EARTH);
      cp.lerp(diveTo, kDive); ca.lerp(EARTH, eio(seg(s, 0.515, 0.565)));
      camera.up.set(Math.sin(kDive * 0.5), Math.cos(kDive * 0.5), 0);
      camera.position.copy(cp); camera.lookAt(ca);
      camera.position.x += pointer.x * 0.3 * (1 - kDive); camera.position.y -= pointer.y * 0.2 * (1 - kDive);
      // where the robot sits in the frame: right of the copy on wide screens, above it on phones
      const fx = sm ? 0 : L(L(0.2, 0.19, kSplit), 0.16, kBust) * (1 - kDive);
      const fy = sm ? L(L(-0.27, 0.03, kSplit), -0.16, kBust) * (1 - kDive) : 0;
      camera.setViewOffset(W, H, -fx * W, -fy * H, W, H);
      hd.finish.uniforms.uFade.value = L(0.0, 1, sstep(clamp(t / 1.4)));
    } else {
      camera.up.set(0, 1, 0);
      const k = seg(s, 0.625, 1);
      sea.update(t, dt / 1000, k, camera, { W, H, sm, pointer, hd, scene, fog: seaFog });
      hd.finish.uniforms.uFade.value = 1;
    }

    // ---------- Labels ----------
    const show = sstep(seg(s, 0.165, 0.215)) * (1 - sstep(seg(s, 0.3, 0.34)));
    labs.forEach((l, i) => {
      const o = show * sstep(seg(s, 0.165 + i * 0.012, 0.205 + i * 0.012));
      if (o < 0.01 || mode !== 'orbit') { l.el.style.visibility = 'hidden'; l.line.style.opacity = 0; l.dot.style.opacity = 0; return; }
      anchorOf[l.a].getWorldPosition(v);
      const p = toScreen(v, camera, W, H);
      const lw = l.el.offsetWidth;
      const x = sm ? 16 : W * 0.046, y = (sm ? [0.29, 0.47, 0.6, 0.73] : [0.36, 0.55, 0.68, 0.81])[i] * H;
      l.el.style.visibility = 'visible'; l.el.style.opacity = o;
      l.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      l.line.setAttribute('x1', p.x); l.line.setAttribute('y1', p.y); l.line.setAttribute('x2', Math.min(x + lw + 14, p.x - 6)); l.line.setAttribute('y2', y + 12);
      l.dot.setAttribute('cx', p.x); l.dot.setAttribute('cy', p.y);
      l.line.style.opacity = o * 0.7; l.dot.style.opacity = o;
    });

    hd.render(dt, now);
  });
}
