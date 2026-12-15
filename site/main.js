// Arjas: progressive enhancement only. With scripting off, under reduced motion, or below laptop size, the hero is a
// still: the headline, the lane line, and the drawing in its final state with the expert's reasons listed beside it.

const root = document.documentElement;
const film = document.querySelector('[data-film]');
const stage = film && film.querySelector('.film__stage');
const figure = film && film.querySelector('.tf');
const steps = film ? [...film.querySelectorAll('.film__steps > span')] : [];
const index = film ? [...film.querySelectorAll('.film__index [data-goto]')] : [];
const fills = index.map((b) => b.querySelector('.film__bar i'));
const scenes = film ? [...film.querySelectorAll('.scene')] : [];
const N = Math.max(1, steps.length - 1); // the last scene's number
// Laptops only for now (client change, 15 Dec 2026): smaller screens, short windows and reduced motion get the still.
const wants = matchMedia('(prefers-reduced-motion: no-preference) and (min-width: 68.0625rem) and (min-height: 40rem)');

const filmOnNow = () => root.classList.contains('film-on');
const sceneOf = (n) => film.querySelector(`.scene[data-n="${n}"]`);
const headingOf = (n) => { const s = sceneOf(n); return s && s.querySelector('h1, h2'); };

// Each scene's heading is where focus lands when the film moves on without the visitor tabbing there.
if (film) film.querySelectorAll('.scene h1, .scene h2').forEach((h) => h.setAttribute('tabindex', '-1'));

