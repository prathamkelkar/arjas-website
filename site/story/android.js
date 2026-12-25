// The space robot: a humanoid explorer built from smooth turned and rounded shells (white ceramic armour over
// graphite joints, a dark glass visor, a propulsion pack). Every armour piece has a faint "ghost" twin, an outline of
// light, so the robot can fade into a schematic when it opens up, and solid again when it closes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three-0.187/jsm/geometries/RoundedBoxGeometry.js';

function lathe(pts, seg = 80, steps = 64) {
  const curve = new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y)));
  return new THREE.LatheGeometry(curve.getPoints(steps).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y)), seg);
}
const rbox = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 6, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

export function buildAndroid() {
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
  mesh(pelvis, new THREE.TorusGeometry(0.287, 0.016, 16, 96), M.metal, [0, 0.1, 0], [HP, 0, 0], [1, 0.74, 1]);
  part(pelvis, [0, -0.2, 0]);

  const waist = group(root, [0, 0.13, 0]);
  mesh(waist, new THREE.CylinderGeometry(0.17, 0.19, 0.34, 48), M.graphite, [0, 0.16, 0], null, [1, 1, 0.76]);
  for (let i = 0; i < 5; i++) mesh(waist, new THREE.TorusGeometry(0.2 + i * 0.012, 0.036, 20, 96), M.graphite, [0, 0.035 + i * 0.066, 0], [HP, 0, 0], [1, 0.76, 1]);
  for (const sx of [-1, 1]) mesh(waist, rbox(0.15, 0.2, 0.05, 0.022), M.ceramic, [sx * 0.085, 0.17, 0.165], [0.05, sx * 0.32, 0]);
  mesh(waist, rbox(0.012, 0.2, 0.012, 0.004), M.accent, [0, 0.17, 0.19]);
  part(waist, [0, -0.08, 0]);

  // ---------- Chest ----------
  const chest = group(root, [0, 0.44, 0]);
  mesh(chest, lathe([[0, 0], [0.24, 0.005], [0.31, 0.05], [0.4, 0.22], [0.5, 0.44], [0.535, 0.58], [0.5, 0.68], [0.38, 0.75], [0.2, 0.785], [0, 0.79]], 96), M.ceramic, null, null, [1, 1, 0.64]);
  mesh(chest, new THREE.TorusGeometry(0.2, 0.03, 20, 80), M.metal, [0, 0.785, 0], [HP, 0, 0], [1, 0.82, 1]);
  mesh(chest, new THREE.TorusGeometry(0.405, 0.006, 8, 120), M.graphite, [0, 0.225, 0], [HP, 0, 0], [1, 0.64, 1]);
  mesh(chest, new THREE.TorusGeometry(0.522, 0.006, 8, 120), M.graphite, [0, 0.63, 0], [HP, 0, 0], [1, 0.64, 1]);
  mesh(chest, rbox(0.52, 0.25, 0.07, 0.035), M.ceramic, [0, 0.5, 0.292], [-0.13, 0, 0]);
  mesh(chest, rbox(0.3, 0.014, 0.02, 0.006), M.accent, [0, 0.345, 0.298], [-0.2, 0, 0]);
  mesh(chest, rbox(0.006, 0.3, 0.012, 0.002), M.graphite, [0, 0.19, 0.262], [-0.36, 0, 0]);
  for (const sx of [-1, 1]) { mesh(chest, rbox(0.11, 0.035, 0.02, 0.008), M.graphite, [sx * 0.27, 0.69, 0.252], [-0.5, sx * 0.5, 0]); mesh(chest, new THREE.SphereGeometry(0.008, 12, 8), M.core, [sx * 0.27, 0.69, 0.266]).castShadow = false; }
  const coreG = group(chest, [0, 0.5, 0.332]);
  coreG.rotation.x = -0.13;
  mesh(coreG, rbox(0.2, 0.05, 0.012, 0.006), M.glass);
  mesh(coreG, rbox(0.12, 0.009, 0.006, 0.003), M.core, [0, 0, 0.006]).castShadow = false;
  for (const k of [-1, 1]) mesh(coreG, new THREE.SphereGeometry(0.006, 12, 8), M.core, [k * 0.08, 0, 0.006]).castShadow = false;
  for (let i = 0; i < 6; i++) mesh(chest, rbox(0.085, 0.07, 0.07, 0.02), M.graphite, [0, 0.07 + i * 0.105, -0.2 - Math.sin((i / 5) * Math.PI) * 0.12]);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) mesh(chest, rbox(0.012, 0.012, 0.16, 0.005), M.graphite, [sx * (0.335 + i * 0.03), 0.18 + i * 0.045, 0.1], [0, sx * 0.5, 0]);

  // Propulsion pack
  const pack = group(chest, [0, 0.42, -0.37]);
  mesh(pack, rbox(0.6, 0.72, 0.25, 0.08), M.ceramic);
  mesh(pack, rbox(0.44, 0.5, 0.03, 0.012), M.graphite, [0, 0, -0.117]);
  mesh(pack, rbox(0.3, 0.016, 0.02, 0.006), M.accent, [0, 0.3, -0.128]);
  for (const sx of [-1, 1]) {
    mesh(pack, new THREE.CapsuleGeometry(0.082, 0.42, 12, 32), M.metal, [sx * 0.365, -0.02, 0.01]);
    mesh(pack, new THREE.TorusGeometry(0.085, 0.01, 10, 40), M.accent, [sx * 0.365, 0.12, 0.01], [HP, 0, 0]);
  }
  const jets = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const n = group(pack, [sx * 0.2, sy * 0.27, -0.13]);
    mesh(n, lathe([[0.018, 0], [0.03, 0.02], [0.048, 0.07]], 40, 12), M.graphite, null, [-HP, 0, 0]);
    jets.push(mesh(n, new THREE.CircleGeometry(0.03, 24), M.jet, [0, 0, -0.03], [0, Math.PI, 0]));
  }
  mesh(pack, new THREE.CylinderGeometry(0.006, 0.006, 0.5, 8), M.metal, [0.25, 0.6, 0]);
  mesh(pack, new THREE.SphereGeometry(0.016, 16, 12), M.core, [0.25, 0.86, 0]);
  part(pack, [0, 0.05, -0.7]);

  // ---------- Head ----------
  const head = group(root, [0, 1.235, 0]);
  mesh(head, new THREE.CylinderGeometry(0.085, 0.1, 0.2, 40), M.graphite, [0, 0.08, 0]);
  for (let i = 0; i < 3; i++) mesh(head, new THREE.TorusGeometry(0.1 - i * 0.004, 0.026, 16, 64), M.graphite, [0, 0.025 + i * 0.058, 0], [HP, 0, 0]);
  const skull = group(head, [0, 0.47, 0.01]);
  skull.scale.set(1, 1.07, 1.09);
  mesh(skull, new THREE.SphereGeometry(0.33, 96, 64), M.ceramic);
  mesh(skull, new THREE.TorusGeometry(0.331, 0.005, 8, 120), M.graphite, null, [0, HP, 0]);
  for (const sx of [-1, 1]) {
    mesh(head, new THREE.CylinderGeometry(0.1, 0.1, 0.06, 48), M.graphite, [sx * 0.33, 0.47, 0], [0, 0, HP]);
    mesh(head, new THREE.TorusGeometry(0.078, 0.011, 12, 56), M.accent, [sx * 0.362, 0.47, 0], [0, HP, 0]);
    mesh(head, new THREE.CylinderGeometry(0.045, 0.045, 0.012, 32), M.metal, [sx * 0.364, 0.47, 0], [0, 0, HP]);
  }
  mesh(head, rbox(0.05, 0.028, 0.36, 0.012), M.graphite, [0, 0.826, -0.03]);
  const visor = group(head, [0, 0.47, 0.01]);
  const vis = group(visor); vis.scale.set(1, 1.07, 1.09);
  mesh(vis, new THREE.SphereGeometry(0.337, 128, 72, HP - 1.3, 2.6, 0.66, 1.22), M.glass);
  mesh(vis, new THREE.TorusGeometry(0.2695, 0.0045, 8, 96, 2.6), M.metal, [0, -0.1035, 0], [HP, 0, HP - 1.3]);
  const eyes = [];
  for (const sx of [-1, 1]) {
    const d = new THREE.Vector3(sx * 0.3, 0.06, 1).normalize();
    const e = mesh(visor, new THREE.SphereGeometry(1, 32, 16), M.eye, [d.x * 0.352, d.y * 0.372, d.z * 0.378], null, [0.06, 0.0075, 0.005]);
    e.lookAt(new THREE.Vector3(d.x * 2, d.y * 2 + 0.47, d.z * 2).add(head.position)); e.rotateZ(sx * 0.14); e.castShadow = false;
    eyes.push(e);
  }
  mesh(head, lathe([[0.2, -0.02], [0.17, 0.03], [0.13, 0.1], [0.115, 0.12]], 64, 16), M.ceramic);
  head.scale.setScalar(0.92);
  part(visor, [0, 0, 0.34]);
  part(head, [0, 0.42, 0]);

  // ---------- Arms ----------
  const arms = {};
  for (const side of [-1, 1]) {
    const sh = group(root, [side * 0.635, 1.02, 0]);
    mesh(sh, new THREE.SphereGeometry(0.19, 56, 40), M.graphite);
    mesh(sh, new THREE.SphereGeometry(0.236, 64, 32, 0, Math.PI * 2, 0, 1.2), M.ceramic, [side * 0.01, 0.015, 0], [0, 0, -side * 0.35]);
    mesh(sh, new THREE.TorusGeometry(0.2, 0.012, 12, 72), M.accent, [-side * 0.07, 0, 0], [0, HP, 0]);
    mesh(sh, lathe([[0, -0.66], [0.095, -0.65], [0.122, -0.52], [0.15, -0.3], [0.156, -0.15], [0.13, -0.03], [0, -0.01]]), M.ceramic);
    mesh(sh, new THREE.TorusGeometry(0.1515, 0.004, 8, 72), M.graphite, [0, -0.36, 0], [HP, 0, 0]);
    const el = group(sh, [0, -0.68, 0]);
    mesh(el, new THREE.CylinderGeometry(0.098, 0.098, 0.25, 48), M.graphite, null, [0, 0, HP]);
    for (const k of [-1, 1]) mesh(el, new THREE.CylinderGeometry(0.058, 0.058, 0.014, 32), M.accent, [k * 0.13, 0, 0], [0, 0, HP]);
    mesh(el, lathe([[0, -0.6], [0.07, -0.59], [0.096, -0.47], [0.136, -0.24], [0.128, -0.09], [0, -0.04]]), M.ceramic);
    mesh(el, rbox(0.012, 0.2, 0.05, 0.005), M.accent, [side * 0.127, -0.27, 0]);
    mesh(el, rbox(0.07, 0.22, 0.012, 0.005), M.graphite, [0, -0.27, 0.127], [0.1, 0, 0]);
    mesh(el, new THREE.TorusGeometry(0.098, 0.004, 8, 64), M.graphite, [0, -0.46, 0], [HP, 0, 0]);
    const lamp = mesh(el, rbox(0.01, 0.05, 0.02, 0.004), M.core, [side * 0.118, -0.42, 0]); lamp.castShadow = false;
    const wr = group(el, [0, -0.63, 0]);
    mesh(wr, new THREE.CylinderGeometry(0.072, 0.066, 0.06, 40), M.metal);
    mesh(wr, rbox(0.13, 0.15, 0.062, 0.028), M.graphite, [0, -0.11, 0]);
    mesh(wr, rbox(0.1, 0.07, 0.012, 0.006), M.ceramic, [0, -0.1, -0.034]);
    const fingers = [];
    for (let i = 0; i < 4; i++) {
      const f = group(wr, [-0.047 + i * 0.031, -0.19, 0]);
      mesh(f, new THREE.CapsuleGeometry(0.0165, 0.05, 8, 20), M.graphite, [0, -0.03, 0]);
      const f2 = group(f, [0, -0.07, 0]);
      mesh(f2, new THREE.CapsuleGeometry(0.015, 0.04, 8, 20), M.graphite, [0, -0.026, 0]);
      mesh(f2, new THREE.SphereGeometry(0.016, 16, 12), M.metal, [0, -0.052, 0]);
      fingers.push([f, f2]);
    }
    const th = group(wr, [-side * 0.072, -0.1, 0.012]);
    th.rotation.z = -side * 0.7;
    mesh(th, new THREE.CapsuleGeometry(0.018, 0.05, 8, 20), M.graphite, [0, -0.04, 0]);
    const palm = new THREE.Object3D(); palm.position.set(0, -0.2, 0.05); wr.add(palm);
    part(wr, [0, -0.12, 0]); part(el, [0, -0.14, 0]); part(sh, [side * 0.42, 0.04, 0]);
    arms[side] = { sh, el, wr, fingers, palm };
  }

  // ---------- Legs ----------
  const legs = {};
  for (const side of [-1, 1]) {
    const hip = group(root, [side * 0.2, -0.13, 0]);
    mesh(hip, new THREE.SphereGeometry(0.15, 48, 32), M.graphite);
    mesh(hip, lathe([[0, -0.82], [0.105, -0.81], [0.135, -0.64], [0.186, -0.33], [0.192, -0.15], [0.15, -0.03], [0, -0.01]]), M.ceramic, null, null, [1, 1, 1.06]);
    mesh(hip, rbox(0.012, 0.26, 0.06, 0.005), M.accent, [side * 0.184, -0.3, 0]);
    mesh(hip, new THREE.TorusGeometry(0.177, 0.004, 8, 72), M.graphite, [0, -0.44, 0], [HP, 0, 0], [1, 1.06, 1]);
    const kn = group(hip, [0, -0.84, 0]);
    mesh(kn, new THREE.CylinderGeometry(0.104, 0.104, 0.24, 48), M.graphite, null, [0, 0, HP]);
    mesh(kn, new THREE.SphereGeometry(0.125, 40, 20, 0, Math.PI * 2, 0, 1.15), M.ceramic, [0, 0, 0.03], [HP, 0, 0]);
    mesh(kn, lathe([[0, -0.8], [0.082, -0.79], [0.1, -0.63], [0.15, -0.31], [0.142, -0.11], [0, -0.05]]), M.ceramic);
    mesh(kn, rbox(0.075, 0.3, 0.012, 0.005), M.graphite, [0, -0.36, 0.142], [0.07, 0, 0]);
    mesh(kn, rbox(0.012, 0.22, 0.05, 0.005), M.accent, [side * 0.143, -0.34, 0]);
    const an = group(kn, [0, -0.82, 0]);
    mesh(an, new THREE.SphereGeometry(0.078, 32, 20), M.graphite);
    mesh(an, rbox(0.175, 0.105, 0.36, 0.05), M.ceramic, [0, -0.1, 0.07]);
    mesh(an, rbox(0.185, 0.03, 0.385, 0.014), M.graphite, [0, -0.162, 0.07]);
    mesh(an, rbox(0.1, 0.012, 0.012, 0.005), M.accent, [0, -0.06, 0.252]);
    part(an, [0, -0.12, 0]); part(kn, [0, -0.16, 0]); part(hip, [side * 0.16, -0.26, 0]);
    legs[side] = { hip, kn, an };
  }

  // ---------- Ghost twins ----------
  const ghosts = [];
  root.traverse((o) => { if (o.isMesh && solidMats.includes(o.material)) ghosts.push(o); });
  ghosts.forEach((m) => { const g = new THREE.Mesh(m.geometry, ghostMat); g.visible = false; g.renderOrder = 5; m.add(g); m.userData.ghost = g; });

  // Anchors the labels point at
  const anchors = { eye: new THREE.Object3D(), core: coreG, hand: arms[1].palm, crown: new THREE.Object3D() };
  anchors.eye.position.set(0.12, 0.02, 0.4); visor.add(anchors.eye);
  anchors.crown.position.set(0, 0.86, 0); head.add(anchors.crown);

  function setExplode(e) { for (const p of parts) p.g.position.copy(p.base).addScaledVector(p.off, e); }
  function setGhost(g) {
    ghostMat.uniforms.uOpacity.value = g;
    const solid = 1 - g, show = g > 0.002;
    for (const m of solidMats) { m.transparent = show; m.opacity = solid; m.depthWrite = solid > 0.55; }
    for (const m of ghosts) { m.userData.ghost.visible = show; m.castShadow = solid > 0.5; }
  }
  // glow: eyes, chest core and jets, in light brighter than white so they bloom
  function setGlow(eye, core, jet) {
    M.eye.color.setRGB(0.5 * eye, 1.5 * eye, 2.4 * eye);
    M.core.color.setRGB(0.5 * core, 1.5 * core, 2.6 * core);
    M.jet.color.setRGB(0.7 * jet, 1.3 * jet, 2.6 * jet);
  }
  // A floating pose: t in seconds; k 0..1 straightens the body (for the open view); look = pointer x,y
  function pose(t, k = 0, look = { x: 0, y: 0 }) {
    const w = (f, p = 0) => Math.sin(t * f + p);
    const L = (a, b) => a + (b - a) * k;
    head.rotation.set(L(0.06 + look.y * 0.25 + w(0.5) * 0.03, 0), L(look.x * 0.5 + w(0.33, 1) * 0.06, 0), L(w(0.4, 2) * 0.03, 0));
    waist.rotation.y = L(w(0.3) * 0.04, 0);
    const A = arms, G = legs;
    A[1].sh.rotation.set(L(-0.95 + w(0.45) * 0.05, 0), 0, L(0.2, 0.16));
    A[1].el.rotation.set(L(-0.75 + w(0.6, 1) * 0.06, 0), 0, 0);
    A[1].wr.rotation.set(L(-0.2 + w(0.9) * 0.08, 0), L(0.5, 0), 0);
    A[-1].sh.rotation.set(L(0.12 + w(0.4, 2) * 0.04, 0), 0, L(-0.3, -0.16));
    A[-1].el.rotation.set(L(-0.42 + w(0.5, 3) * 0.05, 0), 0, 0);
    A[-1].wr.rotation.set(0, 0, 0);
    for (const s of [-1, 1]) A[s].fingers.forEach(([f, f2], i) => { const c = L(s === 1 ? 0.25 + i * 0.05 + w(1.1, i) * 0.06 : 0.5 + i * 0.06, 0.12); f.rotation.x = -c; f2.rotation.x = -c * 1.2; });
    G[1].hip.rotation.set(L(-0.42 + w(0.35) * 0.03, 0), 0, L(0.06, 0.03));
    G[1].kn.rotation.set(L(0.85 + w(0.4, 1) * 0.04, 0), 0, 0);
    G[-1].hip.rotation.set(L(0.1 + w(0.3, 2) * 0.03, 0), 0, L(-0.07, -0.03));
    G[-1].kn.rotation.set(L(0.38 + w(0.45, 3) * 0.04, 0), 0, 0);
    for (const s of [-1, 1]) G[s].an.rotation.x = L(0.35, 0);
  }
  setGlow(1, 1, 0);
  pose(0);
  return { root, M, parts, anchors, head, visor, chest, setExplode, setGhost, setGlow, pose, jets };
}
