// The rotating matrix: a wall of screens curved around the robot. Five large screens show live mission scenes
// (see vignettes.js); around them, rows of small tiles carry the line drawings of skilled tasks. The wall turns with
// the scroll so each mission comes to the front in turn.
import * as THREE from 'three';
import { TASKS } from './tasks.js?v=b90dd40f';
import { clamp, calm, CAPTURE } from './common.js?v=a53535b6';

const R = 7, SW = 4.2, SH = 2.625, STEP = 0.733;

// One atlas picture holding every task drawing, so the whole wall of tiles is a single draw.
function tileAtlas(cell, cols, rows) {
  const c = document.createElement('canvas'); c.width = cell * cols; c.height = cell * rows;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true;
  const u = cell / 320;
  const frame = (n, x, y) => {
    g.fillStyle = '#04070b'; g.fillRect(x, y, cell, cell);
    g.strokeStyle = 'rgba(140,200,255,0.34)'; g.lineWidth = 2 * u; g.strokeRect(x + 7 * u, y + 7 * u, cell - 14 * u, cell - 14 * u);
    g.fillStyle = '#ff5a1c'; g.font = `500 ${15 * u}px ui-monospace, Menlo, monospace`; g.fillText(String(n + 1).padStart(2, '0'), x + 22 * u, y + 38 * u);
    g.fillStyle = 'rgba(140,200,255,0.5)'; g.fillRect(x + cell - 40 * u, y + 30 * u, 18 * u, 2 * u);
    g.fillStyle = 'rgba(232,240,248,0.82)'; g.font = `600 ${15.5 * u}px "Schibsted Grotesk", system-ui, sans-serif`;
    const words = TASKS[n].name.split(' '); let line = ''; const lines = [];
    words.forEach((w) => { if (g.measureText(line + w).width > cell - 44 * u) { lines.push(line.trim()); line = ''; } line += `${w} `; }); lines.push(line.trim());
    lines.slice(0, 2).forEach((l, k, arr) => g.fillText(l, x + 22 * u, y + cell - 24 * u - (arr.length - 1 - k) * 19 * u));
  };
  const style = `*{stroke-linejoin:round;stroke-linecap:round}.w{fill:#0c1218;stroke:#e8f0f8;stroke-width:1.5}.m{fill:#04070b;stroke:#e8f0f8;stroke-width:1.5}
    .k{fill:#e8f0f8;stroke:#e8f0f8;stroke-width:1.5}.l{fill:none;stroke:#e8f0f8;stroke-width:1.5}.t{fill:none;stroke:#7f9bb5;stroke-width:1}
    .arm{fill:none;stroke:#e8f0f8;stroke-width:2.4}.tube-o{fill:none;stroke:#e8f0f8}.tube-i{fill:none;stroke:#0c1218}.tw{fill:none;stroke:#04070b;stroke-width:.9}
    .c{fill:none;stroke:#7f9bb5;stroke-width:.7;stroke-dasharray:9 2.4 2 2.4}.h{fill:none;stroke:#7f9bb5;stroke-width:.9;stroke-dasharray:2.6 2}.x{fill:none;stroke:#7f9bb5;stroke-width:.7}
    .a{fill:none;stroke:#e8f0f8;stroke-width:1}.ah{fill:#e8f0f8}.band{fill:none;stroke:#e8f0f8;stroke-width:2.4}
    .act .l,.act .w,.act .k,.act .arm,.act .m{stroke:#ff6a2a}`;
  let left = TASKS.length;
  const ready = new Promise((done) => {
    TASKS.forEach((task, n) => {
      const x = (n % cols) * cell, y = Math.floor(n / cols) * cell;
      frame(n, x, y);
      const img = new Image();
      const end = () => { left -= 1; if (left % 12 === 0) tex.needsUpdate = true; if (left === 0) { tex.needsUpdate = true; done(); } };
      img.onload = () => { g.drawImage(img, x + 62 * u, y + 52 * u, 196 * u, 196 * u); end(); };
      img.onerror = end;
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${task.vb}" width="${Math.round(196 * u)}" height="${Math.round(196 * u)}"><style>${style}</style>${task.body}</svg>`)}`;
    });
  });
  tex.needsUpdate = true;
  return { tex, ready };
}

