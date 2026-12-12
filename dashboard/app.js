// Token Launch Radar dashboard: renders window.RADAR (data.js) with no network.
const R = window.RADAR;
const $ = (s, el=document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd = n => n >= 1e9 ? '$'+(n/1e9).toFixed(2)+'B' : n >= 1e6 ? '$'+(n/1e6).toFixed(1)+'M' : n >= 1e3 ? '$'+(n/1e3).toFixed(0)+'K' : '$'+Math.round(n);
const pct = n => n === null ? '—' : (n>0?'+':'')+n.toFixed(1)+'%';
const params = new URLSearchParams(location.search);
const state = { q: params.get('q')||'', cat: params.get('cat')||'', chain: params.get('chain')||'', sort: params.get('sort')||'implied', watch: params.get('watch')==='1', detail: params.get('detail')||'' };
const cats = [...new Set(R.rows.map(r=>r.category||'Other'))].sort();
const chains = [...new Set(R.rows.flatMap(r=>r.chains))].sort();
const topRow = R.rows[0];

function filtered(){
  let rows = R.rows.filter(r =>
    (!state.watch || r.watchlist) &&
    (!state.cat || (r.category||'Other')===state.cat) &&
    (!state.chain || r.chains.includes(state.chain)) &&
    (!state.q || (r.name+' '+r.slug+' '+(r.category||'')).toLowerCase().includes(state.q.toLowerCase())));
  const key = {implied:r=>-r.implied_value_usd, tvl:r=>-r.tvl_usd, growth:r=>-(r.change_7d??-999), conf:r=>-r.confidence}[state.sort];
  return rows.sort((a,b)=>key(a)-key(b));
}
function rowHtml(r){
  const w = Math.max(2, Math.round(100*Math.log10(r.implied_value_usd)/Math.log10(topRow.implied_value_usd)));
  return `<tr class="row" data-slug="${esc(r.slug)}" tabindex="0">
    <td class="rank">#${r.rank}</td>
    <td><span class="name">${esc(r.name)}</span>${r.watchlist?'<span class="badge">watchlist</span>':''}<div class="slug">${esc(r.slug)} · ${esc(r.chains.slice(0,3).join(', '))}${r.chains.length>3?' +'+(r.chains.length-3):''}</div></td>
    <td class="cat">${esc(r.category||'Other')}</td>
    <td class="num">${usd(r.tvl_usd)}</td>
    <td class="num ${r.change_7d>0?'pos':r.change_7d<0?'neg':''}">${pct(r.change_7d)}</td>
    <td class="num">×${r.category_multiple.toFixed(2)}<div class="slug">${r.comp_count} comps</div></td>
    <td class="num conf">${r.confidence}</td>
    <td class="num"><b>${usd(r.implied_value_usd)}</b><div class="bar"><i style="width:${w}%"></i></div></td></tr>`;
}
function detailHtml(r){
  return `<div class="drawer" id="drawer"><div class="sheet" role="dialog" aria-label="${esc(r.name)} detail">
    <button class="close" id="closeBtn">Close ✕</button>
    <div class="eyebrow">Rank #${r.rank} · ${esc(r.category||'Other')}${r.watchlist?' · watchlist':''}</div>
    <h2>${esc(r.name)}</h2>
    <p class="muted">Records no token in the sealed DefiLlama snapshot (${esc(R.as_of)}). Implied value is this board's own claim if a token launched at today's record — not a prediction that one will.</p>
    <div class="kv">
      <div><span>Implied value</span><b>${usd(r.implied_value_usd)}</b></div>
      <div><span>TVL</span><b>${usd(r.tvl_usd)}</b></div>
      <div><span>Category multiple (mcap/TVL)</span><b>×${r.category_multiple.toFixed(3)}</b></div>
      <div><span>Live comps behind it</span><b>${r.comp_count}</b></div>
      <div><span>7d TVL change</span><b>${pct(r.change_7d)}</b></div>
      <div><span>Age on DefiLlama</span><b>${r.age_days===null?'unknown':r.age_days+' days'}</b></div>
      <div><span>Chains</span><b style="font-size:14px">${esc(r.chains.join(', ')||'—')}</b></div>
      <div><span>Confidence</span><b>${r.confidence}/100</b></div>
    </div>
    <h3>How the number is built</h3>
    <p class="formula">${usd(r.tvl_usd)} TVL × ${r.category_multiple.toFixed(3)} category × ${r.growth_multiplier.toFixed(3)} growth × ${r.maturity_multiplier.toFixed(3)} maturity × chain breadth = ${usd(r.implied_value_usd)}</p>
    <h3>Farm plan</h3>
    <ol class="steps">${r.farm_steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>
    <p class="muted">Never pay to claim. Only use links the protocol itself publishes, and size any position as money you can lose.</p>
  </div></div>`;
}
function render(){
  const rows = filtered();
  $('#app').innerHTML = `<div class="wrap">
    <section class="hero">
      <div class="eyebrow">Token Launch Radar · ${esc(R.model_version)}</div>
      <h1>Which pre-token protocols<br><span class="grad">would launch biggest?</span></h1>
      <p class="sub">${R.board_size} protocols that record no token, ranked by implied launch value — calibrated on what the market already pays for live tokens in the same category, then adjusted for growth, maturity and chain breadth. Sealed DefiLlama snapshot, ${esc(R.as_of)}.</p>
      <div class="stats">
        <div class="stat"><b>${R.board_size}</b><span>protocols ranked</span></div>
        <div class="stat"><b>${R.watchlist_size}</b><span>watchlist covered</span></div>
        <div class="stat"><b>${usd(R.rows.reduce((a,r)=>a+r.tvl_usd,0))}</b><span>combined TVL</span></div>
        <div class="stat"><b>×${R.global_multiple.toFixed(2)}</b><span>global median mcap/TVL</span></div>
        <div class="stat"><b>${esc(topRow.name)}</b><span>#1 · ${usd(topRow.implied_value_usd)} implied</span></div>
      </div>
    </section>
    <section class="panel"><h2>Method, in one line</h2>
      <p class="formula">implied = TVL × category multiple × growth × maturity × chain breadth</p>
      <p class="muted">Category multiples are medians of live-token mcap/TVL in the same snapshot (winsorised, shrunk toward the global median when a category has few comps, clamped ×0.02–×0.65). Growth uses 7-day TVL change, clamped; maturity rewards time tracked without a token; breadth adds 3% per extra chain. Confidence reflects comp count, age and data completeness.</p>
      <div class="cal">${R.calibration.slice(0,14).map(c=>`<span class="chip">${esc(c.category)} <b>×${c.multiple.toFixed(2)}</b> · ${c.comps} comps</span>`).join('')}</div>
    </section>
    <section class="panel"><h2>The board</h2>
      <div class="filters">
        <input id="q" type="search" placeholder="Search name, slug, category…" value="${esc(state.q)}" aria-label="Search">
        <select id="cat" aria-label="Category"><option value="">All categories</option>${cats.map(c=>`<option ${c===state.cat?'selected':''}>${esc(c)}</option>`).join('')}</select>
        <select id="chain" aria-label="Chain"><option value="">All chains</option>${chains.map(c=>`<option ${c===state.chain?'selected':''}>${esc(c)}</option>`).join('')}</select>
        <select id="sort" aria-label="Sort"><option value="implied">Sort: implied value</option><option value="tvl" ${state.sort==='tvl'?'selected':''}>Sort: TVL</option><option value="growth" ${state.sort==='growth'?'selected':''}>Sort: 7d growth</option><option value="conf" ${state.sort==='conf'?'selected':''}>Sort: confidence</option></select>
        <label class="toggle"><input id="watch" type="checkbox" ${state.watch?'checked':''}> Watchlist only</label>
      </div>
      <p class="muted" id="count">${rows.length} of ${R.board_size} protocols · click a row for detail and farm plan</p>
      <table><thead><tr><th>Rank</th><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">7d</th><th class="num">Multiple</th><th class="num">Conf.</th><th class="num">Implied value</th></tr></thead>
      <tbody>${rows.slice(0,120).map(rowHtml).join('') || '<tr><td colspan="8" class="muted">No protocols match these filters.</td></tr>'}</tbody></table>
      ${rows.length>120?`<p class="muted">Showing first 120 of ${rows.length} — narrow the filters to see the rest.</p>`:''}
    </section>
    <section class="panel"><h2>Calibration set: live tokens the market already prices</h2>
      <p class="muted">These already trade, so they are never ranked — they are the comps behind the multiples above.</p>
      <div class="live">${R.live.slice(0,12).map(l=>`<div><b>${esc(l.name)}</b><span>${esc(l.category||'')} · mcap ${usd(l.mcap_usd||0)} · TVL ${usd(l.tvl_usd)} · ×${l.tvl_usd?((l.mcap_usd||0)/l.tvl_usd).toFixed(2):'—'}</span></div>`).join('')}</div>
    </section>
    <p class="foot">Source: ${esc(R.source)}. “Records no token” means the snapshot carries no mcap, CoinGecko id or symbol — not proof none exists. Implied values are this entry's model output, not financial advice and not a prediction of any launch.</p>
  </div>${state.detail && R.rows.find(r=>r.slug===state.detail) ? detailHtml(R.rows.find(r=>r.slug===state.detail)) : ''}`;
  $('#app').setAttribute('aria-busy','false');
  const bind=(id,ev,fn)=>{const el=$(id); if(el) el.addEventListener(ev,fn);};
  bind('#q','input',e=>{state.q=e.target.value; const v=e.target.value; render(); const q=$('#q'); q.focus(); q.setSelectionRange(v.length,v.length);});
  bind('#cat','change',e=>{state.cat=e.target.value;render();});
  bind('#chain','change',e=>{state.chain=e.target.value;render();});
  bind('#sort','change',e=>{state.sort=e.target.value;render();});
  bind('#watch','change',e=>{state.watch=e.target.checked;render();});
  document.querySelectorAll('tr.row').forEach(tr=>tr.addEventListener('click',()=>{state.detail=tr.dataset.slug;render();}));
  bind('#closeBtn','click',()=>{state.detail='';render();});
  bind('#drawer','click',e=>{if(e.target.id==='drawer'){state.detail='';render();}});
}
render();
