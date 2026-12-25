// Scroll motion for the sections below the story. Every element marked data-rv carries a number, --p, that runs from 0
// as it comes onto the screen to 1 once it has arrived; the stylesheet turns that number into movement, so the motion
// follows the scroll in both directions and eases to rest. Headings marked "words" light up a word at a time.
// Without this script, or under reduced motion, everything is simply in place.
(() => {
  const root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const items = [...document.querySelectorAll('[data-rv]')].map((el) => ({ el, y: 0, h: 0, p: -1, cur: 0, delay: Number(el.dataset.rvDelay || 0), span: Number(el.dataset.rvSpan || 0.5), kind: el.dataset.rv }));
  if (!items.length) return;

  // a heading becomes a run of words, each with its place in line, so they can light up in order
  document.querySelectorAll('[data-rv="words"]').forEach((el) => {
    let n = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((c) => {
        if (c.nodeType === 3) {
          const frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(' '); return; }
            const w = document.createElement('span'); w.className = 'w'; w.style.setProperty('--i', n++); w.textContent = part; frag.append(w);
          });
          c.replaceWith(frag);
        } else if (c.nodeType === 1) walk(c);
      });
    };
    walk(el);
    el.style.setProperty('--n', n + 2);
  });

  // where each element sits on the page, measured from its layout box so its own movement never feeds back
  const top = (el) => { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };
  // An element close to the end of the page can never be scrolled far enough to arrive, so its journey is shortened
  // to end where the page does.
  const measure = () => {
    const vh = innerHeight, max = Math.max(0, root.scrollHeight - vh);
    items.forEach((it) => { it.y = top(it.el); it.h = it.el.offsetHeight; it.cap = Math.min(1, Math.max(0.15, (max + vh * 0.94 - it.y) / (vh * it.span) - it.delay)); });
  };
  root.classList.add('rv');
  measure();
  addEventListener('resize', measure);
  addEventListener('load', measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

  let running = false, last = 0;
  const seen = new Set();
  const frame = (now) => {
    if (!running) return;
    const dt = Math.min(64, now - (last || now)); last = now;
    const k = 1 - Math.exp(-dt / 130), vh = innerHeight, sy = scrollY;
    for (const it of items) {
      const raw = ((sy + vh * 0.94 - it.y) / (vh * it.span) - it.delay) / it.cap;
      const goal = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      it.cur += (goal - it.cur) * k;
      if (Math.abs(goal - it.cur) < 0.0006) it.cur = goal;
      if (Math.abs(it.cur - it.p) > 0.0004) { it.p = it.cur; it.el.style.setProperty('--p', it.cur.toFixed(4)); }
      const inNow = it.cur > 0.82;
      if (inNow !== it.in) { it.in = inNow; it.el.classList.toggle('is-in', inNow); }
    }
    requestAnimationFrame(frame);
  };
  // only work while one of these sections is on, or near, the screen
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); });
    const on = seen.size > 0;
    if (on && !running) { running = true; last = 0; measure(); requestAnimationFrame(frame); }
    else if (!on) running = false;
  }, { rootMargin: '40% 0px 40% 0px' });
  document.querySelectorAll('.after, .foot').forEach((el) => io.observe(el));
})();
