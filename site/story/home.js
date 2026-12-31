// The home page story, one fixed stage scrubbed by the scroll:
//   1 orbit     a humanoid explorer robot floats above the Earth as the sun comes over the limb
//   2 parts     the robot opens into its parts and fades to a faint schematic; a blue brain hologram hangs above it:
//               the part that is still missing
//   3 snap      the hologram sinks into the head, the robot closes and wakes
//   4 the mind  how it would use expert reasoning: it imagines several futures for one move, judges them, acts on one
//   5 matrix    a wall of screens turns around it: live scenes of the skilled work robots could one day do
//   6 the dive  the robot tips over and falls: glowing air, cloud, the ocean coming up, the splash
//   7 seabed    it swims down to a pipeline lit by a maintenance vehicle and starts to weld: the next page
import * as THREE from 'three';
import { buildAndroid } from './android.js?v=a5f46901';
import { buildBrain } from './brain.js?v=fc5b1d32';
import { buildSpace } from './space.js?v=6ddaa0ec';
import { buildSea } from './sea.js?v=daac7344';
import { buildDive } from './dive.js?v=4a9312e5';
import { buildMind } from './mind.js?v=ef634b14';
import { buildVignettes } from './vignettes.js?v=f7d7d9dc';
import { buildMatrix } from './matrix.js?v=8ef9762e';
import { makeReady } from './ready.js?v=15470533';
import { stepScroll } from './steps.js?v=6eb66c52';
import { makeHD, bakeEnv, loadEnv, WORKSHOP } from './hd.js?v=1ed55cc3';
import { clamp, seg, sstep, eio, eout, lerp, calm, narrow, webglOK, storyClock, bindWindows, toScreen, loop, glowTexture, CAPTURE } from './common.js?v=4d5513f4';

