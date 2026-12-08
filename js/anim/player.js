// Step-through player. State at step n = initial nodes + steps 1..n applied in order,
// so back, scrub and reset are always exact. No libraries; CSS transitions move nodes.
(function(){
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const host = document.getElementById('anim-root');
  if (!host) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const GLYPH = {read:'R', write:'W', pending:'…', ok:'✓', fail:'✕'};
  const st = {scene:animScenes[0], v:0, i:0, timer:null, speed:1, els:{}};

  const variant = () => st.scene.variants ? st.scene.variants[st.v] : st.scene;
  const baseNodes = () => variant().nodes || st.scene.nodes;
  const steps = () => variant().steps;

  host.innerHTML = `
    <div class="anim-chips" id="anim-scenes" role="group" aria-label="Animation"></div>
    <div class="anim-head"><div><h3 id="anim-title"></h3><p id="anim-desc"></p></div><div class="anim-chips" id="anim-variants" role="group" aria-label="Variant"></div></div>
    <div class="anim-stage" id="anim-stage" tabindex="0" aria-label="Animation stage. Left and right arrows step, space plays or pauses."></div>
    <p class="anim-caption" id="anim-caption" aria-live="polite"></p>
    <div class="anim-controls">
      <button type="button" id="anim-first" aria-label="Restart">⏮</button>
      <button type="button" id="anim-prev" aria-label="Previous step">◀ Back</button>
      <button type="button" id="anim-play" class="primary"></button>
      <button type="button" id="anim-next" aria-label="Next step">Next ▶</button>
      <input type="range" id="anim-scrub" min="0" step="1" aria-label="Scrub through steps">
      <span id="anim-count"></span>
      <label>Speed <select id="anim-speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label>
    </div>
    <div class="anim-legend">
      <span class="lg s-read">R read</span><span class="lg s-write">W write</span><span class="lg s-pending">… uncommitted</span>
      <span class="lg s-ok">✓ committed / durable</span><span class="lg s-fail">✕ failed</span>
    </div>`;
  const $ = id => document.getElementById(id);

  function el(tag, attrs, parent){
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function build(){
    const svg = el('svg', {viewBox:'0 0 600 360', role:'img', 'aria-label':st.scene.title});
    st.els = {};
    baseNodes().forEach(n => {
      const g = el('g', {'data-id':n.id}, svg);
      const r = {g};
      if (n.t === 'edge') r.line = el('line', {}, g);
      else if (n.t === 'box') {
        el('rect', {x:-n.w/2, y:-n.h/2, width:n.w, height:n.h, rx:9}, g);
        r.label = el('text', {class:'an-label'}, g);
        r.sub = el('text', {class:'an-sub', y:12}, g);
        r.glyph = el('text', {class:'an-glyph', x:n.w/2, y:-n.h/2}, g);
      } else if (n.t === 'dot') { el('circle', {r:n.r}, g); r.label = el('text', {class:'an-label'}, g); }
      else r.label = el('text', {class:'an-free'}, g);
      st.els[n.id] = r;
    });
    $('anim-stage').replaceChildren(svg);
  }

  function stateAt(i){
    const map = {};
    baseNodes().forEach(n => map[n.id] = Object.assign({}, n));
    steps().slice(0, i + 1).forEach(s => { for (const id in s.set) Object.assign(map[id], s.set[id]); });
    return map;
  }

  function render(){
    const map = stateAt(st.i);
    Object.values(map).forEach(n => {
      const r = st.els[n.id];
      r.g.setAttribute('class', `an an-${n.t} s-${n.s}${n.hide ? ' an-hide' : ''}`);
      if (n.t === 'edge') {
        const a = map[n.from], b = map[n.to];
        r.line.setAttribute('x1', a.x); r.line.setAttribute('y1', a.y);
        r.line.setAttribute('x2', b.x); r.line.setAttribute('y2', b.y);
        return;
      }
      r.g.style.transform = `translate(${n.x}px, ${n.y}px)`;
      r.label.textContent = n.label || '';
      if (n.t === 'box') {
        r.sub.textContent = n.sub || '';
        r.label.setAttribute('y', n.sub ? -6 : 0);
        r.glyph.textContent = GLYPH[n.s] || '';
      }
    });
    const last = steps().length - 1;
    $('anim-caption').textContent = steps()[st.i].c;
    $('anim-scrub').max = last;
    $('anim-scrub').value = st.i;
    $('anim-count').textContent = `${st.i + 1} / ${last + 1}`;
    $('anim-prev').disabled = st.i === 0;
    $('anim-next').disabled = st.i === last;
    const play = $('anim-play');
    play.disabled = reduced.matches;
    play.textContent = reduced.matches ? 'Step mode' : st.timer ? '⏸ Pause' : st.i === last ? '↻ Replay' : '▶ Play';
    play.title = reduced.matches ? 'Autoplay is off because your system asks for reduced motion' : '';
  }

  function pause(){ clearTimeout(st.timer); st.timer = null; }
  function go(i){ st.i = Math.max(0, Math.min(steps().length - 1, i)); render(); }
  function tick(){
    st.timer = setTimeout(() => {
      st.i++;
      if (st.i >= steps().length - 1) pause(); else tick();
      render();
    }, 2800 / st.speed);
  }
  function toggle(){
    if (reduced.matches) return;
    if (st.timer) { pause(); render(); return; }
    if (st.i >= steps().length - 1) st.i = 0;
    tick(); render();
  }

  function chips(){
    $('anim-scenes').innerHTML = animScenes.map(s =>
      `<button type="button" data-s="${s.id}" aria-pressed="${s === st.scene}">${s.title}</button>`).join('');
    $('anim-variants').innerHTML = (st.scene.variants || []).map((v, i) =>
      `<button type="button" data-v="${i}" aria-pressed="${i === st.v}">${v.name}</button>`).join('');
    $('anim-title').textContent = st.scene.title;
    $('anim-desc').textContent = st.scene.desc;
  }

  function load(sceneId, v){
    pause();
    st.scene = animScenes.find(s => s.id === sceneId) || animScenes[0];
    st.v = v || 0; st.i = 0;
    chips(); build(); render();
  }

  host.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.s) { load(b.dataset.s); history.replaceState(null, '', '#anim/' + b.dataset.s); }
    else if (b.dataset.v) load(st.scene.id, +b.dataset.v);
    else if (b.id === 'anim-first') { pause(); go(0); }
    else if (b.id === 'anim-prev') { pause(); go(st.i - 1); }
    else if (b.id === 'anim-next') { pause(); go(st.i + 1); }
    else if (b.id === 'anim-play') toggle();
  });
  $('anim-scrub').addEventListener('input', e => { pause(); go(+e.target.value); });
  $('anim-speed').addEventListener('change', e => {
    st.speed = +e.target.value;
    if (st.timer) { pause(); tick(); render(); }
  });
  $('anim-stage').addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { pause(); go(st.i + 1); }
    else if (e.key === 'ArrowLeft') { pause(); go(st.i - 1); }
    else if (e.key === ' ') toggle();
    else return;
    e.preventDefault();
  });
  // Never keep animating something the reader cannot see.
  const stopIfHidden = () => { if (st.timer) { pause(); render(); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopIfHidden(); });
  if ('IntersectionObserver' in window)
    new IntersectionObserver(en => { if (!en[0].isIntersecting) stopIfHidden(); }).observe(host);
  reduced.addEventListener && reduced.addEventListener('change', () => { pause(); render(); });

  load(animScenes[0].id);
  window.dbAnim = {load, go, state:() => st};
})();
