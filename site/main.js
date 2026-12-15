// Arjas: progressive enhancement only. With scripting off, under reduced motion, on narrow screens, or on screens
// too short to hold the stage, the film is a plain sequence; the pinned notes simply sit at the top of their rows.

const root = document.documentElement;
const film = document.querySelector('[data-film]');
const stage = film && film.querySelector('.film__stage');
const figure = film && film.querySelector('.crimp-fig');
const steps = film ? [...film.querySelectorAll('.film__steps > span')] : [];
const index = film ? [...film.querySelectorAll('.film__index [data-goto]')] : [];
const fills = index.map((b) => b.querySelector('.film__bar i'));
const scenes = film ? [...film.querySelectorAll('.scene')] : [];
const wants = matchMedia('(prefers-reduced-motion: no-preference) and (min-width: 68.0625rem) and (min-height: 40rem)');
// Phones and tablets: the stacked film (cream head and drawing above, the black lane as a band across the foot).
const wantsStack = matchMedia('(prefers-reduced-motion: no-preference) and (max-width: 68rem) and (min-height: 30rem)');
const stackNow = () => root.classList.contains('film--stack');

const filmOnNow = () => root.classList.contains('film-on');
const sceneOf = (n) => film.querySelector(`.scene[data-n="${n}"]`);
const headingOf = (n) => { const s = sceneOf(n); return s && s.querySelector('h1, h2'); };

// Each scene's heading is where focus lands when the film moves on without the visitor tabbing there.
if (film) film.querySelectorAll('.scene h1, .scene h2').forEach((h) => h.setAttribute('tabindex', '-1'));

// Some changes must not animate: arriving by a link, a jump from off screen, or a fling through several scenes. The
// morphs are switched off for the change and back on two frames later (the same guard as the film's first paint);
// switching them off also settles anything still in flight.
function quietly(fn) {
  root.classList.remove('film-ready');
  fn();
  requestAnimationFrame(() => requestAnimationFrame(() => { if (filmOnNow() && !scrub.length) root.classList.add('film-ready'); }));
}
let lastChange = -Infinity;
let lastDir = 0;

