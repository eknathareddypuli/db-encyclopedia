// ===== RENDER ENCYCLOPEDIA =====
const matrixData = databases.filter(d => ['pg','mysql','mongo','redis','valkey','cassandra','scylla','clickhouse','duckdb','elastic','cockroach','dynamodb','neo4j','timescale','qdrant','milvus','snowflake','bigquery'].includes(d.id));

function renderDB(db) {
  const typeColor = {
    'relational':'badge-type','document':'badge-type','keyvalue':'badge-cloud',
    'columnar':'badge-type','graph':'badge-acid','timeseries':'badge-type',
    'newsql':'badge-popular','search':'badge-type',
    'vector':'badge-acid','warehouse':'badge-popular'
  };
  const accentColors = {
    'relational':'#336791','document':'#47A248','keyvalue':'#DC382D',
    'columnar':'#FFCC00','graph':'#008CC1','timeseries':'#22ADF6',
    'newsql':'#6933FF','search':'#005571',
    'vector':'#DC244C','warehouse':'#29B5E8'
  };
  const col = db.color || accentColors[db.category] || '#4f8ef7';
  return `
  <div class="db-card" onclick="toggleCard(this)" role="button" tabindex="0" aria-expanded="false" data-id="${db.id}" id="db-card-${db.id}"
    data-category="${db.category}"
    data-acid="${db.acid}"
    data-cloud="${db.cloud}"
    data-popular="${db.popular}"
    data-k8s="${db.k8s}"
    data-opensource="${db.opensource}"
    data-name="${db.name.toLowerCase()}"
    data-tagline="${db.tagline.toLowerCase()}"
    data-bestfor="${db.bestFor.toLowerCase()}"
    style="--card-color:${col}">
    <div style="position:absolute;top:0;left:0;right:0;height:3px;background:${col};border-radius:var(--radius-lg) var(--radius-lg) 0 0;opacity:0.8"></div>
    <div class="db-card-header">
      <div>
        <div class="db-logo" style="background:${col}22;font-size:1.8rem">${db.icon}</div>
      </div>
      <div class="db-badges">
        <span class="badge badge-type">${db.type.split(' ')[0]}</span>
        ${{full:'<span class="badge badge-acid">ACID</span>', limited:'<span class="badge badge-noac">Limited txn</span>', none:'<span class="badge badge-noac">No ACID</span>'}[db.txn]}
        ${db.popular ? '<span class="badge badge-popular">Popular</span>' : ''}
        ${db.k8s ? '<span class="badge badge-cloud">K8s ✓</span>' : ''}
      </div>
    </div>
    <div class="db-name">${db.name}</div>
    <div class="db-tagline">${db.tagline}</div>
    <div class="db-meta">
      <div class="db-meta-item">
        <span class="db-meta-label">License</span>
        <span class="db-meta-value">${db.license}</span>
      </div>
      <div class="db-meta-item">
        <span class="db-meta-label">K8s Operator</span>
        <span class="db-meta-value">${db.k8sOp}</span>
      </div>
      <div class="db-meta-item">
        <span class="db-meta-label">H-Scale</span>
        <span class="db-meta-value">${db.hscale ? '✅ Yes' : '❌ Limited'}</span>
      </div>
      <div class="db-meta-item">
        <span class="db-meta-label">Cloud</span>
        <span class="db-meta-value">${db.cloud ? '✅ Managed' : '❌ Self-host'}</span>
      </div>
    </div>
    <div class="db-card-expanded">
      <div class="db-detail-section">
        <div class="db-detail-label">Overview</div>
        <div class="db-detail-content">${db.description}</div>
      </div>
      <div class="db-detail-section">
        <div class="db-detail-label">Best For</div>
        <div class="db-use-cases">${db.usecases.map(u=>`<span class="use-case-tag">${u}</span>`).join('')}</div>
      </div>
      <div class="db-detail-section">
        <div class="db-detail-label">Cloud Services</div>
        <div class="db-detail-content">${db.cloudServices}</div>
      </div>
      <div class="db-detail-section">
        <div class="db-detail-label">Protocols</div>
        <div class="db-detail-content">${db.protocols.join(' · ')}</div>
      </div>
      ${db.txnNote ? `<div class="db-detail-section"><div class="db-detail-label">Transactions</div><div class="db-detail-content">${db.txnNote}</div></div>` : ''}
      <div class="db-actions" onclick="event.stopPropagation()">
        <a href="${db.docs}" target="_blank" rel="noopener">Official docs ↗</a>
        <button type="button" onclick="copyDbLink('${db.id}', this)">Copy link</button>
        <button type="button" class="cmp-add" data-id="${db.id}" onclick="toggleCompare('${db.id}')">+ Compare</button>
      </div>
      <div class="db-verified">${db.verified ? 'Licence / service facts checked Dec 2026' : 'Check the official docs for current licence and versions'}</div>
    </div>
  </div>`;
}

document.getElementById('db-grid').innerHTML = databases.map(renderDB).join('');

