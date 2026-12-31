// One scroll, one action. Between the first and the last of its stops, a scroll story moves from one resting point to
// the next: one turn of the wheel, one push on a trackpad, one swipe or one key press plays one action, however hard
// or long the push. Past the last stop the page scrolls freely again, and scrolling back up steps back the same way.
import { clamp, calm } from './common.js?v=4d5513f4';

const QUIET = 140;      // ms without a wheel event: the next one is a new push
const SWIPE = 28;       // px a finger travels before it counts as a swipe
const ARM = 16;         // px a push travels before it counts, among the firm stops
const NOTCH = 3;        // px of the smallest single click of a mouse wheel
const LONG = 400;       // ms: after this long without a wheel event the next one is a new push whatever its size
const SPAN = 80;         // ms of wheel events a push's strength is measured over
const TAIL = 0.955;     // how much of a swipe a trackpad still sends one sixtieth of a second later

// pace(from, to): how long one action takes, in ms, for the few that have their own time (0 or nothing: by its distance)
// firm: [from, to], the stretch of stops where a push has to be deliberate
export function stepScroll(track, stops, pace, firm) {
  const LAST = stops[stops.length - 1], NEAR = 0.004;
  const span = () => Math.max(1, track.offsetHeight - innerHeight);
  const top = () => track.getBoundingClientRect().top + scrollY;
  const place = () => (scrollY - top()) / span();
  const put = (p) => scrollTo({ top: top() + p * span(), behavior: 'instant' });

  let move = null;      // the action being played: { from, to, t0, ms }
  let queued = 0;       // one more step, asked for while an action was finishing
  let held = null;      // the stop the page rests on while a push is still dying away
  let free = 0;         // until when the page travels by itself (a link in the menu)
  let lastInput = -1e9; // when the visitor last pushed, swiped or pressed a key

  const inside = (p) => p >= -0.0005 && p <= LAST + 0.0005;
  const target = (p, dir) => (dir > 0 ? stops.find((x) => x > p + NEAR) : stops.findLast((x) => x < p - NEAR));

  function play(now) {
    if (!move) return;
    const k = clamp((now - move.t0) / move.ms);
    put(move.from + (move.to - move.from) * (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k)));
    if (k < 1) { requestAnimationFrame(play); return; }
    held = move.to; move = null;
    if (queued) { const d = queued; queued = 0; step(d); }
  }
  function go(to) {
    const from = place(), idle = !move;
    move = { from, to, t0: performance.now(), ms: calm ? 1 : (pace && pace(from, to)) || clamp(700 + Math.abs(to - from) * 12000, 800, 2000) };
    held = null; free = 0;
    if (idle) requestAnimationFrame(play);
  }
  // Is there an action that way? If there is, play it (or remember it, if the one before is nearly done).
  function step(dir) {
    if (move) { if (performance.now() - move.t0 > move.ms * 0.55 && target(move.to, dir) !== undefined) queued = dir; return true; }
    const p = place();
    if (!inside(p)) return false;
    const to = target(p, dir);
    if (to === undefined) { held = null; return false; }
    go(to); return true;
  }

  // ---------- Wheel and trackpad ----------
  // A trackpad goes on sending events long after the fingers have left it. They belong to the push that caused them.
  const push = { at: -1e9, dir: 0, size: 0, peak: 0, ours: false, t0: -1e9, sum: 0, n: 0, fired: false, low: 0, rise: 0 };
  let notch = 0, blind = 0;
  const recent = [];    // the last few wheel events: { t, px }
  // Among the firm stops a push has to mean it: a touch that only grazes the trackpad plays nothing, and what a swipe
  // goes on sending after the fingers have left it never counts as a second swipe.
  const firmly = () => { if (!firm) return false; const p = move ? move.to : place(); return p > firm[0] - NEAR && p < firm[1] + NEAR; };
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const now = e.timeStamp, gap = now - push.at, dir = Math.sign(e.deltaY), strict = firmly();
    if (!e.deltaY) { if (strict && gap < QUIET) push.at = now; return; }
    // (when a page is busy the browser adds waiting events together, so what counts is how fast the wheel turns, per
    // sixtieth of a second, by the browser's own time stamps)
    const px = Math.abs(e.deltaY) * (e.deltaMode ? 40 : 1);
    const size = px * (gap > (strict ? LONG : QUIET) ? 1 : Math.min(1, 16.7 / Math.max(gap, 1)));
    if (!strict) {
      const fresh = gap > QUIET || dir !== push.dir || (size > push.size * 1.8 + 12 && size > push.peak * 0.5); // it grew again: a second push
      const steady = !fresh && !move && size > push.peak * 0.75 && push.size > push.peak * 0.75;                          // still being pushed as hard as before
      push.size = fresh ? size : push.size * 0.6 + size * 0.4;
      push.peak = fresh ? size : Math.max(push.peak, size);
      push.low = push.size; push.rise = 0;
      push.at = now; push.dir = dir; lastInput = now; free = 0;
      if (fresh) { push.t0 = now; push.sum = 0; push.n = 0; push.fired = true; clearTimeout(notch); }
      if (fresh || (steady && push.ours)) push.ours = step(dir);
      if ((push.ours || move) && e.cancelable) e.preventDefault();
      return;
    }
    // How hard the push is right now: what the wheel sent over the last few frames, per sixtieth of a second. (Single
    // events say little: a busy page gets them late and in bunches.) After a hole the measure needs a moment to fill.
    const late = gap > 90 && gap <= LONG;
    if (gap > LONG) recent.length = 0;
    recent.push({ t: now, px }); while (recent[0].t < now - SPAN) recent.shift();
    if (late) blind = now + SPAN;
    const hard = recent.reduce((a, r) => a + r.px, 0) * 16.7 / SPAN, sure = now >= blind;
    const left = push.size * Math.pow(TAIL, gap / 16.7);       // what the push before would still be sending by now
    // a second swipe: the push had been dying away, and now it climbs again, three events running
    push.rise = sure && push.low < push.peak * 0.8 && hard > push.low * 1.5 + 6 ? push.rise + 1 : 0;
    const fresh = dir !== push.dir || gap > LONG || push.rise >= 3;
    if (fresh) { recent.length = 0; recent.push({ t: now, px }); blind = 0; push.rise = 0; push.size = push.peak = push.low = px * 16.7 / SPAN; }
    else if (!sure) push.size = left;
    else { push.size = hard; if (hard >= push.peak) push.peak = push.low = hard; else push.low = Math.min(push.low, hard); }
    push.at = now; push.dir = dir; lastInput = now; free = 0;
    if (fresh) {
      push.t0 = now; push.sum = 0; push.n = 0; push.fired = false; push.ours = false;
      // one click of a mouse wheel is a single event, and it means it
      clearTimeout(notch); notch = setTimeout(() => { if (!push.fired && push.n === 1 && push.sum >= NOTCH) { push.fired = true; push.ours = step(push.dir); } }, 70);
    }
    push.sum += px; push.n += 1;
    if (!push.fired && push.sum >= ARM) { push.fired = true; push.ours = step(dir); }
    if ((push.ours || move || target(place(), dir) !== undefined) && e.cancelable) e.preventDefault();
  }, { passive: false });

  // ---------- Touch ----------
  let finger = null;
  addEventListener('touchstart', (e) => { finger = e.touches.length === 1 ? { y: e.touches[0].clientY, x: e.touches[0].clientX, dir: 0, ours: null } : null; }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!finger || e.touches.length > 1) return;
    lastInput = performance.now(); free = 0;
    const dy = finger.y - e.touches[0].clientY, dx = finger.x - e.touches[0].clientX;
    if (finger.ours === null) {
      if (Math.abs(dy) < 3 || Math.abs(dx) > Math.abs(dy)) return;
      const p = place(); finger.dir = Math.sign(dy);
      finger.ours = Boolean(move) || (inside(p) && target(p, finger.dir) !== undefined); finger.done = false;
      if (!finger.ours) held = null;
    }
    if (!finger.ours) return;
    if (e.cancelable) e.preventDefault();
    if (!finger.done && Math.abs(dy) > SWIPE) { finger.done = true; step(Math.sign(dy)); }
  }, { passive: false });
  const lift = () => { finger = null; }; addEventListener('touchend', lift); addEventListener('touchcancel', lift);

  // ---------- Keys ----------
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, button, [contenteditable]')) return;
    const dir = e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey) ? 1 : e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey) ? -1 : 0;
    if (!dir) { if (e.key === 'Home' || e.key === 'End') { held = null; free = performance.now() + 2500; } return; }
    lastInput = performance.now(); free = 0;
    if (e.repeat && move) { e.preventDefault(); return; }
    if (step(dir)) e.preventDefault();
  });

  // ---------- Coming in from below, and coming to rest between two stops ----------
  let before = place(), rest = 0;
  const settle = () => {
    const p = place();
    if (move || finger || !inside(p) || p < 0 || performance.now() < free) return;
    const near = stops.reduce((a, x) => (Math.abs(x - p) < Math.abs(a - p) ? x : a));
    if (Math.abs(near - p) > 0.0012) go(near);
  };
  addEventListener('scroll', () => {
    if (move) { before = move.to; return; }
    const p = place(), now = performance.now(), pushed = now - lastInput < 1500 && now > free;
    // what is left of a push must not carry the page off the stop it has just reached
    if (held !== null && push.ours && now - push.at < QUIET) { put(held); return; }
    if (pushed && before > LAST + 0.0005 && p < LAST) { push.ours = true; if (finger) { finger.ours = true; finger.done = true; } go(LAST); before = LAST; return; }
    before = p;
    clearTimeout(rest); rest = setTimeout(settle, 320);
  }, { passive: true });
  addEventListener('resize', () => { if (held !== null && !move) put(held); });

  return {
    // is an action being played right now?
    get moving() { return Boolean(move); },
    // a link in the page goes to a point in the story: to the nearest stop if it is among them, freely if it is not
    to(p, scroll) {
      if (p <= LAST && inside(place())) { go(stops.reduce((a, x) => (Math.abs(x - p) < Math.abs(a - p) ? x : a))); return; }
      held = null; move = null; queued = 0; free = performance.now() + 2500; scroll(p);
    },
  };
}
