// Arjas: progressive enhancement only. With scripting off, under reduced motion, on narrow screens, or on screens too
// short to hold the stage, the film is a plain sequence and the atlas shows its final state, every task inked; the pinned
// notes simply sit at the top of their rows.

const root = document.documentElement;
const film = document.querySelector('[data-film]');
const stage = film && film.querySelector('.film__stage');
const figure = film && film.querySelector('.atlas__fig');
const steps = film ? [...film.querySelectorAll('.film__steps > span')] : [];
const index = film ? [...film.querySelectorAll('.film__index [data-goto]')] : [];
const fills = index.map((b) => b.querySelector('.film__bar i'));
const scenes = film ? [...film.querySelectorAll('.scene')] : [];
const N = Math.max(1, scenes.length - 1); // the last scene's number; the film runs from 0 to N
// The film is a laptop film (client direction): motion allowed, two tracks, and room for the stage.
const wants = matchMedia('(prefers-reduced-motion: no-preference) and (min-width: 68.0625rem) and (min-height: 40rem)');

const filmOnNow = () => root.classList.contains('film-on');
const sceneOf = (n) => film.querySelector(`.scene[data-n="${n}"]`);
const headingOf = (n) => { const s = sceneOf(n); return s && s.querySelector('h1, h2'); };

// Each scene's heading is where focus lands when the film moves on without the visitor tabbing there.
if (film) film.querySelectorAll('.scene h1, .scene h2').forEach((h) => h.setAttribute('tabindex', '-1'));

// For analytics.js (nothing is sent from here): each scene change is announced with why it happened. A jump names
// itself (the index, a key, Tab, find in page) until it lands on its scene; anything else is the scroll.
const emit = (type, detail) => document.dispatchEvent(new CustomEvent(`arjas:${type}`, { detail }));
let via = { kind: 'scroll', target: -1, until: 0 };
const markVia = (kind, target) => { via = { kind, target, until: performance.now() + 4000 }; };
function announce(n, from) {
  const kind = performance.now() < via.until ? via.kind : 'scroll';
  if (n === via.target) via.until = 0;
  emit('scene', { scene: n, from, via: kind });
}

