// Arjas: progressive enhancement only. With scripting off, under reduced motion, on narrow screens, or on screens
// too short to hold the stage, the film is a plain sequence; the pinned notes simply sit at the top of their rows.

const root = document.documentElement;
const film = document.querySelector('[data-film]');
const stage = film && film.querySelector('.film__stage');
const figure = film && film.querySelector('.crimp-fig');
const steps = film ? [...film.querySelectorAll('.film__steps > span')] : [];
const index = film ? [...film.querySelectorAll('.film__index [data-goto]')] : [];
const fills = index.map((b) => b.querySelector('.film__bar i'));
const wants = matchMedia('(prefers-reduced-motion: no-preference) and (min-width: 68.0625rem) and (min-height: 40rem)');
const filmOnNow = () => root.classList.contains('film-on');
const sceneOf = (n) => film.querySelector(`.scene[data-n="${n}"]`);
const headingOf = (n) => { const s = sceneOf(n); return s && s.querySelector('h1, h2'); };

// Each scene's heading is where focus lands when the film moves on without the visitor tabbing there.
if (film) film.querySelectorAll('.scene h1, .scene h2').forEach((h) => h.setAttribute('tabindex', '-1'));

function setScene(n, quiet = false) {
  if (!film || film.dataset.scene === String(n)) return;
  film.dataset.scene = String(n);
  figure.dataset.state = String(n);
  index.forEach((b) => (b.dataset.goto === String(n) ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  if (quiet) return;
  // Focus never stays behind in a scene that has left the stage.
  const held = document.activeElement && document.activeElement.closest && document.activeElement.closest('.scene');
  if (held && film.contains(held) && held.dataset.n !== String(n)) headingOf(n)?.focus({ preventScroll: true });
}

// The scene is worked out from where the steps sit, so it is right however the visitor arrived (scrolling, a jump, a link).
// The index bars show the same thing: scenes passed are full, the current one fills as you scroll through it.
let raf = 0;
function tick() {
  raf = 0;
  if (!filmOnNow()) return;
  const mid = innerHeight / 2;
  const rects = steps.map((s) => s.getBoundingClientRect());
  let n = 0;
  rects.forEach((r, i) => { if (r.top <= mid) n = i; });
  const p = Math.min(1, Math.max(0, (mid - rects[n].top) / rects[n].height));
  setScene(n);
  fills.forEach((el, i) => { if (el) el.style.transform = `scaleX(${i < n ? 1 : i === n ? p.toFixed(3) : 0})`; });
}
const queueTick = () => { if (!raf) raf = requestAnimationFrame(tick); };

// The drawing fits the stage's height. Its seam stays on the lane's edge and its lane labels keep the lane's inset;
// below a scale where its smallest text would drop under 12px, the static sequence is the better page.
const DRAW_W = 1312, FIT_H = 552, LABEL_UNITS = 40, LEAD_UNITS = 28, MIN_SCALE = 0.64;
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

function filmOn() {
  root.classList.add('film-on');
  if (!sizeFigure()) { filmOff(); return; }
  delete film.dataset.scene;
  tick();
}

function filmOff() {
  root.classList.remove('film-on');
  if (!film) return;
  delete film.dataset.scene;
  figure.dataset.state = '0';
  ['--k', '--dx', '--ls'].forEach((p) => figure.style.removeProperty(p));
  index.forEach((b) => b.removeAttribute('aria-current'));
}

// A resize keeps the film (and the scene, and focus) where it is; it only re-fits, or gives way when it no longer fits.
const sync = () => {
  if (!wants.matches) { filmOff(); return; }
  if (filmOnNow()) { if (sizeFigure()) queueTick(); else filmOff(); return; }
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
    const recheck = () => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { if (filmOnNow() && !sizeFigure()) filmOff(); }); };
    const heads = new ResizeObserver(recheck);
    film.querySelectorAll('.scene > *').forEach((el) => heads.observe(el));
  }
}

// In the film, scenes share one stage, so jump to a scene's scroll position instead of its element.
function scrollToScene(n) {
  const step = steps[n];
  const y = step.getBoundingClientRect().top + window.scrollY + step.offsetHeight / 2 - window.innerHeight / 2;
  window.scrollTo({ top: Math.max(0, y) });
  setScene(n);
  queueTick();
}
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
