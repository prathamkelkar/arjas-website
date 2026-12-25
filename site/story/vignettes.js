// The mission screens: five small live scenes, each drawn to its own picture every frame and shown on a screen of
// the rotating matrix. They are pictures of the vision, not of anything Arjas has built or filmed:
//   rescue   a humanoid robot holding up a fallen slab at night, in the rain, lit by its own lamp
//   flight   a humanoid robot at the controls of a helicopter above the cloud at dusk
//   engine   a humanoid robot inspecting the fan of a jet engine in a hangar
//   weld     a robot arm running a weld in a cell
//   seabed   a maintenance vehicle lighting a pipeline in deep water
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three-0.187/jsm/geometries/RoundedBoxGeometry.js';
import { buildAndroid } from './android.js?v=d6ec7f4d';
import { makeSparks } from './hd.js?v=969878f9';
import { calm, glowTexture, noiseTexture } from './common.js?v=a53535b6';

const HP = Math.PI / 2;
const rbox = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const put = (parent, geo, mat, pos, rot, scl) => { const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); if (scl) m.scale.set(...scl); parent.add(m); return m; };
const grp = (parent, pos) => { const g = new THREE.Group(); if (pos) g.position.set(...pos); parent.add(g); return g; };

// a cone of light you can see in the air
const beamMat = (r, g, b, gain = 0.1) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float edge = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.5); float fall = pow(clamp(vUv.y, 0.0, 1.0), 1.8); gl_FragColor = vec4(vec3(${r}, ${g}, ${b}) * edge * fall * ${gain.toFixed(3)}, 1.0); }`,
});
function lightCone(parent, pos, aim, len, spread, mat) {
  const g = grp(parent, pos); g.lookAt(new THREE.Vector3(...aim));
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, spread, len, 40, 1, true), mat); c.rotation.x = -HP; c.position.z = len / 2; g.add(c);
  return g;
}
// falling streaks (rain) or drifting specks (snow in water), wrapped around the camera
function particles(n, box, { streak = 0, speed = 9, color = [0.7, 0.8, 1.0], gain = 0.5, size = 2 } = {}) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * (streak ? 6 : 3)), end = new Float32Array(n * (streak ? 2 : 1));
  for (let i = 0; i < n; i++) { const p = [Math.random() * box[0], Math.random() * box[1], Math.random() * box[2]]; if (streak) { pos.set([...p, ...p], i * 6); end.set([0, 1], i * 2); } else pos.set(p, i * 3); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aEnd; uniform float uTime; varying float vA;
      void main(){ vec3 box = vec3(${box[0].toFixed(1)}, ${box[1].toFixed(1)}, ${box[2].toFixed(1)});
        vec3 p = position; p.y -= uTime * ${speed.toFixed(2)} * (0.7 + 0.6 * fract(position.x * 7.3)); p.x += ${streak ? '0.0' : 'sin(uTime * 0.3 + position.z) * 0.3'};
        p = mod(p, box) - box * 0.5; p.y += box.y * 0.5 + aEnd * ${streak.toFixed(2)};
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = 1.0 - aEnd * 0.9; gl_PointSize = ${size.toFixed(1)} * clamp(8.0 / -mv.z, 0.4, 3.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(${color.join(', ')}) * vA * ${gain.toFixed(3)}, 1.0); }`,
  });
  const o = streak ? new THREE.LineSegments(geo, mat) : new THREE.Points(geo, mat); o.frustumCulled = false;
  return { o, mat };
}

