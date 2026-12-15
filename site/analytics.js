// Arjas analytics: the named events in analytics-events.md, sent to PostHog in cookieless mode (no cookies, no
// storage, so no banner is needed; cookieless mode must also be switched on in the PostHog project's settings).
// Never sends what a visitor types: no names, addresses or message text, only which field and how long.
// The project key is added at deploy from a repository secret (the built pages carry a placeholder); anything that is
// not a well-formed PostHog project key, the placeholder included, leaves analytics off. Never sends from localhost.
// Debug: set localStorage arjas_analytics_debug to '1' to log every event and keep them in window.__arjasEvents.
(() => {
  const me = document.currentScript;
  const rawKey = (me && me.dataset.posthogKey) || '';
  const rawHost = (me && me.dataset.posthogHost) || '';
  const KEY = /^phc_[A-Za-z0-9]{20,}$/.test(rawKey) ? rawKey : '';
  const HOST = /^https:\/\/(us|eu)\.i\.posthog\.com$/.test(rawHost) ? rawHost : 'https://us.i.posthog.com';
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  let debug = false;
  try { debug = localStorage.getItem('arjas_analytics_debug') === '1'; } catch { /* storage blocked: no debug */ }
  const live = Boolean(KEY) && !local;

  if (live) {
    // PostHog's loader, verbatim from posthog.com/docs/libraries/js: a stub that queues calls until array.js arrives.
    !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],Object.defineProperty(u,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e}}),Object.defineProperty(u.people,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(){return u.toString(1)+".people (stub)"}}),o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
    window.posthog.init(KEY, {
      api_host: HOST,
      defaults: '2026-08-30',
      cookieless_mode: 'always', // no cookies or storage; identity is a privacy-preserving hash on PostHog's servers
      person_profiles: 'identified_only', // we never identify anyone, so every visitor stays anonymous
      capture_pageview: false, // sent below, once the page's context is registered, so it carries it
      capture_pageleave: true,
      autocapture: true,
      rageclick: true,
      capture_dead_clicks: true,
      capture_exceptions: true,
      capture_performance: { web_vitals: true },
      session_recording: { maskAllInputs: true, blockSelector: '.reach__form' },
    });
  }

  const t0 = performance.now();
  const root = document.documentElement;
  const film = document.querySelector('[data-film]');
  const page = document.querySelector('.reach') ? 'contact' : 'home';
  const mq = (q) => matchMedia(q).matches;
  const secs = (ms) => Math.round(ms / 100) / 10;
  const sinceLoad = () => secs(performance.now() - t0);
  const scrollPct = () => { const max = root.scrollHeight - innerHeight; return max > 0 ? Math.round(Math.min(1, Math.max(0, scrollY / max)) * 100) : 100; };
  const visible = () => document.visibilityState === 'visible';
  const done = new Set(); // events and pairs sent once per visit
  const once = (key, fn) => { if (!done.has(key)) { done.add(key); fn(); } };
  const BEACON = { transport: 'sendBeacon', send_instantly: true };

  // ---------- Context on every event ----------
  const filmMode = () => {
    if (!film) return null;
    if (!root.classList.contains('film-on')) return 'static';
    if (root.classList.contains('film--compact')) return 'compact';
    if (root.classList.contains('film--stack')) return mq('(orientation: landscape) and (min-width: 56rem)') ? 'split' : 'stack';
    return 'wide';
  };
  const staticReason = () => (filmMode() !== 'static' ? null : mq('(prefers-reduced-motion: reduce)') ? 'reduced_motion' : !mq('(min-width: 68.0625rem)') ? 'narrow_window' : 'short_window');
  const viewport = () => (innerWidth < 640 ? 'phone' : innerWidth <= 1088 ? 'tablet' : innerWidth < 1600 ? 'laptop' : 'desktop');
  const entry = (() => {
    if (page !== 'contact') return null;
    if (!document.referrer) return 'direct';
    try { return new URL(document.referrer).host === location.host ? (/\/contact\/?$/.test(new URL(document.referrer).pathname) ? 'contact' : 'home') : 'external'; } catch { return 'external'; }
  })();
  const build = document.querySelector('meta[name="arjas-build"]');
  const context = () => {
    const c = { page, host: location.hostname, viewport: viewport(), input: mq('(pointer: coarse)') ? 'touch' : 'mouse', site_version: build ? build.content : null };
    if (film) { c.film_mode = filmMode(); c.static_reason = staticReason(); }
    if (entry) c.entry = entry;
    return c;
  };

  // ---------- Sending ----------
  const send = (name, props = {}, opts) => {
    const data = { ...context(), ...props };
    if (debug) { (window.__arjasEvents = window.__arjasEvents || []).push({ name, data }); console.info(`[arjas] ${name} ${JSON.stringify(data)}`); }
    if (live) window.posthog.capture(name, data, opts);
  };
  window.arjasTrack = send; // contact.js and top.js report through this

  // The pageview goes once the other scripts have set the film's mode, so it carries the full context too.
  document.addEventListener('DOMContentLoaded', () => {
    if (live) { window.posthog.register(context()); window.posthog.capture('$pageview'); }
    if (location.hash && location.hash.length > 1) send('deep_link_arrived', { hash: location.hash });
  });

  // ---------- One clock for time on screen (only while the tab is visible) ----------
  const clocks = new Set();
  let lastTick = performance.now();
  setInterval(() => {
    const now = performance.now(), dt = now - lastTick;
    lastTick = now;
    if (!visible()) return;
    clocks.forEach((fn) => fn(dt));
  }, 250);

  // ---------- Clicks: the hero link, the sections, the action, the lockup, the skip link ----------
  const viewed = []; // sections seen, in order
  const targetOf = (href) => ({ '#vision': 'vision', '#process': 'process', '#why-now': 'why_now' }[(href.match(/#.*$/) || [''])[0]] || href);
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (a.classList.contains('skip')) send('skip_link_used');
    else if (a.classList.contains('textlink') && a.closest('#top')) send('hero_cta_clicked', { scroll_pct: scrollPct() });
    else if (a.closest('.masthead__nav')) send('nav_clicked', { target: targetOf(href), location: 'masthead' });
    else if (a.closest('.end__col')) send('nav_clicked', { target: targetOf(href), location: 'end_columns' });
    else if (a.classList.contains('lockup')) send('logo_clicked');
    else if (/contact\/$/.test(href)) {
      send('talk_to_us_clicked', {
        location: a.closest('.masthead') ? 'masthead' : 'end_field',
        film_scene: film && root.classList.contains('film-on') && inView(film) ? Number(film.dataset.scene || 0) + 1 : null,
        scroll_pct: scrollPct(), seconds_since_load: sinceLoad(), sections_seen: viewed.slice(),
      });
    }
  }, true);

  // ---------- Copying the site's own words (never anything typed into the form) ----------
  const sectionOf = (node) => {
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    if (!el) return null;
    const sc = el.closest('[data-film] .scene');
    if (sc) return `film_scene_${Number(sc.dataset.n) + 1}`;
    const sec = el.closest('section[id], footer, header');
    if (!sec) return 'page';
    return { contact: 'end', top: page === 'contact' ? 'contact' : 'hero', 'why-now': 'why_now' }[sec.id] || sec.id || sec.tagName.toLowerCase();
  };
  document.addEventListener('copy', () => {
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA)$/.test(active.tagName)) return;
    const sel = getSelection();
    const text = sel ? sel.toString().trim() : '';
    if (!text || (sel.anchorNode && sel.anchorNode.parentElement && sel.anchorNode.parentElement.closest('form'))) return;
    send('text_copied', { section: sectionOf(sel.anchorNode), text: text.slice(0, 120) });
  });

  // ---------- Fonts that did not arrive ----------
  window.addEventListener('load', () => setTimeout(() => {
    if (!document.fonts) return;
    const failed = new Set();
    document.fonts.forEach((f) => { if (/Schibsted|Newsreader/i.test(f.family) && (f.status === 'error' || f.status === 'loading')) failed.add(f.family.replace(/"/g, '')); });
    failed.forEach((font) => send('fonts_failed', { font }));
  }, 3000));

  // ---------- Sections after the film: viewed (a second, half in view) and read (time on screen when it leaves) ----------
  const inView = (el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; };
  const shareSeen = (entryIO) => entryIO.intersectionRect.height / Math.max(1, Math.min(entryIO.boundingClientRect.height, innerHeight));
  const watch = (el, name, { minSeen = 0.5, viewAfter = 1000, onView, onLeave }) => {
    let on = false, stint = 0, total = 0, viewedOnce = false;
    clocks.add((dt) => {
      if (!on) return;
      stint += dt; total += dt;
      if (!viewedOnce && stint >= viewAfter) { viewedOnce = true; onView && onView(); }
    });
    const leave = (opts) => { if (on && stint >= viewAfter && onLeave) onLeave(stint, total, opts); stint = 0; };
    new IntersectionObserver((list) => list.forEach((en) => {
      const now = en.isIntersecting && shareSeen(en) >= minSeen;
      if (on && !now) { leave(); on = false; } else if (!on && now) { on = true; stint = 0; }
    }), { threshold: [0, 0.25, 0.5, 0.75, 0.9, 1] }).observe(el);
    window.addEventListener('pagehide', () => { if (on) leave(BEACON); });
  };
  if (page === 'home') {
    [['#vision', 'vision'], ['#process', 'process'], ['#why-now', 'why_now'], ['section.end', 'end']].forEach(([sel, name]) => {
      const el = document.querySelector(sel);
      if (!el) return;
      watch(el, name, {
        onView: () => once('view:' + name, () => { viewed.push(name); send('section_viewed', { section: name, seconds_since_load: sinceLoad() }); }),
        onLeave: (stint, total, opts) => send('section_read', { section: name, seconds_visible: secs(stint) }, opts),
      });
    });
    const plan = document.querySelector('.path');
    if (plan) watch(plan, 'process_diagram', { minSeen: 0.9, viewAfter: 2000, onLeave: (stint, total, opts) => once('process_diagram', () => send('process_diagram_viewed', { seconds_visible: secs(stint) }, opts)) });
  }

  // ---------- The film ----------
  if (!film) return;
  // The last scene's number (scenes count from 0): the film reports its own length, so any hero film fits.
  const LAST = Math.max(1, film.querySelectorAll('.scene').length - 1);
  const titleOf = (n) => { const h = film.querySelector(`.scene[data-n="${n}"] h1, .scene[data-n="${n}"] h2`); return h ? h.textContent.trim() : null; };
  const progress = () => (window.arjasFilm && root.classList.contains('film-on') ? window.arjasFilm.progress() : null);
  const reached = new Set();
  let current = null, sceneStint = 0, filmTime = 0, started = false, completed = false, usedIndex = false, wentBack = false;
  clocks.add((dt) => { if (inView(film)) { filmTime += dt; if (current !== null) sceneStint += dt; } });

  const leftScene = (n, direction, opts) => { if (n !== null) send('film_scene_left', { scene: n + 1, seconds_on_scene: secs(sceneStint), direction }, opts); sceneStint = 0; };
  // A scene only counts as reached while the film is on screen: arriving on a link below the film sets the stage to the last scene
  // out of sight, and that is not the visitor seeing it. It is counted when they scroll up into it.
  const reach = (scene, via) => {
    if (reached.has(scene) || !inView(film)) return;
    reached.add(scene);
    send('film_scene_reached', { scene: scene + 1, title: titleOf(scene), via, seconds_since_load: sinceLoad() });
    if (scene >= 1) start();
  };
  const onScene = (scene, from, via) => {
    if (from !== null && from !== scene) leftScene(from, scene > from ? 'forward' : 'back');
    else sceneStint = 0;
    current = scene;
    reach(scene, via);
    if (from !== null && scene < from && via === 'scroll' && inView(film)) { wentBack = true; once(`back:${from}-${scene}`, () => send('film_scrubbed_back', { from_scene: from + 1, to_scene: scene + 1 })); }
  };
  const start = () => { if (started) return; started = true; send('film_started', { seconds_since_load: sinceLoad() }); };

  // The scrubbed film tells us each scene change and why it happened (main.js); scenes are numbered from 1 here.
  document.addEventListener('arjas:scene', (e) => { const { scene, from, via } = e.detail; onScene(scene, from === undefined ? null : from, from === null || from === undefined ? (via === 'scroll' ? 'load' : via) : via); });
  document.addEventListener('arjas:index', (e) => { usedIndex = true; send('film_index_clicked', { target_scene: e.detail.target + 1, current_scene: e.detail.current + 1 }); });
  document.addEventListener('arjas:key', (e) => send('film_key_paged', { direction: e.detail.direction, scene: e.detail.scene + 1 }));

  // The still film (reduced motion, short windows): a scene counts once half of its text is on screen. (The scene
  // wrapper itself is display: contents and has no box to observe.)
  const stillIO = new IntersectionObserver((list) => list.forEach((en) => {
    if (root.classList.contains('film-on') || !en.isIntersecting || shareSeen(en) < 0.5) return;
    const n = Number(en.target.closest('.scene').dataset.n);
    if (n !== current) onScene(n, current, current === null ? 'load' : 'scroll');
  }), { threshold: [0, 0.5, 1] });
  film.querySelectorAll('.scene > .scene__main').forEach((s) => stillIO.observe(s));

  // Started, completed and held mid-morph are read from the film's position as the visitor scrolls.
  let idle = 0;
  const onScroll = () => {
    const p = progress();
    if (!started && p !== null && p > 0.05 && p < LAST && inView(film)) start();
    if (current !== null && root.classList.contains('film-on')) reach(current, 'scroll'); // scrolled up into the film
    if (!completed && reached.has(LAST) && film.getBoundingClientRect().bottom < innerHeight * 0.5) {
      completed = true;
      leftScene(current, 'forward');
      send('film_completed', { seconds_in_film: secs(filmTime), scenes_seen: reached.size, used_index: usedIndex, scrubbed_back: wentBack });
      reportJank();
    }
    clearTimeout(idle);
    idle = setTimeout(() => {
      const q = progress();
      if (q === null || q <= 0 || q >= LAST || !inView(film)) return;
      const from = Math.floor(q), frac = q - from;
      if (frac >= 0.15 && frac <= 0.85) once(`pause:${from}`, () => send('film_paused_mid_morph', { from_scene: from + 1, to_scene: from + 2, progress: Math.round(frac * 100) / 100 }));
    }, 1500);
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  // The film's mode can change mid-visit (a rotated phone, a resized window).
  let mode = null;
  new MutationObserver(() => {
    const now = filmMode();
    if (mode !== null && now !== mode) { send('film_mode_changed', { from: mode, to: now }); if (live) window.posthog.register(context()); }
    mode = now;
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('DOMContentLoaded', () => { mode = filmMode(); });

  // Leaving the page while still inside the film.
  window.addEventListener('pagehide', () => {
    if (started && !completed && inView(film)) {
      leftScene(current, 'exit', BEACON);
      send('film_abandoned', { last_scene: current === null ? 1 : current + 1, seconds_in_film: secs(filmTime) }, BEACON);
    }
    reportJank(BEACON);
  });

  // Smoothness, sampled on one visit in ten: long frames while the film is on screen and moving.
  const sampled = Math.random() < 0.1 || debug;
  let longFrames = 0, worst = 0, lastScroll = 0;
  window.addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });
  function reportJank(opts) {
    if (!sampled || longFrames < 5) return;
    once('jank', () => send('film_jank_detected', { long_frames: longFrames, worst_ms: Math.round(worst), cores: navigator.hardwareConcurrency || null, memory_gb: navigator.deviceMemory || null }, opts));
  }
  if (sampled && 'PerformanceObserver' in window) {
    const type = (PerformanceObserver.supportedEntryTypes || []).includes('long-animation-frame') ? 'long-animation-frame' : 'longtask';
    try {
      new PerformanceObserver((list) => list.getEntries().forEach((en) => {
        if (en.duration < 50 || performance.now() - lastScroll > 400 || !root.classList.contains('film-on') || !inView(film)) return;
        longFrames += 1; worst = Math.max(worst, en.duration);
      })).observe({ type, buffered: false });
    } catch { /* not supported: no sample */ }
  }
})();