const root = document.documentElement;
window.__story = true; root.classList.add('story-on');
const track = document.querySelector('.story');
const stage = track.querySelector('.stage');
const ui = stage.querySelector('.ui');
const clock = storyClock(track);
const windows = bindWindows(ui);
const bar = stage.querySelector('.progress i');
const veil = stage.querySelector('.veil');
let walk = null;
document.querySelectorAll('[data-to]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); const p = Number(a.dataset.to); if (walk) walk.to(p, clock.to); else clock.to(p); }));
if (calm) root.classList.add('calm');

// The scroll positions where each part of the story starts and ends (0 = top of the story, 1 = its end)
const o = (x) => x * (0.27 / 0.52);            // the opening scenes, in the proportions they were first timed at
const MIND = [0.272, 0.445], MATRIX = [0.45, 0.648], FALL = [0.642, 0.676], AIR = [0.676, 0.752], SEA = 0.752;
const MISSIONS = [0.52, 0.63];
const LABELS = [0.1425, 0.098, 0.112, 0.126];   // the four labels, each with its own moment: the missing part comes last
const HOLO = [0.1385, 0.1495];                 // the hologram of the missing part rises once the robot's own parts are named
// Where the robot's part of the story rests: one scroll goes from one of these to the next, and plays one action.
const STOPS = [
  0,                            // the opening
  0.0935,                       // the robot opens
  0.11, 0.124, 0.138,           // its three parts are named, one at a time
  0.153,                        // the part that is missing rises above it, and is named
  0.252,                        // the hologram sinks in and the robot closes: expert reasoning
  0.339,                        // imagine: three futures
  0.3655, 0.3828, 0.3977,       // judge: the first fails, the second fails, the third holds
  0.4275,                       // act
  0.486,                        // the wall of skilled work
  0.5244, 0.5464, 0.5684, 0.5904, 0.6124, // its five scenes, one at a time
];
// The robot opens briskly; every other action takes the time its distance asks for.
// On the wall of skilled work the scenes sit close together, so there a push has to be deliberate.
const FIRM = [STOPS[12], STOPS[STOPS.length - 1]];
const PACE = (from, to) => (Math.min(from, to) < 0.01 && Math.max(from, to) < 0.1 ? 1150 : 0);

if (!webglOK()) {
  root.classList.add('no-gl');
  stage.querySelector('canvas.gl').remove();
  // without 3D the type still plays; the mission captions take turns across their stretch of the scroll
  const caps = [...ui.querySelectorAll('.mission')];
  loop((dt) => {
    const s = clock.tick(dt); windows(s); if (bar) bar.style.width = `${s * 100}%`;
    const on = seg(s, MISSIONS[0] - 0.01, MISSIONS[0]) * (1 - seg(s, MISSIONS[1], MISSIONS[1] + 0.01)), at = Math.min(caps.length - 1, Math.floor(seg(s, MISSIONS[0], MISSIONS[1]) * caps.length));
    caps.forEach((el, i) => { const op = i === at ? on : 0; el.style.opacity = op; el.style.visibility = op < 0.01 ? 'hidden' : 'visible'; });
  });
} else start();

function start() {
  if (!CAPTURE) walk = stepScroll(track, STOPS, PACE, FIRM);
  const canvas = stage.querySelector('canvas.gl');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30000);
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
  const wallGlow = new THREE.PointLight(0x9fd0ff, 0, 30, 1.2);
  orbit.add(sunLight, sunLight.target, fill, bounce, wallGlow);

  const glowMap = glowTexture('rgba(255,255,255,1)', 'rgba(255,170,90,0.6)');
  const mkGlow = (r, g, b) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: new THREE.Color(r, g, b), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); sp.visible = false; orbit.add(sp); return sp; };
  const plasma = mkGlow(4, 1.9, 0.7), trail = mkGlow(2.2, 0.8, 0.28);
  const hotLight = new THREE.PointLight(0xff7a2a, 0, 30, 1.4); orbit.add(hotLight);
  // the sheath of burning air around a body coming in from orbit: a long cone of streaming fire, nose first
  const sheathU = { uTime: { value: 0 }, uGain: { value: 0 } };
  const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 2.9, 11, 64, 1, true), new THREE.ShaderMaterial({
    uniforms: sheathU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uTime, uGain; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float along = clamp(1.0 - vUv.y, 0.0, 1.0); float ax = abs(vUv.x - 0.5) * 2.0;
        float n = noise(vec2(ax * 22.0, along * 5.0 - uTime * 8.0)), n2 = noise(vec2(ax * 64.0, along * 15.0 - uTime * 17.0));
        float streak = n * n * 0.9 + pow(n2, 4.0) * 1.1;
        float rim = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0001, 1.0), 1.4);
        float fade = smoothstep(0.0, 0.05, along) * pow(clamp(1.0 - along, 0.0001, 1.0), 1.5);
        vec3 col = mix(vec3(2.4, 1.5, 0.75), vec3(2.0, 0.6, 0.13), smoothstep(0.0, 0.4, along)); col = mix(col, vec3(0.75, 0.09, 0.03), smoothstep(0.36, 1.0, along));
        gl_FragColor = vec4(col * (0.2 + 0.8 * rim) * (0.3 + streak) * fade * uGain, 1.0); }`,
  }));
  sheath.frustumCulled = false; sheath.visible = false; sheath.renderOrder = 7; scene.add(sheath);
  const AIRDIR = new THREE.Vector3(0, -0.5, -0.866).normalize(), qS = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  const burn = (pos, dir, gain, t) => { sheath.visible = gain > 0.004; if (!sheath.visible) return; qS.setFromUnitVectors(UP, dir); sheath.quaternion.copy(qS); sheath.position.copy(pos).addScaledVector(dir, 2.7 - 5.5); sheathU.uGain.value = gain; sheathU.uTime.value = calm ? 0 : t; };

  // the robot lives outside the orbit group: it is in every world of the story
  const bot = buildAndroid();
  const rig = new THREE.Group(); rig.add(bot.root); scene.add(rig);
  const mind = buildMind(bot, rig);
  const brain = buildBrain();
  brain.group.scale.setScalar(0.52);
  rig.add(brain.group);
  const shock = new THREE.Mesh(new THREE.TorusGeometry(1, 0.0028, 8, 160), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  rig.add(shock);

  // ---------- Air and sea ----------
  const dive = buildDive({ small });
  dive.group.visible = false; scene.add(dive.group);
  const envAir = bakeEnv(hd.renderer, (s, glow) => {
    glow(0x7fb6ff, 1.6, new THREE.SphereGeometry(300, 24, 16), [0, 0, 0]);
    glow(0xfff2dc, 50, new THREE.SphereGeometry(6, 16, 12), [dive.sun.x * 100, dive.sun.y * 100, dive.sun.z * 100]);
    glow(0x0b3a5c, 1.0, new THREE.PlaneGeometry(600, 600), [0, -60, 0]).lookAt(0, 0, 0);
  });
  const sea = buildSea({ small });
  sea.group.visible = false; scene.add(sea.group);
  sea.dress(bot);
  const envSea = bakeEnv(hd.renderer, (s, glow) => {
    glow(0x0f4f73, 0.9, new THREE.PlaneGeometry(300, 300), [0, 90, 0]).lookAt(0, 0, 0);
    glow(0xdff6ff, 14, new THREE.SphereGeometry(4, 16, 12), [-10, 14, 40]);
    glow(0xdff6ff, 10, new THREE.SphereGeometry(3, 16, 12), [30, 10, 30]);
    glow(0x06202e, 1, new THREE.SphereGeometry(200, 16, 12), [0, 0, 0]);
  });
  const seaFog = new THREE.FogExp2(0x02202e, 0.04);
  scene.environment = envSpace; // the story opens in orbit

  // ---------- The matrix ----------
  // The wall and its five live scenes are the heaviest part to build, and they come half way down. They are built a
  // piece at a time once the opening is on the screen (or at once, if the visitor gets there first).
  const MC = new THREE.Vector3(0, 0.25, 0); // the centre of the wall
  const N = ui.querySelectorAll('.mission').length;
  const REACH = 7; // how far away the wall stands
  const pieces = buildVignettes({ env: envSpace, envSea, renderer: hd.renderer });
  let vignettes = null, matrix = null;
  function buildWall(all) {
    while (!matrix) {
      const p = pieces.next();
      if (p.done) {
        vignettes = p.value;
        matrix = buildMatrix({ renderer: hd.renderer, vignettes, small });
        matrix.group.position.copy(MC); orbit.add(matrix.group);
        if (shopLight) relight();
      }
      if (!all) break;
    }
    return Boolean(matrix);
  }
  // the indoor mission scenes take the light of a real machine shop once it has loaded; without it they keep their own
  let shopLight = null, asked = null;
  const relight = () => { for (const vg of vignettes) if (vg.relight) vg.relight(shopLight); };
  const wantLight = () => asked || (asked = loadEnv(hd.renderer, WORKSHOP).then((e) => { shopLight = e; if (matrix) relight(); }).catch(() => {}));
  if (CAPTURE) { buildWall(true); wantLight(); }

  // ---------- Labels, chips and captions ----------
  const wires = stage.querySelector('.wires');
  // (kept in their order down the screen: the missing part above the head, then eye, core and hand)
  const labs = ['brain', 'eye', 'core', 'hand'].map((a) => ui.querySelector(`.lab[data-anchor="${a}"]`)).map((el) => ({ el, a: el.dataset.anchor, line: null, dot: null }));
  labs.forEach((l) => {
    l.line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l.dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); l.dot.setAttribute('r', '3');
    wires.append(l.line, l.dot);
  });
  const brainAnchor = new THREE.Object3D(); brain.group.add(brainAnchor); brainAnchor.position.set(-0.85, 0.1, 0);
  // Each label has its own height on the screen, but never sits on the heading or on the label above it.
  // In a short window the smaller labels drop their second line, so all four still fit.
  const partsHead = ui.querySelector('#vision'), labY = [0, 0, 0, 0];
  function placeLabs(sm) {
    const want = sm ? [0.29, 0.47, 0.6, 0.73] : [0.36, 0.55, 0.68, 0.81], top = partsHead.offsetTop + partsHead.offsetHeight + (H < 480 ? 10 : sm ? 14 : 24);
    for (const tight of [false, true]) {
      ui.classList.toggle('labs-tight', tight);
      const hs = labs.map((l) => l.el.offsetHeight), gap = H < 480 ? 6 : sm ? 10 : 14;
      let end = H - 16;
      for (let i = labs.length - 1; i >= 0; i--) { labY[i] = Math.min(want[i] * H, end - hs[i]); end = labY[i] - gap; }
      let from = top;
      labs.forEach((l, i) => { labY[i] = Math.max(labY[i], from); from = labY[i] + hs[i] + gap; });
      if (from - gap <= H - 8) break;
    }
  }
  const anchorOf = { eye: bot.anchors.eye, hand: bot.anchors.hand, core: bot.anchors.core, brain: brainAnchor };
  const chips = [...ui.querySelectorAll('.chip')].map((el) => {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line'), dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('r', '3'); line.setAttribute('class', el.classList.contains('chip--yes') ? 'yes' : 'no'); dot.setAttribute('class', line.getAttribute('class'));
    wires.append(line, dot); return { el, line, dot };
  });
  const steps = [...ui.querySelectorAll('[data-step]')];
  const missions = [...ui.querySelectorAll('.mission')];
  const count = ui.querySelector('.missions__count');

  let W = 1, H = 1;
  const size = () => { W = stage.clientWidth; H = stage.clientHeight; hd.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); wires.setAttribute('viewBox', `0 0 ${W} ${H}`); };
  size(); addEventListener('resize', size);
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', (e) => { pointer.tx = e.clientX / innerWidth - 0.5; pointer.ty = e.clientY / innerHeight - 0.5; }, { passive: true });

  const cp = new THREE.Vector3(), ca = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), headW = new THREE.Vector3();
  let veilCss = '';
  const rp = new THREE.Vector3(), dirE = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion(), eul = new THREE.Euler();
  const L = lerp, still = { x: 0, y: 0 };
  let mode = 'orbit', lastStep = -1, lastMission = -1, fov = 32;
  const began = performance.now();
  let shown = CAPTURE ? 0 : Infinity; // when the picture first came up: the opening plays from here

  loop((dt, now) => {
    const s = clock.tick(dt);
    windows(s);
    if (bar) bar.style.width = `${(s * 100).toFixed(2)}%`;
    if (!matrix && s > MATRIX[0] - 0.02 && shown < now) buildWall(true);
    pointer.x += (pointer.tx - pointer.x) * 0.05; pointer.y += (pointer.ty - pointer.y) * 0.05;
    if (now < shown && shown !== Infinity) shown = now;
    frame(s, dt, shown === Infinity ? 0 : now - shown);
  });

  // One moment of the story: everything placed for position s, "now" ms after the picture came up. An unseen frame
  // only places the scene (it touches nothing in the page and shows nothing), so that it can be got ready early.
  function frame(s, dt, now, unseen = false) {
    const t = now / 1000;
    const sm = narrow();

    // ---------- Story weights ----------
    const intro = calm ? 1 : eout(clamp(t / 2.6));
    const kSplit = eio(seg(s, 0.016, 0.0905)) * (1 - eio(seg(s, o(0.37), o(0.45))));
    const kUp = seg(s, HOLO[0], HOLO[1]);
    const kHolo = sstep(kUp) * (1 - sstep(seg(s, o(0.425), o(0.455))));
    const kDrop = eio(seg(s, o(0.34), o(0.445)));
    const boot = sstep(seg(s, o(0.435), o(0.47)));
    const kBust = eio(seg(s, o(0.41), o(0.5)));
    const kMind = eio(seg(s, MIND[0] - 0.012, MIND[0] + 0.03));
    const mindOn = sstep(seg(s, MIND[0], MIND[0] + 0.02)) * (1 - sstep(seg(s, MIND[1] - 0.012, MIND[1] + 0.006)));
    const mindK = seg(s, MIND[0] + 0.004, MIND[1] - 0.012);
    const kMat = eio(seg(s, MATRIX[0] - 0.004, MATRIX[0] + 0.04));
    const matOn = seg(s, MATRIX[0], MATRIX[0] + 0.05) * (1 - seg(s, MATRIX[1] - 0.022, MATRIX[1]));
    const focus = sstep(seg(s, MISSIONS[0] - 0.022, MISSIONS[0])) * (1 - sstep(seg(s, MISSIONS[1] - 0.004, MISSIONS[1] + 0.008)));
    const per = (MISSIONS[1] - MISSIONS[0]) / N;
    let turn = -1.15 * (1 - eio(seg(s, MATRIX[0], MISSIONS[0] - 0.006)));
    for (let i = 1; i < N; i++) turn += eio(seg(s, MISSIONS[0] + i * per - per * 0.38, MISSIONS[0] + i * per));
    turn += 0.5 * eio(seg(s, MISSIONS[1], MATRIX[1]));
    const kTip = eio(seg(s, FALL[0], FALL[0] + 0.017));
    const kFall = seg(s, FALL[0] + 0.008, FALL[1]);
    const next = s >= SEA ? 'sea' : s >= AIR[0] ? 'air' : 'orbit';

    // ---------- Switch worlds (each switch is hidden: a flash of hot air, then the splash) ----------
    if (next !== mode) {
      mode = next;
      orbit.visible = mode === 'orbit'; dive.group.visible = mode === 'air'; sea.group.visible = mode === 'sea';
      scene.environment = mode === 'orbit' ? envSpace : mode === 'air' ? envAir : envSea;
      scene.fog = mode === 'sea' ? seaFog : null;
      hd.bloomPass.strength = mode === 'sea' ? 0.26 : mode === 'air' ? 0.36 : 0.42;
      if (mode !== 'sea') scene.background.set(0x000000);
      hd.finish.uniforms.uWater.value = mode === 'sea' && !calm ? 1 : 0;
      if (mode !== 'sea') sea.rest();
      if (mode !== 'orbit') { bot.setExplode(0); bot.setGhost(0); brain.group.visible = false; shock.visible = false; mind.update(t, 0, 0); }
      else brain.group.visible = true;
      rig.scale.setScalar(1); camera.up.set(0, 1, 0); scene.environmentIntensity = mode === 'sea' ? 0.5 : 1;
    }
    // the veil: hot air on the way in, cloud on the way down, foam and water at the splash
    let vo = 0, vk = 'hot', line = 0, vr = 255, vg = 255, vb = 255;
    if (mode === 'orbit') { vo = sstep(seg(s, AIR[0] - 0.006, AIR[0])); vk = 'hot'; }

    let fovGoal = 32;
    if (mode === 'orbit') {
      // ---------- The robot ----------
      bot.pose(calm ? 0 : t, kSplit, pointer);
      bot.setExplode(kSplit);
      bot.setGhost(kSplit);
      const pulse = 0.85 + 0.15 * Math.sin(t * 2.2);
      bot.setGlow((0.9 + boot * 2.2) * pulse * (1 - kSplit * 0.75) * intro, (1.0 + boot * 2.6) * pulse * (1 - kSplit * 0.7) * intro, kTip * 2.4 + (calm ? 0 : Math.max(0, Math.sin(t * 0.9)) ** 12 * 0.9 * (1 - kMind)));
      const idle = (1 - kSplit) * (1 - kBust);
      eul.set(
        L(L(0.08, 0, kSplit), 0, kBust) + (calm ? 0 : Math.sin(t * 0.21) * 0.03) * idle,
        L(L(L(L(-0.52 + (calm ? 0 : Math.sin(t * 0.17) * 0.1) * idle, -0.38, kSplit), -0.13, kBust), 0.16, kMind), Math.PI - (sm ? 0.1 : 0.3), kMat),
        L(-0.12 + (calm ? 0 : Math.sin(t * 0.13) * 0.03), 0, Math.max(kSplit, kBust)),
      );
      qA.setFromEuler(eul);
      rp.set(0, (calm ? 0 : Math.sin(t * 0.4) * 0.06) * (1 - kSplit) - (1 - intro) * 0.9, 0);
      // before the wall it stands low in the frame with its back to us; then it tips over and falls to the planet
      rp.lerp(v.set(sm ? 0.55 : L(2.0, 1.62, focus), sm ? -4.05 : L(-2.2, -2.02, focus), sm ? 0.4 : -1.6), kMat * (1 - kTip));
      // the line of the fall: down, and forward over the curve of the planet
      dirE.copy(EARTH).sub(rp).normalize().multiplyScalar(0.82).add(v.set(0.1, 0, -0.72)).normalize();
      qB.setFromUnitVectors(up, dirE); qC.setFromAxisAngle(up, kFall * 2.6); qB.multiply(qC);
      qA.slerp(qB, kTip);
      rp.addScaledVector(dirE, 9.5 * kFall * kFall);
      rig.position.copy(rp); rig.quaternion.copy(qA);
      // the air starts to glow ahead of it
      { const hot = sstep(seg(kFall, 0.35, 1)) * (calm ? 1 : 0.85 + Math.random() * 0.3); plasma.visible = hot > 0.002; plasma.position.copy(rp).addScaledVector(dirE, 2.1); plasma.scale.setScalar(1 + hot * 9); plasma.material.opacity = hot; trail.visible = plasma.visible; trail.position.copy(rp).addScaledVector(dirE, -1.5); trail.scale.set(3 + hot * 4, 3 + hot * 14, 1); trail.material.opacity = hot * 0.55; hotLight.position.copy(plasma.position); hotLight.intensity = hot * 40; burn(rp, dirE, hot * 0.7, t); }
      if (kTip > 0) bot.poseAs('dive', kTip);
      if (kMat > 0 && kTip < 1) { bot.head.rotation.y += Math.sin(turn * 2.1) * 0.2 * kMat * (1 - kTip); bot.head.rotation.x += -0.22 * kMat * (1 - kTip); }

      // ---------- The hologram: above the head, then down into it ----------
      bot.anchors.crown.getWorldPosition(headW); rig.worldToLocal(headW);
      const hover = 1.18 + (calm ? 0 : Math.sin(t * 0.8) * 0.04);
      brain.group.position.set(headW.x, headW.y + L(hover, -0.38, kDrop) - (1 - eout(kUp)) * 0.45, headW.z);
      brain.group.scale.setScalar(L(0.82, 0.3, kDrop));
      brain.group.rotation.y = (calm ? 0.5 : t * 0.25) + s * 12;
      brain.update(t, kHolo, hd.dpr, L(1.35, 0.6, kDrop));
      const ring = seg(s, o(0.44), 0.2515); // gone by the time the story rests there
      shock.visible = ring > 0 && ring < 1;
      shock.position.set(headW.x, headW.y - 0.38, headW.z); shock.rotation.x = Math.PI / 2;
      shock.scale.setScalar(0.2 + eout(ring) * 3.4);
      { const f = (1 - ring) * (1 - ring) * 1.6; shock.material.color.setRGB(0.3 * f, 0.8 * f, 1.0 * f); }

      // ---------- Imagine, judge, act ----------
      mind.update(t, mindK, mindOn);
      const step = mindOn < 0.05 ? 0 : mind.state.phase;
      if (step !== lastStep && !unseen) { lastStep = step; steps.forEach((el) => el.classList.toggle('is-on', Number(el.dataset.step) === step)); }

      // ---------- The matrix ----------
      if (matrix) matrix.update(t, dt / 1000, matOn, turn, focus, seg(s, MISSIONS[0] - 0.024, MISSIONS[0] - 0.002) * (1 - seg(s, MATRIX[1] - 0.02, MATRIX[1] - 0.006)));
      wallGlow.position.set(MC.x, MC.y, MC.z - 5.5); wallGlow.intensity = 16 * matOn * (0.85 + 0.15 * Math.sin(t * 3.1));

      // ---------- Light: the sun rises over the limb as the page opens ----------
      const rise = L(-0.075, -0.018, intro);
      v.set(sunDir.x, rise, sunDir.z).normalize();
      // on the way down the daylight comes round, so the fall is into a bright blue planet
      space.uniforms.uSun.value.copy(v).lerp(w.copy(camera.position).sub(EARTH).normalize(), eio(seg(s, FALL[0], FALL[0] + 0.02)) * 0.8).normalize();
      space.sunG.position.copy(v).multiplyScalar(420).add(camera.position);
      space.stars.position.copy(camera.position);
      sunLight.position.copy(v).multiplyScalar(30).add(rp); sunLight.target.position.copy(rp);
      sunLight.intensity = 5.2 * intro * (1 - kSplit * 0.45) * (1 - kMat * 0.35 * (1 - kTip));
      const dim = kMat * (1 - kTip);
      fill.intensity = 1.0 * (0.4 + 0.6 * intro) * (1 - 0.9 * dim);
      scene.environmentIntensity = 1 - 0.82 * dim;
      space.uniforms.uHaze.value = 0.32 * sstep(seg(s, FALL[0] + 0.006, FALL[0] + 0.02)) + 0.68 * sstep(seg(s, FALL[1] - 0.012, FALL[1]));
      space.uniforms.uAir.value = 1 - sstep(seg(s, FALL[0] + 0.01, FALL[0] + 0.024));
      space.starMat.uniforms.uFade.value = 1 - sstep(seg(s, FALL[0] + 0.012, FALL[0] + 0.03));
      space.update(t, hd.dpr);

      // ---------- Camera ----------
      if (sm) { cp.set(0, 0.2, 18.5); ca.set(0, 0.2, 0); } else { cp.set(-0.5, 0.5, 8.4); ca.set(-0.5, 0.42, 0); }
      cp.lerp(v.set(sm ? 0 : -0.4, 1.0, sm ? 23 : 14.6), kSplit); ca.lerp(w.set(sm ? 0 : -0.4, 1.0, 0), kSplit);
      cp.lerp(v.set(sm ? 0 : -0.9, 1.25, sm ? 8.2 : 5.6), kBust); ca.lerp(w.set(sm ? 0 : -0.5, 1.1, 0), kBust);
      cp.lerp(v.set(sm ? 0.62 : 0.2, sm ? 0.95 : 0.98, sm ? 15 : 6.7), kMind); ca.lerp(w.set(sm ? 0.62 : 0.3, sm ? 0.95 : 0.84, 0.3), kMind);
      // inside the wall: wide to take it in, then closer as each mission comes to the front
      const zWide = sm ? 6.4 : 6.2, zNear = sm ? 5.2 : 2.5;
      cp.lerp(v.set(MC.x, MC.y, L(zWide, zNear, focus)), kMat); ca.lerp(w.set(MC.x, MC.y, -REACH), kMat);
      // the fall: behind and above the robot, looking down its line at the planet
      v.copy(rp).addScaledVector(dirE, -L(sm ? 16 : 9, sm ? 11 : 5.2, kFall)).addScaledVector(up, L(2.4, 1.7, kFall)).add(w.set(sm ? 0.3 : L(1.4, 0.7, kFall), 0, 1.2));
      if (!calm) { const sh = sstep(seg(kFall, 0.3, 1)) * 0.07; v.x += Math.sin(t * 43) * sh; v.y += Math.cos(t * 37) * sh; }
      cp.lerp(v, kTip); ca.lerp(w.copy(rp).addScaledVector(dirE, 7).addScaledVector(up, 1.2), kTip);
      camera.up.set(0, 1, 0);
      camera.position.copy(cp); camera.lookAt(ca);
      const still2 = (1 - kMat) * (1 - kTip) + kMat * 0.35 * (1 - kTip);
      camera.position.x += pointer.x * 0.3 * still2; camera.position.y -= pointer.y * 0.2 * still2;
      // where the robot sits in the frame: right of the copy on wide screens, above it on phones
      const side = (1 - kMat);
      const fx = sm ? 0.13 * kSplit : L(L(L(0.2, 0.19, kSplit), 0.16, kBust), 0.15, kMind) * side;
      const fy = sm ? L(L(L(-0.27, 0.03, kSplit), -0.16, kBust), -0.25, kMind) * side + kMat * (1 - kTip) * -0.04 : 0;
      camera.setViewOffset(W, H, -fx * W, -fy * H, W, H);
      if (sm) fovGoal = L(32, 46, kMat * (1 - kTip));
      fovGoal = L(fovGoal, sm ? 44 : 40, sstep(seg(kFall, 0.15, 1)) * kTip);
      hd.finish.uniforms.uFade.value = L(0.0, 1, sstep(clamp(t / 1.4)));
    } else if (mode === 'air') {
      const k = seg(s, AIR[0], AIR[1]);
      bot.pose(calm ? 0 : t, 0, still); bot.poseAs('dive', 1);
      bot.setGlow(1.0, 1.1, 1.8 * (1 - sstep(seg(k, 0.5, 0.8))));
      dive.update(k, t, camera, rig, { W, H, sm, hd });
      fovGoal = sm ? 44 : 40;
      burn(rig.position, AIRDIR, (1 - sstep(seg(k, 0.06, 0.3))) * 0.6, t);
      const flash = 1 - sstep(seg(s, AIR[0], AIR[0] + 0.008)), plunge = seg(k, 0.955, 1);
      if (flash > 0.001) { vo = flash; vk = 'hot'; }
      else if (plunge > 0) { vo = 1; vk = 'water'; line = plunge; }
      else { vo = dive.white; vk = 'cloud'; }
      hd.finish.uniforms.uFade.value = 1;
    } else {
      const k = seg(s, SEA, 1);
      sea.update(t, dt / 1000, k, camera, { W, H, sm, pointer, hd, scene, fog: seaFog, rig, bot });
      sheath.visible = false;
      vo = 1 - sstep(seg(s, SEA, SEA + 0.016)); vk = 'water'; line = 1;
      hd.finish.uniforms.uFade.value = 1;
    }
    if (Math.abs(fovGoal - fov) > 0.005) { fov = fovGoal; camera.fov = fov; camera.updateProjectionMatrix(); }
    if (unseen) return;
    if (veil) {
      veil.style.opacity = vo.toFixed(3); veil.style.visibility = vo < 0.004 ? 'hidden' : 'visible';
      if (vo >= 0.004) {
        // hot air is a fireball seen from inside; cloud is soft and white; water is a line that climbs the glass
        let bgCss;
        if (vk === 'hot') bgCss = 'radial-gradient(circle at 50% 56%, #ffffff 0%, #fff3dc 18%, #ffd39a 46%, #ffab5e 78%, #ff7d2e 100%)';
        else if (vk === 'cloud') bgCss = 'radial-gradient(ellipse at 50% 62%, #ffffff 0%, #eef4fb 55%, #d5e0ee 100%)';
        else { const y = -14 + line * 132; bgCss = `linear-gradient(to top, #06405f 0%, #0d6e98 ${Math.max(0, y - 46).toFixed(1)}%, #49b3d6 ${Math.max(0, y - 12).toFixed(1)}%, #d9f3fb ${Math.max(0, y - 2.5).toFixed(1)}%, #ffffff ${Math.max(0, y).toFixed(1)}%, rgba(255,255,255,0.55) ${(y + 1.2).toFixed(1)}%, rgba(255,255,255,0) ${(y + 5).toFixed(1)}%)`; }
        if (bgCss !== veilCss) { veilCss = bgCss; veil.style.background = bgCss; }
      }
    }

    // ---------- Part labels ----------
    const show = seg(s, 0.096, 0.097) * (1 - sstep(seg(s, 0.158, 0.177)));
    if (show > 0 && mode === 'orbit') placeLabs(sm);
    labs.forEach((l, i) => {
      const op = show * sstep(seg(s, LABELS[i], LABELS[i] + 0.0095));
      if (op < 0.01 || mode !== 'orbit') { l.el.style.visibility = 'hidden'; l.line.style.opacity = 0; l.dot.style.opacity = 0; return; }
      anchorOf[l.a].getWorldPosition(v);
      const p = toScreen(v, camera, W, H);
      const lw = l.el.offsetWidth;
      const x = sm ? 16 : W * 0.046, y = labY[i];
      l.el.style.visibility = 'visible'; l.el.style.opacity = op;
      l.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      l.line.setAttribute('x1', p.x); l.line.setAttribute('y1', p.y); l.line.setAttribute('x2', Math.min(x + lw + 14, p.x - 6)); l.line.setAttribute('y2', y + 12);
      l.dot.setAttribute('cx', p.x); l.dot.setAttribute('cy', p.y);
      l.line.style.opacity = op * 0.7; l.dot.style.opacity = op;
    });

    // ---------- Verdicts on the three imagined futures: a tag at the edge, a line to each arm ----------
    chips.forEach((c, i) => {
      const j = mode === 'orbit' ? mind.state.judged[i] * mindOn * (i === 2 ? 1 : 1 - sstep(seg(mindK, 0.76, 0.82))) : 0;
      if (j < 0.02) { c.el.style.visibility = 'hidden'; c.line.style.opacity = 0; c.dot.style.opacity = 0; return; }
      mind.elbowWorld(i, v);
      const p = toScreen(v, camera, W, H), op = sstep(clamp(j * 1.6));
      const cw = c.el.offsetWidth, ch = c.el.offsetHeight;
      const x = sm ? W - cw - 14 : Math.min(W - cw - W * 0.046, p.x + W * 0.2), y = (sm ? [0.1, 0.145, 0.5] : [0.2, 0.262, 0.72])[i] * H;
      c.el.style.visibility = 'visible'; c.el.style.opacity = op;
      c.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      c.line.setAttribute('x1', p.x); c.line.setAttribute('y1', p.y); c.line.setAttribute('x2', x + (i === 2 ? cw * 0.5 : 0)); c.line.setAttribute('y2', i === 2 ? y : y + ch / 2);
      c.dot.setAttribute('cx', p.x); c.dot.setAttribute('cy', p.y);
      c.line.style.opacity = op * 0.8; c.dot.style.opacity = op;
    });

    // ---------- Mission captions ----------
    const capOn = mode === 'orbit' ? focus : 0;
    if (missions[0]) missions[0].parentNode.style.setProperty('--scrim', capOn.toFixed(3));
    const weight = matrix ? matrix.state.weight : missions.map(() => 0), active = matrix ? matrix.state.active : 0;
    missions.forEach((el, i) => {
      const op = capOn * sstep(clamp(weight[i] * 2.2 - 1.2));
      el.style.opacity = op.toFixed(3); el.style.visibility = op < 0.01 ? 'hidden' : 'visible';
      el.style.translate = `0 ${((1 - weight[i]) * 14).toFixed(1)}px`;
    });
    if (count && active !== lastMission) { lastMission = active; count.textContent = `0${lastMission + 1} / 0${N}`; }
    if (count) { count.style.opacity = capOn.toFixed(3); count.style.visibility = capOn < 0.01 ? 'hidden' : 'visible'; }

    if (shown === Infinity) return; // the first picture is still being built: the words are already there to read
    if (mode === 'orbit' && matrix) matrix.render(t, dt / 1000);
    hd.render(dt, now);
  }

  // ---------- Getting ready ----------
  if (CAPTURE) {
    // a recorder waits for the tile drawings before it takes its first frame
    window.__ready = false; Promise.race([Promise.all([matrix.ready, wantLight()]), new Promise((r) => setTimeout(r, 6000))]).then(() => { window.__ready = true; });
    return;
  }
  // First what the visitor is looking at, then everything else, nearest first, a little at a time. Each entry in
  // MOMENTS is a position where something comes into the picture that was not there before.
  // While the opening plays, and while one of the robot's actions is on its way, nothing else is built: every frame
  // goes to what the visitor is watching. The work goes on in the rests between (and, past the last stop, as before).
  const ready = makeReady(hd.renderer, () => clock.s > STOPS[STOPS.length - 1] + 0.005 || (shown + 2800 < performance.now() - began && !(walk && walk.moving) && clock.still));
  const MOMENTS = [0, 0.06, 0.1, 0.15, 0.236, 0.3, 0.36, 0.42, 0.47, 0.56, 0.662, 0.672, 0.685, 0.715, 0.745, 0.756, 0.8, 0.87, 0.97];
  const LATER = 9000; // a time by which the opening has played out
  const moment = (s) => ({ set: () => frame(s, 16, LATER, true), scene, camera, target: () => hd.target, draw: hd.drawUnseen });
  const screen = (sc) => ({ set: () => sc.vg.update(0.6, 0.016), scene: sc.vg.scene, camera: sc.vg.camera, target: () => sc.rt, draw: () => matrix.warm(sc) });
  (async () => {
    try {
      if (clock.s > MATRIX[0] - 0.02) buildWall(true);
      await ready.prepare(moment(clock.s), true);
      // the first actions are a scroll away: they are ready before the picture comes up
      if (clock.s < 0.02) for (const s of [0.06, 0.1, 0.15]) await ready.prepare(moment(s), true);
    } catch (e) { console.warn(e); }
    shown = performance.now() - began;
    const left = MOMENTS.filter((s) => Math.abs(s - clock.s) > 0.001);
    let light = false; const lit = wantLight().then(() => { light = true; });
    let screens = null;
    while (left.length || !screens || screens.length) {
      await ready.rest();
      // nearest first: the next thing ahead of the visitor, or else the closest one behind
      const at = clock.s;
      let i = left.findIndex((s) => s >= at - 0.03); if (i < 0) i = left.length - 1;
      const next = left[i];
      if (next === undefined || next > MATRIX[0]) {
        if (!matrix) { buildWall(); continue; }
        if (!screens) { screens = [...matrix.screens]; await Promise.race([Promise.all([matrix.ready, lit]), new Promise((r) => setTimeout(r, light ? 1500 : 4000))]); continue; }
        if (screens.length && (next === undefined || at < MATRIX[1])) { await ready.prepare(screen(screens.shift())); continue; }
      }
      if (next !== undefined) { left.splice(i, 1); await ready.prepare(moment(next)); }
    }
    root.dataset.ready = 'all';
  })().catch((e) => console.warn(e)); // whatever was not got ready is built when it is reached, as before
}