function setScene(n) {
  if (!film || film.dataset.scene === String(n)) return;
  const prev = film.dataset.scene === undefined ? null : Number(film.dataset.scene);
  film.dataset.scene = String(n);
  figure.dataset.state = String(n);
  index.forEach((b) => (b.dataset.goto === String(n) ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  // Each scene knows which side of the stage it is on, so its head leaves and arrives the way the visitor scrolls.
  scenes.forEach((s) => { const k = Number(s.dataset.n); s.dataset.pos = k < n ? 'past' : k > n ? 'next' : 'now'; });
  announce(n, prev);
  // Focus never stays behind in a scene that has left the stage.
  const held = document.activeElement && document.activeElement.closest && document.activeElement.closest('.scene');
  if (held && film.contains(held) && held.dataset.n !== String(n)) headingOf(n)?.focus({ preventScroll: true });
}

// Where the film is: how far it has scrolled under its pinned stage, in steps. Every scene holds for one step; the
// scene is worked out from this, so it is right however the visitor arrived (scrolling, a jump, a key).
function filmPos() {
  const step = steps[0].offsetHeight || 1;
  const s = parseFloat(getComputedStyle(stage).top) - film.getBoundingClientRect().top;
  const n = Math.min(steps.length - 1, Math.max(0, Math.floor(s / step)));
  return { s, step, n, p: Math.min(1, Math.max(0, s / step - n)) };
}

// ---------- Scrubbed: tied to the scroll, not to time ----------
// Every moving part has its state laid out across the film (p runs from 0, the hero, to N, the last scene) and the scroll
// position sets where all of them sit: scroll a little and the frontier starts to move; stop, and it holds; scroll back,
// and it retreats. The scene heads are paused Web Animations set from p; the atlas is drawn from p by atlasRender().
const D = 1000;
// Scroll is the clock: the scene heads fade and travel linearly within their windows, so they read the same scrolled
// forward or back; the frontier is on-screen movement (an ease-in-out cubic, the curve of --ease-in-out) between rests.
const canScrub = typeof Element.prototype.animate === 'function';
let scrub = [];
let pending = null; // the scene a smooth jump is heading to

// One property's track over the film from its value at each scene; each change sits in a window of its step.
function track(prop, vals, win) {
  const kf = [{ offset: 0, [prop]: vals[0] }];
  for (let k = 0; k < N; k++) {
    const a = vals[k], b = vals[k + 1];
    if (a === b) continue;
    const [s, e] = win(k);
    kf.push({ offset: (k + s) / N, [prop]: a }, { offset: (k + e) / N, [prop]: b });
  }
  kf.push({ offset: 1, [prop]: vals[N] });
  return kf;
}
const sceneList = () => Array.from({ length: N + 1 }, (_, k) => k);

function cancelScrub() { scrub.forEach((a) => a.cancel()); scrub = []; lastT = -1; }
function buildScrub() {
  cancelScrub();
  const add = (el, prop, vals, win) => {
    const a = el.animate(track(prop, vals, win), { duration: D, fill: 'both' });
    a.pause();
    scrub.push(a);
  };
  // Scene heads: the outgoing head leaves early in the step, the way the visitor scrolls; the next rises in as the
  // frontier moves, so the words and the drawing change together.
  scenes.forEach((sc) => {
    const j = Number(sc.dataset.n);
    const op = sceneList().map((k) => (k === j ? 1 : 0));
    const tf = sceneList().map((k) => `translateY(${k < j ? 16 : k > j ? -16 : 0}px)`);
    // The two windows never overlap, so a stop mid-change never holds two heads on top of each other.
    const win = (k) => (k === j ? [0.06, 0.28] : [0.32, 0.6]);
    const main = sc.querySelector(':scope > .scene__main'), lane = sc.querySelector(':scope > .scene__lane');
    add(main, 'opacity', op, win); add(main, 'transform', tf, win);
    // The lane note stays level with its leader and travels along it, arriving a beat after the head.
    const along = sceneList().map((k) => `translateX(${k < j ? -8 : k > j ? 8 : 0}px)`);
    const later = (k) => (k === j ? [0.06, 0.28] : [0.36, 0.64]);
    add(lane, 'opacity', op, later); add(lane, 'transform', along, later);
  });
}
let lastT = -1;
function scrubTo(p) {
  const q = Math.min(N, Math.max(0, p));
  const t = (q / N) * D;
  if (t !== lastT) { lastT = t; for (const a of scrub) a.currentTime = t; }
  atlasRender(q);
}

// ---------- The atlas ----------
// The field is a grid of 12 columns fitted to the stage; the headline's title block (the cartouche) takes its top left
// corner and the tasks fill the rest, a few of them as double plates (an atlas varies its plates; a field of one size
// reads as an icon sheet). The frontier's origin is the field's lower right corner, at the seam with the lane. Tasks
// are dealt to tiles by their distance from it, in the order the field lists (the work machines already do at scale
// nearest; inspection, repair and craft furthest), so the reach grows from the routine toward judgement.
// The frontier's radius at each scene covers a share of the field (a few tasks on the first screen, about half, most;
// never all); each tile's ink (--t) runs from 0 to 1 while the frontier crosses it, so the reached world grows task by
// task along an arc, never as a bar.
const field = film && film.querySelector('.atlas__field');
const cells = field ? [...field.querySelectorAll('.atlas__cell')] : [];
const order = field ? field.dataset.order.split(' ') : []; // every task once, nearest the origin first
const firstRing = field ? Number(field.dataset.first) || 0 : 0; // how many of them machines already do at scale
const slight = new Set(field ? field.dataset.slight.split(' ') : []); // tasks too slight for a double plate
const reach = field && field.querySelector('.atlas__reach');
const front = reach && reach.querySelector('.atlas__front');
const clip = reach && reach.querySelector('.atlas__clip-path');
const pins = field && field.querySelector('.atlas__pins');
const mark = pins && pins.querySelector('.atlas__pin-mark');
const stillPin = field && field.querySelector('.atlas__cell[data-pin]');
const COLS = 12, MIN_CELL = 52, MAX_ROWS = 14, CART_GAP = 36;
// Of the field within reach at each scene. The frontier never takes in the whole field: the furthest tasks (inspection,
// repair and craft) stay pale at the end, so the last frame reads as reach still advancing, never as a meter filled.
const SHARE = [0.12, 0.5, 0.86];
const pinnedTask = field ? field.dataset.pinned : ''; // the task the lane notes are pinned to
let A = null;
let lastR = -1;
let pinFrame = 0; // the pins' next frame (alignPins, at the end of this file)

// Double plates: spread over the field by a fixed hash, never touching each other, the title block, the pinned task at
// the top right or the frontier's origin; enough of them that the tasks rarely repeat, and at least four.
function plates(rows, cc, cr, free) {
  const want = Math.max(4, Math.ceil((free - order.length) / 3));
  const taken = (r, c) => (r < cr && c < cc) || (r === 0 && c === COLS - 1) || (r >= rows - 2 && c >= COLS - 2);
  const cand = [];
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < COLS - 1; c++) cand.push([r, c, ((r * 2654435761) ^ (c * 40503 + 977)) >>> 0 & 1023]);
  cand.sort((x, y) => x[2] - y[2]);
  const out = [];
  // A clear cell between plates where there is room; on tall windows, where more are needed, they may touch.
  for (const gap of [3, 2]) {
    for (const [r, c] of cand) {
      if (out.length >= want) break;
      if (taken(r, c) || taken(r + 1, c) || taken(r, c + 1) || taken(r + 1, c + 1)) continue;
      if (out.some(([R, C]) => Math.max(Math.abs(R - r), Math.abs(C - c)) < gap)) continue;
      out.push([r, c]);
    }
  }
  return out;
}

// In the film each tile's ink is a real copy of its drawing (the pencil stays a <use>, its tool held off the work), so a
// scroll frame changes a handful of properties on a handful of elements and never an inherited value: the ink is
// revealed by a clip circle that is the frontier itself (centre at the origin, radius R, in the tile's own units), the
// tool and the result move by their own transforms. (Driving the drawing from one inherited number restyled every
// element of every clone, about 0.7ms per tile per frame.)
let clipIds = 0;
function inkOf(tl, id, cell, gw, gh) {
  const svg = tl.el, size = cell * tl.s, k = 74 / size; // the tile's viewBox is 74 units wide, from -5
  if (!svg._clip) {
    const cp = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
    cp.id = `atlas-ink-${++clipIds}`;
    cp.setAttribute('clipPathUnits', 'userSpaceOnUse');
    cp.append(document.createElementNS('http://www.w3.org/2000/svg', 'circle'));
    svg.append(cp);
    svg._clip = cp;
  }
  const circle = svg._clip.firstChild;
  circle.setAttribute('cx', ((gw - tl.c * cell) * k - 5).toFixed(2));
  circle.setAttribute('cy', ((gh - tl.r * cell) * k - 5).toFixed(2));
  circle.setAttribute('r', '0');
  if (svg._ink && svg._inkId !== id) { svg._ink.remove(); svg._ink = null; }
  if (!svg._ink) {
    const g = document.getElementById(`g-${id}`).firstElementChild.cloneNode(true);
    g.setAttribute('class', 'gl g-ink atlas__ink');
    svg.append(g);
    svg._ink = g;
    svg._inkId = id;
    svg._acts = [...g.querySelectorAll('.act')].map((a) => ({ a, x: +a.style.getPropertyValue('--ax') || 0, y: +a.style.getPropertyValue('--ay') || 0, r: +a.style.getPropertyValue('--ar') || 0 }));
    svg._res = [...g.querySelectorAll('.res')];
    svg._grow = [...g.querySelectorAll('.grow')].map((e) => ({ e, mode: e.classList.contains('grow--x') ? 'x' : e.classList.contains('grow--clip') ? 'clip' : 'y' }));
  }
  tl.circle = circle;
  tl.clipped = null;
  tl.k = k;
  tl.pale = svg.querySelector('use.g-pale');
}

function atlasLayout() {
  if (!field) return false;
  const W = field.clientWidth, H = field.clientHeight;
  if (!W || !H) return false;
  const c0 = W / COLS;
  const rows = Math.min(MAX_ROWS, Math.max(6, Math.round(H / c0)));
  const cell = Math.min(c0, H / rows);
  if (cell < MIN_CELL) return false;
  const gw = COLS * cell, gh = rows * cell;
  // The cartouche holds the largest scene head, measured to its text (layout boxes only, so the scrub's transforms never
  // enter the sum), with a clear margin before the first task.
  const gridLeft = field.offsetLeft + W - gw, gridTop = field.offsetTop;
  let needW = 0, needH = 0;
  scenes.forEach((sc) => {
    const m = sc.querySelector(':scope > .scene__main');
    [...m.children].forEach((el) => { needW = Math.max(needW, m.offsetLeft + el.offsetLeft + el.offsetWidth - gridLeft); needH = Math.max(needH, m.offsetTop + el.offsetTop + el.offsetHeight - gridTop); });
  });
  const cc = Math.min(COLS - 3, Math.ceil((needW + CART_GAP) / cell)), cr = Math.min(rows - 2, Math.ceil((needH + CART_GAP) / cell));
  field.style.setProperty('--cell', `${cell.toFixed(3)}px`);
  field.style.setProperty('--rows', String(rows));
  field.style.setProperty('--cc', String(cc));
  field.style.setProperty('--cr', String(cr));
  // The tiles: the plates first, then every free cell, each placed by hand on the grid.
  const big = plates(rows, cc, cr, COLS * rows - cc * cr);
  const used = new Set();
  big.forEach(([r, c]) => [[r, c], [r + 1, c], [r, c + 1], [r + 1, c + 1]].forEach(([y, x]) => used.add(y * COLS + x)));
  const tiles = big.map(([r, c]) => ({ r, c, s: 2 }));
  for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) if (!(r < cr && c < cc) && !used.has(r * COLS + c)) tiles.push({ r, c, s: 1 });
  const live = tiles.slice(0, cells.length).map((tl, i) => {
    const el = cells[i], x = (tl.c + tl.s / 2) * cell, y = (tl.r + tl.s / 2) * cell;
    el.style.gridArea = `${tl.r + 1} / ${tl.c + 1} / span ${tl.s} / span ${tl.s}`;
    el.classList.toggle('atlas__cell--big', tl.s === 2);
    el.toggleAttribute('data-pin', tl.r === 0 && tl.c === COLS - 1);
    return { el, x, y, s: tl.s, r: tl.r, c: tl.c, d: Math.hypot(gw - x, gh - y), t: -1 };
  });
  cells.forEach((el, i) => el.toggleAttribute('hidden', i >= live.length));
  // Deal the tasks by distance from the origin, each once (a plate takes the next task drawn richly enough for its size).
  // Where the field holds more tiles than tasks, each extra tile takes the task (never one of the first ring) whose
  // nearest copy is furthest from it, so a repeat never sits near its twin and no run of tiles reads as a pattern.
  const byD = live.slice().sort((p, q) => p.d - q.d);
  const left = order.filter((g) => g !== pinnedTask);
  const placed = new Map();
  const spare = order.slice(firstRing);
  byD.forEach((tl) => {
    let id;
    if (tl.el.hasAttribute('data-pin')) id = pinnedTask;
    else if (left.length) {
      const j = tl.s === 2 ? Math.max(0, left.findIndex((g, i) => i < 8 && !slight.has(g))) : 0;
      id = left.splice(j, 1)[0];
    } else {
      let far = -1;
      for (const g of spare) {
        if (tl.s === 2 && slight.has(g)) continue;
        const near = Math.min(...placed.get(g).map(([x, y]) => Math.hypot(x - tl.x, y - tl.y)));
        if (near > far + 0.5) { far = near; id = g; }
      }
    }
    placed.set(id, [...(placed.get(id) || []), [tl.x, tl.y]]);
    if (tl.el.dataset.g !== id) {
      tl.el.dataset.g = id;
      tl.el.querySelectorAll('use').forEach((u) => u.setAttribute('href', `#g-${id}`));
    }
    inkOf(tl, id, cell, gw, gh);
  });
  // The frontier: each scene's radius takes in its share of the field; the band is how far a tile's ink is spread.
  const B = 1.05 * cell;
  const reachOf = (tl) => tl.d + (tl.s * B) / 2;
  const radius = (share) => reachOf(byD[Math.min(byD.length - 1, Math.max(0, Math.round(share * byD.length) - 1))]);
  const R = SHARE.slice(0, N + 1).map(radius);
  const f1 = (n) => n.toFixed(1);
  reach.setAttribute('viewBox', `0 0 ${f1(gw)} ${f1(gh)}`);
  clip.setAttribute('d', `M0 0H${f1(gw)}V${f1(gh)}H0Z M0 0H${f1(cc * cell)}V${f1(cr * cell)}H0Z`);
  // The lane notes' pin: a marker on the top right task, its leader across the seam; each note sits level with it.
  const pinned = live.find((tl) => tl.el.hasAttribute('data-pin'));
  const py = cell / 2, px = gw - cell * 0.3, lane = parseFloat(getComputedStyle(scenes[0].querySelector('.scene__lane')).paddingLeft) || 40;
  pins.setAttribute('viewBox', `0 0 ${f1(gw)} ${f1(gh)}`);
  pins.querySelector('.atlas__pin-halo').setAttribute('d', `M${f1(px)} ${f1(py)}H${f1(gw)}`);
  pins.querySelector('.atlas__pin-ink').setAttribute('d', `M${f1(px)} ${f1(py)}H${f1(gw)}`);
  pins.querySelector('.atlas__pin-lane').setAttribute('d', `M${f1(gw)} ${f1(py)}H${f1(gw + lane - 12)}`);
  mark.setAttribute('x', f1(px - 3.5));
  mark.setAttribute('y', f1(py - 3.5));
  scenes.forEach((sc) => {
    const ln = sc.querySelector(':scope > .scene__lane'), note = ln && ln.querySelector('.note');
    if (!note) return;
    ln.style.setProperty('--pin-dy', '0px');
    const lh = parseFloat(getComputedStyle(note).lineHeight) || 28;
    ln.style.setProperty('--pin-dy', `${f1(Math.max(0, gridTop + py - lh / 2 - (ln.offsetTop + note.offsetTop)))}px`);
  });
  A = { live, R, B, gw, gh, pinned };
  lastR = -1;
  return true;
}
function atlasClear() {
  A = null;
  if (!field) return;
  ['--cell', '--rows', '--cc', '--cr'].forEach((p) => field.style.removeProperty(p));
  cells.forEach((el) => {
    el.removeAttribute('hidden');
    if (el._ink) { el._ink.remove(); el._ink = null; el._inkId = null; }
    el.querySelector('use.g-pale')?.style.removeProperty('opacity');
    el.style.removeProperty('grid-area');
    el.classList.remove('atlas__cell--big');
    el.toggleAttribute('data-pin', el === stillPin);
  });
  scenes.forEach((sc) => sc.querySelector(':scope > .scene__lane')?.style.removeProperty('--pin-dy'));
  queuePins();
}
const clamp01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x);
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
function atlasRender(p) {
  if (!A) return;
  // The frontier rests at each scene for the first and last 6% of its step, so a scene can be read where it stops.
  const last = A.R.length - 1, k = Math.min(last - 1, Math.floor(p)), f = p - k;
  const R = p >= last ? A.R[last] : A.R[k] + (A.R[k + 1] - A.R[k]) * inOut(Math.min(1, Math.max(0, (f - 0.06) / 0.88)));
  if (Math.abs(R - lastR) < 0.15) return;
  lastR = R;
  const { gw, gh, B } = A;
  front.setAttribute('d', `M${(gw - R).toFixed(1)} ${gh.toFixed(1)}A${R.toFixed(1)} ${R.toFixed(1)} 0 0 1 ${gw.toFixed(1)} ${(gh - R).toFixed(1)}`);
  front.style.strokeDashoffset = `${((((9 - (Math.PI * R) / 4) % 31) + 31) % 31).toFixed(2)}px`; // a long dash (18 of a 31 pattern) centred at mid-arc
  for (const c of A.live) {
    const band = B * c.s;
    const t = Math.round(smooth((R - c.d + band / 2) / band) * 500) / 500;
    if (t === c.t) continue;
    c.t = t;
    const svg = c.el;
    // The ink sits exactly behind the frontier; the pencil lifts in the second half; the tool decelerates onto the work
    // (an ease-out cubic over its window); the result follows.
    if (t > 0 && t < 1) { c.circle.setAttribute('r', (R * c.k).toFixed(1)); if (!c.clipped) { svg._ink.setAttribute('clip-path', `url(#${svg._clip.id})`); c.clipped = true; } } else if (c.clipped !== false) { svg._ink.removeAttribute('clip-path'); c.clipped = false; }
    svg._ink.style.visibility = t <= 0 ? 'hidden' : '';
    c.pale.style.opacity = String(1 - clamp01((t - 0.5) / 0.5));
    const ta = 1 - (1 - clamp01((t - 0.08) / 0.62)) ** 3, u = 1 - ta;
    for (const a of svg._acts) a.a.style.transform = u ? `translate(${(u * a.x).toFixed(2)}px, ${(u * a.y).toFixed(2)}px) rotate(${(u * a.r).toFixed(1)}deg)` : 'none';
    const tr = clamp01((t - 0.6) / 0.4);
    for (const e of svg._res) e.style.opacity = String(tr);
    for (const g of svg._grow) {
      if (g.mode === 'clip') g.e.style.clipPath = `inset(0 ${((1 - ta) * 100).toFixed(1)}% 0 0)`;
      else g.e.style.transform = g.mode === 'x' ? `scale(${ta.toFixed(3)}, 1)` : `scale(1, ${ta.toFixed(3)})`;
    }
  }
  if (A.pinned) {
    const fill = clamp01((A.pinned.t - 0.45) / 0.3);
    mark.style.setProperty('--reach', fill.toFixed(2));
    pins.classList.toggle('is-reached', fill >= 0.5); // forced colours only
  }
}