// ===== RENDER MATRIX =====
function renderMatrix(data) {
  document.getElementById('matrix-body').innerHTML = data.map(db => `
  <tr>
    <td><div class="matrix-db-name"><span>${db.icon}</span> ${db.name}</div></td>
    <td><span class="badge badge-type">${db.type.split('(')[0].trim()}</span></td>
    <td title="${db.txnNote}">${{full:'<span class="check">✓</span>', limited:'<span class="partial">~</span>', none:'<span class="cross">✗</span>'}[db.txn]}</td>
    <td>${db.hscale ? '<span class="check">✓</span>' : '<span class="partial">~</span>'}</td>
    <td>${db.k8s ? '<span class="check">✓</span>' : '<span class="cross">✗</span>'}</td>
    <td>${db.cloud ? '<span class="check">✓</span>' : '<span class="cross">✗</span>'}</td>
    <td>${db.opensource ? '<span class="check">✓</span>' : '<span class="cross">✗</span>'}</td>
    <td style="font-size:0.78rem;color:var(--text2)">${db.bestFor.split(',')[0]}</td>
  </tr>`).join('');
}
renderMatrix(matrixData);



// ===== FILTERS =====
let activeCategory = 'all';
let activeTag = 'all';
let searchQuery = '';

const normText = s => String(s).toLowerCase().replace(/[-_\/]/g, '');
const catAlias = {keyvalue:'key value cache', timeseries:'time series', columnar:'wide column', vector:'vector ai embeddings', warehouse:'cloud warehouse analytics', relational:'sql rdbms', newsql:'distributed sql'};
const dbIndex = {};
databases.forEach(d => {
  dbIndex[d.id] = normText([d.id, d.name, d.tagline, d.category, catAlias[d.category]||'', d.type, d.bestFor, d.description,
    d.usecases.join(' '), d.protocols.join(' '), d.license, d.k8sOp, d.cloudServices,
    d.txn === 'full' ? 'acid transactions' : '', d.opensource ? 'open source' : ''].join(' '));
});

function filterByCategory(cat) {
  activeCategory = cat;
  document.querySelectorAll('.universe-card').forEach(c => {
    c.classList.toggle('active', c.dataset.cat === cat);
    c.setAttribute('aria-pressed', String(c.dataset.cat === cat));
  });
  applyFilters();
}

function filterTag(btn, tag) {
  activeTag = tag;
  document.querySelectorAll('#encyclopedia .filter-tag').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  applyFilters();
}

function searchDBs(query) {
  searchQuery = query.trim();
  applyFilters();
}

function applyFilters() {
  const words = searchQuery.split(/\s+/).map(normText).filter(Boolean);
  let shown = 0;
  document.querySelectorAll('.db-card').forEach(card => {
    const catMatch = activeCategory === 'all' || card.dataset.category === activeCategory;
    const key = {acid:'acid', cloud:'cloud', popular:'popular', k8s:'k8s', open:'opensource'}[activeTag];
    const tagMatch = !key || card.dataset[key] === 'true';
    const searchMatch = words.every(w => dbIndex[card.dataset.id].includes(w));
    const show = catMatch && tagMatch && searchMatch;
    card.style.display = show ? '' : 'none';
    if (show) shown++;
  });
  const count = document.getElementById('db-count');
  if (count) count.textContent = shown ? `${shown} of ${databases.length} databases` : 'No database matches. Clear the search or pick "All".';
}

function toggleCard(card) {
  const open = card.classList.toggle('open');
  card.setAttribute('aria-expanded', String(open));
}

// ===== MATRIX FILTER =====
function matrixFilter(btn, type) {
  document.querySelectorAll('.matrix-filters .filter-tag').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  let filtered = matrixData;
  if (type === 'relational') filtered = matrixData.filter(d => d.category === 'relational');
  else if (type === 'nosql') filtered = matrixData.filter(d => d.category !== 'relational' && d.category !== 'newsql');
  else if (type === 'cloud') filtered = matrixData.filter(d => d.cloud);
  matrixShown = filtered;
  drawMatrix();
}

const matrixSort = {field:null, dir:1};
let matrixShown = matrixData;
const txnRank = {full:2, limited:1, none:0};
const matrixKey = {
  name: d => d.name, type: d => d.type, acid: d => txnRank[d.txn], hscale: d => +d.hscale,
  k8s: d => +d.k8s, cloud: d => +d.cloud, open: d => +d.opensource, best: d => d.bestFor
};

function drawMatrix() {
  const key = matrixKey[matrixSort.field];
  const rows = [...matrixShown];
  if (key) rows.sort((a, b) => {
    const x = key(a), y = key(b);
    const c = typeof x === 'number' ? y - x : x.localeCompare(y);   // yes-first for flags
    return (c || a.name.localeCompare(b.name)) * matrixSort.dir;
  });
  renderMatrix(rows);
  document.querySelectorAll('#matrix-table th').forEach(th =>
    th.setAttribute('aria-sort', th.dataset.sort === matrixSort.field ? (matrixSort.dir > 0 ? 'ascending' : 'descending') : 'none'));
}

function sortMatrix(field) {
  matrixSort.dir = matrixSort.field === field ? -matrixSort.dir : 1;
  matrixSort.field = field;
  drawMatrix();
}

// ===== CHEATSHEETS =====
function switchCheat(btn, id) {
  document.querySelectorAll('.cheat-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.cheat-panel').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('cheat-'+id).classList.add('active');
}

function copyCode(btn) {
  const code = btn.closest('.cheat-block').querySelector('.cheat-code').innerText;
  navigator.clipboard.writeText(code).then(() => {
    const orig = btn.textContent;
    btn.textContent = 'Copied!';
    btn.style.color = 'var(--accent3)';
    setTimeout(() => { btn.textContent = orig; btn.style.color = ''; }, 1500);
  });
}

