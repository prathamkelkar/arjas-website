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
// Device modes (DESIGN.md, "The film"): wide on laptops (two tracks: the field beside the lane); stack on portrait phones
// and tablets (the head above, the field, the lane as a band below); split on short landscape windows (the head and the
// band beside the field). Reduced motion, or a window too small for any of them, gets the still.
const motionOK = matchMedia('(prefers-reduced-motion: no-preference)');
const remPx = () => parseFloat(getComputedStyle(root).fontSize) || 16;
function modeNow() {
  if (!motionOK.matches) return null;
  const w = innerWidth, h = innerHeight, r = remPx();
  if (w >= 68.0625 * r) return h >= 40 * r ? 'wide' : null;
  if (w > h) return w >= 34 * r && h >= 21 * r ? 'split' : null; // below 21rem tall the band and the head cannot share a column
  return w >= 20 * r && h >= 30 * r ? 'stack' : null;
}
const modeOf = () => root.dataset.film || 'wide';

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
  cartRender(q);
  legendUpdate(q);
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
let COLS = 12, PIN = [0, 11]; // the field's columns and the pinned task's cell (set per mode by atlasLayout)
const MIN_CELL = 52, MAX_ROWS = 14, CART_GAP = 36;
// Of the field within reach at each scene. The frontier never takes in the whole field: the furthest tasks (inspection,
// repair and craft) stay pale at the end, so the last frame reads as reach still advancing, never as a meter filled.
const SHARE = [0.12, 0.5, 0.86];
const pinnedTask = field ? field.dataset.pinned : ''; // the task the lane notes are pinned to
let A = null;
let lastR = -1;
let pinFrame = 0; // the pins' next frame (alignPins, at the end of this file)

