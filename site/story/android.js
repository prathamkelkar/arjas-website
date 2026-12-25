// The space robot: a humanoid explorer built from smooth turned and rounded shells (white ceramic armour over
// graphite joints, a dark glass visor, a propulsion pack). Every armour piece has a faint "ghost" twin, an outline of
// light, so the robot can fade into a schematic when it opens up, and solid again when it closes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three-0.187/jsm/geometries/RoundedBoxGeometry.js';

let Q = 1;
const S = (n) => Math.max(6, Math.round(n * Q));
function lathe(pts, seg = 80, steps = 64) {
  seg = S(seg); steps = S(steps);
  const curve = new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y)));
  return new THREE.LatheGeometry(curve.getPoints(steps).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y)), seg);
}
const rbox = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 6, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

// detail: 1 for the hero robot; lower for the small copies on the mission screens
export function buildAndroid({ ghost = true, detail = 1 } = {}) {
  Q = detail;
  const M = {
    ceramic: new THREE.MeshPhysicalMaterial({ color: 0xf5f4f0, roughness: 0.28, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12 }),
    graphite: new THREE.MeshStandardMaterial({ color: 0x17191e, roughness: 0.42, metalness: 0.75 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xc4c9d0, roughness: 0.22, metalness: 1 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xff4f12, roughness: 0.34, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.18 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x030408, roughness: 0.05, metalness: 0.95, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.7 }),
    eye: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    core: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    jet: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  };
  const solidMats = [M.ceramic, M.graphite, M.metal, M.accent, M.glass];
  const ghostMat = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color(0.42, 0.62, 0.95) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uOpacity; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 2.6); gl_FragColor = vec4(uColor * (0.006 + f * 0.2) * uOpacity, 1.0); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });

  const parts = [];
  const part = (g, off) => { parts.push({ g, base: g.position.clone(), off: new THREE.Vector3(...off) }); return g; };
  const mesh = (parent, geo, mat, pos, rot, scl) => {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); if (scl) m.scale.set(...scl);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const group = (parent, pos) => { const g = new THREE.Group(); if (pos) g.position.set(...pos); parent.add(g); return g; };
  const HP = Math.PI / 2;

  const root = new THREE.Group();

  // ---------- Pelvis and waist ----------
  const pelvis = group(root, [0, 0, 0]);
  mesh(pelvis, lathe([[0, -0.21], [0.19, -0.2], [0.3, -0.09], [0.315, 0.03], [0.27, 0.12], [0, 0.13]]), M.ceramic, null, null, [1, 1, 0.74]);
  mesh(pelvis, rbox(0.2, 0.2, 0.24, 0.06), M.graphite, [0, -0.15, 0]);
  mesh(pelvis, new THREE.TorusGeometry(0.287, 0.016, S(16), S(96)), M.metal, [0, 0.1, 0], [HP, 0, 0], [1, 0.74, 1]);
  part(pelvis, [0, -0.2, 0]);

  const waist = group(root, [0, 0.13, 0]);
  mesh(waist, new THREE.CylinderGeometry(0.17, 0.19, 0.34, S(48)), M.graphite, [0, 0.16, 0], null, [1, 1, 0.76]);
  for (let i = 0; i < 5; i++) mesh(waist, new THREE.TorusGeometry(0.2 + i * 0.012, 0.036, S(20), S(96)), M.graphite, [0, 0.035 + i * 0.066, 0], [HP, 0, 0], [1, 0.76, 1]);
  for (const sx of [-1, 1]) mesh(waist, rbox(0.15, 0.2, 0.05, 0.022), M.ceramic, [sx * 0.085, 0.17, 0.165], [0.05, sx * 0.32, 0]);
  mesh(waist, rbox(0.012, 0.2, 0.012, 0.004), M.accent, [0, 0.17, 0.19]);
  part(waist, [0, -0.08, 0]);

  // ---------- Chest ----------
  const chest = group(root, [0, 0.44, 0]);
  mesh(chest, lathe([[0, 0], [0.24, 0.005], [0.31, 0.05], [0.4, 0.22], [0.5, 0.44], [0.535, 0.58], [0.5, 0.68], [0.38, 0.75], [0.2, 0.785], [0, 0.79]], 96), M.ceramic, null, null, [1, 1, 0.64]);
  mesh(chest, new THREE.TorusGeometry(0.2, 0.03, S(20), S(80)), M.metal, [0, 0.785, 0], [HP, 0, 0], [1, 0.82, 1]);
  mesh(chest, new THREE.TorusGeometry(0.405, 0.006, S(8), S(120)), M.graphite, [0, 0.225, 0], [HP, 0, 0], [1, 0.64, 1]);
  mesh(chest, new THREE.TorusGeometry(0.522, 0.006, S(8), S(120)), M.graphite, [0, 0.63, 0], [HP, 0, 0], [1, 0.64, 1]);
  mesh(chest, rbox(0.52, 0.25, 0.07, 0.035), M.ceramic, [0, 0.5, 0.292], [-0.13, 0, 0]);
  mesh(chest, rbox(0.3, 0.014, 0.02, 0.006), M.accent, [0, 0.345, 0.298], [-0.2, 0, 0]);
  mesh(chest, rbox(0.006, 0.3, 0.012, 0.002), M.graphite, [0, 0.19, 0.262], [-0.36, 0, 0]);
  for (const sx of [-1, 1]) { mesh(chest, rbox(0.11, 0.035, 0.02, 0.008), M.graphite, [sx * 0.27, 0.69, 0.252], [-0.5, sx * 0.5, 0]); mesh(chest, new THREE.SphereGeometry(0.008, S(12), S(8)), M.core, [sx * 0.27, 0.69, 0.266]).castShadow = false; }
  const coreG = group(chest, [0, 0.5, 0.332]);
  coreG.rotation.x = -0.13;
  mesh(coreG, rbox(0.2, 0.05, 0.012, 0.006), M.glass);
  mesh(coreG, rbox(0.12, 0.009, 0.006, 0.003), M.core, [0, 0, 0.006]).castShadow = false;
  for (const k of [-1, 1]) mesh(coreG, new THREE.SphereGeometry(0.006, S(12), S(8)), M.core, [k * 0.08, 0, 0.006]).castShadow = false;
  for (let i = 0; i < 6; i++) mesh(chest, rbox(0.085, 0.07, 0.07, 0.02), M.graphite, [0, 0.07 + i * 0.105, -0.2 - Math.sin((i / 5) * Math.PI) * 0.12]);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) mesh(chest, rbox(0.012, 0.012, 0.16, 0.005), M.graphite, [sx * (0.335 + i * 0.03), 0.18 + i * 0.045, 0.1], [0, sx * 0.5, 0]);

  // Propulsion pack
  const pack = group(chest, [0, 0.42, -0.37]);
  mesh(pack, rbox(0.6, 0.72, 0.25, 0.08), M.ceramic);
  mesh(pack, rbox(0.44, 0.5, 0.03, 0.012), M.graphite, [0, 0, -0.117]);
  mesh(pack, rbox(0.3, 0.016, 0.02, 0.006), M.accent, [0, 0.3, -0.128]);
  for (const sx of [-1, 1]) {
    mesh(pack, new THREE.CapsuleGeometry(0.082, 0.42, S(12), S(32)), M.metal, [sx * 0.365, -0.02, 0.01]);
    mesh(pack, new THREE.TorusGeometry(0.085, 0.01, S(10), S(40)), M.accent, [sx * 0.365, 0.12, 0.01], [HP, 0, 0]);
  }
  const jets = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const n = group(pack, [sx * 0.2, sy * 0.27, -0.13]);
    mesh(n, lathe([[0.018, 0], [0.03, 0.02], [0.048, 0.07]], 40, 12), M.graphite, null, [-HP, 0, 0]);
    jets.push(mesh(n, new THREE.CircleGeometry(0.03, 24), M.jet, [0, 0, -0.03], [0, Math.PI, 0]));
  }
  mesh(pack, new THREE.CylinderGeometry(0.006, 0.006, 0.5, S(8)), M.metal, [0.25, 0.6, 0]);
  mesh(pack, new THREE.SphereGeometry(0.016, S(16), S(12)), M.core, [0.25, 0.86, 0]);
  part(pack, [0, 0.05, -0.7]);

  // ---------- Head ----------
  const head = group(root, [0, 1.235, 0]);
  mesh(head, new THREE.CylinderGeometry(0.085, 0.1, 0.2, S(40)), M.graphite, [0, 0.08, 0]);
  for (let i = 0; i < 3; i++) mesh(head, new THREE.TorusGeometry(0.1 - i * 0.004, 0.026, S(16), S(64)), M.graphite, [0, 0.025 + i * 0.058, 0], [HP, 0, 0]);
  const skull = group(head, [0, 0.47, 0.01]);
  skull.scale.set(1, 1.07, 1.09);
  mesh(skull, new THREE.SphereGeometry(0.33, S(96), S(64)), M.ceramic);
  mesh(skull, new THREE.TorusGeometry(0.331, 0.005, S(8), S(120)), M.graphite, null, [0, HP, 0]);
  for (const sx of [-1, 1]) {
    mesh(head, new THREE.CylinderGeometry(0.1, 0.1, 0.06, S(48)), M.graphite, [sx * 0.33, 0.47, 0], [0, 0, HP]);
    mesh(head, new THREE.TorusGeometry(0.078, 0.011, S(12), S(56)), M.accent, [sx * 0.362, 0.47, 0], [0, HP, 0]);
    mesh(head, new THREE.CylinderGeometry(0.045, 0.045, 0.012, S(32)), M.metal, [sx * 0.364, 0.47, 0], [0, 0, HP]);
  }
  mesh(head, rbox(0.05, 0.028, 0.36, 0.012), M.graphite, [0, 0.826, -0.03]);
  const visor = group(head, [0, 0.47, 0.01]);
  const vis = group(visor); vis.scale.set(1, 1.07, 1.09);
  mesh(vis, new THREE.SphereGeometry(0.337, S(128), S(72), HP - 1.3, 2.6, 0.66, 1.22), M.glass);
  mesh(vis, new THREE.TorusGeometry(0.2695, 0.0045, S(8), S(96), 2.6), M.metal, [0, -0.1035, 0], [HP, 0, HP - 1.3]);
  const eyes = [];
  for (const sx of [-1, 1]) {
    const d = new THREE.Vector3(sx * 0.3, 0.06, 1).normalize();
    const e = mesh(visor, new THREE.SphereGeometry(1, S(32), S(16)), M.eye, [d.x * 0.352, d.y * 0.372, d.z * 0.378], null, [0.06, 0.0075, 0.005]);
    e.lookAt(new THREE.Vector3(d.x * 2, d.y * 2 + 0.47, d.z * 2).add(head.position)); e.rotateZ(sx * 0.14); e.castShadow = false;
    eyes.push(e);
  }
  mesh(head, lathe([[0.2, -0.02], [0.17, 0.03], [0.13, 0.1], [0.115, 0.12]], 64, 16), M.ceramic);
  head.scale.setScalar(0.92);
  part(visor, [0, 0, 0.34]);
  part(head, [0, 0.42, 0]);

  // ---------- Arms ----------
  // One arm, hanging from its shoulder. With "only" set, every piece takes that one material (used for the faint
  // "possible future" arms) and nothing is registered for the exploded view.
  const HAND = 1.4;
  function makeArm(side, parent, only) {
    const m = (mat) => only || mat;
    const put = (par, geo, mat, pos, rot, scl) => { const x = mesh(par, geo, m(mat), pos, rot, scl); if (only) { x.castShadow = false; x.receiveShadow = false; x.renderOrder = 6; } return x; };
    const sh = group(parent, [side * 0.635, 1.02, 0]);
    put(sh, new THREE.SphereGeometry(0.19, S(56), S(40)), M.graphite);
    put(sh, new THREE.SphereGeometry(0.236, S(64), S(32), 0, Math.PI * 2, 0, 1.2), M.ceramic, [side * 0.01, 0.015, 0], [0, 0, -side * 0.35]);
    if (!only) put(sh, new THREE.TorusGeometry(0.2, 0.012, S(12), S(72)), M.accent, [-side * 0.07, 0, 0], [0, HP, 0]);
    put(sh, lathe([[0, -0.66], [0.095, -0.65], [0.122, -0.52], [0.15, -0.3], [0.156, -0.15], [0.13, -0.03], [0, -0.01]]), M.ceramic);
    if (!only) put(sh, new THREE.TorusGeometry(0.1515, 0.004, S(8), S(72)), M.graphite, [0, -0.36, 0], [HP, 0, 0]);
    const el = group(sh, [0, -0.68, 0]);
    put(el, new THREE.CylinderGeometry(0.098, 0.098, 0.25, S(48)), M.graphite, null, [0, 0, HP]);
    put(el, lathe([[0, -0.6], [0.07, -0.59], [0.096, -0.47], [0.136, -0.24], [0.128, -0.09], [0, -0.04]]), M.ceramic);
    if (!only) {
      for (const k of [-1, 1]) put(el, new THREE.CylinderGeometry(0.058, 0.058, 0.014, S(32)), M.accent, [k * 0.13, 0, 0], [0, 0, HP]);
      put(el, rbox(0.012, 0.2, 0.05, 0.005), M.accent, [side * 0.127, -0.27, 0]);
      put(el, rbox(0.07, 0.22, 0.012, 0.005), M.graphite, [0, -0.27, 0.127], [0.1, 0, 0]);
      put(el, new THREE.TorusGeometry(0.098, 0.004, S(8), S(64)), M.graphite, [0, -0.46, 0], [HP, 0, 0]);
      put(el, rbox(0.01, 0.05, 0.02, 0.004), M.core, [side * 0.118, -0.42, 0]).castShadow = false;
    }
    const wr = group(el, [0, -0.63, 0]);
    put(wr, new THREE.CylinderGeometry(0.072, 0.066, 0.06, S(40)), M.metal);
    // the hand, a little larger than life so it reads at a distance: a palm with a plate on its back, four fingers
    // of two joints each, and a thumb. The fingers run along -y, the palm faces +z.
    const hd = group(wr); hd.scale.setScalar(HAND);
    put(hd, rbox(0.13, 0.15, 0.058, 0.026), M.graphite, [0, -0.11, 0]);
    if (!only) { put(hd, rbox(0.1, 0.085, 0.012, 0.006), M.ceramic, [0, -0.1, -0.032]); put(hd, rbox(0.105, 0.02, 0.05, 0.008), M.metal, [0, -0.182, 0]); }
    const fingers = [];
    for (let i = 0; i < 4; i++) {
      const len = [0.92, 1.02, 1.0, 0.86][side === 1 ? 3 - i : i]; // index to little finger, from the thumb side
      const f = group(hd, [-0.047 + i * 0.031, -0.19, 0]);
      put(f, new THREE.CapsuleGeometry(0.0155, 0.05 * len, S(8), S(20)), M.graphite, [0, -0.03 * len, 0]);
      const f2 = group(f, [0, -0.068 * len, 0]);
      put(f2, new THREE.SphereGeometry(0.0165, S(14), S(10)), M.metal);
      put(f2, new THREE.CapsuleGeometry(0.014, 0.042 * len, S(8), S(20)), M.graphite, [0, -0.028 * len, 0]);
      if (!only) put(f2, new THREE.SphereGeometry(0.0155, S(16), S(12)), M.metal, [0, -0.054 * len, 0]);
      fingers.push([f, f2]);
    }
    // the thumb is on the outer edge of the hand when the palm faces forward, as on a person's hand
    const th = group(hd, [side * 0.066, -0.07, 0.016]);
    th.rotation.set(-0.3, 0, side * 0.75);
    put(th, new THREE.CapsuleGeometry(0.018, 0.045, S(8), S(20)), M.graphite, [0, -0.036, 0]);
    const th2 = group(th, [0, -0.074, 0]);
    put(th2, new THREE.CapsuleGeometry(0.016, 0.034, S(8), S(20)), M.graphite, [0, -0.026, 0]);
    if (!only) put(th2, new THREE.SphereGeometry(0.0165, S(16), S(12)), M.metal, [0, -0.048, 0]);
    const palm = new THREE.Object3D(); palm.position.set(0, -0.2, 0.05); wr.add(palm);
    if (!only) { part(wr, [0, -0.12, 0]); part(el, [0, -0.14, 0]); part(sh, [side * 0.42, 0.04, 0]); }
    return { sh, el, wr, hd, fingers, th, th2, palm, side, l1: 0.68, l2: 0.83, want: new THREE.Quaternion() };
  }
  const arms = { [-1]: makeArm(-1, root), 1: makeArm(1, root) };

  // ---------- Legs ----------
  const legs = {};
  for (const side of [-1, 1]) {
    const hip = group(root, [side * 0.2, -0.13, 0]);
    mesh(hip, new THREE.SphereGeometry(0.15, S(48), S(32)), M.graphite);
    mesh(hip, lathe([[0, -0.82], [0.105, -0.81], [0.135, -0.64], [0.186, -0.33], [0.192, -0.15], [0.15, -0.03], [0, -0.01]]), M.ceramic, null, null, [1, 1, 1.06]);
    mesh(hip, rbox(0.012, 0.26, 0.06, 0.005), M.accent, [side * 0.184, -0.3, 0]);
    mesh(hip, new THREE.TorusGeometry(0.177, 0.004, S(8), S(72)), M.graphite, [0, -0.44, 0], [HP, 0, 0], [1, 1.06, 1]);
    const kn = group(hip, [0, -0.84, 0]);
    mesh(kn, new THREE.CylinderGeometry(0.104, 0.104, 0.24, S(48)), M.graphite, null, [0, 0, HP]);
    mesh(kn, new THREE.SphereGeometry(0.125, S(40), S(20), 0, Math.PI * 2, 0, 1.15), M.ceramic, [0, 0, 0.03], [HP, 0, 0]);
    mesh(kn, lathe([[0, -0.8], [0.082, -0.79], [0.1, -0.63], [0.15, -0.31], [0.142, -0.11], [0, -0.05]]), M.ceramic);
    mesh(kn, rbox(0.075, 0.3, 0.012, 0.005), M.graphite, [0, -0.36, 0.142], [0.07, 0, 0]);
    mesh(kn, rbox(0.012, 0.22, 0.05, 0.005), M.accent, [side * 0.143, -0.34, 0]);
    const an = group(kn, [0, -0.82, 0]);
    mesh(an, new THREE.SphereGeometry(0.078, S(32), S(20)), M.graphite);
    mesh(an, rbox(0.175, 0.105, 0.36, 0.05), M.ceramic, [0, -0.1, 0.07]);
    mesh(an, rbox(0.185, 0.03, 0.385, 0.014), M.graphite, [0, -0.162, 0.07]);
    mesh(an, rbox(0.1, 0.012, 0.012, 0.005), M.accent, [0, -0.06, 0.252]);
    part(an, [0, -0.12, 0]); part(kn, [0, -0.16, 0]); part(hip, [side * 0.16, -0.26, 0]);
    legs[side] = { hip, kn, an };
  }

  // ---------- Ghost twins ----------
  const ghosts = [];
  root.traverse((o) => { if (o.isMesh && solidMats.includes(o.material)) ghosts.push(o); });
  if (ghost) ghosts.forEach((m) => { const g = new THREE.Mesh(m.geometry, ghostMat); g.visible = false; g.renderOrder = 5; m.add(g); m.userData.ghost = g; });

  // Anchors the labels point at
  const anchors = { eye: new THREE.Object3D(), core: coreG, hand: arms[1].palm, crown: new THREE.Object3D() };
  anchors.eye.position.set(0.12, 0.02, 0.4); visor.add(anchors.eye);
  anchors.crown.position.set(0, 0.86, 0); head.add(anchors.crown);

  function setExplode(e) { for (const p of parts) p.g.position.copy(p.base).addScaledVector(p.off, e); }
  function setGhost(g) {
    ghostMat.uniforms.uOpacity.value = g;
    const solid = 1 - g, show = g > 0.002;
    for (const m of solidMats) { m.transparent = show; m.opacity = solid; m.depthWrite = solid > 0.55; }
    if (ghost) for (const m of ghosts) { m.userData.ghost.visible = show; m.castShadow = solid > 0.5; }
  }
  // glow: eyes, chest core and jets, in light brighter than white so they bloom
  function setGlow(eye, core, jet) {
    M.eye.color.setRGB(0.5 * eye, 1.5 * eye, 2.4 * eye);
    M.core.color.setRGB(0.5 * core, 1.5 * core, 2.6 * core);
    M.jet.color.setRGB(0.7 * jet, 1.3 * jet, 2.6 * jet);
  }
  const REST = 1.25; // how far a relaxed wrist is rolled in: the palm faces the body and the thumb points forward
  // A floating pose: t in seconds; k 0..1 straightens the body (for the open view); look = pointer x,y
  function pose(t, k = 0, look = { x: 0, y: 0 }) {
    const w = (f, p = 0) => Math.sin(t * f + p);
    const L = (a, b) => a + (b - a) * k;
    head.rotation.set(L(0.06 + look.y * 0.25 + w(0.5) * 0.03, 0), L(look.x * 0.5 + w(0.33, 1) * 0.06, 0), L(w(0.4, 2) * 0.03, 0));
    waist.rotation.y = L(w(0.3) * 0.04, 0);
    const A = arms, G = legs;
    A[1].sh.rotation.set(L(-0.95 + w(0.45) * 0.05, 0), 0, L(0.2, 0.16));
    A[1].el.rotation.set(L(-0.75 + w(0.6, 1) * 0.06, 0), 0, 0);
    A[1].wr.rotation.set(L(-0.15 + w(0.9) * 0.06, 0), L(-1.0, -REST, k), 0);
    A[-1].sh.rotation.set(L(0.12 + w(0.4, 2) * 0.04, 0), 0, L(-0.3, -0.16));
    A[-1].el.rotation.set(L(-0.42 + w(0.5, 3) * 0.05, 0), 0, 0);
    A[-1].wr.rotation.set(0, L(1.05, REST, k), 0);
    for (const s of [-1, 1]) { A[s].th.rotation.set(-0.3, 0, s * 0.75); A[s].th2.rotation.x = -0.2; }
    for (const s of [-1, 1]) A[s].fingers.forEach(([f, f2], i) => { const c = L(s === 1 ? 0.25 + i * 0.05 + w(1.1, i) * 0.06 : 0.5 + i * 0.06, 0.12); f.rotation.x = -c; f2.rotation.x = -c * 1.2; });
    G[1].hip.rotation.set(L(-0.42 + w(0.35) * 0.03, 0), 0, L(0.06, 0.03));
    G[1].kn.rotation.set(L(0.85 + w(0.4, 1) * 0.04, 0), 0, 0);
    G[-1].hip.rotation.set(L(0.1 + w(0.3, 2) * 0.03, 0), 0, L(-0.07, -0.03));
    G[-1].kn.rotation.set(L(0.38 + w(0.45, 3) * 0.04, 0), 0, 0);
    for (const s of [-1, 1]) G[s].an.rotation.x = L(0.35, 0);
  }
  // ---------- Reaching: turn a shoulder and elbow so the palm lands on a point ----------
  // target and pole are in the robot's own space; the elbow bends towards the pole. w blends from the current pose.
  const _d = new THREE.Vector3(), _pp = new THREE.Vector3(), _u1 = new THREE.Vector3(), _u2 = new THREE.Vector3(), _e = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
  function reach(arm, target, pole, w = 1) {
    _d.copy(target).sub(arm.sh.position);
    const dist = _d.length(), D = Math.min(Math.max(dist, 0.08), arm.l1 + arm.l2 - 0.002);
    _d.divideScalar(dist || 1);
    const A = Math.acos(Math.min(1, Math.max(-1, (arm.l1 * arm.l1 + D * D - arm.l2 * arm.l2) / (2 * arm.l1 * D))));
    _pp.copy(pole).addScaledVector(_d, -pole.dot(_d));
    if (_pp.lengthSq() < 1e-6) _pp.set(0, -1, 0).addScaledVector(_d, _d.y);
    _pp.normalize();
    _u1.copy(_d).multiplyScalar(Math.cos(A)).addScaledVector(_pp, Math.sin(A));
    _e.copy(arm.sh.position).addScaledVector(_u1, arm.l1);
    _u2.copy(arm.sh.position).addScaledVector(_d, D).sub(_e).normalize();
    _y.copy(_u1).negate();
    _z.copy(_u2).addScaledVector(_u1, -_u2.dot(_u1));
    if (_z.lengthSq() < 1e-6) _z.copy(_pp).negate();
    _z.normalize();
    _x.crossVectors(_y, _z);
    _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    arm.sh.quaternion.slerp(_q, w);
    const bend = -Math.acos(Math.min(1, Math.max(-1, _u1.dot(_u2))));
    arm.el.rotation.set(arm.el.rotation.x + (bend - arm.el.rotation.x) * w, arm.el.rotation.y * (1 - w), arm.el.rotation.z * (1 - w));
  }

  // ---------- Named poses (joint angles), blended in with a weight ----------
  const POSES = {
    // head-first fall: arms swept back, legs together
    dive: { head: [-0.55, 0, 0], shR: [0.3, 0, 0.14], elR: -0.08, shL: [0.3, 0, -0.14], elL: -0.08, hipR: [0.06, 0.03], knR: 0.1, hipL: [0.02, -0.03], knL: 0.16, an: 0.75, curl: 0.3 },
    // seated at the controls
    pilot: { head: [0.05, 0, 0], shR: [-0.95, 0, 0.1], elR: -0.9, shL: [-0.8, 0, -0.12], elL: -1.05, hipR: [-1.5, 0.12], knR: 1.5, hipL: [-1.5, -0.12], knL: 1.5, an: 0, curl: 0.9 },
    // braced under a load, both arms up
    lift: { head: [-0.3, 0, 0], shR: [-2.55, 0, 0.3], elR: -0.5, shL: [-2.45, 0, -0.3], elL: -0.6, hipR: [-0.85, 0.12], knR: 1.25, hipL: [0.15, -0.1], knL: 0.65, an: -0.1, curl: 0.2 },
    // leaning in to work with one hand, the other holding a light
    work: { head: [0.18, -0.25, 0], shR: [-1.35, 0, 0.18], elR: -0.35, shL: [-0.75, 0, -0.25], elL: -1.2, hipR: [-0.25, 0.06], knR: 0.3, hipL: [-0.05, -0.06], knL: 0.12, an: 0, curl: 0.5 },
    // hovering under water, knees tucked
    hover: { head: [0.2, 0, 0], shR: [-0.9, 0, 0.2], elR: -0.6, shL: [-0.9, 0, -0.2], elL: -0.6, hipR: [-0.55, 0.1], knR: 1.0, hipL: [-0.2, -0.1], knL: 0.75, an: 0.5, curl: 0.4 },
  };
  const mixE = (obj, x, y, z, w) => obj.rotation.set(obj.rotation.x + (x - obj.rotation.x) * w, obj.rotation.y + (y - obj.rotation.y) * w, obj.rotation.z + (z - obj.rotation.z) * w);
  function poseAs(name, w = 1) {
    const P = POSES[name]; if (!P || w <= 0) return;
    mixE(head, P.head[0], P.head[1], P.head[2], w);
    waist.rotation.y *= 1 - w;
    mixE(arms[1].sh, ...P.shR, w); mixE(arms[1].el, P.elR, 0, 0, w); mixE(arms[1].wr, 0, -REST, 0, w);
    mixE(arms[-1].sh, ...P.shL, w); mixE(arms[-1].el, P.elL, 0, 0, w); mixE(arms[-1].wr, 0, REST, 0, w);
    mixE(legs[1].hip, P.hipR[0], 0, P.hipR[1], w); mixE(legs[1].kn, P.knR, 0, 0, w);
    mixE(legs[-1].hip, P.hipL[0], 0, P.hipL[1], w); mixE(legs[-1].kn, P.knL, 0, 0, w);
    for (const sd of [-1, 1]) { mixE(legs[sd].an, P.an, 0, 0, w); arms[sd].fingers.forEach(([f, f2]) => { f.rotation.x += (-P.curl - f.rotation.x) * w; f2.rotation.x += (-P.curl * 1.2 - f2.rotation.x) * w; }); }
  }
  // ---------- Hands ----------
  // Directions and points are in the robot's own space. A hand's own axes: the fingers run along -y, the palm faces
  // +z, and the thumb is on the +x edge of one hand and the -x edge of the other (arm.side).
  const _hx = new THREE.Vector3(), _hy = new THREE.Vector3(), _hz = new THREE.Vector3(), _hm = new THREE.Matrix4(), _hq = new THREE.Quaternion(), _ht = new THREE.Vector3();
  const PALM = new THREE.Vector3(0, -0.11, 0.04).multiplyScalar(HAND), TIPS = new THREE.Vector3(0, -0.33, 0.01).multiplyScalar(HAND), GRIP = new THREE.Vector3(0, -0.2, 0.062).multiplyScalar(HAND);
  // an open hand: the palm faces palmDir and the fingers point along fingerDir
  function aim(arm, palmDir, fingerDir) {
    _hy.copy(fingerDir).normalize().negate();
    _hz.copy(palmDir).addScaledVector(_hy, -palmDir.dot(_hy)).normalize();
    _hx.crossVectors(_hy, _hz);
    arm.want.setFromRotationMatrix(_hm.makeBasis(_hx, _hy, _hz));
  }
  // a fist round a handle: the handle leaves the thumb side of the fist along toolDir, and the palm faces palmDir
  function fist(arm, toolDir, palmDir) {
    _hx.copy(toolDir).normalize().multiplyScalar(arm.side);
    _hz.copy(palmDir).addScaledVector(_hx, -palmDir.dot(_hx)).normalize();
    _hy.crossVectors(_hz, _hx);
    arm.want.setFromRotationMatrix(_hm.makeBasis(_hx, _hy, _hz));
  }
  // turn the wrist to the orientation asked for by aim() or fist(), with the arm where it is
  function turnHand(arm, w = 1) {
    _hq.copy(arm.sh.quaternion).multiply(arm.el.quaternion).invert().multiply(arm.want);
    arm.wr.quaternion.slerp(_hq, w);
  }
  // bring a point of the hand (in the hand's own space: PALM, TIPS or GRIP) to a target, hand turned as asked
  function place(arm, target, pole, point = PALM, w = 1) {
    _ht.copy(point).applyQuaternion(arm.want).negate().add(target);
    const l2 = arm.l2; arm.l2 = 0.63; reach(arm, _ht, pole, w); arm.l2 = l2;
    turnHand(arm, w);
  }
  // A hand closed round a handle and brought to a target, the natural way: the handle leaves the thumb side of the
  // fist along toolDir, and the hand is turned about the handle until it lines up with its own forearm, so the wrist
  // bends as little as the pose allows. point is the part of the hand or tool that lands on the target (GRIP, or a
  // tool's tip given in the hand's own space).
  const _f = new THREE.Vector3(), _s0 = new THREE.Quaternion(), _e0 = new THREE.Quaternion(), _w0 = new THREE.Quaternion();
  function hold(arm, target, toolDir, pole, w = 1, point = GRIP) {
    _s0.copy(arm.sh.quaternion); _e0.copy(arm.el.quaternion); _w0.copy(arm.wr.quaternion);
    _hx.copy(toolDir).normalize().multiplyScalar(arm.side);
    _f.copy(target).sub(arm.sh.position).normalize(); // first guess: the forearm points from the shoulder at the target
    const l2 = arm.l2; arm.l2 = 0.63;
    for (let i = 0; i < 3; i++) {
      _hy.copy(_f).negate(); _hy.addScaledVector(_hx, -_hy.dot(_hx));
      if (_hy.lengthSq() < 1e-4) _hy.set(0, 1, 0).addScaledVector(_hx, -_hx.y);
      _hy.normalize(); _hz.crossVectors(_hx, _hy);
      arm.want.setFromRotationMatrix(_hm.makeBasis(_hx, _hy, _hz));
      _ht.copy(point).applyQuaternion(arm.want).negate().add(target);
      arm.sh.quaternion.copy(_s0); arm.el.quaternion.copy(_e0);
      reach(arm, _ht, pole, 1);
      _f.set(0, -1, 0).applyQuaternion(_hq.copy(arm.sh.quaternion).multiply(arm.el.quaternion)); // where the forearm points now
    }
    arm.sh.quaternion.copy(_s0); arm.el.quaternion.copy(_e0); arm.wr.quaternion.copy(_w0);
    reach(arm, _ht, pole, w); arm.l2 = l2;
    turnHand(arm, w);
  }
  // close the fingers (0 flat, about 1.3 a fist) and the thumb
  function curl(arm, c, thumb = c) {
    arm.fingers.forEach(([f, f2], i) => { f.rotation.x = -c * (1 + i * 0.03); f2.rotation.x = -c * 1.15; });
    arm.th.rotation.set(-0.3 - thumb * 0.55, 0, arm.side * (0.75 - thumb * 0.5)); arm.th2.rotation.x = -0.2 - thumb * 0.7;
  }

  // ---------- Standing: bend a hip and knee so the ankle lands on a point (in the robot's own space) ----------
  // lean is how far the body is pitched forward, so the foot can stay flat on the ground
  const TH = 0.84, SN = 0.82;
  function plant(leg, target, lean = 0) {
    const p = leg.hip.position, dx = target.x - p.x, dy = target.y - p.y, dz = target.z - p.z;
    const roll = Math.atan2(dx, -dy), down = Math.hypot(dx, dy);
    const D = Math.min(Math.max(Math.hypot(down, dz), 0.25), TH + SN - 0.002), phi = Math.atan2(dz, down);
    const A = Math.acos(Math.min(1, Math.max(-1, (TH * TH + D * D - SN * SN) / (2 * TH * D))));
    const K = Math.PI - Math.acos(Math.min(1, Math.max(-1, (TH * TH + SN * SN - D * D) / (2 * TH * SN))));
    leg.hip.rotation.set(-(phi + A), 0, roll);
    leg.kn.rotation.set(K, 0, 0);
    leg.an.rotation.set(phi + A - K - lean, 0, -roll);
  }
  // a faint arm of one material, for showing a possible future
  function futureArm(side, material) { const a = makeArm(side, root, material); return a; }

  setGlow(1, 1, 0);
  pose(0);
  return { root, M, parts, anchors, head, visor, chest, arms, legs, setExplode, setGhost, setGlow, pose, poseAs, reach, plant, aim, fist, turnHand, place, hold, curl, PALM, TIPS, GRIP, futureArm, jets };
}