let raf = 0;
function tick() {
  raf = 0;
  if (!filmOnNow()) return;
  const { s, step } = filmPos();
  const p = Math.min(steps.length, Math.max(0, s / step));
  if (pending !== null && Math.abs(p - pending) < 0.01) pending = null;
  scrubTo(p);
  const n = Math.min(N, Math.floor(p + 0.7));
  setScene(n);
  // Index bars mark the scenes reached (state, not a meter: the film's position is the frontier's, not a bar's).
  fills.forEach((el, i) => { if (el) el.style.transform = `scaleX(${i <= n ? 1 : 0})`; });
}
const queueTick = () => { if (!raf) raf = requestAnimationFrame(tick); };
// Where the film is, in steps (0 is the hero, N the last scene), for analytics.js to read; null when the film is off.
if (film && steps.length) window.arjasFilm = { progress: () => (filmOnNow() ? (({ s, step }) => s / step)(filmPos()) : null), scenes: N + 1 };

// The film switches on scrubbed: its parts follow the scroll from the first frame, so nothing plays by itself on load.
function filmOn() {
  root.classList.add('film-on');
  if (!canScrub || !atlasLayout()) { filmOff(); return; }
  delete film.dataset.scene;
  buildScrub();
  tick();
}
function filmOff() {
  cancelScrub();
  root.classList.remove('film-on');
  atlasClear();
  if (!film) return;
  delete film.dataset.scene;
  delete figure.dataset.state;
  index.forEach((b) => b.removeAttribute('aria-current'));
  fills.forEach((el) => { if (el) el.style.removeProperty('transform'); });
}

