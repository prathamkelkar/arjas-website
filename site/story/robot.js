// The robot arm, built from simple solids: white ceramic shells, signal-orange joints, a graphite base, a camera
// eye and a two-finger gripper. Its head opens into two halves around an empty socket; the glowing diamond (the
// missing part: an expert's judgement) flies into that socket and the head closes on it.
import * as THREE from 'three';

export function buildRobot() {
  const mats = {
    shell: new THREE.MeshPhysicalMaterial({ color: 0xf4f4f2, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.16 }),
    joint: new THREE.MeshPhysicalMaterial({ color: 0xff4f12, roughness: 0.36, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.32, metalness: 0.8 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x07080b, roughness: 0.04, metalness: 0.3, clearcoat: 1 }),
    lens: new THREE.MeshBasicMaterial({ color: 0x7fd6ff }),
    seam: new THREE.MeshBasicMaterial({ color: 0xff4f12, transparent: true, opacity: 0 }),
    core: new THREE.MeshPhysicalMaterial({ color: 0xffffff, emissive: 0xff5a1a, emissiveIntensity: 1.6, roughness: 0.15, metalness: 0.1, clearcoat: 1, flatShading: true }),
    socket: new THREE.MeshBasicMaterial({ color: 0xff4f12, wireframe: true, transparent: true, opacity: 0 }),
  };
  const m = (geo, mat) => { const x = new THREE.Mesh(geo, mat); x.castShadow = false; return x; };

  const root = new THREE.Group();
  const base = m(new THREE.CylinderGeometry(1.05, 1.22, 0.3, 72), mats.metal); base.position.y = 0.15; root.add(base);
  const turn = new THREE.Group(); turn.position.y = 0.3; root.add(turn);
  const turnBody = m(new THREE.CylinderGeometry(0.74, 0.88, 0.6, 72), mats.shell); turnBody.position.y = 0.3; turn.add(turnBody);
  const turnRing = m(new THREE.TorusGeometry(0.76, 0.035, 12, 72), mats.metal); turnRing.rotation.x = Math.PI / 2; turnRing.position.y = 0.6; turn.add(turnRing);

  const shoulder = new THREE.Group(); shoulder.position.y = 0.86; turn.add(shoulder);
  const shJoint = m(new THREE.CylinderGeometry(0.5, 0.5, 1.02, 56), mats.joint); shJoint.rotation.x = Math.PI / 2; shoulder.add(shJoint);
  const shCap = m(new THREE.CylinderGeometry(0.3, 0.3, 1.08, 40), mats.metal); shCap.rotation.x = Math.PI / 2; shoulder.add(shCap);

  const upper = m(new THREE.CapsuleGeometry(0.36, 1.85, 12, 40), mats.shell); upper.position.y = 1.2; shoulder.add(upper);
  const elbow = new THREE.Group(); elbow.position.y = 2.36; shoulder.add(elbow);
  const elJoint = m(new THREE.CylinderGeometry(0.42, 0.42, 0.88, 56), mats.joint); elJoint.rotation.x = Math.PI / 2; elbow.add(elJoint);
  const elCap = m(new THREE.CylinderGeometry(0.24, 0.24, 0.94, 40), mats.metal); elCap.rotation.x = Math.PI / 2; elbow.add(elCap);

  const fore = m(new THREE.CapsuleGeometry(0.27, 1.5, 12, 40), mats.shell); fore.position.y = 0.98; elbow.add(fore);
  const wrist = new THREE.Group(); wrist.position.y = 1.95; elbow.add(wrist);
  const wrJoint = m(new THREE.CylinderGeometry(0.29, 0.29, 0.62, 48), mats.joint); wrJoint.rotation.x = Math.PI / 2; wrist.add(wrJoint);

  // The head: two halves around the socket, a camera eye on the upper half, the gripper below the wrist plate.
  const head = new THREE.Group(); head.position.y = 0.36; wrist.add(head);
  const lower = m(new THREE.CylinderGeometry(0.34, 0.3, 0.24, 56), mats.shell); lower.position.y = 0.12; head.add(lower);
  const upperHalf = new THREE.Group(); upperHalf.position.y = 0.3; head.add(upperHalf);
  const cap = m(new THREE.CylinderGeometry(0.3, 0.34, 0.26, 56), mats.shell); cap.position.y = 0.13; upperHalf.add(cap);
  const dome = m(new THREE.SphereGeometry(0.3, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), mats.shell); dome.position.y = 0.26; upperHalf.add(dome);
  const eye = new THREE.Group(); eye.position.set(0, 0.2, 0.27); upperHalf.add(eye);
  const eyeBall = m(new THREE.SphereGeometry(0.115, 32, 16), mats.glass); eye.add(eyeBall);
  const eyeRing = m(new THREE.TorusGeometry(0.12, 0.016, 10, 40), mats.lens); eye.add(eyeRing);
  const pupil = m(new THREE.CircleGeometry(0.035, 24), mats.lens); pupil.position.z = 0.118; eye.add(pupil);
  const seam = m(new THREE.TorusGeometry(0.335, 0.022, 10, 64), mats.seam); seam.rotation.x = Math.PI / 2; seam.position.y = 0.26; head.add(seam);
  const socket = m(new THREE.OctahedronGeometry(0.2, 0), mats.socket); socket.scale.set(1, 1.35, 1); socket.position.y = 0.26; head.add(socket);

  const hand = new THREE.Group(); hand.position.y = -0.02; head.add(hand);
  const palm = m(new THREE.BoxGeometry(0.5, 0.09, 0.26), mats.metal); hand.add(palm);
  const fingers = [-1, 1].map((sx) => {
    const f = new THREE.Group(); f.position.set(sx * 0.17, -0.05, 0); hand.add(f);
    const a = m(new THREE.BoxGeometry(0.08, 0.36, 0.2), mats.shell); a.position.y = -0.18; f.add(a);
    const tip = m(new THREE.BoxGeometry(0.1, 0.1, 0.22), mats.joint); tip.position.y = -0.38; f.add(tip);
    return { f, sx };
  });
  const tipPoint = new THREE.Object3D(); tipPoint.position.y = -0.48; hand.add(tipPoint);

  // The core: the missing part. It lives in the root while it flies, and sits in the socket once it lands.
  const core = m(new THREE.OctahedronGeometry(0.2, 0), mats.core); core.scale.set(1, 1.35, 1);
  const coreLight = new THREE.PointLight(0xff6a2a, 0, 4, 2); core.add(coreLight);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff6a2a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1.6); core.add(halo);

  // Anchors the labels point at (world positions are read every frame).
  const anchors = { eye: eye, hand: tipPoint, fore, socket };

  // The head is built pointing up its own axis; the "rest" pose bends the arm into a working posture.
  const rest = { yaw: 0, sh: -0.55, el: 1.25, wr: 0.85 };
  const pose = { ...rest };

  // explode 0..1 opens everything along the arm; open 0..1 opens the head; grip 0..1 closes the fingers.
  function apply({ yaw = pose.yaw, sh = pose.sh, el = pose.el, wr = pose.wr, explode = 0, open = 0, grip = 0 }) {
    turn.rotation.y = yaw;
    shoulder.rotation.z = sh; elbow.rotation.z = el; wrist.rotation.z = wr;
    const e = explode;
    shoulder.position.y = 0.86 + e * 0.4;
    upper.position.set(e * 0.35, 1.2, 0);
    elbow.position.y = 2.36 + e * 0.6;
    fore.position.set(-e * 0.3, 0.98, 0);
    wrist.position.y = 1.95 + e * 0.55;
    head.position.y = 0.36 + e * 0.3;
    upperHalf.position.y = 0.3 + open * 0.62;
    socket.position.y = 0.26 + open * 0.3;
    hand.position.y = -0.02 - e * 0.45;
    eye.position.z = 0.27 + e * 0.18;
    fingers.forEach(({ f, sx }) => { f.position.x = sx * (0.17 + e * 0.12 - grip * 0.06); f.rotation.z = sx * (0.12 * (1 - grip) + e * 0.3); });
  }
  apply(rest);

  const meshes = [];
  root.traverse((o) => { if (o.isMesh && o.material !== mats.socket && o.material !== mats.seam) meshes.push(o); });

  return { root, core, coreLight, halo, socket, seam, head, mats, anchors, apply, rest, meshes, eye, hand, tipPoint };
}
