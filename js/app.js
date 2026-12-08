// Views, deep links, Ctrl+K search, compare, new sections and keyboard access.
(function(){
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const list = a => '<ul>' + a.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>';
  const code = c => `<div class="x-code"><button type="button" class="x-copy">Copy</button><pre>${esc(c)}</pre></div>`;

  /* ---------- playbooks ---------- */
  $('playbook-list').innerHTML = playbooks.map(p => `
    <details class="x-card" id="pb-${p.id}">
      <summary><span class="x-tag ${p.sev === 'SEV1' ? 'bad' : 'warn'}">${p.sev}</span><b>${esc(p.title)}</b><span class="x-meta">${esc(p.db)}</span></summary>
      <h4>Symptom</h4>${list(p.symptom)}
      <h4>Diagnose</h4>${code(p.diagnose)}
      <h4>Fix</h4>${list(p.fix)}${code(p.cmd)}
      <h4>Prevent</h4>${list(p.prevent)}
    </details>`).join('');

  /* ---------- real-world incidents ---------- */
  const cats = ['All', ...new Set(incidents.map(i => i.cat))];
  $('incident-filters').innerHTML = cats.map((c, i) => `<button type="button" class="filter-tag${i ? '' : ' active'}" data-cat="${c}">${c}</button>`).join('');
  $('incident-list').innerHTML = [...incidents].sort((a, b) => b.date.localeCompare(a.date)).map(i => `
    <details class="x-card" id="inc-${i.id}" data-cat="${i.cat}">
      <summary><span class="x-tag">${i.date.slice(0, 4)}</span><b>${esc(i.org)}: ${esc(i.title)}</b><span class="x-meta">${esc(i.db)} · ${i.cat}</span></summary>
      <h4>What happened</h4><p>${esc(i.what)}</p>
      <h4>Impact</h4><p>${esc(i.impact)}</p>
      <h4>Why</h4>${list(i.cause)}
      <h4>Fix</h4><p>${esc(i.fix)}</p>
      <h4>Lessons</h4>${list(i.lesson)}
      <p class="x-links"><a href="${i.source}" target="_blank" rel="noopener">Read the source ↗</a>${i.playbook ? ` · <a href="#playbook/${i.playbook}">Open the playbook →</a>` : ''}</p>
    </details>`).join('');
  $('incident-filters').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    document.querySelectorAll('#incident-filters button').forEach(x => x.classList.toggle('active', x === b));
    document.querySelectorAll('#incident-list details').forEach(d => d.hidden = b.dataset.cat !== 'All' && d.dataset.cat !== b.dataset.cat);
  });

  /* ---------- break-it labs ---------- */
  $('lab-list').innerHTML = breakLabs.map(l => `
    <div class="x-card x-lab" data-lab="${l.id}">
      <b>${esc(l.title)}</b><p>${esc(l.setup)}</p>
      <div class="x-choices">${l.choices.map((c, i) => `<button type="button" data-i="${i}">${esc(c.t)}</button>`).join('')}</div>
      <p class="x-result" aria-live="polite"></p>
    </div>`).join('');
  $('lab-list').addEventListener('click', e => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    const box = b.closest('.x-lab'), c = breakLabs.find(l => l.id === box.dataset.lab).choices[+b.dataset.i];
    box.querySelectorAll('button').forEach(x => x.classList.remove('ok', 'bad'));
    b.classList.add(c.ok ? 'ok' : 'bad');
    const r = box.querySelector('.x-result');
    r.className = 'x-result ' + (c.ok ? 'ok' : 'bad');
    r.textContent = (c.ok ? '✓ Recovered. ' : '✕ Made it worse. ') + c.r;
  });

  /* ---------- zero downtime + terraform ---------- */
  $('zdt-list').innerHTML = zeroDowntime.map(z => `
    <details class="x-card" id="zdt-${z.id}"><summary><b>${esc(z.title)}</b></summary>
      <ol>${z.steps.map(s => `<li><strong>${esc(s[0])}.</strong> ${esc(s[1])}${s[2] ? code(s[2]) : ''}</li>`).join('')}</ol>
    </details>`).join('');
  $('tf-list').innerHTML = terraformSnippets.map(t => `
    <details class="x-card" id="tf-${t.id}"><summary><span class="x-tag">${t.cloud}</span><b>${esc(t.title)}</b></summary>${code(t.code)}</details>`).join('');

  document.addEventListener('click', e => {
    const b = e.target.closest('.x-copy'); if (!b) return;
    copyText(b.nextElementSibling.textContent, b);
  });
  function copyText(text, btn){
    const old = btn.textContent;
    const done = m => { btn.textContent = m; setTimeout(() => btn.textContent = old, 1500); };
    if (!navigator.clipboard) return done('Copy failed');
    navigator.clipboard.writeText(text).then(() => done('Copied!'), () => done('Copy failed'));
  }
  window.copyDbLink = (id, btn) => copyText(location.origin + location.pathname + '#db/' + id, btn);

  /* ---------- hero numbers come from the data, so they never drift ---------- */
  const stats = {databases:databases.length, families:new Set(databases.map(d => d.category)).size,
    animations:animScenes.length, playbooks:playbooks.length, incidents:incidents.length};
  document.querySelectorAll('[data-stat]').forEach(e => e.textContent = stats[e.dataset.stat]);

  /* ---------- views and deep links ---------- */
  const sections = [...document.querySelectorAll('section[data-view]')];
  function route(first){
    const [head, arg] = decodeURIComponent(location.hash.slice(1)).split('/');
    const alias = {db:'encyclopedia', anim:'animations', playbook:'playbooks', incident:'realworld'};
    let target = $(alias[head] || head || 'home');
    let view = target && target.dataset && target.dataset.view;
    if (!view) { view = sections.some(s => s.dataset.view === head) ? head : 'home'; target = null; }
    sections.forEach(s => s.classList.toggle('view-off', s.dataset.view !== view));
    document.querySelectorAll('[data-nav]').forEach(a => a.setAttribute('aria-current', a.dataset.nav === view ? 'page' : 'false'));

    let focus = target;
    if (head === 'db' && $('db-card-' + arg)) {
      $('db-search').value = ''; searchDBs(''); filterByCategory('all');
      filterTag(document.querySelector('#encyclopedia .filter-tag'), 'all');
      focus = $('db-card-' + arg);
      if (!focus.classList.contains('open')) toggleCard(focus);
    } else if (head === 'anim' && arg) window.dbAnim.load(arg);
    else if (head === 'playbook' && $('pb-' + arg)) { focus = $('pb-' + arg); focus.open = true; }
    else if (head === 'incident' && $('inc-' + arg)) { focus = $('inc-' + arg); focus.hidden = false; focus.open = true; }

    const isTop = !focus || (focus === sections.find(s => s.dataset.view === view));
    requestAnimationFrame(() => {
      if (isTop) window.scrollTo({top:0, behavior:'instant'});
      else focus.scrollIntoView({behavior:'instant', block:'start'});
    });
  }
  window.addEventListener('hashchange', () => route());
  // Clicking the link for the current hash should still take you there
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href') === location.hash) route();
  });

  /* ---------- keyboard access for clickable cards ---------- */
  document.querySelectorAll('.universe-card, .tool-card').forEach(c => { c.setAttribute('role', 'button'); c.tabIndex = 0; });
  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('div[role="button"]')) { e.preventDefault(); e.target.click(); }
  });
  applyFilters();

  /* ---------- tool modal: dialog semantics, Escape, focus return ---------- */
  const modal = $('tool-modal-overlay');
  modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-labelledby', 'tool-modal-title');
  let opener = null;
  new MutationObserver(() => {
    if (modal.classList.contains('open')) { opener = document.activeElement; setTimeout(() => modal.querySelector('.tool-modal-close').focus(), 60); }
    else if (opener) { opener.focus(); opener = null; }
  }).observe(modal, {attributes:true, attributeFilter:['class']});
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal.classList.contains('open')) closeToolModal(); });

  /* ---------- compare up to 3 ---------- */
  const picked = [];
  const tray = $('cmp-tray'), dlg = $('cmp-dialog');
  window.toggleCompare = id => {
    const i = picked.indexOf(id);
    if (i >= 0) picked.splice(i, 1);
    else { if (picked.length === 3) picked.shift(); picked.push(id); }
    document.querySelectorAll('.cmp-add').forEach(b => {
      const on = picked.includes(b.dataset.id);
      b.textContent = on ? '✓ Comparing' : '+ Compare'; b.setAttribute('aria-pressed', on);
    });
    tray.hidden = !picked.length;
    $('cmp-names').textContent = picked.map(p => databases.find(d => d.id === p).name).join('  vs  ');
    $('cmp-go').disabled = picked.length < 2;
  };
  $('cmp-clear').addEventListener('click', () => [...picked].forEach(toggleCompare));
  $('cmp-go').addEventListener('click', () => {
    const d = picked.map(p => databases.find(x => x.id === p));
    const rows = [['Type', x => x.type], ['Transactions', x => ({full:'ACID', limited:'Limited', none:'None'})[x.txn] + (x.txnNote ? ' — ' + x.txnNote : '')],
      ['Horizontal scale', x => x.hscale ? 'Yes' : 'Limited'], ['K8s operator', x => x.k8sOp], ['Managed options', x => x.cloudServices],
      ['Licence', x => x.license], ['Best for', x => x.bestFor]];
    $('cmp-table').innerHTML = `<tr><th></th>${d.map(x => `<th>${x.icon} ${esc(x.name)}</th>`).join('')}</tr>` +
      rows.map(([n, f]) => `<tr><th>${n}</th>${d.map(x => `<td>${esc(f(x))}</td>`).join('')}</tr>`).join('');
    dlg.showModal();
  });
  $('cmp-close').addEventListener('click', () => dlg.close());

  /* ---------- Ctrl+K search ---------- */
  const pal = $('pal'), input = $('pal-input'), out = $('pal-results');
  const entries = [];
  const add = (kind, title, extra, go) => entries.push({kind, title, hay:(title + ' ' + extra + ' ' + kind).toLowerCase(), go});
  const jump = h => () => { if (location.hash === h) route(); else location.hash = h; };
  databases.forEach(d => add('Database', d.name, d.category + ' ' + d.tagline, jump('#db/' + d.id)));
  playbooks.forEach(p => add('Playbook', p.title, p.db + ' ' + p.symptom.join(' '), jump('#playbook/' + p.id)));
  incidents.forEach(i => add('Incident', i.org + ': ' + i.title, i.db + ' ' + i.cat + ' ' + i.what, jump('#incident/' + i.id)));
  animScenes.forEach(a => add('Animation', a.title, a.desc, jump('#anim/' + a.id)));
  toolsData.forEach(t => add('Tool', t.name, t.desc, () => { jump('#tools')(); openTool(t.id); }));
  sections.filter(s => s.id !== 'home').forEach(s => add('Section', s.querySelector('.section-title').textContent, s.id, jump('#' + s.id)));
  glossaryTerms.forEach(g => add('Term', g.term, g.def, () => { jump('#glossary')(); setTimeout(() => searchGlosTerm(g.term), 60); }));

  let hits = [], sel = 0;
  function draw(){
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    hits = entries.filter(e => words.every(w => e.hay.includes(w)))
      .sort((a, b) => (words[0] ? b.title.toLowerCase().startsWith(words[0]) - a.title.toLowerCase().startsWith(words[0]) : 0)).slice(0, 12);
    sel = 0; paint();
  }
  function paint(){
    out.innerHTML = hits.map((h, i) => `<li role="option" aria-selected="${i === sel}" data-i="${i}"><span>${esc(h.title)}</span><em>${h.kind}</em></li>`).join('') || '<li class="pal-none">No results</li>';
  }
  const pick = i => { if (hits[i]) { pal.close(); hits[i].go(); } };
  function openPal(){ if (!pal.open) { pal.showModal(); input.value = ''; draw(); input.focus(); } }
  $('pal-open').addEventListener('click', openPal);
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPal(); } });
  input.addEventListener('input', draw);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') sel = Math.min(sel + 1, hits.length - 1);
    else if (e.key === 'ArrowUp') sel = Math.max(sel - 1, 0);
    else if (e.key === 'Enter') return pick(sel);
    else return;
    e.preventDefault(); paint();
  });
  out.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) pick(+li.dataset.i); });
  pal.addEventListener('click', e => { if (e.target === pal) pal.close(); });

  route(true);
})();