function setScene(n, quiet = false) {
  if (!film || film.dataset.scene === String(n)) return;
  const now = performance.now();
  // Only a fling (quick changes the same way) goes quiet; a quick reversal retargets the morph it interrupts.
  const dir = film.dataset.scene === undefined ? 0 : Math.sign(n - Number(film.dataset.scene));
  if (!scrub.length && now - lastChange < 250 && dir === lastDir && root.classList.contains('film-ready')) { lastChange = now; quietly(() => setScene(n, quiet)); return; }
  lastChange = now;
  lastDir = dir;
  const prev = film.dataset.scene === undefined ? null : Number(film.dataset.scene);
  // The drawing knows the scene it came from, so the section that travels into the four-up can travel back.
  figure.dataset.from = film.dataset.scene === undefined ? '' : film.dataset.scene;
  film.dataset.scene = String(n);
  figure.dataset.state = String(n);
  index.forEach((b) => (b.dataset.goto === String(n) ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  // Each scene knows which side of the stage it is on, so its head leaves and arrives the way the visitor scrolls.
  scenes.forEach((s) => { const k = Number(s.dataset.n); s.dataset.pos = k < n ? 'past' : k > n ? 'next' : 'now'; });
  announce(n, prev);
  if (quiet) return;
  // Focus never stays behind in a scene that has left the stage.
  const held = document.activeElement && document.activeElement.closest && document.activeElement.closest('.scene');
  if (held && film.contains(held) && held.dataset.n !== String(n)) headingOf(n)?.focus({ preventScroll: true });
}

// Where the film is: how far it has scrolled under its pinned stage, in steps. Every scene, the hero included, holds for one
// step; the scene is worked out from this, so it is right however the visitor arrived (scrolling, a jump, a link, a key).
// The index bars show the same thing: scenes passed are full, the current one fills as you scroll through it.
function filmPos() {
  const step = steps[0].offsetHeight || 1;
  const s = parseFloat(getComputedStyle(stage).top) - film.getBoundingClientRect().top;
  const n = Math.min(steps.length - 1, Math.max(0, Math.floor(s / step)));
  return { s, step, n, p: Math.min(1, Math.max(0, s / step - n)) };
}
// ---------- Scrubbed morphs ----------
// The morphs are tied to the scroll, not to time: every part of the stage has a paused animation laid out across the
// film (p runs from 0, the hero, to 4, the last scene), and the scroll position sets where all of them sit. Scroll a
// little and the next scene starts to form; stop, and it holds mid-morph; scroll back, and it plays in reverse. Each
// change keeps the choreography: what leaves goes first, the drawing changes next, the reasoning arrives last. A short
// rest at each scene (the first and last 8% of each step) lets a scene be read when the visitor stops on it.
const N = 4, D = 1000;
const IO = 'cubic-bezier(0.65, 0, 0.35, 1)'; // --ease-in-out: a scrubbed morph is on-screen movement
const LEAVE = [0.1, 0.48], ENTER = [0.2, 0.6], REASON = [0.48, 0.84], LATE = [0.6, 0.9];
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
const on = (scenes, hi = 1) => [0, 1, 2, 3, 4].map((k) => (scenes.includes(k) ? hi : 0));
const byDir = (enter, leave = LEAVE) => (k, a, b) => (b > a ? enter : leave);

function cancelScrub() { scrub.forEach((a) => a.cancel()); scrub = []; lastT = -1; }
function buildScrub() {
  cancelScrub();
  const add = (el, prop, vals, win) => {
    if (!el) return;
    const a = el.animate(track(prop, vals, win), { duration: D, fill: 'both' });
    a.pause();
    scrub.push(a);
  };
  const visible = (el) => { if (!el) return; const a = el.animate([{ visibility: 'visible' }, { visibility: 'visible' }], { duration: D, fill: 'both' }); a.pause(); scrub.push(a); };
  const fade = (el, vals, win) => { visible(el); add(el, 'opacity', vals, win); };

  // Scene heads: leave the way you scroll, then the next head rises in.
  scenes.forEach((sc) => {
    const j = Number(sc.dataset.n);
    const op = on([j]);
    const tf = [0, 1, 2, 3, 4].map((k) => `translateY(${k < j ? 16 : k > j ? -16 : 0}px)`);
    const win = (k) => (k === j ? [0.06, 0.4] : [0.2, 0.6]);
    sc.querySelectorAll(':scope > .scene__main, :scope > .scene__lane').forEach((el) => { add(el, 'opacity', op, win); add(el, 'transform', tf, win); });
  });

  const ink = getComputedStyle(root).getPropertyValue('--color-lane-ink').trim();
  const ink2 = getComputedStyle(root).getPropertyValue('--color-lane-ink-2').trim();
  figure.querySelectorAll(stackNow() ? '.crimp--tall' : '.crimp--wide').forEach((W) => {
    const tall = W.classList.contains('crimp--tall');
    const q = (sel) => W.querySelector(sel);
    const L = (name) => q(`.crimp__layer--${name}`);
    // The drawing's layers.
    fade(L('plan'), tall ? on([0, 1, 3]) : on([0, 1, 3, 4]), byDir(ENTER));
    fade(L('notes'), on([0, 1, 2, 3]), byDir(ENTER));
    ['good', 'under'].forEach((k, i) => fade(L(k), on(i ? [2] : [0, 1]), byDir(ENTER)));
    // Insulation in the barrel: the plan's jacket slides in once the plan is back; on to the four-up, its section
    // sheds its dimensions, travels into its slot, and hands over to the four-up's own copy as it lands.
    add(q('.crimp__plan .crimp__insulation'), 'transform', ['translateX(0px)', 'translateX(0px)', 'translateX(0px)', 'translateX(86px)', 'translateX(86px)'], () => [0.45, 0.85]);
    const ins = L('insulation');
    if (ins) {
      visible(ins);
      add(ins, 'opacity', [0, 0, 0, 1, 0], (k) => (k === 2 ? ENTER : [0.7, 0.8]));
      const to = tall ? 'translate(19.535%, 10.645%) scale(0.8108)' : 'translate(22.866%, -6.538%) scale(0.7027)';
      add(ins, 'transform', ['none', 'none', 'none', 'none', to], () => [0.1, 0.7]);
      add(q('.crimp__layer--insulation .crimp__dims'), 'opacity', [1, 1, 1, 1, 0], () => [0.06, 0.25]);
    }
    // The four-up: three sections set down one after another, the fourth is the one that travelled.
    [0, 1, 2].forEach((i) => fade(L(`tax-${i}`), on([4]), () => [0.25 + i * 0.07, 0.55 + i * 0.07]));
    fade(L('tax-3'), on([4]), () => [0.7, 0.8]);
    // Today's labels: the layer is there; its boxes come on one after another, and reset once it has gone.
    fade(L('boxes'), on([1]), byDir([0.22, 0.24]));
    W.querySelectorAll('.crimp__box').forEach((b, i) => add(b, 'opacity', on([1]), byDir([0.25 + i * 0.06, 0.5 + i * 0.06], [0.33, 0.34])));
    // The take: frames wipe in, then the voice under them, then the marked frame.
    fade(L('timeline'), on([2]), byDir([0.22, 0.24]));
    const tl = q('.crimp__timeline');
    if (tl) {
      const kids = tl.querySelectorAll(':scope > text');
      add(kids[0], 'opacity', on([2]), byDir([0.24, 0.4], [0.33, 0.34]));
      add(kids[1], 'opacity', on([2]), byDir([0.36, 0.52], [0.33, 0.34]));
      add(tl.querySelector('.crimp__frames'), 'clipPath', ['inset(0 100% 0 0)', 'inset(0 100% 0 0)', 'inset(0 0% 0 0)', 'inset(0 100% 0 0)', 'inset(0 100% 0 0)'], (n) => (n === 1 ? [0.24, 0.6] : [0.33, 0.34]));
      // The live audio and its transcript: one layer, arriving once the frames are in.
      fade(L('wave'), on([2]), byDir([0.4, 0.58], [0.06, 0.32]));
      add(tl.querySelector('.crimp__mark'), 'opacity', on([2]), byDir([0.54, 0.7], [0.33, 0.34]));
    }
    // The reasoning, after the drawing: pins, lane titles, lists, captions.
    const pin = (id) => q(`.crimp__pin[data-pin="${id}"]`);
    // On the stacked drawing the numbers belong to the hero's numbered list only; after it, the drawing is clean lines.
    fade(pin('insulation'), tall ? on([0]) : [1, 1, 0, 1, 0], byDir(REASON, [0.06, 0.25]));
    ['bellmouth', 'crimp', 'size'].forEach((id) => fade(pin(id), tall ? on([0]) : [1, 1, 0, 0, 0], byDir(REASON, [0.06, 0.25])));
    fade(pin('voice'), on([2]), byDir(LATE, [0.06, 0.25]));
    fade(pin('four'), on([4]), byDir(LATE, [0.06, 0.25]));
    if (!tall) W.querySelectorAll('.crimp__label').forEach((t) => add(t, 'fill', [ink, ink2, ink, ink, ink], () => [0.12, 0.45]));
    fade(q('.crimp__name'), on([0]), byDir(REASON, [0.06, 0.25]));
    fade(q('.crimp__taxonomy-title'), on([4]), byDir([0.25, 0.45], [0.06, 0.25]));
    fade(q('.crimp__lane-title--checks'), on([0]), byDir(REASON, [0.06, 0.25]));
    fade(q('.crimp__lane-title--misses'), on([1]), byDir(REASON, [0.06, 0.25]));
    fade(q('.crimp__lane-title--voice'), on([2]), byDir(LATE, [0.06, 0.25]));
    fade(q('.crimp__fields--check'), on([2]), byDir(LATE, [0.06, 0.25]));
    fade(q('.crimp__fields--fault'), on([3]), byDir(REASON, [0.06, 0.25]));
    fade(q('.crimp__variant--under'), on([2]), byDir(REASON, [0.06, 0.25]));
    fade(q('.crimp__variant--insulation'), on([3]), byDir(REASON, [0.06, 0.25]));
  });
}
let lastT = -1;
const scrubTo = (p) => { const t = (Math.min(N, Math.max(0, p)) / N) * D; if (t === lastT) return; lastT = t; for (const a of scrub) a.currentTime = t; };

let raf = 0;
function tick() {
  raf = 0;
  if (!filmOnNow()) return;
  const { s, step } = filmPos();
  const p = Math.min(N, Math.max(0, s / step));
  if (scrub.length) {
    if (pending !== null && Math.abs(p - pending) < 0.01) pending = null;
    scrubTo(p);
    setScene(Math.min(N, Math.floor(p + 0.7)));
    // Index bars fill as the film plays: each scene's bar fills on the way to it.
    fills.forEach((el, i) => { if (el) el.style.transform = `scaleX(${i === 0 ? 1 : Math.min(1, Math.max(0, p - (i - 1))).toFixed(3)})`; });
    return;
  }
  const { n, p: frac } = filmPos();
  setScene(n);
  fills.forEach((el, i) => { if (el) el.style.transform = `scaleX(${i < n ? 1 : i === n ? frac.toFixed(3) : 0})`; });
}
const queueTick = () => { if (!raf) raf = requestAnimationFrame(tick); };
// Where the film is, in steps (0 is the hero, 4 the last scene), for analytics.js to read; null when the film is off.
if (film && steps.length) window.arjasFilm = { progress: () => (filmOnNow() ? (({ s, step }) => s / step)(filmPos()) : null) };

// The drawing fits the stage's height. Its seam stays on the lane's edge and its lane labels keep the lane's inset;
// below a scale where its smallest text would drop under 12px, the static sequence is the better page.
const DRAW_W = 1312, FIT_H = 560, LABEL_UNITS = 40, LEAD_UNITS = 28, MIN_SCALE = 0.64;
function sizeFigure() {
  const box = figure.getBoundingClientRect();
  if (!box.width || !box.height) return false;
  const k = Math.min(1, box.height / ((box.width * FIT_H) / DRAW_W));
  const s = (box.width * k) / DRAW_W;
  if (s < MIN_SCALE) return false;
  const lane = film.querySelector('.scene__lane');
  const inset = lane ? parseFloat(getComputedStyle(lane).paddingLeft) || 40 : 40;
  const dx = inset / s - LABEL_UNITS;
  figure.style.setProperty('--k', k.toFixed(4));
  figure.style.setProperty('--dx', `${dx.toFixed(2)}px`);
  figure.style.setProperty('--ls', ((LEAD_UNITS + dx) / LEAD_UNITS).toFixed(4));
  return true;
}

// Phones and tablets: the stacked drawing must keep its text at 12px or more. On short screens the band drops its lists
// (film--compact) to give the drawing room; if it still cannot, the sequence is the better page.
const TALL_W = 860;
function sizeTall() {
  const inner = film.querySelector('.crimp__tall-inner');
  if (!inner) return false;
  root.classList.remove('film--compact');
  let w = inner.getBoundingClientRect().width;
  if (w / TALL_W < 0.37) {
    root.classList.add('film--compact');
    // Compact spacing for the re-measure: the reserves were set for the full stage.
    const g = parseFloat(getComputedStyle(stage).getPropertyValue('--gap-v')) || 12;
    if (stage.style.getPropertyValue('--fill-a')) stage.style.setProperty('--fill-a', `${g}px`);
    if (stage.style.getPropertyValue('--fill-b')) stage.style.setProperty('--fill-b', `${g}px`);
    w = inner.getBoundingClientRect().width;
  }
  inner.style.setProperty('--s', (w / TALL_W).toFixed(3));
  return w / TALL_W >= 12 / 36;
}
// Spacing. Each scene's head is dropped so its last line sits the same distance above the drawing whatever its length
// (on the wide film its lane note drops with it, so the pair stays level); the drawing's row is set to the drawing's own
// height, and the space left over is shared above the head and below the drawing, so head and drawing read as one block.
function layoutStage(fit) {
  const stack = stackNow();
  scenes.forEach((sc) => sc.style.removeProperty('--drop'));
  const gap = parseFloat(getComputedStyle(stage).getPropertyValue('--gap-v')) || 24;
  stage.style.removeProperty('--vis-h');
  const tallInner = film.querySelector('.crimp__tall-inner');
  if (tallInner) tallInner.style.removeProperty('width');
  // The stacked drawing is measured with the gap's room held back, so adding the gap never squeezes it (the wide drawing's
  // size is pinned by --k, so it needs no reserve).
  stage.style.setProperty('--fill-a', stack ? `${gap}px` : '0px');
  stage.style.setProperty('--fill-b', `${gap}px`);
  const ok = fit();
  if (ok) {
    const hs = scenes.map((sc) => { const m = sc.querySelector(':scope > .scene__main').getBoundingClientRect().height; const l = stack ? 0 : sc.querySelector(':scope > .scene__lane').getBoundingClientRect().height; return Math.max(m, l); });
    const top = Math.max(...hs);
    scenes.forEach((sc, i) => sc.style.setProperty('--drop', `${(top - hs[i]).toFixed(1)}px`));
    const art = stack ? film.querySelector('.crimp__tall-inner') : figure.querySelector('.crimp--wide');
    const ar = art.getBoundingClientRect();
    const h = ar.height;
    // Pin the stacked drawing at its measured size, so the gap added to its row stays a gap.
    if (stack) art.style.width = `${ar.width.toFixed(1)}px`;
    stage.style.setProperty('--vis-h', `${(h + gap).toFixed(1)}px`);
  }
  stage.style.removeProperty('--fill-a');
  stage.style.removeProperty('--fill-b');
  return ok;
}
// Each scene's drawing starts at a different height inside its box (scene 2's tags reach the top; scene 5 starts at the
// plan). Measured from the drawing itself (each state set on the paused timeline, its top read, then put back), each
// head is moved down (--ink, a translate, so the layout never changes) to sit one gap above its own scene's ink, and the
// drawing's row grows by the highest ink so the closest head keeps the gap too.
function inkAlign() {
  if (!scrub.length) return;
  const stack = stackNow();
  const art = stack ? film.querySelector('.crimp__tall-inner') : figure.querySelector('.crimp--wide');
  const laneX = stack ? Infinity : film.querySelector('.scene__lane').getBoundingClientRect().left - 40;
  const top0 = art.getBoundingClientRect().top;
  const shown = (el) => { const cs = getComputedStyle(el); return +cs.opacity >= 0.5 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const parts = [...art.querySelectorAll('.crimp__layer')].map((L) => [L, [...L.children].filter((c) => !['defs', 'clipPath', 'title'].includes(c.tagName))]);
  const { s, step } = filmPos();
  const inks = [0, 1, 2, 3, 4].map((i) => {
    scrubTo(i);
    let t = Infinity;
    for (const [L, kids] of parts) {
      if (!shown(L)) continue;
      for (const c of kids) {
        if (!shown(c)) continue;
        const r = c.getBoundingClientRect();
        if ((!r.width && !r.height) || r.left >= laneX || r.right < 0) continue;
        t = Math.min(t, r.top);
      }
    }
    return Number.isFinite(t) ? t - top0 : 0;
  });
  const m = Math.min(...inks);
  const vis = parseFloat(stage.style.getPropertyValue('--vis-h'));
  if (vis) stage.style.setProperty('--vis-h', `${(vis - m).toFixed(1)}px`);
  scenes.forEach((sc) => sc.style.setProperty('--ink', `${(inks[Number(sc.dataset.n)] - m).toFixed(1)}px`));
  lastT = -1;
  scrubTo(Math.min(N, Math.max(0, s / step)));
}
const fitNow = () => { const ok = layoutStage(stackNow() ? sizeTall : sizeFigure); if (ok) inkAlign(); return ok; };

// The film switches on scrubbed: its morphs follow the scroll from the first frame, so nothing plays by itself on load.
// (Where the Web Animations API is missing, the timed morphs in styles.css take over after the first frame.)
function filmOn() {
  root.classList.add('film-on');
  if (!wants.matches) root.classList.add('film--stack');
  if (!fitNow()) {
    if (stackNow()) { filmOff(); return; }
    root.classList.add('film--stack');
    if (!fitNow()) { filmOff(); return; }
  }
  delete film.dataset.scene;
  // A link to /#how opens on scene 1.
  if (location.hash === '#how') { markVia('link', 1); const { s, step } = filmPos(); window.scrollTo({ top: Math.max(0, window.scrollY - s + step) }); }
  if (canScrub) { buildScrub(); inkAlign(); }
  tick();
  if (!canScrub) requestAnimationFrame(() => requestAnimationFrame(() => { if (filmOnNow()) root.classList.add('film-ready'); }));
}

function filmOff() {
  cancelScrub();
  root.classList.remove('film-on', 'film-ready', 'film--stack', 'film--compact');
  if (!film) return;
  delete film.dataset.scene;
  figure.dataset.state = '0';
  ['--k', '--dx', '--ls'].forEach((p) => figure.style.removeProperty(p));
  ['--vis-h', '--fill-a', '--fill-b'].forEach((p) => stage.style.removeProperty(p));
  scenes.forEach((sc) => { sc.style.removeProperty('--drop'); sc.style.removeProperty('--ink'); });
  index.forEach((b) => b.removeAttribute('aria-current'));
}

// When the film gives way mid-read (a resize, a setting), the reader keeps their place: the scene on stage becomes the
// scene in view.
function dropFilm() {
  const n = filmOnNow() && film.dataset.scene ? Number(film.dataset.scene) : 0;
  const inFilm = filmOnNow() && film.getBoundingClientRect().bottom > innerHeight / 2;
  filmOff();
  if (n > 0 && inFilm) sceneOf(n)?.querySelector('.scene__main')?.scrollIntoView({ block: 'start' });
}
// A resize keeps the film (and the scene, and focus) where it is; it only re-fits, changes between the wide and the
// stacked film when the screen crosses 68rem, or gives way when it no longer fits.
const sync = () => {
  const wantStack = !wants.matches && wantsStack.matches;
  if (!wants.matches && !wantStack) { dropFilm(); return; }
  if (filmOnNow() && stackNow() === wantStack) { if (fitNow()) queueTick(); else dropFilm(); return; }
  if (filmOnNow()) dropFilm();
  filmOn();
};
if (film && stage && figure && steps.length) {
  sync();
  wants.addEventListener('change', sync);
  wantsStack.addEventListener('change', sync);
  let t = 0;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(sync, 150); }, { passive: true });
  window.addEventListener('scroll', queueTick, { passive: true });
  // Larger text or wider spacing can grow the scene heads; the drawing re-fits, or the film gives way to the sequence.
  if ('ResizeObserver' in window) {
    let f = 0;
    const recheck = () => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { if (filmOnNow() && !fitNow()) dropFilm(); }); };
    const heads = new ResizeObserver(recheck);
    film.querySelectorAll('.scene > *').forEach((el) => heads.observe(el));
  }
}

