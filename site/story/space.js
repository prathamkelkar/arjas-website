// Orbit: a planet drawn entirely in the shader (oceans, continents, drifting cloud, city lights on the night side,
// a thin blue atmosphere), a field of stars and the sun coming over the limb.
import * as THREE from 'three';
import { glowTexture } from './common.js?v=9b2a15b7';

const NOISE = `
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, v = 0.0; for (int i = 0; i < OCT; i++){ v += a * noise(p); p = p * 2.03 + vec3(13.1, 7.7, 3.3); a *= 0.5; } return v; }`;

export function buildSpace({ radius = 60, small = false } = {}) {
  const group = new THREE.Group();
  const sun = new THREE.Vector3(0.62, 0.2, -0.76).normalize();
  const uniforms = { uSun: { value: sun.clone() }, uTime: { value: 0 }, uHaze: { value: 0 }, uAir: { value: 1 } };

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 256, 160),
    new THREE.ShaderMaterial({
      uniforms, defines: { OCT: small ? 4 : 5 },
      vertexShader: 'varying vec3 vObj; varying vec3 vN; varying vec3 vW; void main(){ vObj = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float;
        uniform vec3 uSun; uniform float uTime, uHaze; varying vec3 vObj; varying vec3 vN; varying vec3 vW;
        ${NOISE}
        void main(){
          vec3 n = normalize(vN), p = normalize(vObj);
          float h = fbm(p * 9.0 + 0.5 * fbm(p * 21.0 + 2.0));
          float land = smoothstep(0.5, 0.53, h);
          float lat = abs(p.y);
          vec3 ocean = mix(vec3(0.004, 0.028, 0.11), vec3(0.01, 0.1, 0.27), smoothstep(0.36, 0.5, h));
          float arid = fbm(p * 13.0 + 7.0);
          vec3 landc = mix(vec3(0.03, 0.065, 0.028), vec3(0.2, 0.155, 0.095), smoothstep(0.42, 0.62, arid));
          landc = mix(landc, vec3(0.11, 0.1, 0.09), smoothstep(0.6, 0.7, h));
          float grainy = 0.6 * noise(p * 60.0 + 11.0) + 0.4 * noise(p * 140.0);
          landc *= 0.7 + 0.6 * grainy;
          ocean = mix(ocean, vec3(0.02, 0.2, 0.3), smoothstep(0.455, 0.5, h) * 0.55);
          vec3 surf = mix(ocean, landc, land);
          surf = mix(surf, vec3(0.82, 0.86, 0.9), smoothstep(0.8, 0.9, lat + 0.1 * noise(p * 24.0)));
          vec3 cp = p * 11.0 + vec3(uTime * 0.012, 0.0, uTime * 0.006);
          float c = fbm(cp + 0.8 * fbm(cp * 2.1 + 5.0)) + 0.1 * (noise(cp * 7.0) - 0.5);
          float cloud = smoothstep(0.54, 0.8, c);
          float ndl = dot(n, uSun), day = smoothstep(-0.1, 0.22, ndl);
          vec3 V = normalize(cameraPosition - vW), H = normalize(V + uSun);
          float spec = pow(max(dot(n, H), 0.0), 600.0) * (1.0 - land) * (1.0 - cloud);
          vec3 col = surf * (max(ndl, 0.0) * 1.9 + 0.035) + vec3(1.0, 0.86, 0.66) * spec * 0.9;
          col = mix(col, vec3(0.94, 0.97, 1.0) * (max(ndl, 0.0) * 1.35 + 0.028), cloud * 0.92);
          // towns: fine sparks, gathered into regions, only on land and only at night
          float town = day > 0.98 ? 0.0 : smoothstep(0.74, 0.92, noise(p * 420.0)) * smoothstep(0.5, 0.7, noise(p * 46.0 + 3.0)) * smoothstep(0.45, 0.6, fbm(p * 17.0 + 9.0));
          col += vec3(1.0, 0.66, 0.3) * town * land * (1.0 - cloud) * (1.0 - day) * 2.2;
          col += vec3(1.0, 0.36, 0.1) * (1.0 - smoothstep(0.0, 0.22, abs(ndl - 0.04))) * 0.1 * (1.0 - cloud * 0.5);
          float rim = pow(clamp(1.0 - dot(n, V), 0.0, 1.0), 3.0);
          col += vec3(0.16, 0.42, 1.0) * rim * (0.1 + day * 1.8);
          col = mix(col, vec3(0.62, 0.84, 1.0) * 0.95, uHaze);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  group.add(planet);

  const air = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.028, 192, 96),
    new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec3 uSun; uniform float uAir; varying vec3 vN; varying vec3 vW;
        void main(){ vec3 n = normalize(vN), V = normalize(cameraPosition - vW);
          // a ray that just clears the planet crosses the most air: brightest at the limb, fading to the shell's edge
          float k = clamp(abs(dot(n, V)) / 0.232, 0.0, 1.0);
          float halo = pow(k, 2.2);
          float lit = smoothstep(-0.35, 0.4, dot(n, uSun));
          vec3 c = mix(vec3(1.0, 0.45, 0.18), vec3(0.2, 0.5, 1.0), smoothstep(-0.1, 0.25, dot(n, uSun)));
          gl_FragColor = vec4(c * halo * lit * 1.5 * uAir, 1.0); }`,
    }),
  );
  group.add(air);

  // Stars: fixed far away, round, with a few bright ones that catch the bloom.
  const N = small ? 3500 : 7000;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * r * 600, u * 600, Math.sin(a) * r * 600], i * 3);
    const k = Math.pow(Math.random(), 6), warm = Math.random();
    const b = 0.35 + k * 5.0;
    col.set([b * (0.8 + 0.2 * warm), b * 0.88, b * (1.0 - 0.25 * warm)], i * 3);
    size[i] = 1.0 + k * 2.4 + Math.random() * 0.6;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sg.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 1 }, uFade: { value: 1 }, uTime: uniforms.uTime },
    vertexShader: 'attribute float aSize; varying vec3 vC; uniform float uPx, uTime; void main(){ vC = color * (0.85 + 0.15 * sin(uTime * 1.7 + position.x)); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uPx; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vC; uniform float uFade; void main(){ float d = length(gl_PointCoord - 0.5); float a = 1.0 - smoothstep(0.08, 0.5, d); gl_FragColor = vec4(vC * a * uFade, 1.0); }',
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(sg, starMat);
  stars.frustumCulled = false;

  // The sun: a hot core, a wide glow and a thin horizontal streak, far along the light's direction.
  const sunG = new THREE.Group();
  const sp = (map, color, sx, sy = sx) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, toneMapped: false })); s.scale.set(sx, sy, 1); sunG.add(s); return s; };
  const soft = glowTexture('rgba(255,255,255,1)', 'rgba(255,225,190,0.5)');
  const core = sp(soft, new THREE.Color(7, 6.2, 5), 22);
  const glow = sp(soft, new THREE.Color(1.6, 1.1, 0.7), 150);
  const streak = sp(soft, new THREE.Color(1.4, 1.5, 2.2), 420, 7);
  sunG.position.copy(sun).multiplyScalar(420);

  return {
    group, planet, air, stars, sunG, sun, uniforms, starMat,
    update(time, px) { uniforms.uTime.value = time; starMat.uniforms.uPx.value = px; core.material.rotation = time * 0.02; streak.scale.x = 420 + Math.sin(time * 0.7) * 20; void glow; },
  };
}