function setScene(n, quiet = false) {
  if (!film || film.dataset.scene === String(n)) return;
  const prev = film.dataset.scene === undefined ? null : Number(film.dataset.scene);
  film.dataset.scene = String(n);
  figure.dataset.state = String(n);
  index.forEach((b) => (b.dataset.goto === String(n) ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  // Each scene knows which side of the stage it is on.
  scenes.forEach((s) => { const k = Number(s.dataset.n); s.dataset.pos = k < n ? 'past' : k > n ? 'next' : 'now'; });
  announce(n, prev);
  if (quiet) return;
  // Focus never stays behind in a scene that has left the stage.
  const held = document.activeElement && document.activeElement.closest && document.activeElement.closest('.scene');
  if (held && film.contains(held) && held.dataset.n !== String(n)) headingOf(n)?.focus({ preventScroll: true });
}

// Where the film is: how far it has scrolled under its pinned stage, in steps. Every scene holds for one step; the scene
// is worked out from this, so it is right however the visitor arrived (scrolling, a jump, a link, a key).
function filmPos() {
  const step = steps[0].offsetHeight || 1;
  const s = parseFloat(getComputedStyle(stage).top) - film.getBoundingClientRect().top;
  const n = Math.min(steps.length - 1, Math.max(0, Math.floor(s / step)));
  return { s, step, n, p: Math.min(1, Math.max(0, s / step - n)) };
}

// ---------- Scrubbed morphs ----------
// The film is tied to the scroll, not to time: every part of the stage is a paused animation laid out across the film
// (p runs from 0, the hero, to N, the last scene), and the scroll position sets where all of them sit. Scroll a little
// and the next scene starts to form; stop, and it holds mid-change; scroll back, and it plays in reverse.
const D = 1000;
const IO = 'cubic-bezier(0.65, 0, 0.35, 1)'; // --ease-in-out: a scrubbed change is on-screen movement
const canScrub = typeof Element.prototype.animate === 'function';
let scrub = [];
let pending = null; // the scene a smooth jump is heading to

// For analytics.js (nothing is sent from here): each scene change is announced with why it happened. A jump names
// itself (the index, a key, a link, Tab, find in page) until it lands on its scene; anything else is the scroll.
const emit = (type, detail) => document.dispatchEvent(new CustomEvent(`arjas:${type}`, { detail }));
let via = { kind: 'scroll', target: -1, until: 0 };
const markVia = (kind, target) => { via = { kind, target, until: performance.now() + 4000 }; };
function announce(n, from) {
  const kind = performance.now() < via.until ? via.kind : 'scroll';
  if (n === via.target) via.until = 0;
  emit('scene', { scene: n, from, via: kind });
}

// One property's track over the film from its value at each scene; each change sits in a window of its step.
function track(prop, vals, win) {
  const kf = [{ offset: 0, [prop]: vals[0] }];
  for (let k = 0; k < N; k++) {
    const a = vals[k], b = vals[k + 1];
    if (a === b) continue;
    const [s, e] = win(k, a, b);
    kf.push({ offset: (k + s) / N, [prop]: a, easing: IO }, { offset: (k + e) / N, [prop]: b });
  }
  kf.push({ offset: 1, [prop]: vals[N] });
  return kf;
}
const each = (f) => Array.from({ length: N + 1 }, (_, k) => f(k));

function cancelScrub() { scrub.forEach((a) => a.cancel()); scrub = []; lastT = -1; }
function buildScrub() {
  cancelScrub();
  const add = (el, prop, vals, win) => {
    if (!el) return;
    const a = el.animate(track(prop, vals, win), { duration: D, fill: 'both' });
    a.pause();
    scrub.push(a);
  };
  // Scene heads: the one on stage leaves the way you scroll, then the next rises in.
  scenes.forEach((sc) => {
    const j = Number(sc.dataset.n);
    const op = each((k) => (k === j ? 1 : 0));
    const tf = each((k) => `translateY(${k < j ? 16 : k > j ? -16 : 0}px)`);
    const win = (k) => (k === j ? [0.18, 0.38] : [0.42, 0.66]); // the rests are kept clear (see T)
    sc.querySelectorAll(':scope > .scene__main, :scope > .scene__lane').forEach((el) => { add(el, 'opacity', op, win); add(el, 'transform', tf, win); });
  });
  // The drawing and the reasons: one renderer on the same clock (it takes the paused animations' time), so it scrubs,
  // holds and reverses exactly as the heads do.
  scrub.push({ set currentTime(t) { drawAt((t / D) * N); }, cancel() {} });
}
let lastT = -1;
const scrubTo = (p) => { const t = (Math.min(N, Math.max(0, p)) / N) * D; if (t === lastT) return; lastT = t; for (const a of scrub) a.currentTime = t; };

let raf = 0;
function tick() {
  raf = 0;
  if (!filmOnNow()) return;
  const { s, step } = filmPos();
  const p = Math.min(N, Math.max(0, s / step));
  if (pending !== null && Math.abs(p - pending) < 0.01) pending = null;
  scrubTo(p);
  setScene(Math.min(N, Math.floor(p + 0.5)));
  // Index bars fill as the film plays: each scene's bar fills on the way to it.
  fills.forEach((el, i) => { if (el) el.style.transform = `scaleX(${i === 0 ? 1 : Math.min(1, Math.max(0, p - (i - 1))).toFixed(3)})`; });
}
const queueTick = () => { if (!raf) raf = requestAnimationFrame(tick); };
// Where the film is, in steps (0 is the hero, N the last scene), for analytics.js to read; null when the film is off.
if (film && steps.length) window.arjasFilm = { progress: () => (filmOnNow() ? (({ s, step }) => s / step)(filmPos()) : null), last: N };

// ---------- The Transfer: a hand drawn as a plate becomes a robot hand; the reasons cross into it ----------
// The drawing (tools/variants/transfer/figure.mjs) carries both looks: each morphing line lists its points as the hand
// (data-h) and as the robot (data-r), with a timing per point (data-c, 0 at the forearm, 1 at the fingertips). The change
// travels along the arm: each point turns when the front passes it, so the forearm becomes a housing first and the
// fingertips last. Hand details (nails, creases) are drawn out just before the front reaches them; robot details
// (actuators, pads) are drawn in just after. The reasons live in the figure's caption: in the film they are laid over
// the stage twice, once in the lane's colours (shown right of the seam) and once in the paper's (shown left of it), so a
// reason crossing the seam changes colour exactly at the edge, as the lane's notes do.
const SPREAD = 0.58; // how much of the change is the front travelling (the rest is each point's own turn)
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const win = (p, a, b) => clamp01((p - a) / (b - a));
// Scene windows on the film's clock (p): the reasons arrive (0 to 1); the hand becomes the robot and the reasons are
// left behind (1 to 2); the reasons cross and attach (2 to 3).
// Each scene rests for about a third of a step around its own position (p within 0.18 of a whole number), so a visitor who
// stops near a scene sees it settled, not mid-change.
const T = { cam01: [0.18, 0.6], notesIn: [0.4, 0.82], detach: [1.18, 1.4], morph: [1.2, 1.8], cam23: [2.18, 2.56], cross: [2.3, 2.82] };
const TF = figure && (() => {
  const parse = (s) => Float32Array.from(s.trim().split(/[\s,]+/), Number);
  return {
    svg: figure.querySelector('.tf__svg'),
    art: figure.querySelector('.tf__art'),
    cap: figure.querySelector('.tf__cap'),
    lines: [...figure.querySelectorAll('.tf-front, .tf-back')].map((el) => ({ el, h: parse(el.dataset.h), r: parse(el.dataset.r), c: parse(el.dataset.c), m: -1 })),
    hd: [...figure.querySelectorAll('.tf-h')].map((el) => ({ el, c: +el.dataset.c, v: -1 })),
    rd: [...figure.querySelectorAll('.tf-r')].map((el) => ({ el, c: +el.dataset.c, v: -1, fill: el.classList.contains('tf-r--housing') })),
    fade: [...figure.querySelectorAll('.tf-fade')].map((el) => ({ el, c: +el.dataset.c, v: -1 })),
    joints: new Map([...figure.querySelectorAll('.tf-joint')].map((el) => {
      const [x, y] = el.getAttribute('transform').match(/-?[\d.]+/g).map(Number);
      return [el.dataset.joint, { el, x, y, r: +el.dataset.r, c: +el.dataset.c }];
    })),
  };
})();
let L = null; // the layout: where each joint and each reason sits on the stage, in px

// The morph at progress m (0 the hand, 1 the robot).
function morphTo(m) {
  for (const ln of TF.lines) {
    if (ln.m === m) continue;
    ln.m = m;
    const { h, r, c } = ln;
    let d = '';
    const dp = m <= 0 || m >= 1 ? 2 : 1; // at rest, the exact points; mid-change, shorter strings (cheaper each frame)
    for (let i = 0, j = 0; i < c.length; i++, j += 2) {
      const k = ease(clamp01((m - c[i] * SPREAD) / (1 - SPREAD)));
      d += `${i ? 'L' : 'M'}${(h[j] + (r[j] - h[j]) * k).toFixed(dp)} ${(h[j + 1] + (r[j + 1] - h[j + 1]) * k).toFixed(dp)}`;
    }
    ln.el.setAttribute('d', `${d}Z`);
  }
  // Each detail's own progress: where the front is when it reaches the detail.
  const at = (c) => clamp01((m - c * SPREAD) / (1 - SPREAD));
  // a finished line drops its dash pattern, so a closed shape has no seam where the dash meets itself
  for (const x of TF.hd) { const v = clamp01(at(x.c) / 0.45); if (v !== x.v) { x.v = v; x.el.style.strokeDasharray = v <= 0 ? 'none' : ''; x.el.style.strokeDashoffset = (-v).toFixed(3); x.el.style.visibility = v >= 0.9 ? 'hidden' : ''; } } // gone before a short line shrinks to a dot
  for (const x of TF.fade) { const v = clamp01(at(x.c) / 0.5); if (v !== x.v) { x.v = v; x.el.style.opacity = (1 - v).toFixed(3); } }
  for (const x of TF.rd) {
    const v = clamp01((at(x.c) - 0.5) / 0.5);
    if (v === x.v) continue;
    x.v = v;
    x.el.style.strokeDashoffset = (1 - ease(v)).toFixed(3);
    x.el.style.strokeDasharray = v >= 1 ? 'none' : '';
    x.el.style.visibility = v <= 0 ? 'hidden' : '';
    if (x.fill) x.el.style.fillOpacity = clamp01((v - 0.7) / 0.3).toFixed(3);
  }
}

// The camera: where the drawing sits at film position p (scene 0 large beside the headline; scenes 1 and 2 risen under
// the shorter heads; scene 3 smaller and to the left, leaving room beside the actuators for the reasons).
const camAt = (p) => {
  const k01 = ease(win(p, ...T.cam01)), k23 = ease(win(p, ...T.cam23));
  const [c0, c1, c3] = L.cams;
  const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, s: a.s + (b.s - a.s) * k });
  return mix(mix(c0, c1, k01), c3, k23);
};
// A point of the drawing (mm, turned) on the stage under a camera.
const onStage = (cam, q) => ({ x: cam.x + (q.x - L.vb.x) * cam.s, y: cam.y + (q.y - L.vb.y) * cam.s });

