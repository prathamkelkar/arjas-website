// Getting a story ready behind the scenes. The first time a browser draws a material it has to build a small program
// for the graphics card, and send it the pictures the material uses. On a first visit there are over a hundred of
// them, and building them at the moment they come into view is what makes a page stutter. Here they are built a few at
// a time while the visitor reads, off the page's own thread where the browser can do that, and every part of the story
// is drawn once, unseen, before it is reached. While something is moving on the screen the work waits, so that it never
// takes a frame from what the visitor is watching.
const breath = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go)); setTimeout(go, 120); });

// quiet(): is nothing moving on the screen just now? (left out: the work never waits)
export function makeReady(renderer, quiet) {
  const programs = renderer.info.programs;
  const waiting = () => programs.some((p) => !p.isReady());
  // one pause, and then for as long as the screen is busy (but never for ever: a visitor may scroll without stopping)
  const rest = async () => { await breath(); for (let n = 0; quiet && !quiet() && n < 240; n++) await breath(); };
  return {
    breath, rest,
    // part: { set(): put the scene in the state to prepare, scene, camera, target: where it will be drawn, draw(): draw it unseen }
    // hurry: nothing is on the screen yet, so build without pausing between programs
    async prepare({ set, scene, camera, target, draw }, hurry = false) {
      set();
      const list = [], seen = new Set();
      scene.traverseVisible((o) => {
        if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
        for (const m of [o.material].flat()) if (m && !seen.has(m)) { seen.add(m); list.push(o); return; }
      });
      for (let i = 0; i < list.length;) {
        if (!hurry && i) { await rest(); set(); }
        const t0 = performance.now(), n0 = programs.length, was = renderer.getRenderTarget();
        renderer.setRenderTarget(target()); // a program depends on what it draws into
        do { const o = list[i++]; renderer.compile({ traverse: (fn) => fn(o), traverseVisible() {} }, camera, scene); } while (i < list.length && (hurry || (programs.length - n0 < 2 && performance.now() - t0 < 4)));
        renderer.setRenderTarget(was);
      }
      for (let n = 0; waiting() && n < 600; n++) await breath();
      if (!hurry) await rest();
      if (draw) { set(); draw(); }
      await breath();
    },
  };
}
