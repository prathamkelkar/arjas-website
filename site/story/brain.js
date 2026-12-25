// The brain hologram: a brain shaped and folded in the shader (two halves, a long fissure, temporal lobes, a
// cerebellum and stem), drawn as blue light: bright at grazing angles, dark in the folds, with scan lines, a slow
// sweep and sparks of activity. Above the robot it stands for the missing part: judgement.
import * as THREE from 'three';

const SHAPE = `
float sq(float x){ return x * x; }
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, v = 0.0; for (int i = 0; i < 4; i++){ v += a * noise(p); p = p * 2.03 + vec3(13.1, 7.7, 3.3); a *= 0.5; } return v; }
// 1 in a groove, 0 on a ridge. Grooves follow the contour lines of slow noise, so they wander like real folds.
float folds(vec3 d){
#ifdef LOBE
  return 1.0 - smoothstep(0.0, 0.5, abs(sin(d.y * 30.0 + noise(d * 5.0) * 2.2)));
#else
  vec3 w = vec3(abs(d.x), d.y, d.z) * 2.4 + vec3(0.0, 1.7, 0.4);
  float n = fbm(w) + 0.45 * fbm(w * 2.4 + 4.0);
  return 1.0 - smoothstep(0.0, 0.46, abs(sin(n * 12.5)));
#endif
}
vec3 shape(vec3 d){
#ifdef LOBE
  return d * (1.0 - 0.035 * folds(d));
#else
  vec3 e = vec3(0.8, 0.7, 1.0);
  e.y *= mix(1.0, 0.6, 1.0 - smoothstep(-0.7, 0.1, d.y));
  e.x *= 1.0 - 0.1 * smoothstep(0.1, 1.0, d.z) + 0.05 * (1.0 - smoothstep(-1.0, 0.0, d.z));
  float temporal = exp(-sq((abs(d.x) - 0.75) / 0.35)) * exp(-sq((d.y + 0.45) / 0.3)) * exp(-sq((d.z - 0.15) / 0.5));
  float fissure = exp(-sq(d.x / 0.08)) * smoothstep(-0.3, 0.15, d.y);
  float r = (1.0 + 0.13 * temporal) * (1.0 - 0.17 * fissure) * (1.0 - 0.055 * folds(d) * (1.0 - 0.6 * fissure));
  return d * e * r;
#endif
}`;

const VERT = `
${SHAPE}
varying vec3 vDir; varying vec3 vN; varying vec3 vV; varying vec3 vW;
uniform float uPoint;
void main(){
  vec3 d = normalize(position);
  vec3 p0 = shape(d);
  vec3 t1 = normalize(cross(d, abs(d.y) > 0.95 ? vec3(1,0,0) : vec3(0,1,0))), t2 = cross(d, t1);
  vec3 c = cross(shape(normalize(d + t1 * 0.012)) - p0, shape(normalize(d + t2 * 0.012)) - p0);
  vec3 n = length(c) > 1e-9 ? normalize(c) : d;
  if (dot(n, d) < 0.0) n = -n;
  vec4 mv = modelViewMatrix * vec4(p0, 1.0);
  vDir = d; vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz); vW = (modelMatrix * vec4(p0, 1.0)).xyz;
  gl_PointSize = uPoint * (0.6 + 0.8 * hash(d * 91.0));
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
${SHAPE}
uniform float uTime, uOpacity; varying vec3 vDir; varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main(){
  vec3 d = normalize(vDir);
  float f = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.8);
  float ridge = 1.0 - folds(d);
  float scan = 0.78 + 0.22 * sin(vW.y * 95.0 - uTime * 3.2);
  float sweep = 1.0 - smoothstep(0.0, 0.09, abs(fract(vW.y * 0.42 - uTime * 0.16) - 0.5));
  float spark = smoothstep(0.72, 0.95, noise(d * 5.0 + vec3(0.0, uTime * 0.7, uTime * 0.4))) * ridge;
  float I = (0.02 + 0.5 * f) * (0.18 + 0.82 * ridge) + 0.035 * ridge + sweep * 0.22 * ridge + spark * 0.45;
  vec3 c = mix(vec3(0.07, 0.36, 1.0), vec3(0.45, 0.88, 1.0), clamp(f + spark + sweep * 0.5, 0.0, 1.0));
  gl_FragColor = vec4(max(c * I * scan * uOpacity, vec3(0.0)), 1.0);
}`;

const POINT_FRAG = `
uniform float uTime, uOpacity; varying vec3 vDir;
float h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main(){
  float d = length(gl_PointCoord - 0.5); float a = 1.0 - smoothstep(0.05, 0.5, d);
  float tw = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * (1.5 + 3.0 * h(vDir * 37.0)) + 40.0 * h(vDir * 11.0)), 3.0);
  gl_FragColor = vec4(vec3(0.5, 0.9, 1.0) * a * tw * uOpacity * 0.9, 1.0);
}`;

export function buildBrain() {
  const group = new THREE.Group();
  const uniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uPoint: { value: 3 } };
  const holo = (defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const cortex = new THREE.Mesh(new THREE.SphereGeometry(1, 320, 200), holo());
  cortex.frustumCulled = false;
  group.add(cortex);
  const dotGeo = new THREE.BufferGeometry();
  { const n = 1400, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u); arr.set([Math.cos(a) * r, u, Math.sin(a) * r], i * 3); }
    dotGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3)); }
  const dots = new THREE.Points(dotGeo, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: POINT_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  dots.frustumCulled = false;
  group.add(dots);
  const lobeMat = holo({ LOBE: 1 });
  const cerebellum = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), lobeMat);
  cerebellum.scale.set(0.5, 0.3, 0.36); cerebellum.position.set(0, -0.42, -0.6);
  group.add(cerebellum);
  const stem = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), lobeMat);
  stem.scale.set(0.1, 0.34, 0.11); stem.position.set(0, -0.62, -0.26); stem.rotation.x = 0.3;
  group.add(stem);

  // The projection: a faint cone of light rising to the hologram, and thin rings under it.
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 0.05, 1, 64, 1, true),
    new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uTime, uOpacity; varying vec2 vUv; void main(){ float a = pow(clamp(vUv.y, 0.0, 1.0), 1.6) * 0.03 * (0.7 + 0.3 * sin(vUv.y * 60.0 - uTime * 5.0)); gl_FragColor = vec4(vec3(0.15, 0.5, 1.0) * a * uOpacity, 1.0); }',
    }),
  );
  const rings = [];
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.5 + i * 0.22, 0.004, 8, 128), ringMat); r.rotation.x = Math.PI / 2; group.add(r); rings.push(r); }
  group.add(beam);

  return {
    group, uniforms, beam, rings,
    // drop: distance from the hologram's centre down to where the light comes from (in the group's own units)
    update(time, opacity, px, drop = 1.6) {
      uniforms.uTime.value = time; uniforms.uOpacity.value = opacity; uniforms.uPoint.value = 2.6 * px;
      beam.scale.set(1, Math.max(0.01, drop - 0.55), 1); beam.position.y = -0.55 - (drop - 0.55) / 2;
      ringMat.color.setRGB(0.06 * opacity, 0.25 * opacity, 0.6 * opacity);
      rings.forEach((r, i) => { r.position.y = -0.74 - i * 0.03; r.rotation.z = time * (0.2 + i * 0.13) * (i % 2 ? -1 : 1); r.scale.setScalar(1 + 0.03 * Math.sin(time * 1.4 + i)); });
      group.visible = opacity > 0.003;
    },
  };
}