const TILE_VERT = `
  attribute vec2 aCell; attribute float aSeed;
  uniform float uIn, uTime; uniform vec2 uGrid;
  varying vec2 vUv; varying vec2 vQ; varying float vA; varying float vSeed;
  void main(){
    vQ = uv; vSeed = aSeed;
    vUv = vec2((aCell.x + uv.x) / uGrid.x, 1.0 - (aCell.y + 1.0 - uv.y) / uGrid.y);
    float a = clamp((uIn - aSeed * 0.55) / 0.45, 0.0, 1.0); a = a * a * (3.0 - 2.0 * a);
    vec3 c = instanceMatrix[3].xyz; vec3 rad = normalize(vec3(c.x, 0.0001, c.z));
    vec4 lp = instanceMatrix * vec4(position * (0.6 + 0.4 * a), 1.0);
    lp.xyz += rad * (1.0 - a) * (10.0 + aSeed * 14.0) + vec3(0.0, (fract(aSeed * 7.31) - 0.5) * 16.0 * (1.0 - a), 0.0);
    vA = a;
    gl_Position = projectionMatrix * modelViewMatrix * lp;
  }`;
const TILE_FRAG = `
  uniform sampler2D map; uniform float uTime, uGain, uGlass;
  varying vec2 vUv; varying vec2 vQ; varying float vA; varying float vSeed;
  void main(){
    vec3 t = texture2D(map, vUv).rgb;
    float live = 0.8 + 0.2 * sin(uTime * (0.7 + vSeed * 1.6) + vSeed * 40.0);
    float hot = smoothstep(0.93, 1.0, sin(uTime * 0.35 + vSeed * 31.0));
    vec3 c = t * live * uGain * (1.0 + hot * 1.4);
    c += vec3(1.0, 0.36, 0.1) * hot * 0.05;
    vec2 q = abs(vQ - 0.5); float box = 1.0 - smoothstep(0.468, 0.488, max(q.x, q.y));
    gl_FragColor = vec4(c, box * vA * uGlass);
  }`;

const SCREEN_FRAG = `
  uniform sampler2D map; uniform float uOn, uDim, uTime, uSeed, uGlass;
  varying vec2 vUv;
  float h(float x){ return fract(sin(x * 91.7) * 43758.5453); }
  void main(){
    vec2 p = (vUv - 0.5) * vec2(1.6, 1.0);
    vec2 b = vec2(0.8, 0.5) - 0.05;
    float d = length(max(abs(p) - b, 0.0)) - 0.05;
    float aa = fwidth(d) + 0.0005;
    float inside = 1.0 - smoothstep(-aa, aa, d);
    vec3 c = texture2D(map, vUv).rgb;
    // switching on: a bright line that opens into the picture, with a flicker while it settles
    float open = smoothstep(0.0, 0.7, uOn);
    float band = 1.0 - smoothstep(0.5 * open, 0.5 * open + 0.01, abs(vUv.y - 0.5));
    float flick = mix(0.55 + 0.45 * step(0.35, h(floor(uTime * 24.0) + uSeed)), 1.0, smoothstep(0.55, 1.0, uOn));
    c = c * band * flick * uDim;
    c += vec3(0.6, 0.85, 1.0) * (1.0 - smoothstep(0.0, 0.012, abs(abs(vUv.y - 0.5) - 0.5 * open))) * (1.0 - smoothstep(0.6, 0.9, uOn)) * step(0.01, uOn) * 1.5;
    c *= 0.955 + 0.045 * sin(vUv.y * 720.0);
    c += vec3(0.006, 0.009, 0.014) * (1.0 - smoothstep(0.0, 0.3, uOn));
    float line = 1.0 - smoothstep(0.0, 0.006, abs(d + 0.012));
    c += vec3(0.42, 0.7, 1.0) * line * (0.16 + 0.39 * uOn) * (0.4 + 0.6 * uDim);
    gl_FragColor = vec4(c, inside * uGlass);
  }`;

