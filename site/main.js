// Arjas: progressive enhancement only. With scripting off, under reduced motion, below two-track widths, or on screens
// too short to hold the stage, the film is a plain sequence: the hero, the drawing in its final state, then the scenes.

const root = document.documentElement;
const film = document.querySelector('[data-film]');
const stage = film && film.querySelector('.film__stage');
const figure = film && film.querySelector('.fan-fig');
const art = figure && figure.querySelector('.fan');
const steps = film ? [...film.querySelectorAll('.film__steps > span')] : [];
const index = film ? [...film.querySelectorAll('.film__index [data-goto]')] : [];
const fills = index.map((b) => b.querySelector('.film__bar i'));
const scenes = film ? [...film.querySelectorAll('.scene')] : [];
// The film runs on laptops and larger (two tracks, motion allowed, tall enough for the stage). Everything else gets the
// still version (the client's laptop-only scope: phone and tablet films come later, for the option chosen).
const wants = matchMedia('(prefers-reduced-motion: no-preference) and (min-width: 68.0625rem) and (min-height: 40rem)');
const forced = matchMedia('(forced-colors: active)');

const filmOnNow = () => root.classList.contains('film-on');
const sceneOf = (n) => film.querySelector(`.scene[data-n="${n}"]`);
const headingOf = (n) => { const s = sceneOf(n); return s && s.querySelector('h1, h2'); };

// Each scene's heading is where focus lands when the film moves on without the visitor tabbing there.
if (film) film.querySelectorAll('.scene h1, .scene h2').forEach((h) => h.setAttribute('tabindex', '-1'));

