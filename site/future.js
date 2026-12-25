// Arjas, dark build: the living field (WebGL), welding sparks (canvas), scroll reveals, the manifesto's lit words,
// pointer light on cards and magnetic buttons. Everything stops when off screen or in a hidden tab, and under reduced
// motion the field draws one still frame and the sparks hold still.
(() => {
  const root = document.documentElement;
  root.classList.remove('no-js');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
  addEventListener('pointermove', (e) => { pointer.tx = e.clientX / innerWidth; pointer.ty = 1 - e.clientY / innerHeight; }, { passive: true });
  const scrollP = () => { const max = root.scrollHeight - innerHeight; return max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0; };

  // ---------- The field: glowing filaments from layered noise, molten to arc blue as the page goes down ----------
  const field = document.querySelector('canvas.field');
  if (field) {
    const gl = field.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) { field.remove(); document.body.insertAdjacentHTML('afterbegin', '<div class="field-fallback" aria-hidden="true"></div>'); }
    else {
      const mode = Number(field.dataset.mode || 0); // 0 vision (scroll shifts the colour), 1 welding (molten throughout)
      const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
      const fs = `precision mediump float;
uniform vec2 r;uniform float t;uniform vec2 m;uniform float s;uniform float mode;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*r)/r.y;
  vec2 p=uv*1.15+(m-.5)*.22;
  float tt=t*.05;
  vec2 q=vec2(fbm(p+vec2(tt,0.)),fbm(p+vec2(3.1,-tt)));
  float f=fbm(p*1.4+q*2.1+vec2(.3*tt,-.6*tt));
  float glow=0.;
  for(int k=0;k<4;k++){float iso=.30+.09*float(k);float d=abs(f-iso);glow+=(.0016/(d*d+.0004))*(1.-.2*float(k));}
  vec3 molten=vec3(1.,.38,.08),arc=vec3(.28,.62,1.);
  float k=mode>.5?.08+.12*(.5+.5*sin(uv.x*2.+t*.2)):clamp(s*1.2+.18*sin(uv.x*1.6+t*.12),0.,1.);
  vec3 col=mix(molten,arc,k);
  vec3 c=col*glow*.04+col*pow(f,4.)*.38;
  float hot=pow(max(0.,1.-length((uv-(m-.5)*vec2(r.x/r.y,1.))*1.6)),3.);
  c+=col*hot*.12;
  c*=smoothstep(1.5,.15,length(uv*vec2(.75,1.)));
  c=1.-exp(-c*1.5);
  gl_FragColor=vec4(c,1.);
}`;
      const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return x; };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); gl.useProgram(prog);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const U = (k) => gl.getUniformLocation(prog, k);
      const ur = U('r'), ut = U('t'), um = U('m'), us = U('s'), umode = U('mode');
      const scale = 0.6; // drawn at reduced resolution, then stretched: soft glow costs little
      const size = () => { const d = Math.min(devicePixelRatio || 1, 1.5) * scale; field.width = Math.round(innerWidth * d); field.height = Math.round(innerHeight * d); gl.viewport(0, 0, field.width, field.height); };
      size(); addEventListener('resize', size);
      let s = scrollP();
      const draw = (ms) => {
        pointer.x += (pointer.tx - pointer.x) * 0.04; pointer.y += (pointer.ty - pointer.y) * 0.04;
        s += (scrollP() - s) * 0.06;
        gl.uniform2f(ur, field.width, field.height); gl.uniform1f(ut, ms / 1000 + 20); gl.uniform2f(um, pointer.x, pointer.y);
        gl.uniform1f(us, s); gl.uniform1f(umode, mode);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      if (calm) draw(0);
      else { const loop = (ms) => { if (!document.hidden) draw(ms); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
    }
  }

  // ---------- Sparks: a welding arc travelling along a seam, throwing molten sparks ----------
  document.querySelectorAll('canvas[data-sparks]').forEach((cv) => {
    const ctx = cv.getContext('2d');
    let w = 0, h = 0, dpr = 1, on = false, last = 0, tt = 0;
    const sparks = [];
    const size = () => { const b = cv.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2); w = b.width; h = b.height; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); addEventListener('resize', size);
    const narrow = () => w < 700;
    const seamY = () => h * (narrow() ? Number(cv.dataset.seamNarrow || cv.dataset.seam || 0.62) : Number(cv.dataset.seam || 0.62));
    const arcAt = (time) => { const x0 = w * (narrow() ? 0.35 : 0.18), x1 = w * (narrow() ? 0.92 : 0.86); const u = (Math.sin(time * 0.25) * 0.5 + 0.5); return { x: x0 + (x1 - x0) * u, y: seamY() }; };
    const emit = (a, n) => {
      for (let i = 0; i < n; i++) {
        const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, sp = 120 + Math.random() * 520;
        sparks.push({ x: a.x, y: a.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0, max: 0.4 + Math.random() * 1.1, hue: Math.random() });
      }
    };
    const frame = (ms) => {
      const dt = Math.min(0.05, (ms - last) / 1000 || 0.016); last = ms; tt += dt;
      const a = arcAt(tt);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(10,11,14,0.32)'; ctx.fillRect(0, 0, w, h);
      // the bead left behind: a cooling line from orange to dark along the seam
      const g = ctx.createLinearGradient(w * 0.18, 0, w * 0.86, 0);
      g.addColorStop(0, 'rgba(255,120,40,0.05)'); g.addColorStop(1, 'rgba(255,120,40,0.05)');
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, seamY()); ctx.lineTo(w, seamY()); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      if (!calm) emit(a, 6 + (Math.random() * 10 | 0));
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life += dt; if (p.life > p.max || p.y > h + 20) { sparks.splice(i, 1); continue; }
        const ox = p.x, oy = p.y;
        p.vy += 900 * dt; p.vx *= 0.995; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y > seamY() && p.vy > 0 && Math.random() < 0.3) { p.vy *= -0.35; p.y = seamY(); }
        const k = 1 - p.life / p.max;
        ctx.strokeStyle = `rgba(255,${(150 + 100 * k * p.hue) | 0},${(60 * k) | 0},${k})`;
        ctx.lineWidth = 1.4 * k + 0.3; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(p.x, p.y); ctx.stroke();
      }
      // the arc itself: a flickering blue-white core
      const flick = 0.75 + Math.random() * 0.25, R = Math.min(w, h) * 0.22 * flick;
      const core = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, R);
      core.addColorStop(0, 'rgba(235,245,255,0.95)'); core.addColorStop(0.08, 'rgba(150,200,255,0.7)'); core.addColorStop(0.35, 'rgba(70,130,255,0.18)'); core.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = core; ctx.fillRect(a.x - R, a.y - R, R * 2, R * 2);
      if (on && !calm) requestAnimationFrame(frame);
    };
    new IntersectionObserver(([en]) => { const was = on; on = en.isIntersecting; if (on && !was) { last = performance.now(); requestAnimationFrame(frame); } }).observe(cv);
    if (calm) { for (let i = 0; i < 40; i++) frame(i * 16); }
  });

  // ---------- Reveals ----------
  const io = new IntersectionObserver((list) => list.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -10% 0px' });
  document.querySelectorAll('.rv').forEach((el) => io.observe(el));

  // ---------- Manifesto: split into words, light them as the block passes the middle of the screen ----------
  document.querySelectorAll('[data-words]').forEach((el) => {
    const hot = new Set((el.dataset.hot || '').split('|').filter(Boolean));
    el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' '));
    const words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map((w) => `<span class="w${hot.has(w.replace(/[^\w’']/g, '')) ? ' hot-w' : ''}" aria-hidden="true">${w}</span>`).join(' ');
    const spans = [...el.querySelectorAll('.w')];
    if (calm) { spans.forEach((s) => s.classList.add('on')); return; }
    const update = () => {
      const b = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (innerHeight * 0.75 - b.top) / (b.height + innerHeight * 0.25)));
      const lit = Math.round(p * spans.length);
      spans.forEach((s, i) => s.classList.toggle('on', i < lit));
    };
    addEventListener('scroll', update, { passive: true }); update();
  });

  // ---------- Pointer light on cards, magnetic pills ----------
  if (fine && !calm) {
    document.querySelectorAll('.card').forEach((c) => c.addEventListener('pointermove', (e) => {
      const b = c.getBoundingClientRect(); c.style.setProperty('--mx', `${e.clientX - b.left}px`); c.style.setProperty('--my', `${e.clientY - b.top}px`);
    }));
    document.querySelectorAll('.pill').forEach((p) => {
      p.addEventListener('pointermove', (e) => { const b = p.getBoundingClientRect(); p.style.transform = `translate(${(e.clientX - b.left - b.width / 2) * 0.18}px, ${(e.clientY - b.top - b.height / 2) * 0.3}px)`; });
      p.addEventListener('pointerleave', () => { p.style.transform = ''; });
    });
  }

  // ---------- Decoding labels: the hero's small system lines resolve from noise, once ----------
  if (!calm) {
    const glyphs = '01<>/\\[]{}#+=*';
    document.querySelectorAll('[data-decode]').forEach((el, n) => {
      const final = el.textContent; el.setAttribute('aria-label', final);
      let i = 0;
      const tick = () => {
        i += 1;
        el.textContent = final.split('').map((ch, j) => (ch === ' ' || j < i ? ch : glyphs[(Math.random() * glyphs.length) | 0])).join('');
        if (i <= final.length) setTimeout(tick, 28); else el.textContent = final;
      };
      setTimeout(tick, 500 + n * 250);
    });
  }
})();