// When the film gives way mid-read (a resize, a setting), the reader keeps their place: the scene on stage becomes the
// scene in view.
function dropFilm() {
  const n = filmOnNow() && film.dataset.scene ? Number(film.dataset.scene) : 0;
  const inFilm = filmOnNow() && film.getBoundingClientRect().bottom > innerHeight / 2;
  filmOff();
  if (n > 0 && inFilm) sceneOf(n)?.querySelector('.scene__main')?.scrollIntoView({ block: 'start' });
}
// A resize keeps the film (and the scene, and focus) where it is; it only re-fits, or gives way when it no longer fits.
// A re-fit draws in the same frame, so the ink never blinks out between the layout and the next scroll frame.
const refit = () => { if (atlasLayout()) { lastT = -1; tick(); } else dropFilm(); };
const sync = () => {
  if (!wants.matches) { dropFilm(); return; }
  if (filmOnNow()) { refit(); return; }
  filmOn();
};
if (film && stage && figure && steps.length) {
  sync();
  wants.addEventListener('change', sync);
  let t = 0;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(sync, 150); }, { passive: true });
  window.addEventListener('scroll', queueTick, { passive: true });
  // Larger text or wider spacing can grow the scene heads (and the late web font can reflow them): the cartouche re-fits
  // to them, or the film gives way to the sequence.
  if ('ResizeObserver' in window) {
    let f = 0;
    const recheck = () => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { if (filmOnNow()) refit(); }); };
    const heads = new ResizeObserver(recheck);
    film.querySelectorAll('.scene > .scene__main > *').forEach((el) => heads.observe(el));
  }
}

