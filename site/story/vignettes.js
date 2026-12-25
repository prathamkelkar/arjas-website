// The mission screens: five small live scenes, each drawn to its own picture every frame and shown on a screen of
// the rotating matrix. They are pictures of the vision, not of anything Arjas has built or filmed:
//   rescue   a humanoid robot raising a fallen slab at night, in the rain
//   flight   a humanoid robot flying a helicopter above the cloud in the last light
//   engine   a humanoid robot checking the fan of an airliner's engine, blade by blade
//   weld     a robot arm laying a bead along a seam
//   seabed   a maintenance vehicle lighting a pipeline in deep water
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three-0.187/jsm/geometries/RoundedBoxGeometry.js';
import { buildAndroid } from './android.js?v=1c71e2c8';
import { makeSparks } from './hd.js?v=5518154a';
import { calm, glowTexture, noiseTexture, clamp, seg, sstep, eio } from './common.js?v=a53535b6';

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

// The two indoor scenes can be relit with real-world light once it has loaded (see loadEnv in hd.js):
// [how strongly the scene reflects it, which way the room faces]
const RELIGHT = { engine: [0.16, 4.7], weld: [0.14, 4.7] };

export function buildVignettes({ env, envSea }) {
  const grain = noiseTexture(256, 4, 9);
  const M = {
    white: new THREE.MeshPhysicalMaterial({ color: 0xf2f2ee, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.14 }),
    graphite: new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.45, metalness: 0.75 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb9bfc6, roughness: 0.25, metalness: 1 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8c949c, roughness: 0.5, metalness: 0.85 }),
    orange: new THREE.MeshPhysicalMaterial({ color: 0xff4f12, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.2 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0x565a5e, roughness: 0.92, bumpMap: grain, bumpScale: 0.5 }),
    wet: new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 0.15, metalness: 0.5 }),
    visor: new THREE.MeshPhysicalMaterial({ color: 0x05070b, roughness: 0.06, metalness: 0.9, clearcoat: 1, side: THREE.DoubleSide, envMapIntensity: 2 }),
    canopy: new THREE.MeshPhysicalMaterial({ color: 0x0a1626, roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 3.2 }),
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

  // a deterministic scatter, so the rubble is the same on every visit
  const rng = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // every scene is one shot that loops: the picture dips to black for a moment where the loop joins
  const shot = (scene, camera) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
    m.position.z = -0.5; m.renderOrder = 99; m.frustumCulled = false; camera.add(m); scene.add(camera);
    return (u, e = 0.04) => { const o = calm ? 0 : 1 - Math.min(1, u / e, (1 - u) / e); m.material.opacity = o * o; m.visible = o > 0.001; };
  };
  const glowMap = glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.35)');
  const halo = (parent, pos, rgb, size) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: new THREE.Color(...rgb), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.position.set(...pos); sp.scale.setScalar(size); parent.add(sp); return sp; };
  const W = new THREE.Vector3(), POLE = new THREE.Vector3();

  // ---------- 1. Search and rescue: a robot raises a fallen slab at night, in the rain ----------
  {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x04070c); scene.fog = new THREE.FogExp2(0x060a11, 0.046); scene.environment = env; scene.environmentIntensity = 0.14;
    const r = rng(11), rnd = (a, b) => a + r() * (b - a);
    put(scene, new THREE.PlaneGeometry(160, 160).rotateX(-HP), M.wet);
    for (let i = 0; i < 60; i++) {
      const a = rnd(0, 6.283), d = rnd(3.2, 14), x = Math.cos(a) * d + 0.6, z = Math.sin(a) * d - 1.5;
      if (z > 0.5 && x > 0.5 && x - z < 5.5) continue; // the camera's line of sight stays clear
      if (Math.abs(z) < 1.8 && x > -2.5 && x < 6) continue; // and so does the place where the robot works
      const big = d > 6.5;
      put(scene, rbox(rnd(1.0, big ? 4.4 : 2.2), rnd(0.2, 0.42), rnd(0.8, big ? 3.2 : 1.7), 0.03), M.concrete, [x, rnd(0.1, big ? 1.2 : 0.4), z], [rnd(-0.5, 0.5), rnd(0, 3.14), rnd(-0.5, 0.5)]);
      if (r() > 0.55) put(scene, new THREE.CylinderGeometry(0.022, 0.022, rnd(0.9, 2.2), 6), M.steel, [x + rnd(-0.5, 0.5), rnd(0.5, 1.3), z + rnd(-0.5, 0.5)], [rnd(-1, 1), 0, rnd(-1, 1)]);
    }
    // what is left of the building, far behind, against the glow of a fire
    for (let i = -9; i <= 5; i++) {
      const x = -12 + i * 1.7 + rnd(-0.4, 0.4), z = -13 + i * 1.1 + rnd(-1.5, 1.5), h = rnd(3.5, 10);
      put(scene, rbox(0.75, h, 0.75, 0.03), M.concrete, [x, h / 2 - 0.3, z], [rnd(-0.07, 0.07), rnd(0, 1), rnd(-0.09, 0.09)]);
      if (r() > 0.35) put(scene, rbox(rnd(2.6, 4.4), 0.5, 0.7, 0.03), M.concrete, [x + 1.2, h - rnd(0.4, 2.4), z + 1], [0, 0.72, rnd(-0.4, 0.25)]);
    }
    const fire = halo(scene, [-17, 1.5, -19], [1.1, 0.34, 0.07], 20); halo(scene, [-7, 1, -22], [0.7, 0.2, 0.04], 13);
    const fireL = new THREE.PointLight(0xff6a22, 30, 40, 1.5); fireL.position.set(-19, 4, -6); scene.add(fireL);
    // the slab, resting on a pile at one end
    put(scene, rbox(1.7, 1.3, 2.7, 0.05), M.concrete, [4.15, 0.62, 0], [0, 0.1, 0.04]);
    put(scene, rbox(2.2, 0.4, 2.0, 0.04), M.concrete, [5.2, 0.5, 0.6], [0.2, 0.5, -0.3]);
    const hinge = grp(scene, [3.5, 1.3, 0]);
    put(hinge, rbox(3.7, 0.3, 2.3, 0.035), M.concrete, [-1.78, 0, 0]);
    for (const z of [-0.8, -0.2, 0.5, 0.95]) put(hinge, new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), M.steel, [-3.85, 0.02, z], [0, 0, HP + (z * 1.3 % 0.5)]);
    // under it: a light that was buried
    const buried = halo(scene, [2.7, 0.3, -0.5], [2.2, 1.1, 0.25], 0.9);
    const buriedL = new THREE.PointLight(0xffa040, 0, 7, 1.7); buriedL.position.set(2.7, 0.5, -0.4); scene.add(buriedL);
    put(scene, rbox(0.9, 0.3, 0.6, 0.04), M.concrete, [2.2, 0.14, 0.5], [0.1, 0.6, 0.2]);
    // the robot
    const bot = robot(); bot.root.rotation.order = 'YXZ'; scene.add(bot.root);
    for (const sd of [-1, 1]) bot.arms[sd].l2 = 0.63; // the wrist, not the palm, goes to the target: the hand lies flat against the slab
    const FEET = { 1: [-0.98, -0.28, 0.56, 0.8], [-1]: [-0.04, 0.78, 0.24, 0.48] }; // each foot: where it starts, where it ends, and when in the lift it steps
    const lamp = new THREE.SpotLight(0xdcefff, 24, 16, 0.55, 0.8, 1.6); scene.add(lamp, lamp.target);
    // lights: a warm floodlight from the front, emergency lights behind, a cold rim from the sky
    const flood = new THREE.SpotLight(0xffd9a8, 70, 50, 0.5, 0.9, 1.5); flood.position.set(10, 6.5, 4.5); flood.target.position.set(0.4, 2, 0); scene.add(flood, flood.target);
    const sR = new THREE.PointLight(0xff2a1a, 0, 34, 1.4), sB = new THREE.PointLight(0x2a5cff, 0, 34, 1.4); sR.position.set(-7.5, 2.4, 3.5); sB.position.set(-8.5, 2.4, 1.0); scene.add(sR, sB);
    const hR = halo(scene, [-13, 1.8, -1], [3, 0.2, 0.1], 5), hB = halo(scene, [-14.5, 1.8, -3.5], [0.2, 0.5, 3], 5);
    scene.add(new THREE.HemisphereLight(0x263650, 0x05070a, 0.8));
    const rim = new THREE.DirectionalLight(0x9fc2ff, 1.3); rim.position.set(-6, 7, -5); scene.add(rim);
    // a search aircraft overhead, sweeping its light across the site
    const drone = grp(scene, [0, 6, -3]);
    put(drone, new THREE.CapsuleGeometry(0.13, 0.5, 8, 16), M.white, null, [HP, 0, 0]); put(drone, rbox(0.2, 0.1, 0.3, 0.04), M.graphite, [0, -0.13, 0.1]);
    const props = [];
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      put(drone, new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8), M.graphite, [x * 0.28, 0.02, z * 0.28], [HP, 0, x * z * 0.78]);
      put(drone, new THREE.TorusGeometry(0.27, 0.022, 8, 40), M.white, [x * 0.52, 0.05, z * 0.52], [HP, 0, 0]);
      props.push(put(drone, new THREE.CircleGeometry(0.25, 24).rotateX(-HP), new THREE.MeshBasicMaterial({ color: 0x9fb0c4, transparent: true, opacity: 0.16, depthWrite: false, fog: false }), [x * 0.52, 0.06, z * 0.52]));
    }
    put(drone, new THREE.SphereGeometry(0.03, 8, 6), M.red, [0, 0.14, -0.3]);
    const gimbal = grp(drone, [0, -0.2, 0.1]);
    put(gimbal, new THREE.SphereGeometry(0.06, 12, 8), M.lamp);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 1.9, 11, 40, 1, true), beamMat(0.6, 0.82, 1.0, 0.085)); cone.rotation.x = -HP; cone.position.z = 5.5; gimbal.add(cone);
    const dl = new THREE.SpotLight(0xdcefff, 90, 26, 0.2, 0.7, 1.4); gimbal.add(dl, dl.target); dl.target.position.set(0, 0, 8);
    const rain = particles(1700, [28, 16, 28], { streak: 0.55, speed: 14, gain: 0.16 }); scene.add(rain.o);
    const camera = cam([6.2, 1.5, 6.8], [0.9, 2.3, 0], 29); const fade = shot(scene, camera);
    const aim = new THREE.Vector3();
    list.push({ key: 'rescue', scene, camera, update(t) {
      const tt = calm ? 6 : t, u = (tt % 11) / 11; fade(u);
      const lift = seg(u, 0.08, 0.5), k = eio(lift), strain = Math.sin(tt * 41) * 0.004 * Math.sin(Math.PI * lift) + Math.sin(tt * 2.1) * 0.004 * k;
      const th = 0.2 + 0.62 * k + strain, hx = 3.5 - 3.3 * Math.cos(th) - 0.15 * Math.sin(th), hy = 1.3 + 3.3 * Math.sin(th) - 0.15 * Math.cos(th);
      hinge.rotation.z = -th;
      const lean = 0.44 - 0.36 * k;
      bot.pose(0); bot.root.position.set(hx - 0.9 + 0.1 * k, 1.0 + 0.8 * k + strain, 0); bot.root.rotation.set(lean, HP, 0); bot.root.updateMatrixWorld(true);
      for (const sd of [-1, 1]) {
        const [x0, x1, s0, s1] = FEET[sd], st = seg(lift, s0, s1), e = sstep(st);
        bot.plant(bot.legs[sd], bot.root.worldToLocal(W.set(x0 + (x1 - x0) * e, 0.177 + Math.sin(Math.PI * st) * 0.16, -sd * 0.3)), lean);
        bot.root.worldToLocal(W.set(hx, hy - 0.075, -sd * 0.46));
        bot.reach(bot.arms[sd], W, POLE.set(sd * 1.0, -0.7, -0.35), 1);
        bot.arms[sd].wr.rotation.set(1.45 - lean * 0.5, 0, 0);
        bot.arms[sd].fingers.forEach(([f, f2]) => { f.rotation.x = -0.12; f2.rotation.x = -0.1; });
      }
      bot.head.rotation.set(-0.62 + 0.25 * k, 0.5, 0);
      bot.head.getWorldPosition(W); lamp.position.copy(W).add(aim.set(0.3, 0.5, 0)); lamp.target.position.set(2.7, 0.3, -0.3);
      buriedL.intensity = (3 + 12 * k) * (0.85 + 0.15 * Math.sin(tt * 6)); buried.scale.setScalar(0.4 + 0.8 * k);
      const ph = (tt * 1.7) % 1; const a = ph < 0.22 ? 1 : 0, b = ph > 0.5 && ph < 0.72 ? 1 : 0;
      sR.intensity = a * 60; sB.intensity = b * 60; hR.material.opacity = 0.25 + a * 0.75; hB.material.opacity = 0.25 + b * 0.75;
      fireL.intensity = 30 * (0.8 + 0.2 * Math.sin(tt * 7.3) * Math.sin(tt * 3.1)); fire.scale.setScalar(20 + Math.sin(tt * 2.3) * 1.0);
      drone.position.set(1.2 + Math.sin(tt * 0.5) * 3.2, 6.4 + Math.sin(tt * 1.3) * 0.12, -3.4 + Math.cos(tt * 0.5) * 1.4); drone.rotation.z = -Math.cos(tt * 0.5) * 0.14;
      gimbal.lookAt(aim.set(0.6 + Math.sin(tt * 0.5 + 0.6) * 1.6, 0.4, 0.6));
      props.forEach((p, i) => { p.rotation.y = tt * (40 + i); });
      rain.mat.uniforms.uTime.value = tt;
      camera.position.set(7.3 - u * 1.2, 1.25 + u * 0.6, 8.2 - u * 1.2); camera.lookAt(1.1 + k * 0.4, 1.75 + k * 0.45, 0);
    } });
  }

  // ---------- 2. Flight: a robot flying a helicopter above the cloud, in the last light ----------
  {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x050a1c); scene.environment = env; scene.environmentIntensity = 0.2;
    const SUN = new THREE.Vector3(-0.8, 0.02, -0.6).normalize();
    put(scene, new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vD; float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){ vec3 d = normalize(vD); float h = d.y;
          float s = max(dot(d, normalize(vec3(${SUN.x.toFixed(3)}, ${SUN.y.toFixed(3)}, ${SUN.z.toFixed(3)}))), 0.0);
          vec3 c = mix(vec3(0.05, 0.06, 0.17), vec3(0.006, 0.012, 0.045), smoothstep(0.0, 0.55, h));
          float band = exp(-abs(h - 0.01) * 22.0);
          c += vec3(0.75, 0.24, 0.06) * band * (0.12 + 0.88 * pow(s, 4.0));
          c += vec3(0.4, 0.2, 0.3) * exp(-abs(h) * 6.0) * 0.07 * (0.3 + pow(s, 2.0));
          c += vec3(1.0, 0.5, 0.18) * (pow(s, 900.0) * 1.6 + pow(s, 60.0) * 0.12);
          vec2 g = floor(d.xz / max(d.y, 0.05) * 60.0); c += vec3(0.8, 0.9, 1.0) * step(0.996, hash(g)) * smoothstep(0.2, 0.6, h) * 0.6;
          c = mix(c, vec3(0.04, 0.045, 0.1), smoothstep(0.0, -0.08, h));
          gl_FragColor = vec4(c, 1.0); }` }));
    const cloudU = { uTime: { value: 0 } };
    put(scene, new THREE.PlaneGeometry(900, 900).rotateX(-HP), new THREE.ShaderMaterial({ uniforms: cloudU,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; varying vec3 vW;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ float a = 0.5, v = 0.0; for (int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
        void main(){ vec2 p = vW.xz * 0.03 + vec2(0.0, uTime * 0.9); float d = length(vW.xz);
          float c = fbm(p + fbm(p * 1.7) * 0.7); float top = smoothstep(0.3, 0.85, c);
          float toSun = clamp(0.5 + 0.5 * dot(normalize(vW.xz + 0.001), normalize(vec2(${SUN.x.toFixed(3)}, ${SUN.z.toFixed(3)}))), 0.0, 1.0);
          vec3 col = mix(vec3(0.01, 0.014, 0.04), vec3(0.1, 0.105, 0.21), top * top);
          col += vec3(0.6, 0.2, 0.06) * pow(top, 3.0) * pow(toSun, 4.0) * smoothstep(20.0, 160.0, d);
          col = mix(col, vec3(0.055, 0.05, 0.1), smoothstep(90.0, 380.0, d));
          gl_FragColor = vec4(col, 1.0); }` }), [0, -11, 0]);
    // wisps of cloud going past, for speed
    const wisps = [];
    { const r = rng(5), wm = glowTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0.28)');
      for (let i = 0; i < 16; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: wm, color: new THREE.Color(0.2, 0.2, 0.34), transparent: true, opacity: 0.12 + r() * 0.1, depthWrite: false, fog: false })); const side = i % 2 ? 1 : -1; sp.userData = { x: side * (5 + r() * 20), y: -7 + r() * 9, z: r() * 140, v: 26 + r() * 16 }; sp.scale.set(22 + r() * 18, 5 + r() * 4, 1); scene.add(sp); wisps.push(sp); } }

    const heli = grp(scene); heli.rotation.order = 'YXZ';
    const body = grp(heli); body.scale.set(0.9, 1, 1);
    const shell = M.white.clone(); shell.side = THREE.DoubleSide;
    const pts = new THREE.SplineCurve([[0.02, 2.62], [0.3, 2.55], [0.62, 2.25], [0.88, 1.7], [1.02, 1.0], [1.06, 0.3], [1.02, -0.4], [0.9, -1.1], [0.68, -1.7], [0.46, -2.15], [0.33, -2.5]].map(([a, b]) => new THREE.Vector2(a, b))).getPoints(90).reverse();
    const CUT = 0.42, WEDGE = 1.12;
    const front = pts.filter((p) => p.y >= CUT), rear = pts.filter((p) => p.y <= CUT + 0.04);
    put(body, new THREE.LatheGeometry(rear, 72).rotateX(HP), shell);
    put(body, new THREE.LatheGeometry(front, 40, -WEDGE, 2 * WEDGE).rotateX(HP), M.white); put(body, new THREE.LatheGeometry(front, 40, -WEDGE, 2 * WEDGE).rotateX(HP), new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.7, side: THREE.BackSide }), null, null, [0.985, 0.985, 0.995]);
    put(body, new THREE.LatheGeometry(front, 64, WEDGE, Math.PI * 2 - 2 * WEDGE).rotateX(HP), M.canopy).renderOrder = 3;
    put(body, new THREE.LatheGeometry(pts.filter((p) => p.y < 2.3), 40, -0.62, 1.24).rotateX(HP), M.graphite, null, null, [1.006, 1.006, 1]);
    put(body, new THREE.LatheGeometry(pts.filter((p) => p.y < -0.72 && p.y > -0.98), 72).rotateX(HP), M.orange, null, null, [1.006, 1.006, 1]);
    for (const sg of [-1, 1]) put(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(front.map((p) => new THREE.Vector3(p.x * Math.sin(sg * WEDGE), -p.x * Math.cos(WEDGE), p.y))), 40, 0.028, 8), M.graphite);
    put(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(front.filter((p) => p.y < 2.5).map((p) => new THREE.Vector3(0, p.x, p.y))), 40, 0.024, 8), M.graphite);
    for (const sg of [-1, 1]) put(body, new THREE.LatheGeometry(pts.filter((p) => p.y < 0.2 && p.y > -0.62), 16, sg * 1.9 - 0.42, 0.84).rotateX(HP), M.visor, null, null, [1.008, 1.008, 1]);
    const rCut = front[0].x;
    put(body, new THREE.TorusGeometry(rCut, 0.035, 8, 72, Math.PI * 2 - 2 * WEDGE), M.graphite, [0, 0, CUT], [0, 0, WEDGE - HP]);
    put(body, new THREE.CircleGeometry(rCut * 0.99, 48), M.graphite, [0, 0, CUT - 0.02]);
    // engine cowl, mast and rotor
    put(heli, rbox(1.0, 0.5, 2.7, 0.24), M.graphite, [0, 0.88, -0.85]); put(heli, rbox(1.03, 0.2, 2.72, 0.09), M.white, [0, 0.7, -0.85]);
    
    for (const sx of [-1, 1]) put(heli, new THREE.CylinderGeometry(0.07, 0.07, 0.4, 16), M.metal, [sx * 0.32, 0.95, -2.2], [HP - 0.2, 0, 0]);
    put(heli, new THREE.CylinderGeometry(0.07, 0.09, 0.56, 16), M.metal, [0, 1.5, -0.45]);
    const rotor = grp(heli, [0, 1.8, -0.45]);
    put(rotor, new THREE.CylinderGeometry(0.17, 0.17, 0.1, 24), M.graphite);
    const bladeM = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.5, transparent: true, opacity: 0.5, depthWrite: false });
    for (let i = 0; i < 4; i++) { const b = grp(rotor); b.rotation.y = i * HP; put(b, rbox(4.5, 0.03, 0.2, 0.012), bladeM, [2.4, 0.0, 0]); }
    const disc = (rad, op, n) => new THREE.Mesh(new THREE.CircleGeometry(rad, 64), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uOp: { value: op } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uOp; varying vec2 vUv; void main(){ float r = length(vUv) * 2.0, a = atan(vUv.y, vUv.x); float blade = pow(abs(sin(a * ${n.toFixed(1)})), 4.0); float al = (0.07 + 0.3 * blade) * smoothstep(0.05, 0.1, r) * (1.0 - smoothstep(0.9, 1.0, r)); gl_FragColor = vec4(vec3(0.03, 0.035, 0.05), al * uOp); }` }));
    const blur = disc(4.68, 1, 2); blur.rotation.x = -HP; rotor.add(blur);
    // tail: boom, stabiliser, and a shrouded tail rotor in the fin
    put(heli, new THREE.CylinderGeometry(0.32, 0.12, 3.9, 32), M.white, [0, 0.2, -4.15], [HP - 0.09, 0, 0]);
    put(heli, rbox(1.8, 0.045, 0.36, 0.02), M.white, [0, 0.3, -4.9]); for (const sx of [-1, 1]) put(heli, rbox(0.035, 0.44, 0.4, 0.015), M.orange, [sx * 0.9, 0.34, -4.92]);
    const fin = grp(heli, [0, 0.5, -6.25]);
    put(fin, new THREE.TorusGeometry(0.47, 0.11, 16, 64), M.white, null, [0, HP, 0], [1, 1, 0.75]);
    put(fin, rbox(0.1, 1.25, 0.72, 0.045), M.white, [0, 0.98, -0.16], [-0.32, 0, 0]);
    put(fin, rbox(0.1, 0.5, 0.6, 0.045), M.white, [0, -0.55, 0.12], [0.5, 0, 0]);
    const tail = disc(0.44, 1.6, 4); tail.rotation.y = HP; fin.add(tail);
    put(fin, new THREE.SphereGeometry(0.07, 12, 8), M.graphite);
    // skids
    for (const sx of [-1, 1]) { put(heli, new THREE.CapsuleGeometry(0.045, 3.1, 8, 16), M.graphite, [sx * 0.98, -1.34, 0.15], [HP, 0, 0]); put(heli, new THREE.CapsuleGeometry(0.045, 0.3, 8, 12), M.graphite, [sx * 0.98, -1.26, 1.86], [HP - 0.6, 0, 0]); }
    for (const z of [1.05, -0.75]) put(heli, new THREE.TorusGeometry(0.98, 0.04, 8, 40, Math.PI), M.graphite, [0, -1.34, z], null, [1, 0.5, 1]);
    // lights
    put(heli, new THREE.SphereGeometry(0.04, 10, 8), M.red, [0.96, -0.02, 0.3]); put(heli, new THREE.SphereGeometry(0.04, 10, 8), M.green, [-0.96, -0.02, 0.3]);
    halo(heli, [0.99, -0.02, 0.3], [1.6, 0.1, 0.06], 0.7); halo(heli, [-0.99, -0.02, 0.3], [0.08, 1.4, 0.4], 0.7);
    const strobe = halo(heli, [0, 2.0, -6.6], [3, 3, 3], 1.6);
    put(heli, new THREE.SphereGeometry(0.09, 16, 12), M.lamp, [0, -0.95, 1.65]); halo(heli, [0, -0.98, 1.7], [0.9, 0.85, 0.7], 2.2);
    lightCone(heli, [0, -0.95, 1.65], [0, -5, 9], 12, 2.2, beamMat(1.0, 0.92, 0.78, 0.05));
    // cabin: seats, panel and the pilot
    put(heli, new THREE.CircleGeometry(0.92, 40).rotateX(-HP), M.graphite, [0, -0.72, 1.25], null, [0.9, 1, 1.25]);
    for (const sx of [-1, 1]) { put(heli, rbox(0.46, 0.8, 0.1, 0.05), M.graphite, [sx * 0.33, -0.1, 0.72], [-0.12, 0, 0]); put(heli, rbox(0.46, 0.1, 0.46, 0.04), M.graphite, [sx * 0.33, -0.5, 0.95]); }
    put(heli, rbox(1.0, 0.34, 0.26, 0.08), M.graphite, [0, -0.3, 1.86], [-0.3, 0, 0]);
    put(heli, rbox(0.3, 0.5, 0.2, 0.05), M.graphite, [0, -0.6, 1.72]);
    const screenM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 0.8, 1.3) }), screenA = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.55, 0.12) });
    for (const [x, m] of [[-0.3, screenM], [0, screenA], [0.3, screenM]]) put(heli, rbox(0.25, 0.17, 0.012, 0.008), m, [x, -0.27, 1.722], [-0.3, 0, 0]);
    put(heli, new THREE.CylinderGeometry(0.014, 0.014, 0.44, 8), M.metal, [0.33, -0.5, 1.34], [0.18, 0, 0]); put(heli, new THREE.SphereGeometry(0.035, 10, 8), M.graphite, [0.33, -0.27, 1.38]);
    put(heli, new THREE.CylinderGeometry(0.014, 0.014, 0.4, 8), M.metal, [0.03, -0.52, 1.02], [1.1, 0, 0]);
    const bot = robot(); bot.root.scale.setScalar(0.4); bot.root.position.set(0.33, -0.3, 0.93); heli.add(bot.root);
    const toBot = (x, y, z) => W.set((x - 0.33) / 0.4, (y + 0.3) / 0.4, (z - 0.93) / 0.4);
    const cabin = new THREE.PointLight(0xbfe6ff, 5, 3.4, 1.6); cabin.position.set(0.1, 0.15, 1.75); heli.add(cabin);
    const sun = new THREE.DirectionalLight(0xff9a50, 3.0); sun.position.copy(SUN).multiplyScalar(30).setY(2.5); scene.add(sun);
    scene.add(new THREE.HemisphereLight(0x39478c, 0x1a1626, 0.75));
    const fill = new THREE.DirectionalLight(0xa9bcff, 0.75); fill.position.set(6, 5, 9); scene.add(fill);
    const camera = cam([8, 1, 9], [0, 0.1, -1.2], 30); const fade = shot(scene, camera); void fade;
    list.push({ key: 'flight', scene, camera, update(t, dt) {
      const tt = calm ? 2 : t;
      cloudU.uTime.value = tt;
      rotor.rotation.y = tt * 17; blur.rotation.z = -tt * 17 + tt * 2.2; tail.rotation.z = tt * 9;
      const bank = 0.1 + Math.sin(tt * 0.45) * 0.13;
      heli.position.set(Math.sin(tt * 0.45 + 1.2) * 0.5, Math.sin(tt * 0.8) * 0.22, 0); heli.rotation.set(0.075 + Math.sin(tt * 0.6) * 0.02, -bank * 0.5, -bank);
      bot.pose(0); bot.poseAs('pilot', 1);
      bot.reach(bot.arms[-1], toBot(0.33 + Math.sin(tt * 0.45) * 0.03, -0.27, 1.38 + Math.sin(tt * 0.6) * 0.02), POLE.set(-0.5, -1, -0.3), 1);
      bot.reach(bot.arms[1], toBot(0.07, -0.42, 1.2), POLE.set(0.8, -1, -0.4), 1);
      for (const sd of [-1, 1]) bot.arms[sd].fingers.forEach(([f, f2]) => { f.rotation.x = -1.0; f2.rotation.x = -1.2; });
      bot.head.rotation.set(0.04, Math.sin(tt * 0.35) * 0.35 - 0.1, 0);
      strobe.material.opacity = (tt * 0.9) % 1 < 0.06 ? 1 : 0.04;
      for (const sp of wisps) { const d = sp.userData; sp.position.set(d.x, d.y, 70 - ((d.z + tt * d.v) % 140)); }
      const az = 0.66 + Math.sin(tt * 0.26) * 0.36, d = 9.6 - Math.cos(tt * 0.26) * 0.7;
      camera.position.set(Math.sin(az) * d, 0.5 + Math.sin(tt * 0.26 + 1) * 0.7, Math.cos(az) * d); camera.lookAt(0, 0.1, -0.35);
      void dt;
    } });
  }

  // ---------- 3. Heavy maintenance: a robot checking the fan of an airliner's engine, blade by blade ----------
  {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070a); scene.fog = new THREE.FogExp2(0x05070a, 0.02); scene.environment = env; scene.environmentIntensity = 0.3;
    const floorM = new THREE.MeshStandardMaterial({ color: 0x0d0f13, roughness: 0.14, metalness: 0.55 });
    put(scene, new THREE.PlaneGeometry(160, 160).rotateX(-HP), floorM);
    const lineM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.55, 0.05) });
    put(scene, new THREE.PlaneGeometry(60, 0.12).rotateX(-HP), lineM, [0, 0.004, 4.6]); put(scene, new THREE.PlaneGeometry(0.12, 40).rotateX(-HP), lineM, [-5.5, 0.004, -8]);
    // the hangar: a far wall with a band of light, and rows of lamps overhead
    const wallM = new THREE.MeshStandardMaterial({ color: 0x0c0f14, roughness: 0.7, metalness: 0.3 });
    put(scene, new THREE.PlaneGeometry(140, 30), wallM, [0, 15, -24]);
    for (let i = -8; i <= 8; i++) put(scene, rbox(0.3, 30, 0.5, 0.03), wallM, [i * 7, 15, -23.7]);
    put(scene, rbox(120, 0.5, 0.1, 0.03), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.9, 2.6) }), [0, 7.5, -23.6]);
    halo(scene, [-6, 7.5, -23], [0.25, 0.4, 0.7], 60);
    const stripM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.7, 4.2) });
    for (let i = -3; i <= 3; i++) for (const z of [-14, -4, 6]) put(scene, rbox(0.2, 0.05, 5.5, 0.02), stripM, [i * 5.5, 12, z]);
    // the wing and its engine
    const eng = grp(scene, [0.6, 3.25, 0]);
    const wingM = new THREE.MeshPhysicalMaterial({ color: 0xdfe3e8, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 });
    put(scene, rbox(34, 0.5, 8.5, 0.24), wingM, [-3, 6.5, -5.2], [0.045, 0.22, 0.03]);
    put(scene, rbox(0.55, 1.55, 4.6, 0.2), wingM, [0.6, 5.55, -2.2], [-0.1, 0, 0]);
    for (const x of [-9, 9.5]) put(scene, new THREE.CapsuleGeometry(0.3, 4.2, 8, 20), wingM, [x, 6.05, -6.5 + x * -0.22], [HP, 0, 0]);
    const outer = new THREE.SplineCurve([[1.2, -3.0], [1.5, -2.5], [1.78, -1.5], [1.95, -0.3], [2.0, 0.55], [1.93, 1.1], [1.8, 1.31], [1.67, 1.36], [1.585, 1.27], [1.55, 1.0], [1.55, 0.2]].map(([a, b]) => new THREE.Vector2(a, b))).getPoints(80);
    const cowl = M.white.clone(); cowl.side = THREE.DoubleSide;
    put(eng, new THREE.LatheGeometry(outer, 96).rotateX(HP), cowl);
    put(eng, new THREE.TorusGeometry(1.72, 0.1, 20, 96), M.metal, [0, 0, 1.28], null, [1, 1, 0.8]);
    put(eng, new THREE.LatheGeometry([[1.957, -0.2], [1.972, -0.02]].map(([a, b]) => new THREE.Vector2(a, b)), 96).rotateX(HP), M.orange);
    put(eng, new THREE.CylinderGeometry(1.55, 1.55, 1.2, 72, 1, true), new THREE.MeshStandardMaterial({ color: 0x14161a, metalness: 0.6, roughness: 0.62, side: THREE.BackSide }), [0, 0, 0.6], [HP, 0, 0]);
    put(eng, new THREE.CircleGeometry(1.55, 64), new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.9 }), [0, 0, 0.02]);
    for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2; put(eng, rbox(0.03, 1.1, 0.2, 0.01), M.graphite, [Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0.12], [0, 0.5, a - HP]); }
    put(eng, new THREE.LatheGeometry([[0.95, -3.0], [0.8, -3.7]].map(([a, b]) => new THREE.Vector2(a, b)), 64).rotateX(HP), M.metal); put(eng, new THREE.ConeGeometry(0.5, 1.3, 40), M.graphite, [0, 0, -3.9], [-HP, 0, 0]);
    const NB = 24, fan = grp(eng, [0, 0, 0.52]);
    const bladeG = (() => { const g = new THREE.PlaneGeometry(1, 1, 3, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) + 0.5, w = 0.2 + 0.16 * v - 0.06 * v * v, tw = 0.55 + 0.5 * v, x = p.getX(i) * w + 0.1 * v * v; p.setXYZ(i, x * Math.cos(tw), 0.3 + v * 1.215, -x * Math.sin(tw) + 0.05 * Math.sin(v * 3.14)); } g.computeVertexNormals(); return g; })();
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.28, metalness: 1, side: THREE.DoubleSide });
    for (let i = 0; i < NB; i++) { const b = grp(fan); b.rotation.z = (i / NB) * Math.PI * 2; put(b, bladeG, bladeMat); }
    put(fan, new THREE.ConeGeometry(0.36, 0.8, 48), M.graphite, [0, 0, 0.36], [HP, 0, 0]);
    put(fan, new THREE.TorusGeometry(0.17, 0.014, 8, 40, Math.PI * 1.3), M.white, [0, 0, 0.43]);
    // the work platform
    const deck = grp(scene, [-0.95, 0, 2.35]);
    put(deck, rbox(2.5, 0.09, 1.9, 0.03), new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.85, metalness: 0.2 }), [0, 1.36, 0]); put(deck, rbox(2.6, 0.22, 2.0, 0.05), M.graphite, [0, 0.2, 0]); put(deck, rbox(2.62, 0.04, 2.02, 0.02), M.orange, [0, 0.33, 0]);
    for (const sz of [-0.8, 0.8]) for (const k of [-1, 1]) put(deck, rbox(2.5, 0.07, 0.06, 0.02), M.metal, [0, 0.8, sz], [0, 0, k * 0.46]);
    for (const [x, z] of [[-1.2, 0.9], [1.2, 0.9], [-1.2, -0.9]]) put(deck, new THREE.CylinderGeometry(0.025, 0.025, 1.0, 8), M.orange, [x, 1.9, z]);
    put(deck, new THREE.CapsuleGeometry(0.025, 2.4, 6, 12), M.orange, [0, 2.4, 0.9], [0, 0, HP]); put(deck, new THREE.CapsuleGeometry(0.025, 1.8, 6, 12), M.orange, [-1.2, 2.4, 0], [HP, 0, 0]);
    for (const [x, z] of [[-1.1, 0.85], [1.1, 0.85], [-1.1, -0.85], [1.1, -0.85]]) put(deck, new THREE.CylinderGeometry(0.13, 0.13, 0.1, 20), M.graphite, [x, 0.13, z], [HP, 0, 0]);
    // a tool trolley, and cones of light from the lamps overhead
    put(scene, rbox(1.3, 0.9, 0.7, 0.05), M.orange, [4.6, 0.62, 2.6], [0, -0.4, 0]); put(scene, rbox(1.36, 0.05, 0.76, 0.02), M.graphite, [4.6, 1.1, 2.6], [0, -0.4, 0]);
    for (const [x, z] of [[-5.5, -4], [5.5, -4], [0, 6]]) lightCone(scene, [x, 12, z], [x, 0, z], 12, 3.4, beamMat(0.7, 0.8, 1.0, 0.03));
    // the robot, its lamp and its probe
    const bot = robot(); bot.root.scale.setScalar(0.62); bot.root.rotation.order = 'YXZ'; scene.add(bot.root);
    const FEET = { 1: new THREE.Vector3(-1.5, 1.405 + 0.177 * 0.62, 2.1), [-1]: new THREE.Vector3(-0.98, 1.405 + 0.177 * 0.62, 1.86) };
    const probe = grp(bot.arms[1].wr, [0, -0.2, 0.03]);
    put(probe, new THREE.CylinderGeometry(0.022, 0.022, 0.75, 10), M.metal, [0, -0.3, 0]); put(probe, new THREE.CylinderGeometry(0.04, 0.04, 0.2, 12), M.orange, [0, 0, 0]);
    const tipM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.6, 3.6) }); put(probe, new THREE.SphereGeometry(0.03, 12, 8), tipM, [0, -0.69, 0]);
    const scan = halo(scene, [0, 0, 0], [0.2, 0.9, 1.3], 0.5), scanL = new THREE.PointLight(0x66e0ff, 2, 3.5, 1.8); scene.add(scanL);
    // the blade being checked lights up along its length
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.8, 2.6), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); eng.add(mark);
    const headL = new THREE.SpotLight(0xe4f2ff, 7, 9, 0.42, 0.8, 1.6); scene.add(headL, headL.target);
    scene.add(new THREE.HemisphereLight(0x7286a4, 0x0a0c10, 0.5));
    const key = new THREE.DirectionalLight(0xf2f6ff, 1.25); key.position.set(7, 9, 9); scene.add(key);
    const rimL = new THREE.DirectionalLight(0xff8440, 0.8); rimL.position.set(-5, 10, -9); scene.add(rimL);
    const rimC = new THREE.DirectionalLight(0x6fb6ff, 1.1); rimC.position.set(3, 5, -10); scene.add(rimC);
    const camera = cam([5.2, 2.5, 7.0], [-0.1, 3.0, 0.9], 29); const fade = shot(scene, camera); void fade;
    const STEPT = 2.4, PITCH = (Math.PI * 2) / NB, tgt = new THREE.Vector3();
    list.push({ key: 'engine', scene, camera, relight(e) { scene.environment = e; scene.environmentIntensity = RELIGHT.engine[0]; scene.environmentRotation.y = RELIGHT.engine[1]; }, update(t) {
      const tt = calm ? 1.3 : t, n = Math.floor(tt / STEPT), f = (tt / STEPT) % 1;
      fan.rotation.z = (n + eio(seg(f, 0.78, 1))) * PITCH;
      // the probe runs out along the blade at nine o'clock, then comes back while the fan turns to the next one
      const run = f < 0.7 ? sstep(seg(f, 0.04, 0.66)) : 1 - sstep(seg(f, 0.72, 0.98)), rad = 0.5 + run * 0.95;
      tgt.set(0.6 - rad, 3.25 + 0.03, 0.74);
      scan.position.copy(tgt); scanL.position.copy(tgt).add(W.set(-0.1, 0.1, 0.3)); const on = f < 0.7 ? 1 : 0.25; scan.material.opacity = on * (0.8 + 0.2 * Math.sin(tt * 30)); scanL.intensity = 2.2 * on;
      mark.position.set(-0.5 - 0.95 * run * 0.5, 0.03, 0.26); mark.scale.x = Math.max(0.02, run * 0.73); mark.material.opacity = f < 0.7 ? 0.8 : 0.8 * (1 - seg(f, 0.7, 0.8));
      const lean = 0.2 + run * 0.14;
      bot.pose(0); bot.poseAs('work', 1); bot.root.position.set(-1.2 + run * 0.06, 1.405 + 1.93 * 0.62, 1.95); bot.root.rotation.set(lean, 2.5, 0); bot.root.updateMatrixWorld(true);
      for (const sd of [-1, 1]) bot.plant(bot.legs[sd], bot.root.worldToLocal(W.copy(FEET[sd])), lean);
      bot.root.worldToLocal(W.copy(tgt).add(POLE.set(-0.34, 0.12, 0.42))); bot.reach(bot.arms[1], W, POLE.set(0.7, -0.8, -0.3), 1); bot.arms[1].wr.rotation.set(-0.25, 0, 0);
      bot.root.worldToLocal(W.set(-1.02, 2.72, 1.42)); bot.reach(bot.arms[-1], W, POLE.set(-0.8, -0.9, -0.2), 1);
      bot.head.rotation.set(0.16, 0.1 - run * 0.12, 0);
      bot.head.getWorldPosition(W); headL.position.copy(W).add(POLE.set(0, 0.3, 0)); headL.target.position.copy(tgt);
      const a = tt * 0.21; camera.position.set(6.6 + Math.sin(a) * 1.0, 2.3 + Math.sin(a * 1.3) * 0.25, 9.6 - Math.sin(a) * 0.6); camera.lookAt(0.0, 3.1, 0.6);
    } });
  }

  // ---------- 4. Welding: a robot arm laying a bead along a seam ----------
  {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x060708); scene.fog = new THREE.FogExp2(0x060708, 0.03); scene.environment = env; scene.environmentIntensity = 0.3;
    put(scene, new THREE.PlaneGeometry(120, 120).rotateX(-HP), new THREE.MeshStandardMaterial({ color: 0x0e1014, roughness: 0.16, metalness: 0.5 }));
    put(scene, rbox(5.6, 0.2, 2.8, 0.04), M.graphite, [0, 1.0, 0]); for (const [x, z] of [[-2.5, -1.1], [2.5, -1.1], [-2.5, 1.1], [2.5, 1.1]]) put(scene, rbox(0.16, 0.9, 0.16, 0.03), M.graphite, [x, 0.45, z]);
    const plateM = new THREE.MeshStandardMaterial({ color: 0x5d646b, roughness: 0.55, metalness: 0.85 });
    for (const sz of [-1, 1]) put(scene, rbox(4.4, 0.14, 0.95, 0.02), plateM, [0, 1.17, sz * 0.485]);
    for (const x of [-1.9, 1.9]) for (const sz of [-1, 1]) { put(scene, rbox(0.22, 0.1, 0.5, 0.03), M.orange, [x, 1.3, sz * 0.85]); put(scene, new THREE.CylinderGeometry(0.035, 0.035, 0.26, 12), M.metal, [x, 1.4, sz * 0.72]); }
    // screens behind the cell, glowing with what they catch of the arc
    const screenM = new THREE.MeshStandardMaterial({ color: 0x3a1206, roughness: 0.5, emissive: new THREE.Color(0.5, 0.12, 0.02), emissiveIntensity: 0.1, transparent: true, opacity: 0.85 });
    for (let i = -2; i <= 2; i++) { put(scene, rbox(2.5, 3.4, 0.05, 0.02), screenM, [i * 2.65, 1.9, -4.6 - Math.abs(i) * 0.5], [0, -i * 0.2, 0]); put(scene, rbox(0.07, 3.8, 0.07, 0.02), M.graphite, [i * 2.65 + 1.3, 1.9, -4.6 - Math.abs(i) * 0.5]); }
    // the arm: yaw at the base, shoulder, elbow, and a torch that always points straight down
    const BASE = new THREE.Vector3(-0.2, 1.1, -2.2), L1 = 1.85, L2 = 1.6, TOOL = 0.72, SH = 0.86;
    const arm = grp(scene, [BASE.x, BASE.y, BASE.z]);
    put(scene, rbox(1.3, 1.1, 1.3, 0.06), M.graphite, [BASE.x, 0.55, BASE.z]);
    put(arm, new THREE.CylinderGeometry(0.5, 0.58, 0.26, 48), M.graphite, [0, 0.13, 0]);
    const j1 = grp(arm, [0, 0.26, 0]); put(j1, new THREE.CylinderGeometry(0.36, 0.44, 0.5, 48), M.white, [0, 0.25, 0]); put(j1, new THREE.CylinderGeometry(0.29, 0.29, 0.74, 40), M.graphite, [0, SH - 0.26, 0], [0, 0, HP]); for (const k of [-1, 1]) put(j1, new THREE.CylinderGeometry(0.2, 0.2, 0.03, 32), M.orange, [k * 0.385, SH - 0.26, 0], [0, 0, HP]);
    const j2 = grp(j1, [0, SH - 0.26, 0]); put(j2, new THREE.CapsuleGeometry(0.19, L1 - 0.3, 12, 32), M.white, [0, L1 / 2, 0]); put(j2, rbox(0.05, L1 - 0.7, 0.3, 0.02), M.graphite, [0.19, L1 / 2, 0]); put(j2, new THREE.CylinderGeometry(0.24, 0.24, 0.62, 40), M.graphite, [0, L1, 0], [0, 0, HP]); for (const k of [-1, 1]) put(j2, new THREE.CylinderGeometry(0.16, 0.16, 0.03, 32), M.orange, [k * 0.325, L1, 0], [0, 0, HP]);
    const j3 = grp(j2, [0, L1, 0]); put(j3, new THREE.CapsuleGeometry(0.14, L2 - 0.3, 12, 32), M.white, [0, L2 / 2, 0]); put(j3, new THREE.CylinderGeometry(0.15, 0.15, 0.4, 32), M.graphite, [0, L2, 0], [0, 0, HP]);
    const j4 = grp(j3, [0, L2, 0]); put(j4, new THREE.CylinderGeometry(0.08, 0.1, 0.3, 24), M.graphite, [0, 0.2, 0]); put(j4, new THREE.CylinderGeometry(0.045, 0.07, 0.3, 20), M.metal, [0, 0.47, 0]); put(j4, new THREE.CylinderGeometry(0.014, 0.02, 0.12, 10), M.orange, [0, 0.66, 0]);
    // the bead: laid down behind the torch, white hot at first, then cooling to steel
    const NBEAD = 150, X0 = -1.9, X1 = 1.9, SEAM_Y = 1.25;
    const bead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.7 }), NBEAD);
    { const m = new THREE.Matrix4(); for (let i = 0; i < NBEAD; i++) { m.makeScale(1.25, 0.5, 1.0).setPosition(X0 + (i / (NBEAD - 1)) * (X1 - X0), SEAM_Y, 0); bead.setMatrixAt(i, m); bead.setColorAt(i, new THREE.Color(0, 0, 0)); } }
    bead.frustumCulled = false; scene.add(bead);
    const flare = halo(scene, [0, 0, 0], [1.0, 1.25, 1.8], 0.8);
    const arcL = new THREE.PointLight(0xa8dcff, 9, 6, 1.9); scene.add(arcL);
    const sparks = makeSparks(420, 0.055); scene.add(sparks.points);
    const smoke = []; { const sm = glowTexture('rgba(255,255,255,0.5)', 'rgba(255,255,255,0.14)'); for (let i = 0; i < 9; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sm, color: new THREE.Color(0.3, 0.36, 0.46), transparent: true, opacity: 0, depthWrite: false, fog: false })); scene.add(sp); smoke.push(sp); } }
    scene.add(new THREE.HemisphereLight(0x7286a4, 0x0a0c10, 0.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(-5, 8, 7); scene.add(key);
    const rimL = new THREE.DirectionalLight(0xff7a3a, 1.6); rimL.position.set(7, 3, -6); scene.add(rimL);
    const camera = cam([4.2, 2.4, 5.2], [0, 1.7, -0.5], 31); const fade = shot(scene, camera);
    const tip = new THREE.Vector3(), col = new THREE.Color(), cold = new THREE.Color(0.32, 0.34, 0.37);
    let last = -1;
    list.push({ key: 'weld', scene, camera, relight(e) { scene.environment = e; scene.environmentIntensity = RELIGHT.weld[0]; scene.environmentRotation.y = RELIGHT.weld[1]; }, update(t, dt) {
      const tt = calm ? 5 : t, LOOP = 10, u = (tt % LOOP) / LOOP; fade(u);
      const run = seg(u, 0.06, 0.9), x = X0 + run * (X1 - X0), on = u > 0.06 && u < 0.9 && !calm ? 1 : calm ? 1 : 0;
      // the wrist sits straight above the point being welded
      const dx = x - BASE.x, dz = 0 - BASE.z, yaw = Math.atan2(dx, dz), reachH = Math.hypot(dx, dz), up = SEAM_Y + 0.03 + TOOL - (BASE.y + SH);
      const D = Math.min(Math.hypot(reachH, up), L1 + L2 - 0.01), A = Math.acos((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)), B = Math.acos((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2));
      const a1 = Math.atan2(reachH, up) - A; j1.rotation.y = yaw; j2.rotation.x = a1; j3.rotation.x = Math.PI - B; j4.rotation.x = Math.PI - a1 - (Math.PI - B);
      tip.set(x, SEAM_Y + 0.035, 0);
      const flick = calm ? 1 : 0.75 + Math.random() * 0.5;
      flare.position.copy(tip); flare.scale.setScalar(0.42 * flick * on + 0.001); arcL.position.set(x, SEAM_Y + 0.45, 0.25); arcL.intensity = 2.4 * flick * on;
      if (on && !calm) sparks.emit(tip, 5, 0.9, { x: -0.3, y: 1, z: 0.5 }, 0.62); sparks.step(Math.min(dt, 0.05), 1.25);
      const head = Math.floor(run * (NBEAD - 1));
      if (head !== last || calm) { for (let i = 0; i < NBEAD; i++) { if (i > head) col.setRGB(0, 0, 0); else { const age = (head - i) / NBEAD, hot = Math.exp(-age * 9); col.copy(cold).lerp(W.set(1, 0.42, 0.08), 0), col.setRGB(cold.r + 7 * hot, cold.g + 2.6 * hot * hot, cold.b + 0.7 * hot * hot * hot); } bead.setColorAt(i, col); bead.instanceColor.needsUpdate = true; } bead.count = Math.max(1, head + 1); last = head; }
      smoke.forEach((sp, i) => { const life = ((tt * 0.35 + i / smoke.length) % 1); sp.position.set(x - life * 0.5 - i * 0.03, SEAM_Y + 0.2 + life * 2.2, Math.sin(i * 2.1 + life * 3) * 0.2); sp.scale.setScalar(0.5 + life * 1.8); sp.material.opacity = on * 0.16 * Math.sin(Math.PI * life); });
      const a = tt * 0.2; camera.position.set(4.0 + Math.sin(a) * 0.7, 2.35 + Math.sin(a * 1.4) * 0.2, 5.3 - Math.sin(a) * 0.4); camera.lookAt(0.1, 1.7, -0.6);
    } });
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