export function buildMatrix({ renderer, vignettes, small = false }) {
  const group = new THREE.Group();
  const spin = new THREE.Group(); group.add(spin);
  const N = vignettes.length;

  // ---------- The mission screens ----------
  const RW = small ? 640 : 1024, RH = small ? 400 : 640;
  const EVERY = CAPTURE && !new URLSearchParams(location.search).has('bench'); // a film draws every screen in view on every frame
  const bent = new THREE.PlaneGeometry(SW, SH, 32, 1);
  { const p = bent.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / R; p.setXYZ(i, R * Math.sin(a), p.getY(i), -R * Math.cos(a)); } bent.computeVertexNormals(); }
  const screens = vignettes.map((vg, i) => {
    const rt = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: EVERY ? 4 : 2, depthBuffer: true });
    rt.texture.minFilter = THREE.LinearFilter; rt.texture.generateMipmaps = false;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: rt.texture }, uOn: { value: 0 }, uDim: { value: 1 }, uTime: { value: 0 }, uSeed: { value: i * 3.7 }, uGlass: { value: 0 } },
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: SCREEN_FRAG,
    });
    const mesh = new THREE.Mesh(bent, mat); mesh.rotation.y = -i * STEP; mesh.renderOrder = 4; mesh.frustumCulled = false;
    spin.add(mesh);
    return { vg, rt, mat, mesh, angle: i * STEP, drawn: false };
  });

  // ---------- The tiles ----------
  const cols = 9, rows = 8, cell = small ? 192 : 320;
  const atlas = tileAtlas(cell, cols, rows);
  const slots = [];
  const PITCH = (Math.PI * 2) / 40;
  const arc0 = -STEP * 0.5 - 0.02, arc1 = (N - 1) * STEP + STEP * 0.5 + 0.02;
  for (const y of [1.95, 3.04, 4.13, 5.22, -1.95, -3.04, -4.13, -5.22]) for (let k = 0; k < 40; k++) slots.push({ a: k * PITCH + (Math.abs(y) > 3.5 ? PITCH / 2 : 0), y, r: R });
  for (const y of [0.56, -0.56]) for (let k = 0; k < 40; k++) { const a = k * PITCH; const w = ((a - arc0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); if (w > arc1 - arc0 + 0.09 && w < Math.PI * 2 - 0.09) slots.push({ a, y, r: R }); }
  const makeTiles = (list, radius, size, gain, glass, order) => {
    const geo = new THREE.PlaneGeometry(size, size);
    const cellA = new Float32Array(list.length * 2), seedA = new Float32Array(list.length);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas.tex }, uIn: { value: 0 }, uTime: { value: 0 }, uGrid: { value: new THREE.Vector2(cols, rows) }, uGain: { value: gain }, uGlass: { value: glass } },
      transparent: true, depthWrite: false, vertexShader: TILE_VERT, fragmentShader: TILE_FRAG,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    list.forEach((sl, i) => {
      const n = (i * 7 + Math.floor(sl.y * 3 + 40)) % TASKS.length;
      cellA[i * 2] = n % cols; cellA[i * 2 + 1] = Math.floor(n / cols);
      seedA[i] = (Math.sin(i * 12.9898 + sl.y * 3.1) * 43758.5453) % 1; if (seedA[i] < 0) seedA[i] += 1;
      p.set(radius * Math.sin(sl.a), sl.y * (radius / R), -radius * Math.cos(sl.a)); q.setFromAxisAngle(up, -sl.a);
      mesh.setMatrixAt(i, m.compose(p, q, one));
    });
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cellA, 2));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seedA, 1));
    mesh.frustumCulled = false; mesh.renderOrder = order;
    return mesh;
  };
  const tiles = makeTiles(slots, R, 1.0, 1.0, 0.94, 3);
  spin.add(tiles);
  // a second, larger ring behind the first, turning the other way: depth
  const far = [];
  for (const y of [-5.6, -3.6, -1.6, 0.4, 2.4, 4.4, 6.4]) for (let k = 0; k < 30; k++) far.push({ a: k * ((Math.PI * 2) / 30) + y, y, r: 12 });
  const farSpin = new THREE.Group(); group.add(farSpin);
  const farTiles = makeTiles(far, 12, 1.5, 0.3, 0.5, 2);
  farSpin.add(farTiles);

  const state = { active: 0, weight: new Array(N).fill(0) };
  let frame = 0, warm = 0, tick = 0;
  const prev = new THREE.Color();

  return {
    group, spin, screens, state, ready: atlas.ready, R, STEP, N,
    // on: 0..1 the wall assembling; turn: position along the screens (0 = first at the front, N-1 = last);
    // focus: 0..1 how much the front screen is singled out; power: 0..1 the screens switching on
    update(t, dt, on, turn, focus, power) {
      group.visible = on > 0.002;
      if (!group.visible) return;
      const tt = calm ? 0 : t;
      spin.rotation.y = turn * STEP;
      farSpin.rotation.y = -turn * STEP * 0.35 - tt * 0.01;
      tiles.material.uniforms.uIn.value = on; tiles.material.uniforms.uTime.value = tt;
      farTiles.material.uniforms.uIn.value = clamp(on * 1.25); farTiles.material.uniforms.uTime.value = tt;
      tiles.material.uniforms.uGain.value = 1.0 - focus * 0.35;
      frame += 1;
      let best = 0, bestD = 9;
      screens.forEach((sc, i) => {
        const d = Math.abs(i - turn);
        if (d < bestD) { bestD = d; best = i; }
        const w = clamp(1 - d); state.weight[i] = w * w * (3 - 2 * w);
        sc.mat.uniforms.uOn.value = clamp((power * (1 + 0.12 * N) - Math.abs(i - Math.max(0, turn)) * 0.12));
        sc.mat.uniforms.uGlass.value = clamp((on - 0.35) / 0.4);
        sc.mat.uniforms.uDim.value = 0.42 + 0.58 * Math.max(state.weight[i], 1 - focus);
        sc.mat.uniforms.uTime.value = tt;
        sc.near = d < 1.75 && power > 0;
      });
      state.active = best;
    },
    // draw the mission scenes that are in view into their screens (the front one every frame, its neighbours in turn)
    render(t, dt) {
      if (!group.visible) {
        // While the wall is out of sight, draw each mission scene once, a little apart, so that nothing has to be
        // built at the moment the wall arrives.
        if (warm < screens.length && !EVERY && (tick += 1) > 150 && tick % 24 === 0) {
          const sc = screens[warm++], target = renderer.getRenderTarget(); renderer.getClearColor(prev); const pa = renderer.getClearAlpha();
          sc.vg.update(0.6, 0.016); renderer.setRenderTarget(sc.rt); renderer.clear(); renderer.render(sc.vg.scene, sc.vg.camera);
          renderer.setRenderTarget(target); renderer.setClearColor(prev, pa);
        }
        return;
      }
      const target = renderer.getRenderTarget();
      renderer.getClearColor(prev); const pa = renderer.getClearAlpha();
      screens.forEach((sc, i) => {
        if (!sc.near) return;
        const front = i === state.active;
        if (!front && sc.drawn && !EVERY && (frame + i) % 4 !== 0) return;
        if (front && !sc.wasFront) sc.off = t - 0.5; // a scene starts its shot from the top when it comes to the front
        sc.wasFront = front;
        sc.vg.update(t - (sc.off || 0), front || EVERY ? dt : dt * 4);
        renderer.setRenderTarget(sc.rt); renderer.clear();
        renderer.render(sc.vg.scene, sc.vg.camera);
        sc.drawn = true;
      });
      renderer.setRenderTarget(target); renderer.setClearColor(prev, pa);
    },
  };
}