export function buildVignettes({ env, envSea }) {
  const grain = noiseTexture(256, 4, 9);
  const M = {
    white: new THREE.MeshPhysicalMaterial({ color: 0xf2f2ee, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.14 }),
    graphite: new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.45, metalness: 0.75 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb9bfc6, roughness: 0.25, metalness: 1 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8c949c, roughness: 0.5, metalness: 0.85 }),
    orange: new THREE.MeshPhysicalMaterial({ color: 0xff4f12, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.2 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0x6f7376, roughness: 0.95, bumpMap: grain, bumpScale: 1.5 }),
    wet: new THREE.MeshStandardMaterial({ color: 0x0c0f14, roughness: 0.22, metalness: 0.2 }),
    floor: new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.18, metalness: 0.35 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0b1420, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.17, depthWrite: false, envMapIntensity: 2.2 }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6.6, 7.4) }),
    red: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.2) }),
    green: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 4.5, 1.2) }),
    amber: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.2, 0.3) }),
  };
  const robot = () => { const b = buildAndroid({ ghost: false, detail: 0.45 }); b.root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } }); b.setGlow(1.3, 1.4, 0); return b; };
  const cam = (pos, at, fov = 32) => { const c = new THREE.PerspectiveCamera(fov, 1.6, 0.1, 400); c.position.set(...pos); c.lookAt(...at); return c; };
  const list = [];

  // ---------- 1. Search and rescue ----------
  {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05080d); scene.fog = new THREE.FogExp2(0x05080d, 0.045); scene.environment = env; scene.environmentIntensity = 0.25;
    put(scene, new THREE.PlaneGeometry(80, 80).rotateX(-HP), M.wet);
    const rnd = (a, b) => a + Math.random() * (b - a);
    for (let i = 0; i < 26; i++) { const a = rnd(0, 6.28), r = rnd(2.4, 9); put(scene, rbox(rnd(0.9, 2.8), rnd(0.14, 0.34), rnd(0.7, 1.9), 0.03), M.concrete, [Math.cos(a) * r, rnd(0.1, 0.55), Math.sin(a) * r - 1.5], [rnd(-0.5, 0.5), rnd(0, 3), rnd(-0.45, 0.45)]); }
    for (let i = 0; i < 12; i++) { const a = rnd(0, 6.28), r = rnd(2, 7); put(scene, new THREE.CylinderGeometry(0.02, 0.02, rnd(0.8, 1.8), 6), M.steel, [Math.cos(a) * r, 0.6, Math.sin(a) * r - 1.5], [rnd(-0.9, 0.9), 0, rnd(-0.9, 0.9)]); }
    put(scene, rbox(3.4, 2.6, 0.4, 0.04), M.concrete, [-3.4, 1.2, -3.2], [0.1, 0.5, 0.2]);
    put(scene, rbox(4.2, 0.36, 2.6, 0.04), M.concrete, [3.1, 0.9, -2.6], [0.35, -0.3, -0.25]);
    const bot = robot(); bot.root.position.set(0, 2.08, 0); bot.root.rotation.y = -0.35; scene.add(bot.root);
    bot.pose(0); bot.poseAs('lift', 1);
    const slab = put(scene, rbox(2.7, 0.26, 1.7, 0.04), M.concrete, [0.25, 4.02, 0.95], [-0.36, -0.35, 0.05]);
    put(slab, new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6), M.steel, [1.2, -0.3, 0.3], [0.4, 0, 0.9]);
    // the robot's lamp, and what it is looking for
    const lampCone = lightCone(scene, [0.1, 3.75, 0.42], [1.6, 0.2, 5.5], 7, 1.7, beamMat(0.6, 0.82, 1.0, 0.14));
    const head = new THREE.SpotLight(0xdcefff, 90, 22, 0.5, 0.7, 1.6); head.position.set(0.1, 3.75, 0.42); head.target.position.set(1.6, 0.2, 5.5); scene.add(head, head.target);
    const beacon = put(scene, new THREE.SphereGeometry(0.07, 16, 12), M.amber, [1.5, 0.22, 3.6]);
    const beaconL = new THREE.PointLight(0xffa040, 0, 5, 1.6); beaconL.position.copy(beacon.position); scene.add(beaconL);
    const sR = new THREE.PointLight(0xff2a1a, 0, 30, 1.4), sB = new THREE.PointLight(0x2a5cff, 0, 30, 1.4); sR.position.set(-7, 2.2, -1); sB.position.set(-6.4, 2.2, 1.5); scene.add(sR, sB);
    scene.add(new THREE.HemisphereLight(0x2a3a55, 0x05070a, 0.9));
    const rim = new THREE.DirectionalLight(0x9fc2ff, 1.1); rim.position.set(-5, 6, -6); scene.add(rim);
    // a floodlight on a stand, off to the side: warm light on the concrete
    const flood = new THREE.SpotLight(0xffd6a0, 110, 40, 0.6, 0.85, 1.5); flood.position.set(8, 5.5, 5); flood.target.position.set(0, 1.6, 0); scene.add(flood, flood.target);
    // a small aircraft overhead with its own light
    const drone = grp(scene, [3.4, 6.2, -1.2]);
    put(drone, rbox(0.5, 0.14, 0.5, 0.05), M.white); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { put(drone, new THREE.CylinderGeometry(0.02, 0.02, 0.6, 8), M.graphite, [x * 0.3, 0.02, z * 0.3], [0, 0, HP], [1, 1, 1]); put(drone, new THREE.CircleGeometry(0.3, 24).rotateX(-HP), new THREE.MeshBasicMaterial({ color: 0x8899aa, transparent: true, opacity: 0.18, depthWrite: false }), [x * 0.46, 0.1, z * 0.46]); }
    put(drone, new THREE.SphereGeometry(0.05, 12, 8), M.lamp, [0, -0.1, 0]);
    lightCone(drone, [0, -0.1, 0], [-0.6, -5, 0.6], 8, 1.5, beamMat(0.6, 0.82, 1.0, 0.07));
    const dl = new THREE.SpotLight(0xdcefff, 60, 20, 0.36, 0.8, 1.6); dl.position.set(0, -0.1, 0); dl.target.position.set(-0.6, -5, 0.6); drone.add(dl, dl.target);
    const rain = particles(1400, [26, 16, 26], { streak: 0.5, speed: 13, gain: 0.2 }); scene.add(rain.o);
    const camera = cam([4.6, 2.5, 8.6], [0.2, 2.75, 0.3]);
    list.push({ key: 'rescue', scene, camera, update(t) { const tt = calm ? 0 : t; rain.mat.uniforms.uTime.value = tt; const ph = (tt * 1.6) % 1; sR.intensity = ph < 0.25 ? 26 : 0; sB.intensity = ph > 0.5 && ph < 0.75 ? 26 : 0; beaconL.intensity = 3 + 3 * Math.sin(tt * 5); bot.root.position.y = 2.08 + Math.sin(tt * 2.2) * 0.008; slab.rotation.z = 0.05 + Math.sin(tt * 1.1) * 0.01; drone.position.y = 6.2 + Math.sin(tt * 1.3) * 0.12; drone.rotation.z = Math.sin(tt * 0.9) * 0.06; camera.position.x = 4.6 + Math.sin(tt * 0.25) * 0.35; camera.lookAt(0.2, 2.75, 0.3); void lampCone; } });
  }

  // ---------- 2. Flight ----------
  {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a1530); scene.environment = env; scene.environmentIntensity = 0.32;
    const sky = put(scene, new THREE.SphereGeometry(180, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vD; void main(){ float h = clamp(vD.y * 2.2 + 0.25, 0.0, 1.0); vec3 c = mix(vec3(0.9, 0.38, 0.13), vec3(0.17, 0.15, 0.34), smoothstep(0.0, 0.34, h)); c = mix(c, vec3(0.012, 0.03, 0.1), smoothstep(0.25, 1.0, h)); float s = max(dot(normalize(vD), normalize(vec3(-0.75, 0.05, -0.65))), 0.0); c += vec3(1.0, 0.6, 0.25) * (pow(s, 300.0) * 4.0 + pow(s, 14.0) * 0.22); gl_FragColor = vec4(c, 1.0); }' }));
    const cloudU = { uTime: { value: 0 } };
    put(scene, new THREE.PlaneGeometry(400, 400).rotateX(-HP), new THREE.ShaderMaterial({ uniforms: cloudU, transparent: true,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; varying vec3 vW;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ float a = 0.5, v = 0.0; for (int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
        void main(){ vec2 p = vW.xz * 0.045 + vec2(uTime * 0.25, 0.0); float c = fbm(p + fbm(p * 2.0) * 0.6); float d = length(vW.xz);
          vec3 lit = mix(vec3(0.07, 0.08, 0.17), vec3(0.74, 0.36, 0.17), smoothstep(0.35, 0.8, c) * smoothstep(-90.0, 30.0, -vW.x - vW.z * 0.4));
          lit = mix(lit, vec3(0.3, 0.2, 0.26), smoothstep(40.0, 190.0, d));
          gl_FragColor = vec4(lit, smoothstep(0.28, 0.6, c) * 0.96 + 0.04); }` }), [0, -7, 0]);
    const heli = grp(scene, [0, 0, 0]);
    const shell = M.white.clone(); shell.side = THREE.DoubleSide;
    const NOSE = 1.02; // the front of the body is cut away from this angle and closed with glass
    put(heli, new THREE.SphereGeometry(1, 64, 40, 0, Math.PI * 2, NOSE, Math.PI - NOSE).rotateX(HP), shell, [0, 0, 0.2], null, [1.02, 1.0, 2.05]);
    put(heli, new THREE.SphereGeometry(1, 64, 20, 0, Math.PI * 2, HP + 0.3, HP - 0.3).rotateX(HP).rotateX(-HP), M.graphite, [0, 0.0, 0.2], null, [1.03, 1.0, 2.06]);
    put(heli, new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, NOSE).rotateX(HP), M.glass, [0, 0, 0.2], null, [1.02, 1.0, 2.05]).renderOrder = 3;
    put(heli, new THREE.TorusGeometry(Math.sin(NOSE), 0.03, 10, 64), M.graphite, [0, 0, 0.2 + Math.cos(NOSE) * 2.05], null, [1.02, 1.0, 1]);
    put(heli, new THREE.CylinderGeometry(0.1, 0.3, 4.2, 32), M.white, [0, 0.42, -3.6], [HP + 0.07, 0, 0]);
    put(heli, rbox(0.06, 1.25, 0.6, 0.02), M.white, [0, 1.0, -5.55], [-0.35, 0, 0]);
    put(heli, rbox(1.3, 0.05, 0.36, 0.02), M.white, [0, 0.55, -5.0]);
    put(heli, new THREE.TorusGeometry(0.62, 0.035, 10, 64), M.orange, [0, 0.12, -1.35], null, [1.02, 1.0, 1]);
    put(heli, new THREE.CylinderGeometry(0.34, 0.42, 0.5, 32), M.graphite, [0, 1.1, -0.1]);
    put(heli, new THREE.CylinderGeometry(0.06, 0.06, 0.5, 16), M.metal, [0, 1.5, -0.1]);
    const disc = (r, op) => new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uOp: { value: op } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uOp; varying vec2 vUv; void main(){ float r = length(vUv) * 2.0, a = atan(vUv.y, vUv.x); float blade = pow(abs(sin(a * 2.0)), 6.0); float al = (0.08 + 0.5 * blade) * smoothstep(0.06, 0.12, r) * (1.0 - smoothstep(0.92, 1.0, r)); gl_FragColor = vec4(vec3(0.05, 0.06, 0.08), al * uOp); }' }));
    const rotor = disc(4.6, 1); rotor.rotation.x = -HP; rotor.position.set(0, 1.76, -0.1); heli.add(rotor);
    const tailRotor = disc(0.72, 1); tailRotor.rotation.y = HP; tailRotor.position.set(0.1, 1.2, -5.6); heli.add(tailRotor);
    for (const sx of [-1, 1]) { put(heli, new THREE.CapsuleGeometry(0.05, 3.0, 8, 16), M.graphite, [sx * 0.95, -1.25, 0.25], [HP, 0, 0]); for (const z of [-0.6, 1.1]) put(heli, new THREE.CylinderGeometry(0.035, 0.035, 0.75, 10), M.graphite, [sx * 0.82, -0.95, z], [0, 0, sx * 0.38]); }
    put(heli, new THREE.SphereGeometry(0.05, 12, 8), M.red, [-1.04, 0, 0.3]); put(heli, new THREE.SphereGeometry(0.05, 12, 8), M.green, [1.04, 0, 0.3]);
    const strobe = put(heli, new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), [0, 1.66, -5.75]);
    put(heli, new THREE.SphereGeometry(0.11, 16, 12), M.lamp, [0, -0.86, 1.55]);
    lightCone(heli, [0, -0.86, 1.55], [0.4, -4.5, 6], 9, 1.9, beamMat(1.0, 0.92, 0.78, 0.07));
    // the pilot
    const bot = robot(); bot.root.scale.setScalar(0.4); bot.root.position.set(0.24, -0.12, 1.18); heli.add(bot.root); bot.pose(0); bot.poseAs('pilot', 1);
    put(heli, rbox(0.5, 0.62, 0.1, 0.05), M.graphite, [0.24, -0.12, 0.98]); put(heli, rbox(0.9, 0.2, 0.26, 0.06), M.graphite, [0, -0.34, 1.78]);
    for (const k of [-0.4, 0, 0.4]) put(heli, rbox(0.28, 0.16, 0.02, 0.01), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.9, 1.4) }), [k * 0.7, -0.22, 1.66], [-0.5, 0, 0]);
    const cabin = new THREE.PointLight(0xa8dcff, 3.2, 4, 1.6); cabin.position.set(-0.2, 0.5, 1.75); heli.add(cabin);
    const sun = new THREE.DirectionalLight(0xffb070, 2.6); sun.position.set(-8, 1.6, -7); scene.add(sun);
    scene.add(new THREE.HemisphereLight(0x4a5c9c, 0x3a2a30, 0.9));
    const fill = new THREE.DirectionalLight(0xbfd0ff, 0.9); fill.position.set(6, 4, 8); scene.add(fill);
    const camera = cam([4.2, 0.9, 7.6], [0.1, 0.2, 0.1], 30);
    list.push({ key: 'flight', scene, camera, update(t, dt) { const tt = calm ? 0 : t; cloudU.uTime.value = tt; rotor.rotation.z += calm ? 0 : dt * 31; tailRotor.rotation.z += calm ? 0 : dt * 47; heli.position.y = Math.sin(tt * 0.9) * 0.18; heli.rotation.set(0.05 + Math.sin(tt * 0.7) * 0.02, -0.12 + Math.sin(tt * 0.3) * 0.05, Math.sin(tt * 0.5) * 0.05); strobe.material.color.setScalar((tt * 1.1) % 1 < 0.07 ? 12 : 0.3); camera.position.y = 0.9 + Math.sin(tt * 0.4) * 0.2; camera.lookAt(0.1, 0.2, 0.1); void sky; } });
  }

  // ---------- 3. Heavy maintenance: a jet engine in a hangar ----------
  {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x06080b); scene.fog = new THREE.FogExp2(0x06080b, 0.022); scene.environment = env; scene.environmentIntensity = 0.45;
    put(scene, new THREE.PlaneGeometry(120, 120).rotateX(-HP), M.floor);
    for (let i = -2; i <= 2; i++) put(scene, rbox(0.24, 0.05, 9, 0.02), M.lamp, [i * 4.2, 9.5, -2]);
    put(scene, new THREE.PlaneGeometry(80, 20), new THREE.MeshStandardMaterial({ color: 0x0e1116, roughness: 0.8 }), [0, 10, -14]);
    const eng = grp(scene, [0.6, 3.0, 0]);
    const prof = [[1.52, -1.7], [1.72, -1.2], [1.92, -0.2], [1.98, 0.6], [1.92, 1.05], [1.74, 1.2], [1.58, 1.05], [1.55, 0.4], [1.52, -1.7]].map(([r, z]) => new THREE.Vector2(r, z));
    put(eng, new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(60), 96), M.white, null, [HP, 0, 0]);
    put(eng, new THREE.TorusGeometry(1.76, 0.07, 16, 96), M.metal, [0, 0, 1.18]);
    put(eng, new THREE.TorusGeometry(1.95, 0.03, 10, 96), M.orange, [0, 0, 0.3]);
    put(eng, new THREE.CylinderGeometry(1.54, 1.54, 0.5, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0x23272d, metalness: 0.8, roughness: 0.35, side: THREE.BackSide }), [0, 0, 0.6], [HP, 0, 0]);
    put(eng, new THREE.CircleGeometry(1.54, 64), new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.9 }), [0, 0, 0.1]);
    const fan = grp(eng, [0, 0, 0.5]);
    for (let i = 0; i < 24; i++) { const b = grp(fan); b.rotation.z = (i / 24) * Math.PI * 2; put(b, rbox(0.3, 1.22, 0.035, 0.012), M.steel, [0, 0.9, 0], [0, 0.62, 0.06]); }
    put(fan, new THREE.ConeGeometry(0.36, 0.72, 48), M.graphite, [0, 0, 0.36], [HP, 0, 0]);
    put(fan, new THREE.TorusGeometry(0.2, 0.012, 8, 40, Math.PI * 1.2), M.white, [0, 0, 0.42]);
    for (const sx of [-1, 1]) { put(scene, rbox(0.14, 3.0, 0.14, 0.03), M.orange, [0.6 + sx * 1.5, 1.5, -0.6], [0, 0, sx * 0.16]); put(scene, rbox(0.9, 0.12, 1.6, 0.04), M.graphite, [0.6 + sx * 1.85, 0.06, -0.6]); }
    // work stand and the robot on it
    put(scene, rbox(2.2, 0.1, 1.5, 0.03), M.graphite, [-1.7, 1.0, 2.25]);
    for (const [x, z] of [[-2.7, 1.6], [-0.7, 1.6], [-2.7, 2.9], [-0.7, 2.9]]) put(scene, new THREE.CylinderGeometry(0.04, 0.04, 1.0, 10), M.metal, [x, 0.5, z]);
    for (const z of [1.55, 2.95]) put(scene, new THREE.CapsuleGeometry(0.025, 2.0, 6, 12), M.orange, [-1.7, 2.0, z], [0, 0, HP]);
    const bot = robot(); bot.root.scale.setScalar(0.62); bot.root.position.set(-1.25, 2.4, 2.2); bot.root.rotation.y = 0.75; scene.add(bot.root); bot.pose(0); bot.poseAs('work', 1);
    const torchL = new THREE.SpotLight(0xdff0ff, 7, 12, 0.5, 0.8, 1.6); torchL.position.set(-1.1, 3.3, 2.7); torchL.target.position.set(0.5, 3.0, 0.5); scene.add(torchL, torchL.target);
    lightCone(scene, [-1.1, 3.3, 2.7], [0.5, 3.0, 0.5], 3.4, 0.8, beamMat(0.6, 0.82, 1.0, 0.04));
    scene.add(new THREE.HemisphereLight(0x8090a8, 0x0a0c10, 0.7));
    const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(4, 9, 7); scene.add(key);
    const rimL = new THREE.DirectionalLight(0xff8a4a, 1.3); rimL.position.set(-7, 3, -5); scene.add(rimL);
    const camera = cam([-5.2, 2.7, 7.6], [0.1, 2.75, 0.4], 30);
    list.push({ key: 'engine', scene, camera, update(t, dt) { const tt = calm ? 0 : t; fan.rotation.z += calm ? 0 : dt * 0.35; bot.head.rotation.y = -0.25 + Math.sin(tt * 0.6) * 0.12; torchL.target.position.y = 3.0 + Math.sin(tt * 0.7) * 0.5; camera.position.x = -5.2 + Math.sin(tt * 0.22) * 0.4; camera.lookAt(0.1, 2.75, 0.4); } });
  }

  // ---------- 4. Welding: a robot arm running a seam in a cell ----------
  {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x070809); scene.fog = new THREE.FogExp2(0x070809, 0.03); scene.environment = env; scene.environmentIntensity = 0.35;
    put(scene, new THREE.PlaneGeometry(80, 80).rotateX(-HP), M.floor);
    put(scene, rbox(5.2, 0.24, 2.6, 0.04), M.graphite, [0, 1.0, 0]); for (const [x, z] of [[-2.3, -1], [2.3, -1], [-2.3, 1], [2.3, 1]]) put(scene, rbox(0.16, 1.0, 0.16, 0.03), M.graphite, [x, 0.5, z]);
    for (const sz of [-1, 1]) put(scene, rbox(4.2, 0.14, 0.9, 0.02), M.steel, [0, 1.2, sz * 0.47]);
    const arm = grp(scene, [-0.4, 1.12, -2.1]);
    put(arm, new THREE.CylinderGeometry(0.5, 0.58, 0.3, 48), M.graphite, [0, 0.15, 0]);
    const j1 = grp(arm, [0, 0.5, 0]); put(j1, new THREE.CylinderGeometry(0.36, 0.42, 0.5, 48), M.white, [0, 0, 0]); put(j1, new THREE.CylinderGeometry(0.3, 0.3, 0.7, 40), M.orange, [0, 0.36, 0], [0, 0, HP]);
    const j2 = grp(j1, [0, 0.36, 0]); put(j2, new THREE.CapsuleGeometry(0.2, 1.5, 12, 32), M.white, [0, 0.85, 0]); put(j2, new THREE.CylinderGeometry(0.25, 0.25, 0.6, 40), M.orange, [0, 1.75, 0], [0, 0, HP]);
    const j3 = grp(j2, [0, 1.75, 0]); put(j3, new THREE.CapsuleGeometry(0.15, 1.3, 12, 32), M.white, [0, 0.75, 0]); put(j3, new THREE.CylinderGeometry(0.16, 0.16, 0.4, 32), M.orange, [0, 1.5, 0], [0, 0, HP]);
    const j4 = grp(j3, [0, 1.5, 0]); put(j4, new THREE.CylinderGeometry(0.07, 0.1, 0.5, 24), M.graphite, [0, 0.3, 0]); put(j4, new THREE.CylinderGeometry(0.02, 0.03, 0.12, 12), M.metal, [0, 0.6, 0]);
    const tipO = new THREE.Object3D(); tipO.position.set(0, 0.68, 0); j4.add(tipO);
    const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(150,205,255,0.6)'), color: new THREE.Color(2.2, 2.6, 3.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(flare);
    const arcL = new THREE.PointLight(0xa8dcff, 20, 9, 1.6); scene.add(arcL);
    const sparks = makeSparks(500, 0.07); scene.add(sparks.points);
    scene.add(new THREE.HemisphereLight(0x8090a8, 0x0a0c10, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(-4, 8, 6); scene.add(key);
    const rimL = new THREE.DirectionalLight(0xff7a3a, 1.4); rimL.position.set(6, 3, -6); scene.add(rimL);
    const camera = cam([3.9, 2.5, 5.0], [-0.2, 1.75, -0.5], 32);
    const tip = new THREE.Vector3();
    list.push({ key: 'weld', scene, camera, update(t, dt) { const tt = calm ? 1.5 : t; const u = Math.sin(tt * 0.35) * 0.5 + 0.5; j1.rotation.y = -0.55 + u * 1.1; j2.rotation.x = 0.75; j3.rotation.x = 1.5 - Math.abs(u - 0.5) * 0.25; j4.rotation.x = 0.88; scene.updateMatrixWorld(true); tipO.getWorldPosition(tip); const f = calm ? 1 : 0.7 + Math.random() * 0.6; flare.position.copy(tip); flare.scale.setScalar(1.3 * f); arcL.position.copy(tip); arcL.intensity = 20 * f; if (!calm) sparks.emit(tip, 8, 0.9, { x: 0, y: 1, z: 0.4 }, 0.8); sparks.step(dt, 1.28); camera.lookAt(-0.2, 1.75, -0.5); } });
  }

  // ---------- 5. Seabed ----------
  {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x03202f); scene.fog = new THREE.FogExp2(0x03202f, 0.042); scene.environment = envSea; scene.environmentIntensity = 0.7;
    put(scene, new THREE.PlaneGeometry(120, 120, 1, 1).rotateX(-HP), new THREE.MeshStandardMaterial({ color: 0x7d8a90, roughness: 1, bumpMap: grain, bumpScale: 4 }));
    put(scene, new THREE.CylinderGeometry(0.6, 0.6, 60, 48), new THREE.MeshStandardMaterial({ color: 0x2a3136, roughness: 0.7, metalness: 0.3 }), [0, 0.62, 0], [0, 0, HP]);
    for (const x of [-9, -3, 0.2, 3, 9]) put(scene, new THREE.CylinderGeometry(0.7, 0.7, x === 0.2 ? 0.22 : 0.5, 48), M.steel, [x, 0.62, 0], [0, 0, HP]);
    const v = grp(scene, [2.9, 2.5, 2.2]); v.rotation.y = -2.2; v.rotation.x = 0.1;
    put(v, rbox(1.5, 0.5, 2.4, 0.2), M.white, [0, 0.5, 0]); for (const sx of [-1, 1]) put(v, rbox(0.03, 0.12, 2.0, 0.01), M.orange, [sx * 0.76, 0.52, 0]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(v, rbox(0.07, 1.0, 0.07, 0.02), M.graphite, [sx * 0.7, -0.2, sz * 1.1]);
    for (const sx of [-1, 1]) put(v, new THREE.CapsuleGeometry(0.04, 2.2, 6, 12), M.graphite, [sx * 0.7, -0.68, 0], [HP, 0, 0]);
    put(v, rbox(0.5, 0.3, 1.2, 0.05), M.graphite, [0, -0.35, 0]); put(v, new THREE.SphereGeometry(0.15, 32, 20), new THREE.MeshPhysicalMaterial({ color: 0x06090d, roughness: 0.05, metalness: 0.9 }), [0, 0, 1.16]);
    for (const sx of [-1, 1]) { put(v, new THREE.CylinderGeometry(0.07, 0.07, 0.04, 24), M.lamp, [sx * 0.5, 0.22, 1.25], [HP, 0, 0]); lightCone(v, [sx * 0.5, 0.22, 1.25], [sx * 0.4, -1.6, 5], 5.5, 1.2, beamMat(0.55, 0.8, 1.0, 0.07)); }
    const sp = new THREE.SpotLight(0xdff2ff, 70, 26, 0.6, 0.8, 1.6); sp.position.set(0, 0.2, 1.3); sp.target.position.set(0, -1.6, 5); v.add(sp, sp.target);
    // the humanoid at the joint
    const bot = robot(); bot.root.scale.setScalar(0.5); bot.root.position.set(0.1, 1.5, 1.25); bot.root.rotation.set(0.3, Math.PI - 0.2, 0); scene.add(bot.root); bot.pose(0); bot.poseAs('hover', 1);
    bot.reach(bot.arms[1], new THREE.Vector3(0.5, 0.4, 0.95), new THREE.Vector3(0.6, -1, -0.2), 1); bot.root.updateMatrixWorld(true);
    const tip = new THREE.Vector3(); bot.arms[1].palm.getWorldPosition(tip);
    const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(150,205,255,0.6)'), color: new THREE.Color(2.2, 2.6, 3.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); flare.position.copy(tip); scene.add(flare);
    const arcL = new THREE.PointLight(0xa8dcff, 8, 7, 1.6); arcL.position.copy(tip); scene.add(arcL);
    const sparks = makeSparks(260, 0.05, { gravity: 2.2, drag: 3 }); scene.add(sparks.points);
    scene.add(new THREE.HemisphereLight(0x3a9ac4, 0x04121a, 1.5));
    const top = new THREE.DirectionalLight(0x5ab4dc, 1.2); top.position.set(3, 12, 4); scene.add(top);
    const snow = particles(900, [24, 12, 24], { speed: 0.25, gain: 0.5, size: 2.5 }); scene.add(snow.o);
    const camera = cam([-3.6, 2.2, 6.4], [0.7, 1.35, 0.7], 32);
    list.push({ key: 'seabed', scene, camera, update(t, dt) { const tt = calm ? 0 : t; snow.mat.uniforms.uTime.value = tt; v.position.y = 2.5 + Math.sin(tt * 0.8) * 0.08; v.rotation.z = Math.sin(tt * 0.6) * 0.02; const f = calm ? 1 : 0.7 + Math.random() * 0.6; flare.scale.setScalar(0.55 * f); arcL.intensity = 8 * f; if (!calm) sparks.emit(tip, 3, 0.8, { x: 0, y: 1, z: 0.3 }, 0.3); sparks.step(dt); camera.position.x = -3.6 + Math.sin(tt * 0.2) * 0.4; camera.lookAt(0.7, 1.35, 0.7); } });
  }
  return list;
}
