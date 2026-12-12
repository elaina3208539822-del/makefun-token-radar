'use strict';
/*
 * Token Launch Radar dashboard.
 *
 * Everything renders from window.RADAR, the dataset main.ts drops next to
 * this page as data.js — no fetch, no network, works from a file:// URL.
 * The page has four blocks: a hero with headline stats, the valuation
 * method with its per-category calibration, the filterable ranking table
 * (click a row for the detail sheet with the farm plan), and the live
 * comparables the multiples were calibrated against.
 */

const DATA = window.RADAR;
const mount = document.getElementById('app');

/* ------------------------------------------------------------ formatting */

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

/** Compact dollars: $1.24B, $736M, $4.2M, $980K. */
function money(usd) {
  if (usd === null || usd === undefined || !Number.isFinite(usd)) return '—';
  const abs = Math.abs(usd);
  if (abs >= 1e9) return `$${(usd / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(usd / 1e6).toFixed(abs >= 1e8 ? 0 : 1)}M`;
  if (abs >= 1e3) return `$${(usd / 1e3).toFixed(0)}K`;
  return `$${Math.round(usd)}`;
}

const signedPct = (pct) =>
  pct === null || pct === undefined || !Number.isFinite(pct)
    ? '—'
    : `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;

const pctClass = (pct) => (pct === null || pct === undefined ? '' : pct >= 0 ? 'pos' : 'neg');

const multiple = (value) => `×${Number(value).toFixed(2)}`;

/* ------------------------------------------------------------ state */

const view = {
  query: '',
  category: 'all',
  chain: 'all',
  sortBy: 'rank',
  watchlistOnly: false,
  openSlug: null,
};

const categories = [...new Set(DATA.rows.map((row) => row.category).filter(Boolean))].sort();
const chains = [...new Set(DATA.rows.flatMap((row) => row.chains))].sort();
const peakImplied = Math.max(...DATA.rows.map((row) => row.implied_value_usd), 1);

/** Rows after search / category / chain / watchlist filters, then sorted. */
function visibleRows() {
  const needle = view.query.trim().toLowerCase();
  const kept = DATA.rows.filter((row) => {
    if (view.watchlistOnly && !row.watchlist) return false;
    if (view.category !== 'all' && row.category !== view.category) return false;
    if (view.chain !== 'all' && !row.chains.includes(view.chain)) return false;
    if (needle && !`${row.name} ${row.slug} ${row.category ?? ''}`.toLowerCase().includes(needle)) return false;
    return true;
  });
  const by = {
    rank: (a, b) => a.rank - b.rank,
    implied: (a, b) => b.implied_value_usd - a.implied_value_usd,
    tvl: (a, b) => b.tvl_usd - a.tvl_usd,
    growth: (a, b) => (b.change_7d ?? -Infinity) - (a.change_7d ?? -Infinity),
    confidence: (a, b) => b.confidence - a.confidence,
  };
  return kept.sort(by[view.sortBy] ?? by.rank);
}

/* ------------------------------------------------------------ blocks */

function heroBlock() {
  const stats = [
    [DATA.board_size, 'pre-token protocols ranked'],
    [DATA.watchlist_size, 'watchlist, all covered'],
    [DATA.early_size, 'early candidates surfaced'],
    [money(DATA.floor_usd), 'TVL floor for the board'],
    [multiple(DATA.global_multiple), 'global mcap/TVL median'],
  ];
  return `
    <header class="hero">
      <div class="eyebrow">Token Launch Radar · ${escapeHtml(DATA.as_of)}</div>
      <h1>Which protocols launch <span class="grad">the biggest token?</span></h1>
      <p class="sub">Every protocol here records no token yet. We price the launch that
        has not happened: TVL scaled by what live tokens in the same category actually
        trade at, nudged by momentum, age and chain reach — then show how to farm it.</p>
      <div class="stats">
        ${stats.map(([value, label]) => `<div class="stat"><b>${escapeHtml(value)}</b><span>${escapeHtml(label)}</span></div>`).join('')}
      </div>
    </header>`;
}

function methodBlock() {
  const chips = DATA.calibration
    .map(
      (entry) =>
        `<span class="chip">${escapeHtml(entry.category)} <b>${multiple(entry.multiple)}</b> · ${entry.comps} live comp${entry.comps === 1 ? '' : 's'}</span>`,
    )
    .join('');
  return `
    <section class="panel">
      <h2>How the implied value is built</h2>
      <p class="muted">Model <b>${escapeHtml(DATA.model_version)}</b>, calibrated inside this snapshot —
        no hand-picked constant. Category multiples are medians of live-token market-cap/TVL,
        winsorised and shrunk toward the global median when a category has few comparables.</p>
      <div class="formula">implied = TVL × category multiple × growth (7d, clamped) × maturity (no-token age) × chain breadth</div>
      <div class="cal">${chips}</div>
    </section>`;
}

function filtersBlock() {
  const options = (values, current, allLabel) =>
    [`<option value="all">${allLabel}</option>`]
      .concat(values.map((value) => `<option value="${escapeHtml(value)}"${value === current ? ' selected' : ''}>${escapeHtml(value)}</option>`))
      .join('');
  const sorts = [
    ['rank', 'Rank'],
    ['implied', 'Implied value'],
    ['tvl', 'TVL'],
    ['growth', '7d growth'],
    ['confidence', 'Confidence'],
  ];
  return `
    <div class="filters">
      <input id="f-query" type="search" placeholder="Search name, slug or category…" value="${escapeHtml(view.query)}">
      <select id="f-category">${options(categories, view.category, 'All categories')}</select>
      <select id="f-chain">${options(chains, view.chain, 'All chains')}</select>
      <select id="f-sort">${sorts.map(([value, label]) => `<option value="${value}"${value === view.sortBy ? ' selected' : ''}>Sort: ${label}</option>`).join('')}</select>
      <label class="toggle"><input id="f-watch" type="checkbox"${view.watchlistOnly ? ' checked' : ''}> Watchlist only</label>
    </div>`;
}

function tableBlock(rows) {
  if (rows.length === 0) return '<p class="muted">Nothing matches those filters. Loosen one and the radar fills back up.</p>';
  const body = rows
    .map((row) => {
      const barWidth = Math.max(2, Math.round((row.implied_value_usd / peakImplied) * 100));
      return `
      <tr class="row" data-slug="${escapeHtml(row.slug)}">
        <td class="rank">${row.rank}</td>
        <td><span class="name">${escapeHtml(row.name)}</span>${row.watchlist ? '<span class="badge">watchlist</span>' : ''}
            <div class="slug">${escapeHtml(row.slug)} · ${escapeHtml(row.chains.slice(0, 3).join(', '))}${row.chains.length > 3 ? ` +${row.chains.length - 3}` : ''}</div></td>
        <td class="cat">${escapeHtml(row.category ?? '—')}</td>
        <td class="num">${money(row.tvl_usd)}</td>
        <td class="num ${pctClass(row.change_7d)}">${signedPct(row.change_7d)}</td>
        <td class="num"><b>${money(row.implied_value_usd)}</b>
            <div class="bar"><i style="width:${barWidth}%"></i></div></td>
        <td class="num conf">${Math.round(row.confidence * 100)}%</td>
      </tr>`;
    })
    .join('');
  return `
    <table>
      <thead><tr><th>#</th><th>Protocol</th><th>Category</th><th class="num">TVL</th>
      <th class="num">7d</th><th class="num">Implied value</th><th class="num">Confidence</th></tr></thead>
      <tbody>${body}</tbody>
    </table>
    <p class="muted">Showing ${rows.length} of ${DATA.board_size} rows. Click any row for the valuation breakdown and farm plan.</p>`;
}

function liveBlock() {
  if (!DATA.live.length) return '';
  const cards = DATA.live
    .map(
      (row) => `
      <div><span>${escapeHtml(row.category ?? 'Live token')}</span><b>${escapeHtml(row.name)}</b>
        <div class="slug">TVL ${money(row.tvl_usd)} · mcap ${money(row.mcap_usd)} ·
        <span class="${pctClass(row.change_7d)}">${signedPct(row.change_7d)}</span></div></div>`,
    )
    .join('');
  return `
    <section class="panel">
      <h2>The comparables behind the multiples</h2>
      <p class="muted">Live-token protocols from the same snapshot. Their market-cap/TVL ratios,
        medianed per category, are what prices every pre-token row above.</p>
      <div class="live">${cards}</div>
    </section>`;
}

function detailSheet(row) {
  if (!row) return '';
  const facts = [
    ['Implied value', money(row.implied_value_usd)],
    ['TVL', money(row.tvl_usd)],
    ['Category multiple', `${multiple(row.category_multiple)} (${row.comp_count} comps)`],
    ['Growth multiplier', multiple(row.growth_multiplier)],
    ['Maturity multiplier', multiple(row.maturity_multiplier)],
    ['Confidence', `${Math.round(row.confidence * 100)}%`],
    ['No-token age', row.age_days === null ? 'unknown' : `${row.age_days} days`],
    ['Chains', row.chains.join(', ') || '—'],
  ];
  return `
    <div class="drawer" id="drawer">
      <aside class="sheet">
        <button class="close" id="drawer-close">Close</button>
        <div class="eyebrow">Rank #${row.rank}${row.watchlist ? ' · watchlist' : ''}</div>
        <h2>${escapeHtml(row.name)}</h2>
        <p class="muted">${escapeHtml(row.category ?? 'Uncategorised')} · ${escapeHtml(row.slug)} ·
          7d TVL <span class="${pctClass(row.change_7d)}">${signedPct(row.change_7d)}</span></p>
        <div class="kv">${facts.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join('')}</div>
        <h3>Farm plan</h3>
        <ol class="steps">${row.farm_steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>
        <p class="muted">Implied value is a model estimate from one snapshot, not a promise
          that a token launches or trades there. Size positions accordingly.</p>
      </aside>
    </div>`;
}

/* ------------------------------------------------------------ render */

function render() {
  const open = DATA.rows.find((row) => row.slug === view.openSlug) ?? null;
  mount.innerHTML = `
    <div class="wrap">
      ${heroBlock()}
      ${methodBlock()}
      <section class="panel">
        <h2>The board</h2>
        ${filtersBlock()}
        ${tableBlock(visibleRows())}
      </section>
      ${liveBlock()}
      <p class="foot">Source: ${escapeHtml(DATA.source)} · Snapshot ${escapeHtml(DATA.as_of)} ·
        “Pre-token” means the snapshot records no market cap, CoinGecko id or symbol.
        Built for the make.fun token-radar-01 bounty.</p>
    </div>
    ${detailSheet(open)}`;
  mount.setAttribute('aria-busy', 'false');
  wire();
}

function wire() {
  const on = (id, event, handler) => document.getElementById(id)?.addEventListener(event, handler);
  on('f-query', 'input', (event) => {
    view.query = event.target.value;
    render();
    const input = document.getElementById('f-query');
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
  on('f-category', 'change', (event) => { view.category = event.target.value; render(); });
  on('f-chain', 'change', (event) => { view.chain = event.target.value; render(); });
  on('f-sort', 'change', (event) => { view.sortBy = event.target.value; render(); });
  on('f-watch', 'change', (event) => { view.watchlistOnly = event.target.checked; render(); });
  document.querySelectorAll('tr.row').forEach((tr) =>
    tr.addEventListener('click', () => { view.openSlug = tr.dataset.slug; render(); }),
  );
  on('drawer-close', 'click', () => { view.openSlug = null; render(); });
  on('drawer', 'click', (event) => {
    if (event.target.id === 'drawer') { view.openSlug = null; render(); }
  });
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && view.openSlug) { view.openSlug = null; render(); }
});

render();