function setScene(n) {
  if (!film || film.dataset.scene === String(n)) return;
  const prev = film.dataset.scene === undefined ? null : Number(film.dataset.scene);
  film.dataset.scene = String(n);
  index.forEach((b) => (b.dataset.goto === String(n) ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  // Each scene knows which side of the stage it is on, so its head leaves and arrives the way the visitor scrolls.
  scenes.forEach((s) => { const k = Number(s.dataset.n); s.dataset.pos = k < n ? 'past' : k > n ? 'next' : 'now'; });
  announce(n, prev);
  // Focus never stays behind in a scene that has left the stage, unless the film is on its way to that scene (a jump the
  // focus itself started): the scenes passed on the way must not take it.
  const held = document.activeElement && document.activeElement.closest && document.activeElement.closest('.scene');
  if (held && film.contains(held) && held.dataset.n !== String(n) && pending !== Number(held.dataset.n)) headingOf(n)?.focus({ preventScroll: true });
}

// Where the film is: how far it has scrolled under its pinned stage, in steps. Every scene, the hero included, holds for one
// step; the scene is worked out from this, so it is right however the visitor arrived (scrolling, a jump, a link, a key).
function filmPos() {
  const step = steps[0].offsetHeight || 1;
  const s = parseFloat(getComputedStyle(stage).top) - film.getBoundingClientRect().top;
  const n = Math.min(steps.length - 1, Math.max(0, Math.floor(s / step)));
  return { s, step, n, p: Math.min(1, Math.max(0, s / step - n)) };
}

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

// ---------- Scrubbed morphs ----------
// The morphs are tied to the scroll, not to time: every moving part has a paused animation laid out across the film (t
// runs from 0, the hero, to N, the last scene), and the scroll position sets where all of them sit. Scroll a little and
// the next beat starts; stop, and it holds mid-move; scroll back, and it plays in reverse. Every beat sits inside its
// step, clear of a short rest at each scene (the first and last 8% of a step), so a scene can be read when the visitor
// stops on it.
const N = Math.max(1, scenes.length - 1), D = 1000;
const IO = 'cubic-bezier(0.65, 0, 0.35, 1)'; // --ease-in-out: a scrubbed morph is on-screen movement
const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'; // --ease-out: a part arriving and settling
const canScrub = typeof Element.prototype.animate === 'function';
// Each step's heading change: [the outgoing head starts to leave, the stage is clear and the next head starts to arrive,
// it has arrived]. The hero's headline stays while the voice splits and the wires reach every machine, so the promise and
// its picture share the screen; later heads change early in their step, before the machines switch on.
const HEAD = (k) => (k === 0 ? [0.66, 0.78, 0.92] : [0.08, 0.26, 0.54]);
let scrub = [];
let pending = null; // the scene a smooth jump is heading to

// One element's track over the film: a list of [t, value] stops (t in scenes, 0 to N), held before the first stop and
// after the last. Each stop's easing runs to the next stop.
function track(el, prop, stops, ease = IO) {
  if (!el) return;
  const kf = [{ offset: 0, [prop]: stops[0][1] }];
  stops.forEach(([t, v, e]) => kf.push({ offset: Math.min(1, Math.max(0, t / N)), [prop]: v, easing: e || ease }));
  kf.push({ offset: 1, [prop]: stops[stops.length - 1][1] });
  const a = el.animate(kf, { duration: D, fill: 'both' });
  a.pause();
  hold(a, stops[0][0], stops[stops.length - 1][0]);
  scrub.push(a);
}
// Each animation's moving window, in film time: outside it the value is held, so a frame that stays on one side of the
// window leaves the animation (and the element's style) alone. Only the parts in motion are touched each frame.
const hold = (a, t0, t1) => { a.t0 = (Math.max(0, t0) / N) * D; a.t1 = (Math.min(N, t1) / N) * D; };
const tween = (el, prop, from, to, t0, t1, ease) => track(el, prop, [[t0, from, ease], [t1, to]]);

function cancelScrub() { scrub.forEach((a) => a.cancel()); scrub = []; lastT = -1; }
function buildScrub() {
  cancelScrub();
  const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const ink = css('--color-lane-ink'), ink2 = css('--color-lane-ink-2'), lane = css('--color-lane');

  // Scene heads: leave the way you scroll, then, once the stage is clear, the next head rises in (never two at once).
  scenes.forEach((sc) => {
    const j = Number(sc.dataset.n);
    const at = (k) => [k === j ? 1 : 0, k < j ? 16 : k > j ? -16 : 0];
    const stops = [[0, at(0)]];
    for (let k = 0; k < N; k++) { const [a, b, c] = HEAD(k); const [s, e] = k === j ? [a, b] : [b, c]; stops.push([k + s, at(k), k === j ? IO : OUT], [k + e, at(k + 1)]); }
    sc.querySelectorAll(':scope > .scene__main, :scope > .scene__lane').forEach((el) => {
      // The fade spans its window evenly (scroll is the clock); the rise into place settles at the end.
      track(el, 'opacity', stops.map(([t, v]) => [t, v[0]]), IO);
      track(el, 'transform', stops.map(([t, v, e]) => [t, `translateY(${v[1]}px)`, e]));
    });
  });

  // The voice runs the whole film long, tied to the scroll like a tape under the playhead.
  const from = parseFloat(art.dataset.tapeFrom) || 0, to = parseFloat(art.dataset.tapeTo) || 25;
  art.querySelectorAll('.fan__tape-move').forEach((el) => tween(el, 'transform', `translateX(-${from}%)`, `translateX(-${to}%)`, 0, N, 'linear'));
  // Step 1, the split: the pale voice ahead of the playhead folds into its centre line, and from the playhead fifteen
  // fine lines fan out, the middle cable first, and cross the seam to the machines.
  const raw = art.querySelector('.fan__tape--raw');
  tween(raw, 'transform', 'scaleY(1)', 'scaleY(0.02)', 0.08, 0.34);
  tween(raw, 'opacity', 1, 0, 0.22, 0.38);
  const cables = [...art.querySelectorAll('.fan__cable')];
  const mid = (cables.length - 1) / 2;
  cables.forEach((c, k) => {
    const d = Math.abs(k - mid) * 0.04;
    c.querySelectorAll('.fan__wires:not(.fan__wires--lane) .fan__wire').forEach((w) => tween(w, 'strokeDashoffset', 1, 0, 0.16 + d, 0.68 + d));
    c.querySelectorAll('.fan__wires--lane .fan__wire').forEach((w) => tween(w, 'strokeDashoffset', 1, 0, 0.68 + d, 0.78 + d, 'linear'));
  });

  // Steps 2 and 3: the signal runs down each cable in turn, inking it behind its front, and each machine switches on as it
  // arrives: the connector fills, the outline inks in from the connector side, the dashed outline lets go (its status lamp
  // filling as the ink passes), the label brightens, then the machine moves into its working pose.
  const START = [1.08, 1.3, 1.52, 2.1, 2.36];
  const RUN = 0.15, CROSS = 0.03, WIPE = 0.06, POSE = 0.13;
  cables.forEach((c, k) => {
    const t0 = START[k] ?? (1 + (k * (N - 1)) / cables.length), t1 = t0 + RUN, t2 = t1 + CROSS, t3 = t2 + WIPE, t4 = t3 + POSE;
    c.querySelectorAll('.fan__live:not(.fan__live--lane) .fan__wire').forEach((w) => tween(w, 'strokeDashoffset', 1, 0, t0, t1, 'linear'));
    c.querySelectorAll('.fan__live--lane .fan__wire').forEach((w) => tween(w, 'strokeDashoffset', 1, 0, t1, t2, 'linear'));
    c.querySelectorAll('.fan__front').forEach((dot) => {
      const lane2 = dot.classList.contains('fan__front--lane');
      const [a, b] = lane2 ? [t1, t2] : [t0, t1];
      const pts = dot.dataset.path.split(',').map((s) => s.trim().split(' ').map(Number));
      const kf = [{ offset: 0, transform: `translate(${pts[0][0]}px, ${pts[0][1]}px)` }];
      pts.forEach(([x, y], i) => kf.push({ offset: (a + ((b - a) * i) / (pts.length - 1)) / N, transform: `translate(${x}px, ${y}px)`, easing: 'linear' }));
      kf.push({ offset: 1, transform: kf[kf.length - 1].transform });
      const m = dot.animate(kf, { duration: D, fill: 'both' }); m.pause(); hold(m, a, b); scrub.push(m);
      track(dot, 'opacity', [[a - 0.01, 0, 'linear'], [a, 1, 'linear'], [b - (lane2 ? 0 : 0.002), 1, 'linear'], [b + (lane2 ? 0.02 : 0.002), 0]]);
    });
    const u = art.querySelector(`.fan__unit[data-unit="${k}"]`);
    if (!u) return;
    const q = (s) => u.querySelector(s);
    // Under forced colours the system's colours stand; only the brand palette is tweened.
    if (!forced.matches) {
      tween(q('.fan__conn'), 'fill', lane, ink, t2 - 0.01, t2 + 0.01, 'linear');
      tween(q('.fan__conn'), 'stroke', ink2, ink, t2 - 0.01, t2 + 0.01, 'linear');
      tween(q('.fan__label'), 'fill', ink2, ink, t2, t3);
    }
    // The ink carries the signal's speed in from the connector, then settles.
    tween(q('.fan__on'), 'clipPath', 'inset(-12px 100% -12px -12px)', 'inset(-12px -12px -12px -12px)', t2, t3, OUT);
    tween(q('.fan__off'), 'opacity', 1, 0, t3 - 0.01, t3 + 0.02, 'linear');
    // The working pose, then, while the film runs on, the work itself (data-idle: the stops after the pose, spread evenly
    // to the end of the film and ending back at the working pose, so the still version matches): wheels turn, the drone
    // holds its hover, the wrist works.
    u.querySelectorAll('.fan__on .fan__j').forEach((j) => {
      const idle = j.dataset.idle ? j.dataset.idle.split('|') : [];
      const end = N - 0.08;
      // A steady motion (the wheels) turns at one speed from the moment the machine comes on to the end of the film.
      if (j.dataset.idleEase === 'linear') { track(j, 'transform', [[t3, j.dataset.rest, 'linear'], [end, idle[idle.length - 1]]]); return; }
      const stops = [[t3, j.dataset.rest], [t4, j.dataset.on]];
      idle.forEach((v, i) => stops.push([t4 + ((end - t4) * (i + 1)) / idle.length, v]));
      track(j, 'transform', stops);
    });
    tween(q('.fan__on .fan__still'), 'opacity', 1, 0, t3, t3 + POSE / 2);
    tween(q('.fan__on .fan__spin'), 'opacity', 0, 1, t3, t3 + POSE / 2);
  });
}
let lastT = -1;
const scrubTo = (p) => {
  const t = (Math.min(N, Math.max(0, p)) / N) * D;
  if (t === lastT) return;
  const was = lastT;
  lastT = t;
  for (const a of scrub) {
    // Held before its window then and now, or after it then and now: nothing to change.
    if (was >= 0 && ((t <= a.t0 && was <= a.t0) || (t >= a.t1 && was >= a.t1))) continue;
    a.currentTime = t;
  }
};

let raf = 0;
function tick() {
  raf = 0;
  if (!filmOnNow()) return;
  const { s, step } = filmPos();
  const p = Math.min(N, Math.max(0, s / step));
  if (pending !== null && Math.abs(p - pending) < 0.01) pending = null;
  scrubTo(p);
  // The scene on stage changes where its heading does (the middle of the heading change).
  const k = Math.min(N - 1, Math.floor(p));
  setScene(Math.min(N, k + (p - k >= HEAD(k)[1] ? 1 : 0)));
  // Index bars fill as the film plays: each scene's bar fills on the way to it.
  fills.forEach((el, i) => { if (el) el.style.transform = `scaleX(${i === 0 ? 1 : Math.min(1, Math.max(0, p - (i - 1))).toFixed(3)})`; });
}
const queueTick = () => { if (!raf) raf = requestAnimationFrame(tick); };
// Where the film is, in steps (0 is the hero, N the last scene), for analytics.js to read; null when the film is off.
if (film && steps.length) window.arjasFilm = { progress: () => (filmOnNow() ? (({ s, step }) => s / step)(filmPos()) : null), last: N };

// The drawing fits the stage's height, scaled about the seam so the seam stays on the lane's edge. Below a scale where
// its smallest text (the transcript, 17 units) would drop under 12px, the still sequence is the better page.
const DRAW_W = 1312, FIT_H = 560, MIN_SCALE = 0.68;
function sizeFigure() {
  const box = figure.getBoundingClientRect();
  if (!box.width || !box.height) return false;
  const k = Math.min(1, box.height / ((box.width * FIT_H) / DRAW_W));
  const s = (box.width * k) / DRAW_W;
  if (s < MIN_SCALE) return false;
  figure.style.setProperty('--k', k.toFixed(4));
  return true;
}
// Spacing. Each scene's head is dropped so its last line sits the same distance above the drawing whatever its length
// (its lane note drops with it, so the pair stays level); the drawing's row is set to the drawing's own height, and the
// space left over is shared above the head and below the drawing, so head and drawing read as one block.
function layoutStage() {
  scenes.forEach((sc) => sc.style.removeProperty('--drop'));
  const gap = parseFloat(getComputedStyle(stage).getPropertyValue('--gap-v')) || 24;
  stage.style.removeProperty('--vis-h');
  stage.style.setProperty('--fill-a', '0px');
  stage.style.setProperty('--fill-b', `${gap}px`);
  const ok = sizeFigure();
  if (ok) {
    const hs = scenes.map((sc) => Math.max(sc.querySelector(':scope > .scene__main').getBoundingClientRect().height, sc.querySelector(':scope > .scene__lane').getBoundingClientRect().height));
    const top = Math.max(...hs);
    scenes.forEach((sc, i) => sc.style.setProperty('--drop', `${(top - hs[i]).toFixed(1)}px`));
    stage.style.setProperty('--vis-h', `${(art.getBoundingClientRect().height + gap).toFixed(1)}px`);
  }
  stage.style.removeProperty('--fill-a');
  stage.style.removeProperty('--fill-b');
  return ok;
}

// The voice runs off the left edge of the screen; its last few words fade there rather than being cut mid-word.
function fadeTape() {
  const t = art.querySelector('.fan__tape--done');
  const r = t.getBoundingClientRect();
  if (!r.width) return;
  const a = Math.max(0, -r.left - stage.getBoundingClientRect().left);
  t.style.setProperty('--fade-a', `${((100 * a) / r.width).toFixed(2)}%`);
  t.style.setProperty('--fade-b', `${((100 * (a + 72)) / r.width).toFixed(2)}%`);
}

// The film switches on scrubbed: its morphs follow the scroll from the first frame, so nothing plays by itself on load.
function filmOn() {
  if (!canScrub) return;
  root.classList.add('film-on');
  if (!layoutStage()) { filmOff(); return; }
  fadeTape();
  delete film.dataset.scene;
  buildScrub();
  tick();
}

function filmOff() {
  cancelScrub();
  root.classList.remove('film-on');
  if (!film) return;
  delete film.dataset.scene;
  figure.style.removeProperty('--k');
  ['--vis-h', '--fill-a', '--fill-b'].forEach((p) => stage.style.removeProperty(p));
  scenes.forEach((sc) => { sc.style.removeProperty('--drop'); delete sc.dataset.pos; });
  requestAnimationFrame(fadeTape);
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
// A resize keeps the film (and the scene, and focus) where it is; it only re-fits, or gives way when it no longer fits.
const sync = () => {
  if (!wants.matches) { dropFilm(); return; }
  if (filmOnNow()) { if (layoutStage()) { fadeTape(); queueTick(); } else dropFilm(); return; }
  filmOn();
};
if (film && stage && figure && art && steps.length) {
  sync();
  wants.addEventListener('change', sync);
  forced.addEventListener('change', () => { if (filmOnNow()) { buildScrub(); tick(); } });
  let t = 0;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(sync, 150); }, { passive: true });
  window.addEventListener('scroll', queueTick, { passive: true });
  // Late fonts, larger text or wider spacing can grow the scene heads; the drawing re-fits, or the film gives way.
  if ('ResizeObserver' in window) {
    let f = 0;
    const recheck = () => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { if (filmOnNow() && !layoutStage()) dropFilm(); }); };
    const heads = new ResizeObserver(recheck);
    film.querySelectorAll('.scene > *').forEach((el) => heads.observe(el));
  }
}

