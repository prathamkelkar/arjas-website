// Back to top (and, on the home page, the masthead lockup) travel up rather than cut; on the home page the film rewinds
// on the way. It is the browser's own smooth scroll, so a wheel or touch takes over at once; under reduced motion it
// lands at once, in the same place. Focus moves to the page's heading only when the trip arrives (earlier, the film's
// focus handler would cut the trip short), so the next Tab starts at the top; if the visitor takes over, focus stays.
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href="#top"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    // For analytics: how far down the page the visitor was, and whether the trip arrived or they took over.
    const max = document.documentElement.scrollHeight - innerHeight;
    const scrollPct = max > 0 ? Math.round(Math.min(1, window.scrollY / max) * 100) : 100;
    // Only the Back to top link reports here; the masthead lockup has its own event (logo_clicked).
    const report = (outcome) => { if (window.arjasTrack && a.classList.contains('end__top')) window.arjasTrack('back_to_top_clicked', { scroll_pct: scrollPct, outcome }); };
    window.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
    let last = window.scrollY, still = 0;
    const watch = () => {
      const y = window.scrollY;
      if (y <= 0) { document.querySelector('h1')?.focus({ preventScroll: true }); report('arrived'); return; }
      if (y > last) { report('interrupted'); return; } // scrolled back down: the visitor took over
      still = y === last ? still + 1 : 0;
      if (still > 20) { report('interrupted'); return; } // stopped short: interrupted
      last = y;
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
})();
