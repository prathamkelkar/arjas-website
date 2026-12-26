// "Imagine. Judge. Act.": how a robot would use expert reasoning.
//   A world action model (WAM) imagines several futures for one move: three faint arms reach for the same port.
//   Expert reasoning judges each one: a line of sight from the head sweeps them; two fail and burn away, one holds.
//   A vision-language-action model (VLA) acts: the real arm follows the future that held.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three-0.187/jsm/geometries/RoundedBoxGeometry.js';
import { seg, sstep, eio, lerp, calm } from './common.js?v=9b2a15b7';

const futureMat = () => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(0.3, 0.68, 1.0) }, uOpacity: { value: 0 }, uTime: { value: 0 }, uBurn: { value: 0 } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: `uniform vec3 uColor; uniform float uOpacity, uTime, uBurn; varying vec3 vN; varying vec3 vV; varying vec3 vW;
    float h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    void main(){ float f = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 2.0);
      float scan = 0.8 + 0.2 * sin(vW.y * 110.0 - uTime * 6.0);
      float gone = step(h(floor(vW * 34.0)), uBurn);
      gl_FragColor = vec4(uColor * (0.1 + f * 1.05) * scan * uOpacity * (1.0 - gone), 1.0); }`,
});

export function buildMind(bot, rig) {
  const group = new THREE.Group(); rig.add(group);
  const M = bot.M;
  // The work: a service panel floating at arm's length, with one port to mate with
  const panel = new THREE.Group(); group.add(panel);
  const add = (geo, mat, pos, rot) => { const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); m.castShadow = true; m.receiveShadow = true; panel.add(m); return m; };
  add(new RoundedBoxGeometry(0.72, 0.72, 0.1, 6, 0.045), M.ceramic);
  add(new RoundedBoxGeometry(0.56, 0.56, 0.02, 4, 0.02), M.graphite, [0, 0, 0.052]);
  add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 48), M.metal, [0, 0, 0.07], [Math.PI / 2, 0, 0]);
  add(new THREE.CylinderGeometry(0.062, 0.062, 0.07, 40), M.glass, [0, 0, 0.074], [Math.PI / 2, 0, 0]);
  const ring = add(new THREE.TorusGeometry(0.115, 0.008, 12, 64), new THREE.MeshBasicMaterial({ color: 0xffffff }), [0, 0, 0.1]); ring.castShadow = false;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) add(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 6), M.metal, [sx * 0.22, sy * 0.22, 0.066], [Math.PI / 2, 0, 0]);
  add(new RoundedBoxGeometry(0.18, 0.035, 0.012, 3, 0.005), M.accent, [0, -0.2, 0.064]);
  add(new THREE.CylinderGeometry(0.2, 0.26, 0.16, 40), M.graphite, [0, 0, -0.13], [Math.PI / 2, 0, 0]);
  add(new THREE.CylinderGeometry(0.06, 0.06, 9, 20), M.graphite, [0, 0, -4.7], [Math.PI / 2, 0, 0]);
  for (const z of [-0.7, -1.6, -2.5]) add(new THREE.TorusGeometry(0.075, 0.014, 8, 32), M.metal, [0, 0, z]);
  const port = new THREE.Vector3(1.52, 0.98, 0.72);
  panel.position.copy(port); panel.lookAt(port.x - 0.75, port.y + 0.04, port.z + 0.66);
  const face = new THREE.Vector3(); panel.getWorldDirection(face); // the way the port faces (rig space at build time)

  // Three futures for the same move: elbow high, elbow wide, elbow low. The low one is the one that holds.
  const futures = [
    { pole: new THREE.Vector3(0, 1, 0.1), miss: new THREE.Vector3(0.02, 0.17, 0.0), good: false },
    { pole: new THREE.Vector3(-0.7, 0.1, 0.75), miss: new THREE.Vector3(-0.02, -0.15, 0.06), good: false },
    { pole: new THREE.Vector3(0.2, -1, -0.1), miss: new THREE.Vector3(0, 0, 0), good: true },
  ].map((f) => { const mat = futureMat(); const arm = bot.futureArm(1, mat); arm.sh.visible = false; return { ...f, mat, arm }; });
  // the line of sight from the head to the future being judged
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.03, 1, 16, 1, true), beamMat); group.add(beam); beam.visible = false;

  const blue = new THREE.Color(0.3, 0.68, 1.0), red = new THREE.Color(1.0, 0.22, 0.12), green = new THREE.Color(0.35, 1.0, 0.7);
  const tgt = new THREE.Vector3(), eye = new THREE.Vector3(), elb = new THREE.Vector3(), mid = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0), into = face.clone().negate();
  const state = { judged: [0, 0, 0], phase: 0 };

  return {
    group, futures, state, port,
    elbowWorld(i, out) { return futures[i].arm.el.getWorldPosition(out); },
    // k: 0..1 across the scene; on: overall visibility 0..1
    update(t, k, on) {
      const tt = calm ? 0 : t;
      group.visible = on > 0.002;
      for (const f of futures) f.arm.sh.visible = group.visible;
      if (!group.visible) { state.phase = 0; return; }
      panel.scale.setScalar(Math.max(0.001, eio(on)));
      panel.position.copy(port).add(v.set(0, Math.sin(tt * 0.7) * 0.015, 0));
      ring.material.color.setRGB(0.5 * (1 + 0.4 * Math.sin(tt * 3)), 1.6, 2.6);
      const act = eio(seg(k, 0.78, 0.95));
      // the real arm waits at the robot's side while the futures are weighed
      { const A = bot.arms[1], r = on; A.sh.rotation.set(A.sh.rotation.x + (0.1 - A.sh.rotation.x) * r, A.sh.rotation.y * (1 - r), A.sh.rotation.z + (0.16 - A.sh.rotation.z) * r); A.el.rotation.set(A.el.rotation.x + (-0.32 - A.el.rotation.x) * r, A.el.rotation.y * (1 - r), A.el.rotation.z * (1 - r)); A.wr.rotation.set(A.wr.rotation.x * (1 - r), A.wr.rotation.y + (-1.25 - A.wr.rotation.y) * r, A.wr.rotation.z * (1 - r)); }
      const fail = [sstep(seg(k, 0.46, 0.56)), sstep(seg(k, 0.58, 0.68)), 0], pass = sstep(seg(k, 0.68, 0.76));
      futures.forEach((f, i) => {
        const appear = sstep(seg(k, 0.1 + i * 0.07, 0.22 + i * 0.07));
        // every future starts as the resting arm and grows out to its own reach
        f.arm.sh.rotation.copy(bot.arms[1].sh.rotation); f.arm.el.rotation.copy(bot.arms[1].el.rotation); f.arm.wr.rotation.copy(bot.arms[1].wr.rotation);
        // an open hand, palm down, fingertips going in to the port
        tgt.copy(port).addScaledVector(face, 0.085).add(f.miss);
        bot.aim(f.arm, down, into); bot.place(f.arm, tgt, f.pole, bot.TIPS, eio(appear)); bot.curl(f.arm, 0.14, 0.2);
        f.mat.uniforms.uTime.value = tt;
        const c = f.mat.uniforms.uColor.value;
        if (f.good) { c.copy(blue).lerp(green, pass); f.mat.uniforms.uOpacity.value = appear * on * (1 + pass * 0.6) * (1 - act); f.mat.uniforms.uBurn.value = 0; }
        else { c.copy(blue).lerp(red, sstep(Math.min(1, fail[i] * 2.2))); f.mat.uniforms.uOpacity.value = appear * on * (1 + fail[i]); f.mat.uniforms.uBurn.value = sstep((fail[i] - 0.35) / 0.65); }
        state.judged[i] = f.good ? pass : fail[i];
      });
      // the real arm takes the future that held
      tgt.copy(port).addScaledVector(face, 0.085);
      if (act > 0) { bot.aim(bot.arms[1], down, into); bot.place(bot.arms[1], tgt, futures[2].pole, bot.TIPS, act * on); }
      // line of sight: to each future in turn while it is being judged
      const which = k < 0.57 ? 0 : k < 0.68 ? 1 : 2;
      const look = which === 0 ? sstep(seg(k, 0.42, 0.47)) * (1 - sstep(seg(k, 0.55, 0.58))) : which === 1 ? sstep(seg(k, 0.575, 0.6)) * (1 - sstep(seg(k, 0.665, 0.69))) : sstep(seg(k, 0.68, 0.7)) * (1 - sstep(seg(k, 0.76, 0.8)));
      beam.visible = look > 0.01;
      if (beam.visible) {
        bot.anchors.eye.getWorldPosition(eye); futures[which].arm.el.getWorldPosition(elb);
        rig.worldToLocal(eye); rig.worldToLocal(elb);
        mid.copy(eye).add(elb).multiplyScalar(0.5); beam.position.copy(mid);
        beam.quaternion.setFromUnitVectors(up, v.copy(elb).sub(eye).normalize()); beam.scale.set(1, eye.distanceTo(elb), 1);
        const g = look * on * (0.7 + 0.3 * Math.sin(tt * 18));
        if (which === 2) beamMat.color.setRGB(0.1 * g, 0.5 * g, 0.32 * g); else beamMat.color.setRGB(0.12 * g, 0.32 * g, 0.55 * g);
      }
      state.phase = k < 0.42 ? 1 : k < 0.78 ? 2 : 3;
      state.act = act;
    },
  };
}
