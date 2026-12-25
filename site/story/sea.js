// The seabed: a pipeline and a subsea structure in deep water. Light comes down from the surface in shafts and as a
// moving net on everything below; work-class vehicles hold station with their lamps on the site. The humanoid swims
// down, braces one hand on a flange joint and welds the seam between the two flanges with a torch in the other.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three-0.187/jsm/geometries/RoundedBoxGeometry.js';
import { makeSparks } from './hd.js?v=5ea029ca';
import { makeCaustics, addCaustics, makeWaterDome, makeShafts } from './water.js?v=e00986a4';
import { clamp, seg, sstep, eio, lerp, calm, glowTexture, noiseTexture } from './common.js?v=a53535b6';

const rbox = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 5, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const HP = Math.PI / 2;

function vnoise(x, y) {
  const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
}

export function buildSea({ small = false } = {}) {
  const group = new THREE.Group();
  const grain = noiseTexture(512, 5, 7);
  const M = {
    foam: new THREE.MeshPhysicalMaterial({ color: 0xff5416, roughness: 0.46, clearcoat: 0.7, clearcoatRoughness: 0.25 }),
    white: new THREE.MeshPhysicalMaterial({ color: 0xeef0f1, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.5, metalness: 0.7 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb4bac1, roughness: 0.28, metalness: 1 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xd9a20e, roughness: 0.58, metalness: 0.1, bumpMap: grain, bumpScale: 0.6 }),
    coat: new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: 0.82, metalness: 0.2, bumpMap: grain, bumpScale: 1.2 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x7d858c, roughness: 0.5, metalness: 0.9, bumpMap: grain, bumpScale: 0.5 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0x4f565b, roughness: 1, bumpMap: grain, bumpScale: 2 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x06090d, roughness: 0.05, metalness: 0.9, clearcoat: 1 }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.8, 4.4) }),
    green: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 3.2, 1.0) }),
    amber: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.4, 0.2) }),
    cyan: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.2, 3.2) }),
  };
  // the net of light from the surface falls on every surface here
  const CAUS = makeCaustics(0.46);
  for (const k of ['foam', 'white', 'frame', 'metal', 'yellow', 'coat', 'steel', 'concrete']) addCaustics(M[k], CAUS, k === 'metal' || k === 'frame' ? 0.6 : 1);
  const mesh = (parent, geo, mat, pos, rot, scl) => {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); if (scl) m.scale.set(...scl);
    m.castShadow = !(mat.isMeshBasicMaterial); m.receiveShadow = true; parent.add(m); return m;
  };
  const grp = (parent, pos) => { const g = new THREE.Group(); if (pos) g.position.set(...pos); parent.add(g); return g; };

  // ---------- Seabed ----------
  const SEG = small ? 140 : 220;
  const bedGeo = new THREE.PlaneGeometry(260, 260, SEG, SEG);
  bedGeo.rotateX(-HP);
  const bp = bedGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), z = bp.getZ(i);
    const flat = sstep(clamp((Math.abs(z) - 2) / 9)) * 0.9 + 0.1;
    const y = (vnoise(x * 0.05, z * 0.05) - 0.5) * 3.4 * flat + (vnoise(x * 0.22 + 9, z * 0.22) - 0.5) * 0.5 * flat + Math.sin(x * 1.7 + vnoise(x * 0.3, z * 0.3) * 6) * 0.03;
    bp.setY(i, y - 0.06);
  }
  bedGeo.computeVertexNormals();
  const sand = noiseTexture(512, 5, 3); sand.repeat.set(70, 70);
  const bed = mesh(group, bedGeo, addCaustics(new THREE.MeshStandardMaterial({ color: 0x74807f, roughness: 1, bumpMap: sand, bumpScale: 5 }), CAUS, 1.35));
  bed.castShadow = false;
  // scattered stones
  const stoneGeo = new THREE.IcosahedronGeometry(1, 2);
  const stones = new THREE.InstancedMesh(stoneGeo, M.concrete, 160);
  const dm = new THREE.Object3D();
  for (let i = 0; i < 160; i++) {
    const x = (Math.random() - 0.5) * 70, z = (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 24);
    const sc = 0.05 + Math.pow(Math.random(), 4) * 0.3;
    dm.position.set(x, -0.03 + sc * 0.2, z); dm.scale.set(sc * (0.8 + Math.random() * 0.8), sc * 0.4, sc); dm.rotation.set(Math.random(), Math.random() * 6, Math.random()); dm.updateMatrix();
    stones.setMatrixAt(i, dm.matrix);
  }
  stones.receiveShadow = true; group.add(stones);

  // ---------- Pipeline ----------
  const PY = 0.56, PR = 0.5;
  mesh(group, new THREE.CylinderGeometry(PR, PR, 160, 72, 1, true), M.coat, [0, PY, 0], [0, 0, HP]);
  for (let x = -72; x <= 72; x += 8) {
    if (Math.abs(x) < 1) continue;
    mesh(group, new THREE.CylinderGeometry(PR + 0.035, PR + 0.035, 0.6, 72), M.steel, [x, PY, 0], [0, 0, HP]);
    mesh(group, rbox(1.1, 0.34, 1.9, 0.06), M.concrete, [x + 3.2, 0.08, 0]);
  }
  for (const x of [-11, 13]) mesh(group, new THREE.CylinderGeometry(PR + 0.06, PR + 0.06, 0.5, 72), M.metal, [x, PY, 0], [0, 0, HP]);
  // the flange joint at the worksite
  const FR = 0.86;
  for (const sx of [-1, 1]) {
    mesh(group, new THREE.CylinderGeometry(FR, FR, 0.13, 96), M.steel, [sx * 0.085, PY, 0], [0, 0, HP]);
    mesh(group, new THREE.CylinderGeometry(PR + 0.09, PR + 0.02, 0.36, 72), M.steel, [sx * 0.33, PY, 0], [0, 0, sx * HP]);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; mesh(group, new THREE.CylinderGeometry(0.036, 0.036, 0.09, 6), M.metal, [sx * 0.19, PY + Math.sin(a) * (FR - 0.11), Math.cos(a) * (FR - 0.11)], [0, 0, HP]); }
  }
  // a repair sleeve clamped round the pipe beside the joint; the weld runs along its crown, where it can be seen:
  // bare until the torch has passed, then a bead that glows and cools
  const SR = PR + 0.045, XA = -0.92, XB = -1.92;
  mesh(group, new THREE.CylinderGeometry(SR, SR, 1.7, 72, 1, true), M.steel, [-1.42, PY, 0], [0, 0, HP]);
  for (const x of [-2.27, -0.57]) mesh(group, new THREE.TorusGeometry(SR, 0.022, 10, 72), M.steel, [x, PY, 0], [0, HP, 0]);
  for (const x of [-2.12, -0.72]) { mesh(group, new THREE.CylinderGeometry(SR + 0.02, SR + 0.02, 0.09, 72), M.metal, [x, PY, 0], [0, 0, HP]); mesh(group, rbox(0.07, 0.1, 0.16, 0.015), M.metal, [x, PY + SR + 0.05, 0]); }
  mesh(group, rbox(Math.abs(XB - XA) + 0.12, 0.004, 0.028, 0.002), M.frame, [(XA + XB) / 2, PY + SR + 0.001, 0]); // the open seam
  const BEADS = 80;
  const beadGeo = new THREE.SphereGeometry(0.03, 12, 8);
  const bead = new THREE.InstancedMesh(beadGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.8, roughness: 0.35 }), BEADS);
  const beadGlow = new THREE.InstancedMesh(beadGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), BEADS);
  const col = new THREE.Color();
  const seamPoint = (u, out, lift = 0) => out.set(lerp(XA, XB, u), PY + SR + 0.012 + lift, 0);
  for (let i = 0; i < BEADS; i++) { seamPoint(i / (BEADS - 1), dm.position); dm.scale.set(1.15, 0.6, 1.35); dm.rotation.set(0, 0, 0.5); dm.updateMatrix(); bead.setMatrixAt(i, dm.matrix); beadGlow.setMatrixAt(i, dm.matrix); bead.setColorAt(i, col.setRGB(0.55, 0.56, 0.58)); beadGlow.setColorAt(i, col.setRGB(0, 0, 0)); }
  bead.frustumCulled = false; beadGlow.frustumCulled = false;
  bead.count = 0; beadGlow.count = 0; group.add(bead, beadGlow);

  // ---------- Subsea structure ----------
  const st = grp(group, [8.4, 0, -4.6]);
  st.rotation.y = -0.32;
  mesh(st, rbox(6.4, 0.22, 5.2, 0.05), M.concrete, [0, 0.1, 0]);
  const tube = (a, b, r = 0.09, mat = M.yellow) => { const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va); const m = mesh(st, new THREE.CylinderGeometry(r, r, d.length(), 20), mat); m.position.copy(va).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m; };
  const X = 2.7, Z = 2.1, T = 3.5;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { tube([sx * X, 0.2, sz * Z], [sx * X, T, sz * Z], 0.11); tube([sx * X, 0.2, sz * Z], [sx * X * 0.3, T, sz * Z], 0.07); }
  for (const y of [0.9, T]) { for (const sz of [-1, 1]) tube([-X, y, sz * Z], [X, y, sz * Z]); for (const sx of [-1, 1]) tube([sx * X, y, -Z], [sx * X, y, Z]); }
  tube([-X, T, 0], [X, T, 0]); tube([0, T, -Z], [0, T, Z]);
  mesh(st, new THREE.CylinderGeometry(0.55, 0.62, 2.3, 48), M.steel, [0, 1.35, 0]);
  mesh(st, new THREE.CylinderGeometry(0.72, 0.72, 0.16, 48), M.steel, [0, 2.5, 0]);
  mesh(st, new THREE.CylinderGeometry(0.34, 0.34, 0.7, 40), M.yellow, [0, 2.9, 0]);
  for (const sx of [-1, 1]) { mesh(st, new THREE.CylinderGeometry(0.2, 0.2, 2.6, 32), M.coat, [sx * 1.5, 1.2, 0.3], [0, 0, HP]); mesh(st, new THREE.CylinderGeometry(0.28, 0.28, 0.1, 32), M.steel, [sx * 0.75, 1.2, 0.3], [0, 0, HP]); }
  // valve panel facing the pipeline, with handwheels and indicator lamps
  const panel = grp(st, [0, 1.75, Z + 0.02]);
  mesh(panel, rbox(3.6, 1.7, 0.08, 0.03), M.white);
  for (let i = 0; i < 4; i++) {
    const vx = -1.3 + i * 0.87;
    mesh(panel, new THREE.CylinderGeometry(0.2, 0.2, 0.1, 40), M.frame, [vx, 0.25, 0.08], [HP, 0, 0]);
    const wheel = grp(panel, [vx, 0.25, 0.2]);
    mesh(wheel, new THREE.TorusGeometry(0.17, 0.02, 12, 48), M.yellow);
    for (let k = 0; k < 3; k++) mesh(wheel, new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8), M.yellow, null, [0, 0, (k / 3) * Math.PI]);
    mesh(panel, new THREE.CylinderGeometry(0.03, 0.03, 0.14, 12), M.metal, [vx, 0.25, 0.13], [HP, 0, 0]);
    mesh(panel, new THREE.SphereGeometry(0.03, 16, 12), i === 2 ? M.amber : M.green, [vx, 0.62, 0.05]);
    mesh(panel, new THREE.CylinderGeometry(0.11, 0.11, 0.06, 32), M.frame, [vx, -0.45, 0.06], [HP, 0, 0]);
    mesh(panel, new THREE.CylinderGeometry(0.075, 0.075, 0.07, 32), M.glass, [vx, -0.45, 0.065], [HP, 0, 0]);
  }

  // ---------- The robots ----------
  function thruster(parent, pos, rot) {
    const g = grp(parent, pos); if (rot) g.rotation.set(...rot);
    const duct = mesh(g, new THREE.CylinderGeometry(0.17, 0.17, 0.22, 48, 1, true), M.frame, null, [HP, 0, 0]); duct.material = M.frame.clone(); duct.material.side = THREE.DoubleSide;
    for (const k of [-1, 1]) mesh(g, new THREE.TorusGeometry(0.17, 0.018, 12, 56), M.foam, [0, 0, k * 0.11]);
    mesh(g, new THREE.CapsuleGeometry(0.045, 0.14, 8, 20), M.metal, null, [HP, 0, 0]);
    for (let k = 0; k < 3; k++) mesh(g, rbox(0.012, 0.3, 0.02, 0.005), M.frame, [0, 0, -0.08], [0, 0, (k / 3) * Math.PI]);
    const prop = grp(g);
    for (let k = 0; k < 5; k++) { const b = grp(prop); b.rotation.z = (k / 5) * Math.PI * 2; mesh(b, rbox(0.05, 0.115, 0.008, 0.003), M.metal, [0, 0.095, 0], [0, 0.5, 0]); }
    return prop;
  }
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uGain: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uGain; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vD; void main(){ float edge = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.6); float fall = pow(clamp(vUv.y, 0.0, 1.0), 2.2); gl_FragColor = vec4(vec3(0.55, 0.8, 1.0) * edge * fall * 0.085 * uGain * exp(-0.05 * vD), 1.0); }',
  });
  function lamp(parent, pos, aim, len = 8, spread = 1.5) {
    const g = grp(parent, pos);
    g.lookAt(new THREE.Vector3(...aim).add(g.getWorldPosition(new THREE.Vector3())));
    mesh(g, new THREE.CylinderGeometry(0.075, 0.085, 0.12, 32), M.frame, [0, 0, -0.04], [HP, 0, 0]);
    mesh(g, new THREE.CylinderGeometry(0.062, 0.062, 0.02, 32), M.led, [0, 0, 0.03], [HP, 0, 0]);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.06, spread, len, 48, 1, true), beamMat);
    cone.rotation.x = -HP; cone.position.z = len / 2 + 0.03; cone.renderOrder = 4; g.add(cone);
    return g;
  }
  function arm(parent, pos, withTool) {
    const base = grp(parent, pos);
    mesh(base, new THREE.CylinderGeometry(0.085, 0.1, 0.12, 32), M.frame, null, [HP, 0, 0]);
    const a1 = grp(base); a1.rotation.order = 'YXZ';
    mesh(a1, new THREE.SphereGeometry(0.085, 32, 20), M.foam);
    mesh(a1, rbox(0.085, 0.085, 0.5, 0.03), M.metal, [0, 0, 0.29]);
    mesh(a1, new THREE.CylinderGeometry(0.018, 0.018, 0.46, 10), M.frame, [0.055, 0.02, 0.28], [HP, 0, 0]);
    const a2 = grp(a1, [0, 0, 0.56]);
    mesh(a2, new THREE.CylinderGeometry(0.075, 0.075, 0.13, 32), M.foam, null, [0, 0, HP]);
    mesh(a2, rbox(0.07, 0.07, 0.4, 0.025), M.metal, [0, 0, 0.24]);
    const a3 = grp(a2, [0, 0, 0.46]);
    mesh(a3, new THREE.CylinderGeometry(0.055, 0.055, 0.1, 28), M.frame, null, [HP, 0, 0]);
    const tip = new THREE.Object3D();
    if (withTool) {
      mesh(a3, new THREE.CylinderGeometry(0.032, 0.04, 0.16, 24), M.frame, [0, 0, 0.12], [HP, 0, 0]);
      mesh(a3, new THREE.CylinderGeometry(0.012, 0.02, 0.06, 16), M.metal, [0, 0, 0.22], [HP, 0, 0]);
      tip.position.set(0, 0, 0.26);
    } else {
      for (const k of [-1, 1]) mesh(a3, rbox(0.022, 0.05, 0.17, 0.008), M.metal, [k * 0.045, 0, 0.13], [0, -k * 0.2, 0]);
      tip.position.set(0, 0, 0.18);
    }
    a3.add(tip);
    return { base, a1, a2, a3, tip, l1: 0.56, l2: 0.46 + tip.position.z };
  }
  function buildROV(full) {
    const g = new THREE.Group();
    mesh(g, rbox(1.52, 0.5, 2.46, 0.22), M.white, [0, 0.53, 0]);
    for (const sx of [-1, 1]) { mesh(g, rbox(0.03, 0.12, 2.1, 0.012), M.foam, [sx * 0.752, 0.56, 0]); mesh(g, new THREE.CapsuleGeometry(0.13, 1.5, 10, 24), M.white, [sx * 0.46, 0.76, -0.05], [HP, 0, 0]); }
    mesh(g, rbox(0.56, 0.03, 1.2, 0.012), M.frame, [0, 0.782, -0.15]);
    mesh(g, rbox(1.3, 0.2, 0.09, 0.04), M.glass, [0, 0.5, 1.21]);
    mesh(g, rbox(1.36, 0.035, 0.1, 0.012), M.foam, [0, 0.365, 1.2]);
    for (const k of [-1.5, -0.5, 0.5, 1.5]) mesh(g, rbox(0.2, 0.05, 0.02, 0.008), M.led, [k * 0.28, 0.5, 1.262]);
    mesh(g, new THREE.TorusGeometry(0.78, 0.035, 12, 64, Math.PI), M.frame, [0, -0.62, 1.12], [HP, 0, 0]);
    for (const sx of [-1, 1]) mesh(g, new THREE.TorusGeometry(0.09, 0.02, 10, 32), M.metal, [sx * 0.5, 0.8, 0.85], [0, HP, 0]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(g, rbox(0.075, 0.98, 0.075, 0.02), M.frame, [sx * 0.71, -0.15, sz * 1.13]);
    for (const sx of [-1, 1]) for (const y of [-0.63, -0.12]) mesh(g, new THREE.CapsuleGeometry(0.04, 2.26, 8, 16), M.frame, [sx * 0.71, y, 0], [HP, 0, 0]);
    for (const sz of [-1, 1]) for (const y of [-0.63, -0.12]) mesh(g, new THREE.CapsuleGeometry(0.04, 1.42, 8, 16), M.frame, [0, y, sz * 1.13], [0, 0, HP]);
    for (const sx of [-1, 1]) { mesh(g, new THREE.CylinderGeometry(0.15, 0.15, 1.5, 40), M.metal, [sx * 0.33, -0.22, -0.15], [HP, 0, 0]); for (const k of [-1, 1]) mesh(g, new THREE.TorusGeometry(0.15, 0.014, 10, 40), M.foam, [sx * 0.33, -0.22, -0.15 + k * 0.6]); }
    mesh(g, rbox(0.52, 0.3, 0.95, 0.05), M.frame, [0, -0.42, 0.05]);
    mesh(g, rbox(0.3, 0.16, 0.5, 0.04), M.white, [0, -0.02, -0.6]);
    for (const sx of [-1, 1]) mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(sx * 0.2, -0.3, 0.5), new THREE.Vector3(sx * 0.34, -0.2, 0.9), new THREE.Vector3(sx * 0.42, -0.4, 1.12)]), 20, 0.018, 8), M.frame);
    const props = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) props.push(thruster(g, [sx * 0.6, -0.4, sz * 0.9], [0, sx * sz * 0.78, 0]));
    for (const sx of [-1, 1]) { props.push(thruster(g, [sx * 0.42, 0.6, 0.25], [HP, 0, 0])); mesh(g, new THREE.TorusGeometry(0.19, 0.03, 12, 48), M.frame, [sx * 0.42, 0.752, 0.25], [HP, 0, 0]); }
    // front: lamps, camera dome, sonar
    const lamps = [lamp(g, [-0.5, 0.2, 1.24], [-0.1, -0.3, 1]), lamp(g, [0.5, 0.2, 1.24], [0.1, -0.3, 1]), lamp(g, [-0.24, -0.55, 1.2], [-0.05, -0.12, 1], 5, 0.9), lamp(g, [0.24, -0.55, 1.2], [0.05, -0.12, 1], 5, 0.9)];
    mesh(g, new THREE.SphereGeometry(0.15, 48, 32), M.glass, [0, 0.0, 1.16]);
    mesh(g, new THREE.TorusGeometry(0.155, 0.02, 12, 48), M.frame, [0, 0.0, 1.14]);
    mesh(g, new THREE.TorusGeometry(0.05, 0.008, 8, 32), M.cyan, [0, 0.0, 1.31]);
    mesh(g, new THREE.CylinderGeometry(0.09, 0.1, 0.12, 32), M.frame, [0, 0.8, 0.85]);
    mesh(g, new THREE.CylinderGeometry(0.085, 0.085, 0.03, 32), M.foam, [0, 0.87, 0.85]);
    const strobe = mesh(g, new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }), [0, 0.82, -1.0]);
    const out = { g, props, lamps, strobe };
    if (full) { out.right = arm(g, [0.42, -0.45, 1.15], true); out.left = arm(g, [-0.42, -0.45, 1.15], false); }
    return out;
  }
  // reach: turn the two arm joints so the tip lands on a point given in the robot's own space
  const tl = new THREE.Vector3();
  function reach(a, rovGroup, world) {
    tl.copy(world); rovGroup.worldToLocal(tl); tl.sub(a.base.position);
    const r = Math.hypot(tl.x, tl.z), D = Math.min(Math.hypot(r, tl.y), a.l1 + a.l2 - 0.005);
    const phi = Math.atan2(-tl.y, r), alpha = Math.acos(clamp((a.l1 * a.l1 + D * D - a.l2 * a.l2) / (2 * a.l1 * D), -1, 1));
    const E = Math.acos(clamp((a.l1 * a.l1 + a.l2 * a.l2 - D * D) / (2 * a.l1 * a.l2), -1, 1));
    a.a1.rotation.y = Math.atan2(tl.x, tl.z); a.a1.rotation.x = phi - alpha; a.a2.rotation.x = Math.PI - E;
  }

  const rov = buildROV(true);
  rov.g.position.set(-0.9, 2.55, 3.6); rov.g.rotation.y = Math.atan2(0.9, -3.0);
  group.add(rov.g);
  for (const a of [rov.right, rov.left]) { a.a1.rotation.x = -0.5; a.a2.rotation.x = 2.2; }
  const rov2 = buildROV(false);
  rov2.g.scale.setScalar(0.62); rov2.g.position.set(9.6, 2.5, 0.2); rov2.g.rotation.y = Math.PI + 0.5;
  group.add(rov2.g);
  const rov3 = buildROV(false);
  rov3.g.scale.setScalar(0.62); rov3.g.position.set(-24, 3.2, -1.5); rov3.g.rotation.y = HP;
  group.add(rov3.g);
  void reach;

  // tether from the main robot up into the dark
  const tether = mesh(group, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-1.1, 3.2, 4.35), new THREE.Vector3(-0.8, 4.3, 5.5), new THREE.Vector3(1, 9, 9), new THREE.Vector3(5, 24, 15), new THREE.Vector3(9, 60, 22)]), 120, 0.028, 10), M.yellow);
  tether.castShadow = false;

  // Real light from the main robot's lamps (one casts shadows), a second robot's glow, and the dim water above
  const key = new THREE.SpotLight(0xdff2ff, 6.5, 34, 0.5, 0.75, 1.6);
  const key2 = new THREE.SpotLight(0xdff2ff, 4, 30, 0.6, 0.8, 1.6);
  rov.g.add(key, key.target, key2, key2.target);
  key.position.set(-0.5, 0.2, 1.3); key.target.position.set(-0.2, -0.3, 4.5);
  key2.position.set(0.5, 0.2, 1.3); key2.target.position.set(0.3, -0.2, 4.5);
  const far = new THREE.SpotLight(0xdff2ff, 16, 22, 0.7, 0.8, 1.6);
  rov2.g.add(far, far.target); far.position.set(0, 0.2, 1.3); far.target.position.set(0, -0.6, 4);
  // a work light from above the site (as from a second vehicle holding station overhead): it shapes the seabed,
  // the pipe and the robots, and throws their shadows
  const work = new THREE.SpotLight(0xcfe9ff, 900, 60, 0.5, 1, 1.6);
  work.position.set(-7, 17, 9); work.target.position.set(1, 0, 0.5);
  work.castShadow = true; work.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); work.shadow.bias = -0.0004; work.shadow.normalBias = 0.03; work.shadow.camera.near = 4; work.shadow.camera.far = 40;
  group.add(work, work.target);
  const ambient = new THREE.HemisphereLight(0x2a86ad, 0x04121a, 0.55);
  const above = new THREE.DirectionalLight(0x2a86b0, 0.5); above.position.set(4, 30, 6);
  group.add(ambient, above);

  // The torch: a handle held in the humanoid's fist, a guard, and the rod that carries the arc. It is fitted to the
  // robot's hand once (dress), along with the net of light on the robot's own shells.
  const TL = 0.62, torch = new THREE.Group(), torchTip = new THREE.Object3D(), TTIP = new THREE.Vector3();
  // The other hand holds an inspection lamp on the bead just behind the arc: the weld is watched as it forms.
  const lamp2 = new THREE.Group(), lampBeam = beamMat.clone(), lampSpot = new THREE.SpotLight(0xe6f4ff, 0, 3.2, 0.34, 0.7, 1.3);
  let HOLD = null, BRACE = null;
  function dress(bot) {
    HOLD = bot.arms[1]; BRACE = bot.arms[-1];
    const sd = HOLD.side, ld = BRACE.side;
    lamp2.position.copy(bot.GRIP); BRACE.wr.add(lamp2);
    mesh(lamp2, new THREE.CylinderGeometry(0.043, 0.043, 0.3, 20), M.frame, [0, 0, 0], [0, 0, HP]);
    mesh(lamp2, new THREE.CylinderGeometry(0.05, 0.05, 0.03, 20), M.foam, [ld * 0.165, 0, 0], [0, 0, HP]);
    mesh(lamp2, new THREE.CylinderGeometry(0.06, 0.095, 0.17, 28), M.white, [ld * 0.265, 0, 0], [0, 0, ld * HP]);
    mesh(lamp2, new THREE.CylinderGeometry(0.082, 0.082, 0.014, 28), M.led, [ld * 0.354, 0, 0], [0, 0, HP]);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.5, 1.7, 40, 1, true), lampBeam); cone.rotation.z = ld * HP; cone.position.x = ld * (0.36 + 0.85); cone.renderOrder = 4; lamp2.add(cone);
    lampSpot.position.set(ld * 0.36, 0, 0); lampSpot.target.position.set(ld * 3, 0, 0); lamp2.add(lampSpot, lampSpot.target);
    lamp2.visible = false;
    torch.position.copy(bot.GRIP); HOLD.wr.add(torch);
    mesh(torch, new THREE.CylinderGeometry(0.043, 0.043, 0.32, 20), M.foam, [sd * 0.02, 0, 0], [0, 0, HP]);
    mesh(torch, new THREE.CylinderGeometry(0.075, 0.075, 0.02, 24), M.frame, [sd * 0.19, 0, 0], [0, 0, HP]);
    mesh(torch, new THREE.CylinderGeometry(0.024, 0.03, 0.1, 16), M.frame, [sd * 0.25, 0, 0], [0, 0, sd * HP]);
    mesh(torch, new THREE.CylinderGeometry(0.012, 0.012, TL - 0.3, 10), M.metal, [sd * (0.3 + (TL - 0.3) / 2), 0, 0], [0, 0, HP]);
    torchTip.position.set(sd * TL, 0, 0); torch.add(torchTip);
    TTIP.copy(bot.GRIP); TTIP.x += sd * TL;
    torch.visible = false;
    for (const k of ['ceramic', 'graphite', 'metal', 'accent']) addCaustics(bot.M[k], CAUS, k === 'ceramic' ? 0.8 : 0.5);
  }
  // the weld: arc light, flare, sparks that slow in the water, and bubbles
  const arc = new THREE.PointLight(0xa9dcff, 0, 6, 1.6); group.add(arc);
  const hot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,150,60,0.6)'), color: new THREE.Color(2.6, 1.0, 0.25), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  hot.visible = false; group.add(hot);
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(150,205,255,0.6)'), color: new THREE.Color(2.0, 2.5, 3.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  flare.visible = false; group.add(flare);
  const sparks = makeSparks(900, 0.06, { gravity: 2.2, drag: 3.2 });
  group.add(sparks.points);

  // ---------- Water: drifting snow, rising bubbles, shafts of light near the surface ----------
  const SN = small ? 2600 : 5200, snowPos = new Float32Array(SN * 3), snowSeed = new Float32Array(SN);
  for (let i = 0; i < SN; i++) { snowPos.set([Math.random() * 44, Math.random() * 28, Math.random() * 44], i * 3); snowSeed[i] = Math.random(); }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeed, 1));
  const snowMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uPx: { value: 1 }, uRise: { value: 0 }, uGain: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSeed; uniform float uTime, uPx, uRise; uniform vec3 uCam; varying float vA;
      void main(){ vec3 box = vec3(44.0, 28.0, 44.0);
        vec3 p = position + vec3(sin(uTime * 0.2 + aSeed * 40.0) * 0.6, -uTime * (0.12 + aSeed * 0.2) + uRise * (0.6 + aSeed), cos(uTime * 0.17 + aSeed * 30.0) * 0.6);
        p = mod(p - uCam + box * 0.5, box) - box * 0.5 + uCam;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = -mv.z;
        vA = (1.0 - smoothstep(6.0, 22.0, d)) * smoothstep(0.3, 1.6, d) * (0.35 + 0.65 * aSeed);
        gl_PointSize = uPx * (1.0 + aSeed * 2.2) * clamp(9.0 / d, 0.5, 4.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform float uGain; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.6, 0.82, 1.0) * (1.0 - smoothstep(0.1, 0.5, d)) * vA * 0.5 * uGain, 1.0); }',
  });
  const snow = new THREE.Points(snowGeo, snowMat); snow.frustumCulled = false; group.add(snow);

  const shafts = makeShafts(small ? 7 : 10); group.add(shafts.group);
  const dome = makeWaterDome(); group.add(dome.mesh);

  const BN = 500, bubPos = new Float32Array(BN * 3), bubSeed = new Float32Array(BN);
  for (let i = 0; i < BN; i++) { bubPos.set([(Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2], i * 3); bubSeed[i] = Math.random(); }
  const bubGeo = new THREE.BufferGeometry();
  bubGeo.setAttribute('position', new THREE.BufferAttribute(bubPos, 3)); bubGeo.setAttribute('aSeed', new THREE.BufferAttribute(bubSeed, 1));
  const bubMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOrigin: { value: new THREE.Vector3() }, uSpread: { value: new THREE.Vector3(20, 30, 20) }, uSpeed: { value: 6 }, uPx: { value: 1 }, uGain: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSeed; uniform float uTime, uSpeed, uPx; uniform vec3 uOrigin, uSpread; varying float vA;
      void main(){ float life = fract(position.y + uTime * uSpeed * (0.5 + aSeed) / uSpread.y);
        vec3 p = uOrigin + vec3(position.x * uSpread.x * (0.3 + life) + sin(uTime * 3.0 + aSeed * 50.0) * 0.08, life * uSpread.y, position.z * uSpread.z * (0.3 + life));
        vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = max(0.3, -mv.z);
        vA = smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.7, 1.0, life));
        gl_PointSize = uPx * (3.0 + aSeed * 9.0) * clamp(8.0 / d, 0.4, 6.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform float uGain; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float ring = (1.0 - smoothstep(0.82, 1.0, d)) * (0.18 + 0.82 * smoothstep(0.55, 0.95, d)); float hi = 1.0 - smoothstep(0.0, 0.3, length(gl_PointCoord - vec2(0.36, 0.34)) * 2.0); gl_FragColor = vec4(vec3(0.7, 0.9, 1.0) * (ring * 0.45 + hi * 0.8) * vA * uGain, 1.0); }',
  });
  const splash = new THREE.Points(bubGeo, bubMat); splash.frustumCulled = false; group.add(splash);
  const weldBub = new THREE.Points(bubGeo, bubMat.clone()); weldBub.frustumCulled = false; group.add(weldBub);
  weldBub.material.uniforms.uSpread.value.set(0.42, 5, 0.42); weldBub.material.uniforms.uSpeed.value = 1.9;
  // the robot's own breath of bubbles, from the pack on its back
  const packBub = new THREE.Points(bubGeo, bubMat.clone()); packBub.frustumCulled = false; group.add(packBub);
  packBub.material.uniforms.uSpread.value.set(0.3, 7, 0.3); packBub.material.uniforms.uSpeed.value = 1.3;

  const bg = new THREE.Color(), qi = new THREE.Quaternion();
  const cp = new THREE.Vector3(), ca = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), tip = new THREE.Vector3(), hold = new THREE.Vector3(0.78, PY + 0.44, 0.3), target = new THREE.Vector3();
  const tipScreen = new THREE.Vector3(), home = new THREE.Vector3(), local = new THREE.Vector3(), pole = new THREE.Vector3(), palm = new THREE.Vector3(), zero = { x: 0, y: 0 };

  return {
    group, tip, dress,
    // leaving the sea: the tools go away and the lamp goes out
    rest() { torch.visible = false; lamp2.visible = false; lampSpot.intensity = 0; },
    // k: 0 at the surface, 1 at the end of the story
    update(t, dt, k, camera, { W, H, sm, pointer, hd, scene, fog, rig, bot }) {
      const tt = calm ? 0 : t;
      const kDown = eio(seg(k, 0.0, 0.3)), kOrbit = eio(seg(k, 0.3, 0.72)), kWeld = eio(seg(k, 0.68, 0.86));
      const welding = k > 0.76;

      // the water: brighter above than below, clearer near the surface, with the surface's light fading as it deepens
      const depth = sstep(seg(k, 0.02, 0.3));
      dome.set(depth, tt, camera, bg);
      scene.background.copy(bg); fog.color.copy(bg); fog.density = lerp(0.016, 0.046, depth);
      CAUS.draw(hd.renderer, tt); CAUS.uCausGain.value = lerp(1.15, 0.5, depth) * (1 - 0.35 * kWeld);
      shafts.uniforms.uTime.value = tt; shafts.uniforms.uGain.value = lerp(1, 0.38, depth) * (1 - 0.5 * kWeld);
      ambient.intensity = lerp(2.3, 1.45, kDown); above.intensity = lerp(2.4, 1.1, kDown); work.intensity = lerp(120, 150, kDown) * (1 - 0.4 * kWeld);

      // the support vehicle: holding station behind the diver, lamps over its shoulder onto the joint
      rov.g.position.set(-0.9 + Math.sin(tt * 0.5) * 0.04, 2.55 + Math.sin(tt * 0.8) * 0.05, 3.6 + Math.cos(tt * 0.43) * 0.04);
      rov.g.rotation.set(-0.36 + Math.sin(tt * 0.6) * 0.012, Math.atan2(0.9, -3.0) + Math.sin(tt * 0.37) * 0.02, Math.sin(tt * 0.7) * 0.012);
      for (const r of [rov, rov2, rov3]) r.props.forEach((p, i) => { p.rotation.z += dt * (calm ? 0 : 9 + i * 2) * (i % 2 ? 1 : -1); });
      rov2.g.position.y = 2.5 + Math.sin(tt * 0.7 + 1) * 0.06; rov2.g.rotation.y = Math.PI + 0.5 + Math.sin(tt * 0.3) * 0.06;
      rov3.g.position.x = -24 + ((tt * 0.35) % 12);
      for (const [i, r] of [rov, rov2, rov3].entries()) r.strobe.material.color.setScalar(((tt * 0.9 + i * 0.37) % 1) < 0.06 ? 14 : 0.2);

      // the humanoid: swims down head first, levels out over the joint like a diver, and takes the torch along the seam
      const arrive = eio(seg(k, 0.04, 0.34));
      const weldK = clamp(seg(k, 0.76, 1.0));
      seamPoint(weldK, target, 0.012);
      const lean = lerp(-2.5, -0.98, arrive);
      // it holds station over the crown of the pipe and drifts along with the weld
      home.set(target.x + 0.13 + Math.sin(tt * 0.7) * 0.008, 1.5 + Math.sin(tt * 0.9) * 0.012, 0.82);
      rig.scale.setScalar(0.45);
      rig.position.set(lerp(-1.2, home.x, arrive), lerp(camera.position.y - 5, home.y, arrive), lerp(4.4, home.z, arrive));
      rig.rotation.set(lean, Math.PI + lerp(0.9, 0, arrive), 0);
      bot.pose(tt, 0, zero);
      bot.poseAs('dive', 1 - arrive);
      bot.poseAs('hover', arrive);
      const kWork = sstep(seg(k, 0.3, 0.46));
      torch.visible = lamp2.visible = arrive > 0.3;
      bot.curl(HOLD, 1.25, 0.9); bot.curl(BRACE, 1.25, 0.9);
      lampSpot.intensity = 5 * kWork; lampBeam.uniforms.uGain.value = 1.5 * kWork;
      if (kWork > 0) {
        const own = (x) => x.applyQuaternion(qi.copy(rig.quaternion).invert()); // a direction in the world, in the robot's own space
        rig.updateMatrixWorld(true);
        // torch hand: the rod comes down onto the seam; until the weld starts its tip waits just above the steel
        local.copy(target); local.y += (1 - sstep(seg(k, 0.72, 0.76))) * 0.07; bot.root.worldToLocal(local);
        bot.hold(HOLD, local, own(v.set(-0.18, -0.8, -0.57)), pole.set(0.9, 0.3, -0.15), kWork, TTIP);
        // the other hand holds the lamp up beside the work and keeps its beam on the bead just behind the arc
        // (held out in front, forearm level, the lamp pointing down across the fist like a torch held to light a job)
        palm.set(target.x + 0.47 + Math.sin(tt * 0.6) * 0.012, 1.5 + Math.sin(tt * 0.8) * 0.01, 0.03);
        v.set(target.x + 0.15, target.y, 0).sub(palm).normalize();
        local.copy(palm); bot.root.worldToLocal(local);
        bot.hold(BRACE, local, own(v), pole.set(-0.9, 0.25, -0.3), kWork, bot.GRIP);
        bot.head.rotation.set(0.5 * kWork, 0.1 * kWork, 0);
      }
      rig.updateMatrixWorld(true);
      torchTip.getWorldPosition(tip);
      bot.setGlow(1.1, 1.2, 0);

      // the weld: an arc at the end of the rod, white at its heart and orange on the steel; sparks that die quickly in
      // the water; a column of bubbles; and the bead left behind, glowing, then cooling
      const flick = calm ? 1 : 0.65 + Math.random() * 0.7;
      arc.position.copy(tip).y += 0.09; arc.intensity = welding ? 1.3 * flick : 0;
      flare.position.copy(tip); flare.visible = welding; flare.scale.setScalar((sm ? 0.1 : 0.115) * flick);
      hot.position.copy(tip); hot.visible = welding; hot.scale.setScalar(0.3 * (0.8 + 0.2 * flick));
      if (welding && !calm) sparks.emit(tip, 4, 0.9, v.set(0, 0.7, 0.2), 0.26);
      sparks.step(dt);
      const done = Math.round(weldK * BEADS);
      bead.count = welding ? done : 0; beadGlow.count = bead.count;
      for (let i = 0; i < done; i++) { const heat = Math.exp(-(done - i) / 9); beadGlow.setColorAt(i, col.setRGB(heat * 3.4, Math.pow(heat, 1.7) * 1.9, Math.pow(heat, 4) * 1.1)); }
      if (beadGlow.instanceColor) beadGlow.instanceColor.needsUpdate = true;
      weldBub.material.uniforms.uTime.value = tt; weldBub.material.uniforms.uOrigin.value.copy(tip); weldBub.material.uniforms.uGain.value = welding ? 1.0 : 0; weldBub.material.uniforms.uPx.value = hd.dpr * 0.6;
      bot.chest.getWorldPosition(v); packBub.material.uniforms.uTime.value = tt * 0.8 + 3; packBub.material.uniforms.uOrigin.value.copy(v).add(w.set(0, 0.25, 0.2)); packBub.material.uniforms.uGain.value = 0.45 * arrive; packBub.material.uniforms.uPx.value = hd.dpr * 0.42;

      // Camera: down from the surface, round to the diver's side, then in to the hands and the arc
      cp.set(-4, 48, 13); ca.set(0, 6, 1.5);
      cp.lerp(v.set(sm ? -8.2 : -6.4, sm ? 3.4 : 3.0, sm ? 8.4 : 6.2), kDown); ca.lerp(w.set(0.1, 1.2, 1.3), kDown);
      cp.lerp(v.set(sm ? -6.4 : -4.9, sm ? 2.3 : 2.0, sm ? 4.8 : 3.3), kOrbit); ca.lerp(w.set(-0.9, 1.2, 0.5), kOrbit);
      // the last shot: close on the joint from the far side, the torch and the bead in front of the robot
      cp.lerp(v.set(sm ? -0.1 : -0.3, sm ? 2.6 : 2.15, sm ? -3.4 : -2.55), kWeld); ca.lerp(w.set(lerp(-1.1, -1.5, seg(k, 0.76, 1)), 1.5, 0.2), kWeld);
      camera.position.copy(cp); camera.lookAt(ca);
      camera.position.x += pointer.x * 0.2; camera.position.y -= pointer.y * 0.12;
      const fx = sm ? 0 : lerp(0, lerp(0.16, 0.13, kWeld), sstep(seg(k, 0.2, 0.34)));
      const fy = sm ? lerp(0, lerp(-0.13, -0.16, kWeld), sstep(seg(k, 0.2, 0.34))) : 0;
      camera.setViewOffset(W, H, -fx * W, -fy * H, W, H);

      snowMat.uniforms.uTime.value = tt; snowMat.uniforms.uCam.value.copy(camera.position); snowMat.uniforms.uPx.value = hd.dpr; snowMat.uniforms.uRise.value = (1 - kDown) * 30; snowMat.uniforms.uGain.value = lerp(0.35, 1, kDown);
      bubMat.uniforms.uTime.value = tt; bubMat.uniforms.uOrigin.value.set(camera.position.x, camera.position.y - 12, camera.position.z - 8); bubMat.uniforms.uGain.value = (1 - sstep(seg(k, 0.03, 0.2))) * 0.9; bubMat.uniforms.uPx.value = hd.dpr;
      splash.visible = k < 0.22;
      beamMat.uniforms.uGain.value = lerp(0.5, 1, kDown) * (1 - 0.82 * kWeld);
      key.intensity = 6.5 * (1 - 0.45 * kWeld); key2.intensity = 4 * (1 - 0.45 * kWeld);
      tipScreen.copy(tip).project(camera);
    },
  };
}