// A leader segment: a 2px bar placed by transform alone (translate, turn, stretch), so drawing it costs no repaint.
const LEAD = 100; // the bar's own length in px, stretched to fit
function seg(el, x0, y0, x1, y1) {
  const l = Math.hypot(x1 - x0, y1 - y0);
  if (l < 0.5) { if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden'; return; }
  el.style.visibility = '';
  el.style.transform = `translate(${x0.toFixed(1)}px, ${y0.toFixed(1)}px) rotate(${Math.atan2(y1 - y0, x1 - x0).toFixed(4)}rad) scaleX(${(l / LEAD).toFixed(4)})`;
}

// The reasons at film position p.
function notesTo(p, cam) {
  const inP = win(p, ...T.notesIn), det = win(p, ...T.detach), m = win(p, ...T.morph);
  const k = L.notes.length;
  L.notes.forEach((n, i) => {
    // arriving: the leader runs out from the reason to its joint, then the words come in
    const lead = ease(win(inP, i * 0.12, i * 0.12 + 0.5)), words = ease(win(inP, i * 0.12 + 0.28, i * 0.12 + 0.76));
    // crossing: each reason in turn
    const c0 = T.cross[0] + i * 0.06, c1 = T.cross[1] - (k - 1 - i) * 0.06;
    const x = ease(win(p, c0, c1));
    const px = n.lane.x + (n.end.x - n.lane.x) * x, py = n.lane.y + (n.end.y - n.lane.y) * x;
    const j = onStage(cam, n.q);
    // the joint's edge: the plate's number, growing to the actuator's housing as the change passes it
    const turned = ease(clamp01((m - n.c * SPREAD) / (1 - SPREAD)));
    const jr = n.r0 + (n.r * cam.s + 3 - n.r0) * turned;
    const ay = py + n.lineY, ax = px - 10, shelf = ax - 16; // the leader meets the reason at its first line
    const dx = shelf - j.x, dy = ay - j.y, dl = Math.hypot(dx, dy) || 1;
    const sx = j.x + (dx / dl) * jr, sy = j.y + (dy / dl) * jr;

    // the visible part, from the reason back towards the joint: drawn in; cut back to the seam while the robot copies the
    // motion (the reasons stay with the expert); whole again as the reason crosses
    const len1 = Math.hypot(shelf - sx, ay - sy), len = len1 + 16;
    const seamAt = clamp01((L.seam - sx) / Math.max(1, shelf - sx)) * (len1 / len);
    const back = det * (1 - ease(win(p, c0 - 0.06, c0 + 0.16)));
    const from = Math.max(1 - lead, back * seamAt);
    const op = (words * (1 - 0.4 * back)).toFixed(3);
    for (const lay of L.layers) {
      const el = lay.notes[i], ld = lay.leads[i];
      el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
      el.style.opacity = op;
      // the visible part, measured back from the reason: the shelf first, then the run towards the joint
      const vis = lead > 0.03 ? (1 - from) * len : 0; // no stray end before the line has length
      const v2 = Math.min(16, vis), v1 = Math.max(0, vis - 16), t = v1 / Math.max(1, len1);
      seg(ld[1], ax - v2, ay, ax, ay);
      seg(ld[0], shelf + (sx - shelf) * t, ay + (sy - ay) * t, shelf, ay);
    }
  });
}

function drawAt(p) {
  if (!L) return;
  const cam = camAt(p);
  TF.art.style.transform = `translate(${cam.x.toFixed(1)}px, ${cam.y.toFixed(1)}px) scale(${(cam.s / L.cams[0].s).toFixed(4)})`;
  morphTo(win(p, ...T.morph));
  notesTo(p, cam);
}

// ---------- Fitting the drawing to the stage ----------
// Three camera positions, measured from the stage: scene 0, the hand large beside and under the headline, its fingertips
// near the seam, the forearm running off the stage's foot; scenes 1 and 2, the same size, risen under the shorter heads;
// scene 3, smaller and to the left, so each reason has room to land beside its actuator. Below a scale where the plate's
// numbers would drop under 12px, the still is the better page.
const MIN_S = 3.6; // px per mm: joint numbers are 3.1 mm high
function fit() {
  const sb = stage.getBoundingClientRect();
  if (!sb.width || !sb.height) return false;
  const laneEl = scenes[0].querySelector('.scene__lane');
  const seam = laneEl.getBoundingClientRect().left - sb.left;
  const left = scenes[0].querySelector('.scene__main').getBoundingClientRect().left - sb.left;
  const headOf = (n) => sceneOf(n).querySelector('.scene__main').getBoundingClientRect().height + parseFloat(getComputedStyle(stage).paddingTop);
  const vb = TF.svg.viewBox.baseVal;
  const B = JSON.parse(TF.svg.dataset.frame); // the hand without the forearm (mm, turned)
  const H = sb.height, bw = B.x1 - B.x0, bh = B.y1 - B.y0;
  // scene 0: as large as the room beside the seam allows; the top of the hand just under the headline's last line
  const s0 = Math.min(5.4, (seam - 72 - left) / bw, (H - 24) / (bh * 0.9));
  const top0 = Math.max(headOf(0) - 34, 24);
  const cam0 = { s: s0, x: seam - 72 - (B.x1 - vb.x) * s0, y: top0 - (B.y0 - vb.y) * s0 };
  // scenes 1 and 2: the same size, under the tallest of their heads
  const top1 = Math.max(headOf(1), headOf(2)) + 28;
  // the whole hand on stage, every numbered joint in view: smaller if the heads leave too little room
  const s1 = Math.max(MIN_S, Math.min(s0, (H - top1 - 28) / bh));
  const cam1 = { s: s1, x: seam - 72 - (B.x1 - vb.x) * s1, y: top1 - (B.y0 - vb.y) * s1 };
  // scene 3: room for the reasons between the fingertips and the seam
  const corridor = 19 * 16 + 48;
  const s3 = Math.min(s0, (seam - corridor - Math.max(0, left - 160) + 24) / bw, (H - headOf(3) - 40) / bh);
  const top3 = headOf(3) + 28;
  let cam3 = { s: s3, x: seam - corridor - (B.x1 - vb.x) * s3, y: top3 - (B.y0 - vb.y) * s3 };
  // the wrist's housing stays on stage
  const j1 = TF.joints.get('1');
  for (let i = 0; i < 12 && cam3.x + (j1.x - vb.x - j1.r) * cam3.s < 12; i++) { const s = cam3.s * 0.96; cam3 = { s, x: seam - corridor - (B.x1 - vb.x) * s, y: top3 - (B.y0 - vb.y) * s }; }
  if (cam3.s < MIN_S) return false;
  figure.style.setProperty('--tf-w', `${(vb.width * s0).toFixed(1)}px`);
  figure.style.setProperty('--seam', `${seam.toFixed(1)}px`);
  TF.svg.style.setProperty('--u', (1 / s0).toFixed(4));
  L = { seam, vb, cams: [cam0, cam1, cam3], layers: L0.layers, notes: [] };
  const indexTop = film.querySelector('.film__index').getBoundingClientRect().top - sb.top;
  // the reasons: in the lane level with their joints (scenes 1 and 2), then beside their actuators (scene 3)
  const items = L0.layers[0].notes;
  const sizes = items.map((el) => ({ h: el.offsetHeight, line: parseFloat(getComputedStyle(el).lineHeight) || 28 }));
  const Jq = items.map((el) => TF.joints.get(el.dataset.joint));
  const laneX = seam + (parseFloat(getComputedStyle(laneEl).paddingLeft) || 40);
  const stack = (cam, minTop, gap) => {
    const order = items.map((_, i) => i).sort((a, b) => onStage(cam, Jq[a]).y - onStage(cam, Jq[b]).y);
    const out = [];
    let y = minTop;
    for (const i of order) { const top = Math.max(y, onStage(cam, Jq[i]).y - sizes[i].line / 2); out[i] = top; y = top + sizes[i].h + gap; }
    // keep the stack on the stage
    const over = y - gap - (indexTop - 24); // clear of the scene index at the foot of the lane
    if (over > 0) out.forEach((t, i) => { out[i] = t - over; });
    return out;
  };
  const laneTops = stack(cam1, 24, 20), endTops = stack(cam3, headOf(3) + 20, 16);
  const endX = seam - corridor + 52;
  L.notes = items.map((el, i) => ({ q: Jq[i], r: Jq[i].r, c: Jq[i].c, r0: 2.75 * cam1.s + 3, lineY: sizes[i].line / 2, lane: { x: laneX, y: laneTops[i] }, end: { x: endX, y: endTops[i] } }));
  return true;
}

// The reasons laid over the stage in two colours (built once per film-on).
let L0 = null;
function buildLayers() {
  const cap = TF.cap;
  const paper = cap.cloneNode(true);
  paper.classList.add('tf__cap--paper');
  paper.setAttribute('aria-hidden', 'true');
  paper.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  cap.after(paper);
  const layers = [cap, paper].map((el) => {
    const svg = document.createElement('div'); // the leaders: two bars each (the run to the joint, the shelf)
    svg.className = 'tf__leaders';
    svg.setAttribute('aria-hidden', 'true');
    const notes = [...el.querySelectorAll('.tf__note')];
    const leads = notes.map(() => [0, 1].map(() => { const b = document.createElement('span'); b.className = 'tf__lead'; b.style.visibility = 'hidden'; svg.append(b); return b; }));
    el.prepend(svg);
    return { el, svg, notes, leads };
  });
  L0 = { layers, paper };
}
function dropLayers() {
  if (!L0) return;
  L0.paper.remove();
  L0.layers[0].svg.remove();
  L0.layers[0].notes.forEach((el) => { el.style.removeProperty('transform'); el.style.removeProperty('opacity'); });
  L0 = null;
  L = null;
}
// Back to the still drawing: the robot, as the markup has it.
function stillDrawing() {
  for (const ln of TF.lines) { ln.m = -1; let d = ''; for (let j = 0; j < ln.r.length; j += 2) d += `${j ? 'L' : 'M'}${ln.r[j].toFixed(2)} ${ln.r[j + 1].toFixed(2)}`; ln.el.setAttribute('d', `${d}Z`); }
  for (const x of [...TF.hd, ...TF.rd, ...TF.fade]) { x.v = -1; ['stroke-dasharray', 'stroke-dashoffset', 'fill-opacity', 'visibility', 'opacity'].forEach((k) => x.el.style.removeProperty(k)); }
}

// The film switches on scrubbed: it follows the scroll from the first frame, so nothing plays by itself on load.
function filmOn() {
  if (!canScrub) return;
  root.classList.add('film-on');
  TF.svg.setAttribute('viewBox', TF.svg.dataset.box); // the film frames the whole drawing; the still, only the hand
  buildLayers();
  if (!fit()) { filmOff(); return; }
  delete film.dataset.scene;
  buildScrub();
  lastT = -1;
  tick();
}

function filmOff() {
  cancelScrub();
  root.classList.remove('film-on');
  if (!film) return;
  delete film.dataset.scene;
  figure.dataset.state = String(N);
  ['--tf-x', '--tf-y', '--tf-w', '--seam'].forEach((p) => figure.style.removeProperty(p));
  dropLayers();
  stillDrawing();
  TF.svg.setAttribute('viewBox', TF.svg.dataset.still);
  requestAnimationFrame(() => alignPins()); // the still pins each reason to its actuator
  scenes.forEach((sc) => sc.querySelectorAll(':scope > *').forEach((el) => el.style.removeProperty('transform')));
  index.forEach((b) => b.removeAttribute('aria-current'));
}

// When the film gives way mid-read (a resize, a setting), the reader keeps their place: the film's foot comes into view.
function dropFilm() {
  const inFilm = filmOnNow() && film.getBoundingClientRect().bottom > innerHeight / 2 && film.getBoundingClientRect().top < 0;
  filmOff();
  if (inFilm) figure.scrollIntoView({ block: 'start' });
}
// A resize keeps the film where it is; it only re-fits, or gives way to the still when it no longer fits.
const sync = () => {
  if (!wants.matches) { if (filmOnNow()) dropFilm(); return; }
  if (filmOnNow()) { if (fit()) { lastT = -1; queueTick(); } else dropFilm(); return; }
  filmOn();
};
if (film && stage && figure && steps.length) {
  sync();
  wants.addEventListener('change', sync);
  let t = 0;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(sync, 150); }, { passive: true });
  window.addEventListener('scroll', queueTick, { passive: true });
  // Larger text or late fonts can grow the scene heads; the drawing re-fits, or the film gives way to the still.
  if ('ResizeObserver' in window) {
    let f = 0;
    const recheck = () => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { if (filmOnNow()) { if (fit()) { lastT = -1; queueTick(); } else dropFilm(); } }); };
    const heads = new ResizeObserver(recheck);
    film.querySelectorAll('.scene > *').forEach((el) => heads.observe(el));
  }
  document.fonts?.ready.then(() => { if (filmOnNow() && fit()) { lastT = -1; queueTick(); } });
}

