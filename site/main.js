// Arjas: progressive enhancement only. With scripting off, under reduced motion, on narrow screens, or on screens
// too short to hold the stage, the film is a plain sequence; the pinned notes simply sit at the top of their rows.

const root = document.documentElement;
const film = document.querySelector('[data-film]');
const stage = film && film.querySelector('.film__stage');
const figure = film && film.querySelector('.crimp-fig');
const steps = film ? [...film.querySelectorAll('.film__steps > span')] : [];
const index = film ? [...film.querySelectorAll('.film__index [data-goto]')] : [];
const wants = matchMedia('(prefers-reduced-motion: no-preference) and (min-width: 68.0625rem) and (min-height: 40rem)');
let io = null;
const filmOnNow = () => root.classList.contains('film-on');
const sceneOf = (n) => film.querySelector(`.scene[data-n="${n}"]`);
const headingOf = (n) => { const s = sceneOf(n); return s && s.querySelector('h1, h2'); };

// Each scene's heading is where focus lands when the film moves on without the visitor tabbing there.
if (film) film.querySelectorAll('.scene h1, .scene h2').forEach((h) => h.setAttribute('tabindex', '-1'));

function setScene(n) {
  if (!film || film.dataset.scene === String(n)) return;
  film.dataset.scene = String(n);
  figure.dataset.state = String(n);
  index.forEach((b) => (b.dataset.goto === String(n) ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  // Focus never stays behind in a scene that has left the stage.
  const held = document.activeElement && document.activeElement.closest && document.activeElement.closest('.scene');
  if (held && film.contains(held) && held.dataset.n !== String(n)) headingOf(n)?.focus({ preventScroll: true });
}

// The stage must hold the whole drawing; where the screen is too short, the static sequence is the better page.
const fits = () => figure.getBoundingClientRect().bottom <= stage.getBoundingClientRect().bottom + 1;

function filmOn() {
  root.classList.add('film-on');
  setScene(0);
  if (!fits()) { filmOff(); return; }
  io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) setScene(steps.indexOf(e.target));
  }, { rootMargin: '-50% 0px -50% 0px', threshold: 0 });
  steps.forEach((s) => io.observe(s));
}

function filmOff() {
  root.classList.remove('film-on');
  if (io) { io.disconnect(); io = null; }
  if (film) { delete film.dataset.scene; figure.dataset.state = '0'; }
}

const sync = () => { filmOff(); if (wants.matches && 'IntersectionObserver' in window) filmOn(); };
if (film && stage && figure && steps.length) {
  sync();
  wants.addEventListener('change', sync);
  let t = 0;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(sync, 150); }, { passive: true });
  // Larger text or wider spacing can push the drawing off the stage; when it does, the film gives way to the sequence.
  if ('ResizeObserver' in window) {
    let f = 0;
    const recheck = () => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { if (filmOnNow() && !fits()) filmOff(); }); };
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

// Keyboard: if focus lands in a scene that is not on stage, bring that scene on stage.
if (film) {
  film.addEventListener('focusin', (e) => {
    if (!root.classList.contains('film-on')) return;
    const s = e.target.closest('.scene');
    if (s && s.dataset.n !== film.dataset.scene) scrollToScene(Number(s.dataset.n));
  });
}

// Pins: on two-track widths, move each pinned element so its pin sits level with the point it explains.
// With data-pin-line, also draw the leader from that point to the seam (the lane's left edge, less the pin's ink).
const twoTracks = matchMedia('(min-width: 68.0625rem)');
function alignPins() {
  document.querySelectorAll('[data-pin-to]').forEach((el) => {
    el.style.marginTop = '';
    const section = el.closest('section');
    const line = section && section.querySelector(`.pinline[data-for="${el.dataset.pinKey}"]`);
    if (line) line.hidden = true;
    if (!twoTracks.matches || el.getClientRects().length === 0) return;
    const anchor = section.querySelector(el.dataset.pinTo);
    if (!anchor || anchor.getClientRects().length === 0) return;
    const a = anchor.getBoundingClientRect();
    const n = el.getBoundingClientRect();
    const pin = parseFloat(getComputedStyle(el).fontSize) * 0.7;
    const y = a.top + a.height / 2;
    el.style.marginTop = `${Math.max(0, y - (n.top + pin))}px`;
    if (!el.hasAttribute('data-pin-line')) return;
    const lane = el.closest('.lane').getBoundingClientRect();
    const box = section.getBoundingClientRect();
    const x0 = el.dataset.pinFrom === 'right' ? a.right + 12 : a.left + a.width / 2;
    const x1 = lane.left - 16;
    if (x1 <= x0) return;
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