// Double plates: spread over the field by a fixed hash, never touching each other, the title block, the pinned task at
// the top right or the frontier's origin; enough of them that the tasks rarely repeat, and at least four.
function plates(rows, inCart, free) {
  const want = Math.max(4, Math.ceil((free - order.length) / 3));
  const taken = (r, c) => inCart(r, c) || (r === PIN[0] && c === PIN[1]) || (r >= rows - 2 && c >= COLS - 2);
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

// A scene head's extent from the grid's top left corner: its layout boxes (wide), or its text itself (stack), measured
// against the head's own box so the scrub's transforms cancel out.
function headBox(sc, gridLeft, gridTop, tight) {
  const m = sc.querySelector(':scope > .scene__main');
  const mr = tight ? m.getBoundingClientRect() : null;
  let w = 0, h = 0;
  for (const el of m.children) {
    let right, bottom;
    if (tight) {
      const rg = document.createRange();
      rg.selectNodeContents(el);
      const q = rg.getBoundingClientRect();
      if (!q.width || !q.height) continue;
      right = m.offsetLeft + q.right - mr.left; bottom = m.offsetTop + q.bottom - mr.top;
    } else { right = m.offsetLeft + el.offsetLeft + el.offsetWidth; bottom = m.offsetTop + el.offsetTop + el.offsetHeight; }
    w = Math.max(w, right - gridLeft); h = Math.max(h, bottom - gridTop);
  }
  return [w, h];
}

// The title blocks in play at p: a scene's block holds from its rest until its tiles have faded back in (halfway through
// the step out), and the next one from the moment its tiles start to fade out, so the tiles and the frontier agree.
let lastP = 0;
function cartRender(p) {
  lastP = p;
  if (!A) return;
  const k = Math.min(N - 1, Math.floor(p)), f = p >= N ? 1 : p - k, cov = (c, j) => c.cov[Math.min(N, Math.max(0, j))];
  for (const c of A.cond) {
    const a = cov(c, k), b = cov(c, k + 1);
    // a head leaves over 6 to 28% of its step and the next arrives over 32 to 60%: tiles give way before a head
    // arrives and come back once it has gone, so a head never sits on a drawing
    const o = a === b ? (a ? 0 : 1) : a ? smooth((f - 0.28) / 0.22) : 1 - smooth((f - 0.1) / 0.22);
    const v = Math.round(o * 50) / 50;
    if (v === c.o) continue;
    c.o = v;
    c.el.style.opacity = v === 1 ? '' : String(v);
    c.el.style.visibility = v === 0 ? 'hidden' : '';
  }
  const inPlay = [];
  if (f < 0.5) inPlay.push(k);
  if (f > 0.1) inPlay.push(Math.min(N, k + 1));
  const blocks = inPlay.map((j) => A.carts[j]);
  const ck = blocks.map((b) => b.join(',')).join(' ');
  if (ck === A.clipKey) return;
  A.clipKey = ck;
  // the union of the blocks, each anchored at the top left: a staircase, cut from the frontier's layer
  const f1 = (n) => n.toFixed(1);
  let d = '', hMax = 0;
  for (const [cc, cr] of blocks.filter(([cc, cr]) => cc > 0 && cr > 0).sort((x, y) => y[0] - x[0] || y[1] - x[1])) {
    if (cr <= hMax) continue;
    d += `H${f1(cc * A.cell)}V${f1(cr * A.cell)}`;
    hMax = cr;
  }
  const [bc, br] = A.band;
  const bandHole = bc && br ? ` M0 ${f1(A.gh - br * A.cell)}H${f1(bc * A.cell)}V${f1(A.gh)}H0Z` : '';
  clip.setAttribute('d', `M0 0H${f1(A.gw)}V${f1(A.gh)}H0Z${d ? ` M0 0${d}H0Z` : ''}${bandHole}`);
}

// The legend's text holds the height it takes with the longest task names, so the band never changes height as the
// names change (stack and split: the band shares the stage with the field, which would shrink or grow under it
// mid-scroll); the spare room sits under the text, never between the name and its state.
let longest = null;
function legendFit() {
  if (!LG) return;
  const text = LG.name.parentElement;
  text.style.removeProperty('min-height');
  if (modeOf() === 'wide' || !filmOnNow()) return;
  longest = longest || [...document.querySelectorAll('symbol[data-name]')].map((x) => x.dataset.name).sort((p, q) => q.length - p.length).slice(0, 4);
  const cur = LG.name.textContent;
  let h = 0;
  for (const nm of longest) { LG.name.textContent = nm; h = Math.max(h, text.offsetHeight); }
  LG.name.textContent = cur;
  text.style.minHeight = `${h}px`;
}

function atlasLayout() {
  if (!field) return false;
  legendFit();
  const W = field.clientWidth, H = field.clientHeight;
  if (!W || !H) return false;
  // Wide: 12 columns beside the headline's title block. Stack and split: as many columns as keep the glyphs legible
  // (about 62px a cell), the head outside the field, the pinned task at the field's lower left (nearest the band).
  const mode = modeOf(), wide = mode === 'wide';
  COLS = wide ? 12 : Math.max(5, Math.min(mode === 'split' ? 15 : 11, Math.round(W / (mode === 'split' ? 66 : 62))));
  const c0 = W / COLS;
  const rows = wide ? Math.min(MAX_ROWS, Math.max(6, Math.round(H / c0))) : Math.min(12, Math.round(H / c0));
  if (rows < 3) return false;
  const cell = Math.min(c0, H / rows);
  if (cell < (wide ? MIN_CELL : 40)) return false;
  const gw = COLS * cell, gh = rows * cell;
  // The grid's top left corner (wide: the field's top right, beside the lane; stack and split: centred, on the band).
  const gridLeft = field.offsetLeft + (wide ? W - gw : (W - gw) / 2), gridTop = field.offsetTop + (wide ? 0 : H - gh);
  const heads = scenes.map((sc) => headBox(sc, gridLeft, gridTop, !wide));
  // The band's block. On tablets held landscape the field runs the stage's full width and the dark band sits in its lower
  // left corner, cut from the plate like an atlas's legend box (the head's title block is cut from the upper left), so
  // the drawings fill the column between the two instead of a stretch of bare paper. Everywhere else the band lies
  // outside the grid (beside it, below it) and the block is empty.
  let band = [0, 0];
  if (!wide && legendEl) {
    const ln = scenes[0].querySelector(':scope > .scene__lane');
    const bw = legendEl.offsetLeft + legendEl.offsetWidth - gridLeft, bh = gridTop + gh - ln.offsetTop;
    if (bw > 0 && bh > 0 && legendEl.offsetLeft <= gridLeft) band = [Math.min(COLS - 3, Math.ceil((bw + 8) / cell)), Math.min(rows - 1, Math.ceil((bh + 8) / cell))];
  }
  // Same inputs, same layout: the browser's toolbars coming and going on a phone resize the window but not the stage
  // (it is sized in svh), so nothing is re-dealt mid-scroll and a tapped task stays named.
  const key = [mode, W, H, ...band, ...heads.flat().map(Math.round)].join(' ');
  if (A && A.key === key) return true;
  // The title block. Wide: one cartouche holds the largest scene head (layout boxes only, so the scrub's transforms never
  // enter the sum), with a clear margin before the first task. Stack: the field runs up under the heads, and each scene
  // has its own title block, measured to its text, so a short head never leaves a band of empty paper under it; the
  // tiles between one scene's block and the next fade out before that head arrives and back in once it has gone.
  let carts;
  if (wide) {
    const cc = Math.min(COLS - 3, Math.ceil((Math.max(0, ...heads.map((h) => h[0])) + CART_GAP) / cell));
    const cr = Math.min(rows - 2, Math.ceil((Math.max(0, ...heads.map((h) => h[1])) + CART_GAP) / cell));
    carts = heads.map(() => [cc, cr]);
  } else {
    const gap = Math.max(20, 0.35 * cell);
    carts = heads.map(([w, h]) => (w > 0 && h > 0 ? [Math.min(COLS - 1, Math.ceil((w + gap) / cell)), Math.min(rows - 2, Math.ceil((h + gap) / cell))] : [0, 0]));
  }
  const inBand = (r, c) => r >= rows - band[1] && c < band[0];
  const inCart = (j, r, c) => (r < carts[j][1] && c < carts[j][0]) || inBand(r, c);
  const anyCart = (r, c) => carts.some((_, j) => inCart(j, r, c));
  const allCart = (r, c) => carts.every((_, j) => inCart(j, r, c));
  // The pinned task. Wide: the top right, where the lane note's leader starts. Stack and split: chosen once the tiles and
  // the frontier's radii are known (below), so nothing is held for it here.
  PIN = wide ? [0, COLS - 1] : [-1, -1];
  field.style.setProperty('--cell', `${cell.toFixed(3)}px`);
  field.style.setProperty('--cols', String(COLS));
  field.style.setProperty('--rows', String(rows));
  field.style.setProperty('--cc', String(Math.max(...carts.map((k) => k[0]))));
  field.style.setProperty('--cr', String(Math.max(...carts.map((k) => k[1]))));
  // The tiles: the plates first (never in a title block), then every cell some scene leaves free, placed by hand.
  let free = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) if (!allCart(r, c)) free++;
  const big = plates(rows, anyCart, free);
  const used = new Set();
  big.forEach(([r, c]) => [[r, c], [r + 1, c], [r, c + 1], [r + 1, c + 1]].forEach(([y, x]) => used.add(y * COLS + x)));
  const tiles = big.map(([r, c]) => ({ r, c, s: 2, cov: null }));
  for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) {
    if (allCart(r, c) || used.has(r * COLS + c)) continue;
    tiles.push({ r, c, s: 1, cov: anyCart(r, c) ? carts.map((_, j) => inCart(j, r, c)) : null });
  }
  const live = tiles.slice(0, cells.length).map((tl, i) => {
    const el = cells[i], x = (tl.c + tl.s / 2) * cell, y = (tl.r + tl.s / 2) * cell;
    el.style.gridArea = `${tl.r + 1} / ${tl.c + 1} / span ${tl.s} / span ${tl.s}`;
    el.classList.toggle('atlas__cell--big', tl.s === 2);
    el.toggleAttribute('data-pin', tl.r === PIN[0] && tl.c === PIN[1]);
    el.style.removeProperty('opacity');
    el.style.removeProperty('visibility');
    return { el, x, y, s: tl.s, r: tl.r, c: tl.c, d: Math.hypot(gw - x, gh - y), t: -1, cov: tl.cov, o: 1 };
  });
  cells.forEach((el, i) => el.toggleAttribute('hidden', i >= live.length));
  // Deal the tasks by distance from the origin, each once (a plate takes the next task drawn richly enough for its size).
  // Where the field holds more tiles than tasks, each extra tile takes the task (never one of the first ring) whose
  // nearest copy is furthest from it, so a repeat never sits near its twin and no run of tiles reads as a pattern.
  const byD = live.slice().sort((p, q) => p.d - q.d);
  // The frontier: each scene's radius takes in its share of the field; the band is how far a tile's ink is spread.
  const B = 1.05 * cell;
  const reachOf = (tl) => tl.d + (tl.s * B) / 2;
  const radius = (share) => reachOf(byD[Math.min(byD.length - 1, Math.max(0, Math.round(share * byD.length) - 1))]);
  const R = SHARE.slice(0, N + 1).map(radius);
  // Stack and split: the pinned task is a single tile the frontier has not reached in scene 2 (whose Detail A magnifies it
  // as work that needs an expert) and has taken in by scene 3 (a tile is reached once the radius passes its centre), the
  // highest such tile, nearest the right edge, so its ring clears the plate opened over the field's middle; never one a
  // scene's head covers.
  if (!wide) {
    const ok = (tl) => tl.s === 1 && !tl.cov;
    const r2 = R[Math.min(1, R.length - 1)], r3 = R.length > 2 ? R[2] : Infinity, m = 0.12 * cell;
    const top = (p, q) => p.r - q.r || q.c - p.c;
    const pick = live.filter((tl) => ok(tl) && tl.d > r2 + m && tl.d < r3 - m).sort(top)[0]
      || live.filter((tl) => ok(tl) && tl.d > r2 + m).sort((p, q) => p.d - q.d)[0]
      || byD.filter(ok).pop();
    PIN = pick ? [pick.r, pick.c] : [rows - 1, 0];
    live.forEach((tl) => tl.el.toggleAttribute('data-pin', tl === pick));
  }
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
  const f1 = (n) => n.toFixed(1);
  reach.setAttribute('viewBox', `0 0 ${f1(gw)} ${f1(gh)}`);
  // The frontier is drawn under no title block (its clip is set per frame from the blocks in play, in cartRender).
  // The lane notes' pin: a marker on the top right task, its leader across the seam; each note sits level with it.
  const pinned = live.find((tl) => tl.el.hasAttribute('data-pin'));
  const py = cell / 2, px = gw - cell * 0.3, lane = parseFloat(getComputedStyle(scenes[0].querySelector('.scene__lane')).paddingLeft) || 40;
  pins.setAttribute('viewBox', `0 0 ${f1(gw)} ${f1(gh)}`);
  pins.querySelector('.atlas__pin-halo').setAttribute('d', `M${f1(px)} ${f1(py)}H${f1(gw)}`);
  pins.querySelector('.atlas__pin-ink').setAttribute('d', `M${f1(px)} ${f1(py)}H${f1(gw)}`);
  pins.querySelector('.atlas__pin-lane').setAttribute('d', `M${f1(gw)} ${f1(py)}H${f1(gw + lane - 12)}`);
  const ring = pins.querySelector('.atlas__detail-ring');
  if (ring) { ring.setAttribute('cx', f1((PIN[1] + 0.5) * cell)); ring.setAttribute('cy', f1((PIN[0] + 0.5) * cell)); ring.setAttribute('r', f1(cell * 0.72)); }
  mark.setAttribute('x', f1(px - 3.5));
  mark.setAttribute('y', f1(py - 3.5));
  scenes.forEach((sc) => {
    const ln = sc.querySelector(':scope > .scene__lane'), note = ln && ln.querySelector('.note');
    if (!note) return;
    if (!wide) { ln.style.removeProperty('--pin-dy'); return; }
    ln.style.setProperty('--pin-dy', '0px');
    const lh = parseFloat(getComputedStyle(note).lineHeight) || 28;
    ln.style.setProperty('--pin-dy', `${f1(Math.max(0, gridTop + py - lh / 2 - (ln.offsetTop + note.offsetTop)))}px`);
  });
  A = { live, R, B, gw, gh, cell, pinned, nearest: byD[0], key, carts, band, cond: live.filter((tl) => tl.cov), clipKey: '' };
  cartRender(lastP);
  if (LG) {
    LG.id = null; LG.k = -1; lookAt(null);
    // Stack and split: Detail A opens as a plate over the field (the field dims behind it), centred on the grid.
    if (!wide) {
      // placed from the legend, its positioned container (it sits in the band, below or beside the field)
      const lb = legendEl.getBoundingClientRect(), fb = field.getBoundingClientRect();
      // centred on the field below scene 2's title block, so the plate never meets its head
      // (and right of the band's block where the band sits in the field)
      const x0 = band[0] * cell, y0 = (carts[1] && carts[1][0] > band[0] ? carts[1][1] : 0) * cell, fw = gw - x0, fh = gh - y0;
      const gx = fb.left + (fb.width - gw) / 2 + x0, gy = fb.bottom - fh, w = Math.min(fw * 0.88, 560, ((fh * 0.92) * 112) / 70), h = (w * 70) / 112;
      Object.assign(LG.detail.style, { left: `${(gx - lb.left + (fw - w) / 2).toFixed(1)}px`, top: `${(gy - lb.top + (fh - h) / 2).toFixed(1)}px`, width: `${w.toFixed(1)}px` });
    } else ['left', 'top', 'width'].forEach((k) => LG.detail.style.removeProperty(k));
  }
  lastR = -1;
  return true;
}
function atlasClear() {
  A = null;
  if (!field) return;
  ['--cell', '--rows', '--cc', '--cr', '--cols', 'opacity'].forEach((p) => field.style.removeProperty(p));
  if (LG) ['left', 'top', 'width', 'opacity'].forEach((k) => LG.detail.style.removeProperty(k));
  if (LG) {
    LG.name.parentElement.style.removeProperty('min-height');
    legendEl.classList.remove('is-looking');
    LG.plate.classList.remove('is-running');
    ['left', 'top', 'width'].forEach((k) => LG.plate.style.removeProperty(k));
    LG.plateId = null; LG.ringLook = false;
  }
  field.classList.remove('is-veiled');
  cells.forEach((el) => {
    el.style.removeProperty('opacity');
    el.style.removeProperty('visibility');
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

// ---------- The plate legend and Detail A ----------
// The legend names the task in view: by default the one the frontier has just reached (the furthest inked tile); a task
// the visitor points at or taps instead, opened up close on the look plate (at work, on a loop, while within reach); in
// scene 2, the pinned task, opened above it as Detail A with its three marks arriving one by one (they match the
// numbered clauses of the scene's note).
const legendEl = figure && figure.querySelector('.atlas-legend');
const LG = legendEl && {
  entry: legendEl.querySelector('.atlas-legend__entry'),
  glyphSvg: legendEl.querySelector('.atlas-legend__glyph'),
  glyph: legendEl.querySelector('.atlas-legend__glyph use'),
  n: legendEl.querySelector('.atlas-legend__n'),
  name: legendEl.querySelector('.atlas-legend__name'),
  state: legendEl.querySelector('.atlas-legend__state'),
  detail: legendEl.querySelector('.atlas-detail'),
  plate: legendEl.querySelector('.atlas-detail--look'), plateId: null, plateRun: null, ringLook: false,
  marks: [...legendEl.querySelectorAll('.atlas-detail__mark')],
  ring: pins && pins.querySelector('.atlas__detail-ring'),
  hint: legendEl.querySelector('.atlas-legend__hint'), tapped: false,
  id: null, reached: null, look: null, touch: false, touchP: 0, k: -1, p: 0,
};
if (LG) {
  LG.pencil = LG.plate.querySelector('.atlas-detail__pencil');
  LG.inkUse = LG.plate.querySelector('.atlas-detail__run use');
}

// The look plate: the task pointed at (laptops: in the lane, where Detail A opens) or tapped (any screen; on phones and
// tablets over the field, which fades behind it, the task ringed). Moving from task to task swaps it at once; its loop
// starts again from the pencil. The loop runs only while the task is within reach and the plate is open.
function plateSync() {
  const c = LG.look, wide = modeOf() === 'wide';
  const open = !!c && !!A && (LG.touch || wide);
  legendEl.classList.toggle('is-looking', open);
  field.classList.toggle('is-veiled', open && !wide);
  if (!open) { LG.plateId = null; ringHome(); return; }
  const id = c.el.dataset.g, run = c.t >= 0.5;
  if (id !== LG.plateId) {
    LG.plateId = id;
    LG.pencil.setAttribute('href', `#g-${id}`);
    LG.inkUse.setAttribute('href', `#g-${id}`);
    LG.plate.classList.toggle('is-running', run);
    for (const a of LG.plate.getAnimations({ subtree: true })) a.currentTime = 0;
    if (!wide) { placeLook(c); ringAt(c); }
  } else if (run !== LG.plateRun) {
    LG.plate.classList.toggle('is-running', run);
    if (run) for (const a of LG.plate.getAnimations({ subtree: true })) a.currentTime = 0;
  }
  LG.plateRun = run;
}
// Phones and tablets: the plate opens over the field, clear of the band and the head, on the side away from the task
// (where the field is too short for that, centred over it: the legend still names it).
function placeLook(c) {
  const { gw, gh, cell, band, carts } = A;
  const lb = legendEl.getBoundingClientRect(), fb = field.getBoundingClientRect();
  const n = Number(film.dataset.scene || 0);
  const x0 = band[0] * cell, y0 = (carts[n] && carts[n][0] > band[0] ? carts[n][1] : 0) * cell, fw = gw - x0, fh = gh - y0;
  const half = fh >= 360;
  const w = Math.min(fw * 0.88, 560, ((fh * (half ? 0.46 : 0.92)) * 112) / 70), h = (w * 70) / 112;
  const cy = !half ? y0 + fh / 2 : c.y < y0 + fh / 2 ? y0 + fh * 0.74 : y0 + fh * 0.26;
  const top = Math.min(Math.max(cy - h / 2, y0 + 6), y0 + fh - h - 6);
  const gx = fb.left + (fb.width - gw) / 2, gy = fb.bottom - gh;
  Object.assign(LG.plate.style, { left: `${(gx + x0 + (fw - w) / 2 - lb.left).toFixed(1)}px`, top: `${(gy + top - lb.top).toFixed(1)}px`, width: `${w.toFixed(1)}px` });
}
function ringAt(c) {
  if (!LG.ring) return;
  LG.ringLook = true;
  LG.ring.setAttribute('cx', c.x.toFixed(1)); LG.ring.setAttribute('cy', c.y.toFixed(1)); LG.ring.setAttribute('r', (A.cell * (0.5 * c.s + 0.22)).toFixed(1));
  LG.ring.style.opacity = '1';
}
function ringHome() {
  if (!LG.ring || !LG.ringLook || !A) return;
  LG.ringLook = false;
  LG.ring.setAttribute('cx', ((PIN[1] + 0.5) * A.cell).toFixed(1)); LG.ring.setAttribute('cy', ((PIN[0] + 0.5) * A.cell).toFixed(1)); LG.ring.setAttribute('r', (A.cell * 0.72).toFixed(1));
  LG.ring.style.opacity = String(Math.max(0, LG.k));
}

function legendShow(id, reached) {
  if (!id || (id === LG.id && reached === LG.reached)) return;
  const sym = document.getElementById(`g-${id}`);
  if (!sym) return;
  const changed = id !== LG.id;
  LG.id = id;
  LG.reached = reached;
  LG.glyph.setAttribute('href', `#g-${id}`);
  LG.glyph.setAttribute('class', reached ? 'g-ink' : 'g-pale');
  LG.glyphSvg.style.setProperty('--t', reached ? '1' : '0');
  LG.n.textContent = sym.dataset.fig;
  LG.name.textContent = sym.dataset.name;
  LG.state.textContent = reached ? 'Within a machine\u2019s reach' : 'Needs an expert';
  if (changed && LG.entry.animate) LG.entry.animate([{ opacity: 0.2, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
}
function legendUpdate(p) {
  if (!LG || !A) return;
  LG.p = p;
  // Detail A opens on the way into scene 2 and closes on the way out
  const k = smooth((p - 0.5) / 0.32) * (1 - smooth((p - 1.32) / 0.26));
  if (Math.abs(k - LG.k) > 0.003) {
    LG.k = k;
    LG.detail.style.opacity = k.toFixed(3);
    LG.marks.forEach((m, i) => { m.style.opacity = clamp01((k - 0.35 - i * 0.18) / 0.22).toFixed(3); });
    if (LG.ring && !LG.ringLook) LG.ring.style.opacity = k.toFixed(3);
    if (LG.hint && !LG.tapped) LG.hint.style.opacity = (1 - k).toFixed(3); // no tap to make while Detail A is open
    if (modeOf() !== 'wide') field.style.opacity = (1 - 0.82 * k).toFixed(3); // the field dims behind the plate
  }
  if (LG.touch && Math.abs(p - LG.touchP) > 0.18) lookAt(null); // a tapped task gives way once the visitor scrolls on
  // a task pointed at or tapped wins, even over Detail A (which returns when it is let go)
  if (LG.look) { legendShow(LG.look.el.dataset.g, LG.look.t >= 0.5); plateSync(); return; }
  if (k > 0.5) { legendShow(pinnedTask, !!(A.pinned && A.pinned.t >= 0.5)); return; }
  let at = null;
  for (const c of A.live) if (c.t >= 0.5 && (!at || c.d > at.d)) at = c;
  at = at || A.nearest;
  if (at) legendShow(at.el.dataset.g, at.t >= 0.5);
}
function lookAt(el, touch = false) {
  if (!LG) return;
  const c = el && A ? A.live.find((x) => x.el === el) : null;
  if (LG.look) LG.look.el.classList.remove('is-look');
  LG.look = c;
  LG.touch = !!c && touch;
  LG.touchP = LG.p;
  if (c) c.el.classList.add('is-look');
  if (A) legendUpdate(LG.p);
  if (!c && A) plateSync();
}
if (field && LG) {
  // a pointer crossing a gap between drawings (or leaving the field for a moment) keeps the task for 140ms, so neither
  // the plate nor the legend blinks on the way to the next one
  let leaveT = 0;
  const lookSoon = (el) => {
    clearTimeout(leaveT);
    if (LG.touch) return; // a plate opened by a tap or a click stays until it is let go
    if (el) { if (!LG.look || LG.look.el !== el) lookAt(el); } else leaveT = setTimeout(() => lookAt(null), 140);
  };
  field.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse' && filmOnNow()) lookSoon(e.target.closest('.atlas__cell')); });
  field.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') lookSoon(null); });
  // On touch there is no hover: a tap shows a task up close (a second tap on it, a tap anywhere else, or scrolling on
  // lets the legend follow the frontier again). A swipe is a scroll, never a tap: the browser cancels its pointer
  // instead. On phone and tablet layouts a mouse click does the same (pointing only names the task there: the plate
  // opens over the field, where it would cover what the pointer moves across).
  field.addEventListener('pointerup', (e) => {
    if (!filmOnNow() || (e.pointerType === 'mouse' && (modeOf() === 'wide' || e.button !== 0))) return;
    const el = e.target.closest('.atlas__cell');
    const again = LG.touch && LG.look && LG.look.el === el; // only a plate a tap or a click opened is let go by one
    lookAt(el && !again ? el : null, true);
    // the first tap that names a drawing has learnt the gesture: the hint gives way
    if (LG.look && !LG.tapped && LG.hint) {
      LG.tapped = true;
      const from = getComputedStyle(LG.hint).opacity;
      LG.hint.style.opacity = '0';
      if (LG.hint.animate) LG.hint.animate([{ opacity: from }, { opacity: 0 }], { duration: 200, easing: 'ease-out' });
    }
  });
  document.addEventListener('pointerup', (e) => {
    if (LG.touch && !(e.target.closest && e.target.closest('.atlas__field'))) lookAt(null);
  });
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
  const mode = modeNow();
  if (!mode) { if (filmOnNow()) dropFilm(); delete root.dataset.film; return; }
  if (filmOnNow() && root.dataset.film === mode) { refit(); return; }
  if (filmOnNow()) filmOff();
  root.dataset.film = mode;
  filmOn();
};
if (film && stage && figure && steps.length) {
  sync();
  motionOK.addEventListener('change', sync);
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