// In the film, scenes share one stage, so jump to a scene's scroll position instead of its element. A jump on screen
// scrolls smoothly, so the change plays on the way; from off screen it lands at once.
function scrollToScene(n) {
  const { s, step } = filmPos();
  const r = film.getBoundingClientRect();
  const offscreen = r.bottom <= 0 || r.top >= innerHeight;
  const from = Math.round(s / step);
  pending = offscreen ? null : n;
  // across several scenes, land on the one before the target at once, so only the last change plays (never a race)
  if (!offscreen && Math.abs(n - from) > 1) window.scrollTo({ top: Math.max(0, window.scrollY - s + (n - Math.sign(n - from)) * step), behavior: 'auto' });
  const { s: s2 } = filmPos();
  window.scrollTo({ top: Math.max(0, window.scrollY - s2 + n * step), behavior: offscreen ? 'auto' : 'smooth' });
  queueTick();
}
// The visitor taking over (wheel, touch, pointer, arrow keys) cancels a jump in progress, so the next Page Down counts
// from where they are, not from where the jump was going.
['wheel', 'touchstart', 'pointerdown'].forEach((t) => window.addEventListener(t, () => { pending = null; }, { passive: true }));
document.addEventListener('keydown', (e) => { if (/^(Arrow(Up|Down)|Home|End)$/.test(e.key)) pending = null; });
// Paging keys (Page Down, Page Up, Space) step through the film one scene at a time, so none is skipped;
// past the last scene, or before the first, they page as usual.
document.addEventListener('keydown', (e) => {
  if (!filmOnNow() || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const fwd = e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey);
  const back = e.key === 'PageUp' || (e.key === ' ' && e.shiftKey);
  if (!fwd && !back) return;
  if (e.target.closest && e.target.closest('a, button, input, textarea, select, summary, [contenteditable]')) return;
  const { s, step } = filmPos();
  if (s < 0 || s >= steps.length * step) return;
  // Scrubbed, count from where a smooth jump is heading, so quick presses keep stepping on.
  const cur = pending ?? Math.round(s / step);
  const page = (to, direction) => { e.preventDefault(); markVia('keyboard', to); emit('key', { direction, scene: to }); scrollToScene(to); };
  if (fwd && cur < steps.length - 1) page(cur + 1, 'forward');
  else if (back && cur > 0) page(cur - 1, 'back');
});
// A jump already under way keeps its name when focus or a selection follows it onto the same scene.
const markUnlessJumping = (kind, n) => { if (!(performance.now() < via.until && via.target === n)) markVia(kind, n); };
document.addEventListener('click', (e) => {
  if (!filmOnNow()) return;
  const go = e.target.closest('.film__index [data-goto]');
  if (go) {
    const target = Number(go.dataset.goto);
    markVia('index', target);
    emit('index', { target, current: Number(film.dataset.scene || 0) });
    scrollToScene(target);
    return;
  }
});