// In the film, scenes share one stage, so jump to a scene's scroll position instead of its element. Scrubbed, a jump on
// screen scrolls smoothly, so the morph plays on the way; from off screen it lands at once.
function scrollToScene(n) {
  const { s, step } = filmPos();
  const r = film.getBoundingClientRect();
  const offscreen = r.bottom <= 0 || r.top >= innerHeight;
  if (scrub.length) {
    pending = offscreen ? null : n;
    window.scrollTo({ top: Math.max(0, window.scrollY - s + n * step), behavior: offscreen ? 'auto' : 'smooth' });
    queueTick();
    return;
  }
  const go = () => { window.scrollTo({ top: Math.max(0, window.scrollY - s + n * step + 2) }); setScene(n); queueTick(); };
  if (offscreen) quietly(go); else go();
}
// Paging keys (Page Down, Page Up, Space) step through the film one scene at a time, so none is skipped;
// past the last scene, or before the first, they page as usual.
document.addEventListener('keydown', (e) => {
  if (!filmOnNow() || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const fwd = e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey);
  const back = e.key === 'PageUp' || (e.key === ' ' && e.shiftKey);
  if (!fwd && !back) return;
  if (e.target.closest && e.target.closest('a, button, input, textarea, select, summary, [contenteditable]')) return;
  const { s, step, n } = filmPos();
  if (s < 0 || s >= steps.length * step) return;
  // Scrubbed, count from where a smooth jump is heading, so quick presses keep stepping on.
  const cur = scrub.length ? (pending ?? Math.round(s / step)) : n;
  const page = (to, direction) => { e.preventDefault(); markVia('keyboard', to); emit('key', { direction, scene: to }); scrollToScene(to); };
  if (fwd && cur < steps.length - 1) page(cur + 1, 'forward');
  else if (back && cur > 0) page(cur - 1, 'back');
});
// A jump into the film puts the scene on stage and focus on its heading, so the next Tab continues from there.
function jumpTo(n) { markVia('link', n); scrollToScene(n); headingOf(n)?.focus({ preventScroll: true }); }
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
  const a = e.target.closest('a[href="#how"]');
  if (a) { e.preventDefault(); history.replaceState(null, '', '#how'); jumpTo(1); }
});
// A link to /#how, on arrival or from elsewhere, lands on scene 1 rather than the stage's top.
const followHash = () => { if (filmOnNow() && location.hash === '#how') jumpTo(1); };
window.addEventListener('hashchange', followHash);
window.addEventListener('load', () => requestAnimationFrame(followHash));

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
    if (!twoTracks.matches || el.getClientRects().length === 0) { rest(); return; }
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
