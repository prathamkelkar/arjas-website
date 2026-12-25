// The fall from the edge of space to the sea, as one continuous move: the robot dives head first with the air glowing
// around it, the curve of the horizon ahead; it drops through a deck of cloud; the ocean comes up with a road of
// sunlight on it; it goes in.
import * as THREE from 'three';
import { clamp, seg, sstep, lerp, calm, glowTexture } from './common.js?v=a53535b6';

const NOISE = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, v = 0.0; for (int i = 0; i < OCT; i++){ v += a * noise(p); p = p * 2.03 + vec2(13.1, 7.7); a *= 0.5; } return v; }`;

function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  let r = 7; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 30; i++) {
    const x = 128 + (rnd() - 0.5) * 110, y = 128 + (rnd() - 0.5) * 80, rad = 28 + rnd() * 50;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const TOP = 2600, DECK = 900;

export function buildDive({ small = false } = {}) {
  const group = new THREE.Group();
  const sun = new THREE.Vector3(0.22, 0.34, -0.91).normalize();
  const uniforms = { uTime: { value: 0 }, uSun: { value: sun }, uHorizon: { value: new THREE.Color(0.34, 0.54, 0.82) }, uHigh: { value: 1 } };
  const OCT = small ? 3 : 4;

  // Sky: pale at the horizon, deep blue above, close to black overhead while still high.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(9000, 48, 24),
    new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }',
      fragmentShader: `uniform vec3 uSun, uHorizon; uniform float uHigh; varying vec3 vD;
        void main(){ vec3 d = normalize(vD); float up = clamp(d.y, 0.0, 1.0);
          vec3 mid = mix(vec3(0.05, 0.19, 0.55), vec3(0.012, 0.045, 0.22), uHigh);
          vec3 top = mix(vec3(0.015, 0.07, 0.3), vec3(0.0, 0.003, 0.022), uHigh);
          vec3 c = mix(uHorizon, mid, pow(max(up, 0.0001), mix(0.5, 0.32, uHigh)));
          c = mix(c, top, smoothstep(0.12, 0.75, up));
          float s = max(dot(d, uSun), 0.0);
          c += vec3(1.0, 0.86, 0.66) * (pow(s, 1200.0) * 14.0 + pow(s, 60.0) * 0.3 + pow(s, 7.0) * 0.1);
          gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  sky.frustumCulled = false; sky.renderOrder = -10;
  group.add(sky);

  // Ocean: one great plane. Swell at three sizes (the fine ones fade with distance, so nothing shimmers), the sky
  // mirrored at grazing angles, a road of sunlight.
  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(60000, 60000, 1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms, fog: false, defines: { OCT },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float;
        uniform float uTime; uniform vec3 uSun, uHorizon; varying vec3 vW;
        ${NOISE}
        float height(vec2 p, float f1, float f2){
          return 20.0 * fbm(p * 0.0028 + uTime * 0.02) + 2.6 * f1 * fbm(p * 0.026 - uTime * 0.06) + 0.34 * f2 * noise(p * 0.33 + uTime * 0.45); }
        void main(){
          vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
          float f1 = 1.0 - smoothstep(250.0, 2600.0, dist), f2 = 1.0 - smoothstep(18.0, 240.0, dist);
          float e = max(0.35, dist * 0.004);
          vec2 p = vW.xz;
          float h0 = height(p, f1, f2), hx = height(p + vec2(e, 0.0), f1, f2), hz = height(p + vec2(0.0, e), f1, f2);
          vec3 n = normalize(vec3(-(hx - h0) / e, 1.0, -(hz - h0) / e));
          float fres = 0.02 + 0.98 * pow(clamp(1.0 - max(dot(n, V), 0.0), 0.0, 1.0), 5.0);
          vec3 R = reflect(-V, n); R.y = abs(R.y);
          vec3 skyc = mix(uHorizon, vec3(0.04, 0.17, 0.5), pow(clamp(R.y, 0.0001, 1.0), 0.5));
          vec3 deep = mix(vec3(0.003, 0.035, 0.09), vec3(0.008, 0.1, 0.17), clamp(h0 / 22.0, 0.0, 1.0));
          vec3 c = mix(deep, skyc, fres * 0.8);
          float s = max(dot(R, uSun), 0.0);
          c += vec3(1.0, 0.9, 0.74) * (pow(s, 900.0) * 7.0 + pow(s, 110.0) * 0.22);
          c = mix(c, uHorizon, 1.0 - exp(-dist * 0.00007));
          gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  ocean.frustumCulled = false;
  group.add(ocean);

  // Cloud: a broken deck drawn on a plane, shaded as if lit from the sun's side, plus soft puffs along the line of
  // the fall so that passing through it has depth.
  const deck = new THREE.Mesh(
    new THREE.PlaneGeometry(60000, 60000, 1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms, fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: { OCT: 5 },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float;
        uniform float uTime; uniform vec3 uSun, uHorizon; varying vec3 vW;
        ${NOISE}
        float cover(vec2 p){ return fbm(p + 0.7 * fbm(p * 2.3 + uTime * 0.006)); }
        void main(){
          float dist = length(cameraPosition - vW);
          vec2 p = vW.xz * 0.00115 + vec2(uTime * 0.004, 0.0);
          float c = cover(p), c2 = cover(p + normalize(uSun.xz) * 0.05);
          float a = smoothstep(0.43, 0.66, c);
          float shade = clamp(0.72 + (c - c2) * 3.4, 0.42, 1.08);
          vec3 col = mix(vec3(0.3, 0.37, 0.5), vec3(0.86, 0.85, 0.83), shade) * (0.8 + 0.3 * smoothstep(0.5, 0.75, c));
          if (cameraPosition.y < vW.y) col = mix(vec3(0.2, 0.25, 0.33), vec3(0.42, 0.47, 0.54), smoothstep(0.45, 0.7, c));
          col = mix(col, uHorizon, 1.0 - exp(-dist * 0.00007));
          gl_FragColor = vec4(col, a * 0.97 * (1.0 - smoothstep(14000.0, 26000.0, dist))); }`,
    }),
  );
  deck.position.y = DECK; deck.frustumCulled = false; deck.renderOrder = 2;
  group.add(deck);
  const NC = small ? 50 : 90;
  const puff = puffTexture(), clouds = [];
  let seed = 3; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < NC; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0, fog: false }));
    const y = DECK + (rnd() - 0.5) * 300;
    s.position.set((rnd() - 0.5) * 2200, y, -(TOP - y) * 1.73 + (rnd() - 0.5) * 2400);
    const sc = 240 + rnd() * 420; s.scale.set(sc * 1.5, sc, 1); s.material.rotation = rnd() * 6; s.renderOrder = 3;
    group.add(s); clouds.push(s);
  }

  // Speed: thin streaks rushing past the lens, and a glow where the air piles up ahead of the robot.
  const NS = small ? 160 : 300;
  const sp = new Float32Array(NS * 6), sa = new Float32Array(NS * 2), ss = new Float32Array(NS * 2);
  for (let i = 0; i < NS; i++) {
    const x = rnd() - 0.5, y = rnd(), z = rnd() - 0.5, k = rnd();
    sp.set([x, y, z, x, y, z], i * 6); sa.set([0, 1], i * 2); ss.set([k, k], i * 2);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sg.setAttribute('aEnd', new THREE.BufferAttribute(sa, 1));
  sg.setAttribute('aSeed', new THREE.BufferAttribute(ss, 1));
  const streakMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCentre: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, -1, 0) }, uGain: { value: 0 }, uColor: { value: new THREE.Color(1, 0.6, 0.3) }, uLen: { value: 30 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute float aEnd, aSeed; uniform float uTime, uLen; uniform vec3 uCentre, uDir; varying float vA;
      void main(){ vec3 side = normalize(cross(uDir, vec3(0.0, 1.0, 0.0))), fwd = cross(uDir, side);
        float along = fract(position.y - uTime * (0.7 + aSeed * 0.9));
        float ang = position.x * 6.2832 * 2.0, rad = 2.2 + 13.0 * (0.25 + abs(position.z) * 1.5);
        vec3 p = uCentre + (side * cos(ang) + fwd * sin(ang)) * rad - uDir * (along * 90.0 - 55.0) - uDir * aEnd * uLen * (0.4 + aSeed);
        vA = (1.0 - aEnd) * smoothstep(0.0, 0.15, along) * (1.0 - smoothstep(0.75, 1.0, along)) * (0.25 + 0.75 * aSeed);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: 'uniform vec3 uColor; uniform float uGain; varying float vA; void main(){ gl_FragColor = vec4(uColor * vA * uGain, 1.0); }',
  });
  const streaks = new THREE.LineSegments(sg, streakMat);
  streaks.frustumCulled = false; streaks.renderOrder = 5; group.add(streaks);

  const glowTex = glowTexture('rgba(255,255,255,1)', 'rgba(255,170,90,0.6)');
  const mk = (color) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); s.renderOrder = 6; group.add(s); return s; };
  const bow = mk(new THREE.Color(4, 1.9, 0.7)), tail = mk(new THREE.Color(2.2, 0.8, 0.28));
  const foam = new THREE.Mesh(new THREE.RingGeometry(0.2, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.6, 2.8), transparent: true, depthWrite: false, opacity: 0, fog: false }));
  foam.renderOrder = 4; group.add(foam);

  // Light for the robot in the air
  const sunLight = new THREE.DirectionalLight(0xfff2e0, 3.0);
  const skyLight = new THREE.HemisphereLight(0xa8ccff, 0x1c4a6e, 0.7);
  const back = new THREE.DirectionalLight(0xcfe2ff, 0.55);
  const heat = new THREE.PointLight(0xff7a2a, 0, 30, 1.4);
  group.add(sunLight, sunLight.target, skyLight, back, back.target, heat);

  const dir = new THREE.Vector3(0, -0.5, -0.866).normalize();
  const clear = new THREE.Color(0.34, 0.54, 0.82), misty = new THREE.Color(0.8, 0.85, 0.92), thin = new THREE.Color(0.2, 0.42, 0.85);
  const cam = new THREE.Vector3(), look = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v = new THREE.Vector3();

  return {
    group, sun,
    // k 0..1 through the air (0 just under the edge of space, 1 at the water). Places the camera and the robot's rig.
    update(k, t, camera, rig, { W, H, sm }) {
      const tt = calm ? 0 : t;
      uniforms.uTime.value = tt;
      // height: quick through the thin air, held a moment above the cloud, quick through it, then the long look at the sea
      const a = k < 0.34 ? lerp(TOP, DECK + 330, sstep(k / 0.34)) : k < 0.5 ? lerp(DECK + 330, DECK - 240, sstep((k - 0.34) / 0.16)) : lerp(DECK - 240, 1.6, Math.pow((k - 0.5) / 0.5, 1.25));
      const high = 1 - sstep(seg(k, 0.1, 0.4));
      uniforms.uHigh.value = high;
      rig.position.set(0, a, -(TOP - a) * 1.732);
      q.setFromUnitVectors(up, dir);
      q2.setFromAxisAngle(up, (calm ? 0.6 : tt * 0.45) + k * 4.0);
      rig.quaternion.copy(q).multiply(q2);
      rig.scale.setScalar(1);
      // the lens: behind and above, looking over the robot at the horizon; lower and steeper as the sea comes up
      const low = sstep(seg(k, 0.52, 0.94)), hit = seg(k, 0.94, 1);
      const back0 = sm ? 17 : 12.5, elev = lerp(0.3, 0.58, low), pitch = lerp(0.1, 0.46, low);
      const d = lerp(back0, back0 * 0.72, low);
      cam.copy(rig.position).add(v.set(Math.sin(tt * 0.5) * 0.4 + (sm ? 0 : -1.6), Math.sin(elev) * d, Math.cos(elev) * d));
      const shake = calm ? 0 : (sstep(seg(k, 0.02, 0.14)) * (1 - sstep(seg(k, 0.26, 0.4))) * 0.16 + (1 - Math.abs(clamp((a - DECK) / 260, -1, 1))) * 0.2);
      cam.x += Math.sin(tt * 37.0) * shake; cam.y += Math.cos(tt * 31.0) * shake;
      cam.y = Math.max(cam.y, 1.2);
      look.copy(cam).add(v.set(sm ? 0 : 0.14, -Math.sin(pitch), -Math.cos(pitch)));
      camera.up.set(0, 1, 0);
      camera.position.copy(cam); camera.lookAt(look);
      camera.setViewOffset(W, H, 0, 0, W, H);
      sunLight.position.copy(rig.position).addScaledVector(sun, 60); sunLight.target.position.copy(rig.position);
      back.position.copy(cam); back.target.position.copy(rig.position);

      // heat at the top, then cold wet air
      const hot = (1 - sstep(seg(k, 0.08, 0.3)));
      const wet = sstep(seg(k, 0.3, 0.42)) * (1 - sstep(seg(k, 0.9, 1.0)));
      streakMat.uniforms.uTime.value = tt; streakMat.uniforms.uCentre.value.copy(rig.position); streakMat.uniforms.uDir.value.copy(dir);
      streakMat.uniforms.uGain.value = hot * 1.1 + wet * 0.5;
      streakMat.uniforms.uColor.value.setRGB(lerp(0.8, 1.0, hot), lerp(0.9, 0.5, hot), lerp(1.0, 0.22, hot));
      streakMat.uniforms.uLen.value = lerp(7, 16, hot);
      const flick = calm ? 1 : 0.85 + Math.random() * 0.3;
      bow.position.copy(rig.position).addScaledVector(dir, 2.3); bow.scale.setScalar(4.6 * flick); bow.material.opacity = hot * 0.7;
      tail.position.copy(rig.position).addScaledVector(dir, -2.6); tail.scale.set(3.4 * flick, 9, 1); tail.material.opacity = hot * 0.32;
      heat.position.copy(bow.position); heat.intensity = hot * 46 * flick;

      // cloud: the puffs close to the lens thin out so they never pop; in the deck itself the picture goes white
      const inCloud = 1 - clamp(Math.abs(cam.y - DECK) / 170);
      for (const c of clouds) { const dc = c.position.distanceTo(cam); c.material.opacity = 0.8 * clamp((dc - 60) / 260) * clamp(1 - (dc - 2600) / 1600); c.material.color.setScalar(cam.y < DECK ? 0.5 : 0.84); }
      uniforms.uHorizon.value.copy(high > 0.5 ? thin : clear).lerp(clear, clamp(2 - high * 2)).lerp(misty, sstep(inCloud));
      this.white = sstep(inCloud) * 0.96;

      // the water coming up, and the hit
      foam.position.set(rig.position.x, 0.05, rig.position.z + 1.5); foam.scale.setScalar(1 + hit * 26); foam.material.opacity = hit > 0 ? 0.85 * (1 - hit * 0.4) : 0;
      this.splash = sstep(seg(k, 0.972, 1.0));
    },
    white: 0, splash: 0,
  };
}