if (film) {
  // Keyboard: if focus lands in a scene that is not on stage, bring that scene on stage.
  film.addEventListener('focusin', (e) => {
    if (!filmOnNow()) return;
    const s = e.target.closest('.scene');
    if (s && s.dataset.n !== film.dataset.scene) { markUnlessJumping('tab_focus', Number(s.dataset.n)); scrollToScene(Number(s.dataset.n)); }
  });
  // Find in page: a match selected in a scene that is not on stage brings that scene on stage.
  document.addEventListener('selectionchange', () => {
    if (!filmOnNow()) return;
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.anchorNode) return;
    const el = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    const s = el && el.closest('.scene');
    if (s && film.contains(s) && s.dataset.n !== film.dataset.scene) { markUnlessJumping('find_in_page', Number(s.dataset.n)); scrollToScene(Number(s.dataset.n)); }
  });
}

// The masthead marks the section in view.
const navLinks = [...document.querySelectorAll('.masthead__nav a')];
const linkFor = { vision: '#vision', process: '#process', 'why-now': '#why-now' };
if (navLinks.length && 'IntersectionObserver' in window) {
  const nav = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const href = linkFor[e.target.id];
      navLinks.forEach((a) => (a.getAttribute('href') === href ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    }
  }, { rootMargin: '-50% 0px -50% 0px' });
  // The end field has no link of its own: reaching it clears the mark.
  document.querySelectorAll('main section[id], .end-field').forEach((s) => nav.observe(s));
}