// In the film, scenes share one stage, so jump to a scene's scroll position instead of its element. A jump on screen
// scrolls smoothly, so the frontier moves on the way; from off screen it lands at once.
function scrollToScene(n) {
  const { s, step } = filmPos();
  const r = film.getBoundingClientRect();
  const offscreen = r.bottom <= 0 || r.top >= innerHeight;
  pending = offscreen ? null : n;
  window.scrollTo({ top: Math.max(0, window.scrollY - s + n * step), behavior: offscreen ? 'auto' : 'smooth' });
  queueTick();
}
// A smooth jump that ends, or that the visitor takes over with the wheel or a touch, leaves no target behind.
const forgetJump = () => { pending = null; };
window.addEventListener('scrollend', forgetJump);
window.addEventListener('wheel', forgetJump, { passive: true });
window.addEventListener('touchstart', forgetJump, { passive: true });
// Paging keys (Page Down, Page Up, Space) step through the film one scene at a time, so none is skipped; past the last
// scene, or before the first, they page as usual.
document.addEventListener('keydown', (e) => {
  if (!filmOnNow() || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const fwd = e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey);
  const back = e.key === 'PageUp' || (e.key === ' ' && e.shiftKey);
  if (!fwd && !back) return;
  // Space activates a focused control and types in a field; the page keys never do, so they step the film from anywhere
  // but a field.
  if (e.target.closest && e.target.closest(e.key === ' ' ? 'a, button, input, textarea, select, summary, [contenteditable]' : 'input, textarea, select, [contenteditable]')) return;
  const { s, step } = filmPos();
  if (s < 0 || s >= steps.length * step) return;
  // Count from where a smooth jump is heading, so quick presses keep stepping on.
  const cur = pending ?? Math.round(s / step);
  const page = (to, direction) => { e.preventDefault(); markVia('keyboard', to); emit('key', { direction, scene: to }); scrollToScene(to); };
  if (fwd && cur < N) page(cur + 1, 'forward');
  else if (back && cur > 0) page(cur - 1, 'back');
});
// A jump already under way keeps its name when focus or a selection follows it onto the same scene.
const markUnlessJumping = (kind, n) => { if (!(performance.now() < via.until && via.target === n)) markVia(kind, n); };
document.addEventListener('click', (e) => {
  if (!filmOnNow()) return;
  const go = e.target.closest('.film__index [data-goto]');
  if (!go) return;
  const target = Number(go.dataset.goto);
  markVia('index', target);
  emit('index', { target, current: Number(film.dataset.scene || 0) });
  scrollToScene(target);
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
function queuePins() { cancelAnimationFrame(pinFrame); pinFrame = requestAnimationFrame(alignPins); }
alignPins();
if ('ResizeObserver' in window) {
  const ro = new ResizeObserver(queuePins);
  document.querySelectorAll('[data-pin-to]').forEach((el) => { const fig = el.closest('section')?.querySelector('figure'); if (fig) ro.observe(fig); });
}
window.addEventListener('load', queuePins);
window.addEventListener('resize', queuePins, { passive: true });
