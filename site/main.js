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
  requestAnimationFrame(() => requestAnimationFrame(() => { if (filmOnNow()) root.classList.add('film-ready'); }));
}
let lastChange = -Infinity;

function setScene(n, quiet = false) {
  if (!film || film.dataset.scene === String(n)) return;
  const now = performance.now();
  if (now - lastChange < 250 && root.classList.contains('film-ready')) { lastChange = now; quietly(() => setScene(n, quiet)); return; }
  lastChange = now;
  film.dataset.scene = String(n);
  figure.dataset.state = String(n);
  index.forEach((b) => (b.dataset.goto === String(n) ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  // Each scene knows which side of the stage it is on, so its head leaves and arrives the way the visitor scrolls.
  scenes.forEach((s) => { const k = Number(s.dataset.n); s.dataset.pos = k < n ? 'past' : k > n ? 'next' : 'now'; });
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
let raf = 0;
function tick() {
  raf = 0;
  if (!filmOnNow()) return;
  const { n, p } = filmPos();
  setScene(n);
  fills.forEach((el, i) => { if (el) el.style.transform = `scaleX(${i < n ? 1 : i === n ? p.toFixed(3) : 0})`; });
}
const queueTick = () => { if (!raf) raf = requestAnimationFrame(tick); };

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

// The morphs (styles.css, Phase 4) switch on only after the film's first frame, so nothing animates on load.
function filmOn() {
  root.classList.add('film-on');
  if (!sizeFigure()) { filmOff(); return; }
  delete film.dataset.scene;
  // A link to /#how opens on scene 1 before the morphs switch on, so arrival never plays one.
  if (location.hash === '#how') { const { s, step } = filmPos(); window.scrollTo({ top: Math.max(0, window.scrollY - s + step + 2) }); }
  tick();
  requestAnimationFrame(() => requestAnimationFrame(() => { if (filmOnNow()) root.classList.add('film-ready'); }));
}

function filmOff() {
  root.classList.remove('film-on', 'film-ready');
  if (!film) return;
  delete film.dataset.scene;
  figure.dataset.state = '0';
  ['--k', '--dx', '--ls'].forEach((p) => figure.style.removeProperty(p));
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
  if (filmOnNow()) { if (sizeFigure()) queueTick(); else dropFilm(); return; }
  filmOn();
};
if (film && stage && figure && steps.length) {
  sync();
  wants.addEventListener('change', sync);
  let t = 0;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(sync, 150); }, { passive: true });
  window.addEventListener('scroll', queueTick, { passive: true });
  // Larger text or wider spacing can grow the scene heads; the drawing re-fits, or the film gives way to the sequence.
  if ('ResizeObserver' in window) {
    let f = 0;
    const recheck = () => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { if (filmOnNow() && !sizeFigure()) dropFilm(); }); };
    const heads = new ResizeObserver(recheck);
    film.querySelectorAll('.scene > *').forEach((el) => heads.observe(el));
  }
}

// In the film, scenes share one stage, so jump to a scene's scroll position (just inside its step) instead of its element.
function scrollToScene(n) {
  const { s, step } = filmPos();
  const r = film.getBoundingClientRect();
  const go = () => { window.scrollTo({ top: Math.max(0, window.scrollY - s + n * step + 2) }); setScene(n); queueTick(); };
  // Arriving from off screen, the visitor never saw the scene that was on stage: land on the new one without a morph.
  if (r.bottom <= 0 || r.top >= innerHeight) quietly(go); else go();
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
  if (fwd && n < steps.length - 1) { e.preventDefault(); scrollToScene(n + 1); }
  else if (back && n > 0) { e.preventDefault(); scrollToScene(n - 1); }
});
// A jump into the film puts the scene on stage and focus on its heading, so the next Tab continues from there.
function jumpTo(n) { scrollToScene(n); headingOf(n)?.focus({ preventScroll: true }); }
document.addEventListener('click', (e) => {
  if (!filmOnNow()) return;
  const go = e.target.closest('.film__index [data-goto]');
  if (go) { scrollToScene(Number(go.dataset.goto)); return; }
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
    if (s && s.dataset.n !== film.dataset.scene) scrollToScene(Number(s.dataset.n));
  });
  // Find in page: a match selected in a scene that is not on stage brings that scene on stage.
  document.addEventListener('selectionchange', () => {
    if (!filmOnNow()) return;
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.anchorNode) return;
    const el = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    const s = el && el.closest('.scene');
    if (s && film.contains(s) && s.dataset.n !== film.dataset.scene) scrollToScene(Number(s.dataset.n));
  });
}

// The masthead marks the section in view.
const navLinks = [...document.querySelectorAll('.masthead__nav a')];
const linkFor = { top: '#how', dataset: '#dataset', log: '#log' };
if (navLinks.length && 'IntersectionObserver' in window) {
  const nav = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const href = linkFor[e.target.id];
      navLinks.forEach((a) => (a.getAttribute('href') === href ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    }
  }, { rootMargin: '-50% 0px -50% 0px' });
  document.querySelectorAll('main section[id]').forEach((s) => nav.observe(s));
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