// Pins: on two-track widths, move each pinned element so its pin sits level with the point it explains.
// With data-pin-line, also draw the leader from that point to the seam (the lane's left edge, less the pin's ink).
// Measured without resetting (the natural position is the current one less the margin already applied), and written
// only when it changes by a pixel or more, so a pass can never feed the next one.
const twoTracks = matchMedia('(min-width: 68.0625rem)');
function alignPins() {
  document.querySelectorAll('[data-pin-to]').forEach((el) => {
    const section = el.closest('section');
    const line = section && section.querySelector(`.pinline[data-for="${el.dataset.pinKey}"]`);
    const rest = () => { if (el.style.marginTop) el.style.marginTop = ''; if (line) line.hidden = true; };
    if (!twoTracks.matches || el.getClientRects().length === 0 || (filmOnNow() && film.contains(el))) { rest(); return; }
    const anchor = section.querySelector(el.dataset.pinTo);
    if (!anchor || anchor.getClientRects().length === 0) { rest(); return; }
    const a = anchor.getBoundingClientRect();
    const n = el.getBoundingClientRect();
    const applied = parseFloat(el.style.marginTop) || 0;
    const pin = parseFloat(getComputedStyle(el).fontSize) * 0.7;
    const y = a.top + a.height / 2;
    const want = Math.max(0, y - (n.top - applied + pin));
    if (Math.abs(want - applied) >= 1) el.style.marginTop = `${want.toFixed(1)}px`;
    if (!el.hasAttribute('data-pin-line')) return;
    const lane = el.closest('.lane').getBoundingClientRect();
    const box = section.getBoundingClientRect();
    const x0 = el.dataset.pinFrom === 'right' ? a.right + 12 : a.left + a.width / 2;
    const x1 = lane.left - 16;
    if (x1 <= x0) { if (line) line.hidden = true; return; }
    let l = line;
    if (!l) {
      el.dataset.pinKey = el.dataset.pinKey || Math.random().toString(36).slice(2, 8);
      l = document.createElement('span');
      l.className = 'pinline';
      l.dataset.for = el.dataset.pinKey;
      l.setAttribute('aria-hidden', 'true');
      section.append(l);
    }
    l.hidden = false;
    l.style.left = `${x0 - box.left}px`;
    l.style.top = `${y - box.top - 1}px`;
    l.style.width = `${x1 - x0}px`;
  });
}
let pinFrame = 0;
const queuePins = () => { cancelAnimationFrame(pinFrame); pinFrame = requestAnimationFrame(alignPins); };
alignPins();
if ('ResizeObserver' in window) {
  const ro = new ResizeObserver(queuePins);
  document.querySelectorAll('[data-pin-to]').forEach((el) => { const fig = el.closest('section')?.querySelector('figure'); if (fig) ro.observe(fig); });
}
window.addEventListener('load', queuePins);
window.addEventListener('resize', queuePins, { passive: true });