// In the film, scenes share one stage, so jump to a scene's scroll position instead of its element. A jump on screen
// scrolls smoothly, so the morph plays on the way; from off screen it lands at once.
function scrollToScene(n) {
  const { s, step } = filmPos();
  const r = film.getBoundingClientRect();
  const offscreen = r.bottom <= 0 || r.top >= innerHeight;
  const base = window.scrollY - s;
  const from = pending ?? s / step;
  pending = offscreen ? null : n;
  jumpUntil = performance.now() + 1200;
  // A jump of more than one scene cuts to the scene next to the target and plays only the last change: the scenes in
  // between would only flash past.
  if (!offscreen && Math.abs(n - from) > 1) window.scrollTo({ top: Math.max(0, base + (n - Math.sign(n - from)) * step) });
  window.scrollTo({ top: Math.max(0, base + n * step), behavior: offscreen ? 'auto' : 'smooth' });
  queueTick();
}
// A jump is over when it lands, or as soon as the visitor takes the scroll back (a wheel, a touch, a scrolling key), so
// paging always counts from where they are. A scroll that ends short of the target is the visitor's too, unless it ends
// while the jump is still in flight (the cut that starts a long jump ends at once).
let jumpUntil = 0;
window.addEventListener('scrollend', () => { if (pending === null || !filmOnNow()) return; const { s, step } = filmPos(); if (Math.abs(s / step - pending) < 0.02 || performance.now() > jumpUntil) pending = null; });
['wheel', 'touchstart'].forEach((type) => window.addEventListener(type, () => { pending = null; }, { passive: true }));
document.addEventListener('keydown', (e) => { if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) pending = null; });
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
  // Count from where a smooth jump is heading, so quick presses keep stepping on.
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
