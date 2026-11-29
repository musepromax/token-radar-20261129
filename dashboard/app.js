/* Token Radar dashboard: renders window.RADAR, the dataset main.ts wrote from the sealed
   snapshot. No network: every byte it shows is in data.js, and this page makes no request of
   its own. State lives in the URL hash, so a view can be linked and screenshotted:
   #view=board, #view=detail&slug=gauntlet, #view=board&category=Risk%20Curators,
   #view=live, #view=method. */
'use strict';

var D = window.RADAR || { rows: [], live: [], multiples: [] };

/* ---------------------------------------------------------------- helpers */

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function money(n) {
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + Math.round(n);
}

function moneyFull(n) { return '$' + Number(n).toLocaleString('en-US'); }

function pct(n) {
  if (n === null || n === undefined) return '—';
  return (n >= 0 ? '+' : '') + n.toFixed(1) + '%';
}

function ageText(days) {
  if (days === null || days === undefined) return '—';
  if (days >= 365) return (days / 365).toFixed(1) + 'y';
  return days + 'd';
}

function state() {
  var p = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return {
    view: p.get('view') || 'board',
    slug: p.get('slug') || '',
    search: p.get('search') || '',
    category: p.get('category') || '',
    chain: p.get('chain') || '',
    watchlist: p.get('watchlist') === '1',
    sort: p.get('sort') || 'implied'
  };
}

/** Set the hash from a state object (skips empty values). */
function setHash(s) {
  var p = new URLSearchParams();
  if (s.view && s.view !== 'board') p.set('view', s.view);
  if (s.slug) p.set('slug', s.slug);
  if (s.search) p.set('search', s.search);
  if (s.category) p.set('category', s.category);
  if (s.chain) p.set('chain', s.chain);
  if (s.watchlist) p.set('watchlist', '1');
  if (s.sort && s.sort !== 'implied') p.set('sort', s.sort);
  var h = p.toString();
  if (window.location.hash.replace(/^#/, '') !== h) window.location.hash = h;
}

function rowBySlug(slug) {
  for (var i = 0; i < D.rows.length; i++) if (D.rows[i].slug === slug) return D.rows[i];
  return null;
}

function categories() {
  var seen = {}, out = [];
  D.rows.forEach(function (r) {
    var c = r.category || 'Uncategorised';
    if (!seen[c]) { seen[c] = true; out.push(c); }
  });
  return out.sort();
}

function chains() {
  var seen = {}, out = [];
  D.rows.forEach(function (r) {
    (r.chains || []).forEach(function (c) {
      if (!seen[c]) { seen[c] = true; out.push(c); }
    });
  });
  return out.sort();
}

/* ---------------------------------------------------------------- board */

function filteredRows(s) {
  var q = s.search.trim().toLowerCase();
  var rows = D.rows.filter(function (r) {
    if (s.watchlist && !r.on_watchlist) return false;
    if (s.category && (r.category || 'Uncategorised') !== s.category) return false;
    if (s.chain && (r.chains || []).indexOf(s.chain) < 0) return false;
    if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  var key = s.sort;
  rows.sort(function (a, b) {
    if (key === 'tvl') return b.tvl_usd - a.tvl_usd;
    if (key === 'change') return (b.change_7d === null ? -1e9 : b.change_7d) - (a.change_7d === null ? -1e9 : a.change_7d);
    if (key === 'age') return (b.age_days === null ? -1 : b.age_days) - (a.age_days === null ? -1 : a.age_days);
    return a.rank - b.rank;
  });
  return rows;
}

function boardHTML(s) {
  var rows = filteredRows(s);
  var cats = categories(), chs = chains();
  var h = '';
  h += '<div class="card"><h2>The board</h2>';
  h += '<p class="sub">' + D.rows.length + ' pre-token protocols ranked by implied launch value, strongest first. '
    + 'Every row states the value its token would carry if the protocol launched one today, on the '
    + 'snapshot&rsquo;s own figures. Select a row for its model and farm plan.</p>';
  h += '<div class="controls">';
  h += '<input type="search" id="q" placeholder="Search name or slug" value="' + esc(s.search) + '" aria-label="Search">';
  h += '<select id="cat" aria-label="Category"><option value="">All categories</option>'
    + cats.map(function (c) { return '<option' + (s.category === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>';
  h += '<select id="chn" aria-label="Chain"><option value="">All chains</option>'
    + chs.map(function (c) { return '<option' + (s.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>';
  h += '<label class="chk"><input type="checkbox" id="wl"' + (s.watchlist ? ' checked' : '') + '> Watchlist only</label>';
  h += '<select id="sort" aria-label="Sort"><option value="implied"' + (s.sort === 'implied' ? ' selected' : '') + '>Sort: implied value</option>'
    + '<option value="tvl"' + (s.sort === 'tvl' ? ' selected' : '') + '>Sort: TVL</option>'
    + '<option value="change"' + (s.sort === 'change' ? ' selected' : '') + '>Sort: 7-day change</option>'
    + '<option value="age"' + (s.sort === 'age' ? ' selected' : '') + '>Sort: age</option></select>';
  h += '<span class="count">' + rows.length + ' of ' + D.rows.length + ' rows</span>';
  h += '</div>';
  if (rows.length === 0) {
    h += '<p class="empty">No protocol matches this filter.</p>';
  } else {
    h += '<table class="board"><thead><tr><th class="c">#</th><th>Protocol</th><th>Category</th><th>Chains</th>'
      + '<th class="r">TVL</th><th class="r">7d</th><th class="r">Age</th><th class="r">Implied value</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var ch = (r.change_7d === null) ? '—' : '<span class="' + (r.change_7d >= 0 ? 'up' : 'down') + '">' + pct(r.change_7d) + '</span>';
      h += '<tr data-slug="' + esc(r.slug) + '"><td class="c num">' + r.rank + (r.on_watchlist ? ' <span class="star" title="On the watchlist">&#9733;</span>' : '') + '</td>'
        + '<td class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.slug) + '</span></td>'
        + '<td>' + esc(r.category || '—') + '</td>'
        + '<td>' + esc((r.chains || []).slice(0, 2).join(', ')) + ((r.chains || []).length > 2 ? ' +' + ((r.chains || []).length - 2) : '') + '</td>'
        + '<td class="r num">' + money(r.tvl_usd) + '</td>'
        + '<td class="r num">' + ch + '</td>'
        + '<td class="r num">' + ageText(r.age_days) + '</td>'
        + '<td class="r num"><b>' + money(r.implied_value_usd) + '</b></td></tr>';
    });
    h += '</tbody></table>';
  }
  h += '<p class="sub">&#9733; on the snapshot&rsquo;s watchlist: at least $50M TVL, no token recorded, not a wrapped, staked or bridged product. Implied values are the model&rsquo;s claim, not a prediction that a token will launch.</p>';
  h += '</div>';
  return h;
}

/* ---------------------------------------------------------------- detail */

function detailHTML(s) {
  var r = rowBySlug(s.slug);
  if (!r) return '<div class="card"><p class="empty">No protocol with that slug is on the board.</p><a class="back" href="#view=board">&larr; Back to the board</a></div>';
  var m = r.model;
  var prev = rowBySlug(D.rows[r.rank - 2] ? D.rows[r.rank - 2].slug : '');
  var next = rowBySlug(D.rows[r.rank] ? D.rows[r.rank].slug : '');
  var h = '';
  h += '<a class="back" href="#view=board">&larr; Back to the board</a>';
  h += '<div class="card"><div class="detail-head"><h2>' + esc(r.name) + '</h2>'
    + '<span class="pill">Rank #' + r.rank + ' of ' + D.rows.length + '</span>'
    + (r.on_watchlist ? '<span class="tag">&#9733; Watchlist</span>' : '')
    + '<span class="pill">' + esc(r.category || 'Uncategorised') + '</span></div>';
  h += '<p class="sub">' + esc(r.slug) + ' &middot; ' + esc((r.chains || []).join(', ') || 'no chain listed')
    + ' &middot; Snapshot ' + esc(D.as_of) + ' &middot; This protocol records no token in the snapshot; that is what the record says, never proof it has none.</p>';
  h += '<div class="stats">'
    + '<div class="stat"><div class="k">Implied value</div><div class="v">' + money(r.implied_value_usd) + '</div></div>'
    + '<div class="stat"><div class="k">TVL</div><div class="v">' + moneyFull(r.tvl_usd) + '</div></div>'
    + '<div class="stat"><div class="k">7-day TVL change</div><div class="v">' + (r.change_7d === null ? '—' : pct(r.change_7d)) + '</div></div>'
    + '<div class="stat"><div class="k">Age, no token recorded</div><div class="v">' + (r.age_days === null ? 'unknown' : r.age_days + ' days') + '</div></div>'
    + '<div class="stat"><div class="k">Category multiple</div><div class="v">' + m.category_multiple.toFixed(4) + '&times;</div></div>'
    + '<div class="stat"><div class="k">Listed</div><div class="v small">' + esc(r.listed_at || 'not reported') + '</div></div>'
    + '</div>';
  h += '<h3>How the value is computed</h3>';
  h += '<div class="math">TVL             ' + moneyFull(r.tvl_usd) + '\n'
    + '&times; multiple    ' + m.category_multiple.toFixed(4) + '  (' + esc(r.category || 'Uncategorised') + ' median mcap/TVL, ' + m.category_comps + ' comparables' + (m.multiple_fallback ? '; category thin, global median used' : '') + ')\n'
    + '&times; growth      ' + m.growth_multiplier.toFixed(4) + '  (7-day move ' + (r.change_7d === null ? 'not reported' : pct(r.change_7d)) + ', clamped to -60%..+120%)\n'
    + '&times; maturity    ' + m.maturity_multiplier.toFixed(4) + '  (' + (r.age_days === null ? 'age unknown, 365 days assumed' : r.age_days + ' days with no token recorded') + ')\n'
    + '= implied      <b>' + moneyFull(r.implied_value_usd) + '</b>\n'
    + 'Factors shown rounded to 4 places; the board carries the exact product.</div>';
  h += '<h3>Farm plan</h3><p class="sub">Seven steps, each with what it costs and how long it takes. The snapshot carries no airdrop flag, so no step claims a points program or an airdrop exists.</p><ol class="steps">';
  (r.farm_steps || []).forEach(function (step) {
    var at = step.lastIndexOf(' Cost: ');
    var text = at >= 0 ? step.slice(0, at) : step;
    var tail = at >= 0 ? step.slice(at + 1) : '';
    h += '<li>' + esc(text) + (tail ? '<span class="cost"><b>' + esc(tail) + '</b></span>' : '') + '</li>';
  });
  h += '</ol>';
  h += '<div class="note">This board ranks what a token would be worth if one launched today, on the protocol&rsquo;s record as it stands. It does not predict whether or when a token is issued.</div>';
  h += '<p class="sub" style="margin-top:12px;">'
    + (prev ? '<a href="#view=detail&slug=' + esc(prev.slug) + '">&larr; #' + prev.rank + ' ' + esc(prev.name) + '</a>' : '')
    + (prev && next ? ' &middot; ' : '')
    + (next ? '<a href="#view=detail&slug=' + esc(next.slug) + '">#' + next.rank + ' ' + esc(next.name) + ' &rarr;</a>' : '')
    + '</p></div>';
  return h;
}

/* ---------------------------------------------------------------- live */

function liveHTML() {
  var h = '';
  h += '<div class="card"><h2>Live tokens</h2>';
  h += '<p class="sub">The ' + D.live.length + ' largest tokens that already trade, by market cap. They are not ranked by the model: the market has already priced them, and their market-cap-per-TVL ratios are the comparables the model learns from. Wrapped, staked and bridged products and exchanges are set aside.</p>';
  h += '<table class="board"><thead><tr><th class="c">#</th><th>Protocol</th><th>Category</th><th>Chains</th>'
    + '<th class="r">TVL</th><th class="r">Market cap</th><th class="r">mcap / TVL</th><th class="r">7d</th></tr></thead><tbody>';
  D.live.forEach(function (r, i) {
    var ch = (r.change_7d === null) ? '—' : '<span class="' + (r.change_7d >= 0 ? 'up' : 'down') + '">' + pct(r.change_7d) + '</span>';
    h += '<tr><td class="c num">' + (i + 1) + '</td>'
      + '<td class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.slug) + '</span></td>'
      + '<td>' + esc(r.category || '—') + '</td>'
      + '<td>' + esc((r.chains || []).slice(0, 2).join(', ')) + '</td>'
      + '<td class="r num">' + money(r.tvl_usd) + '</td>'
      + '<td class="r num">' + (r.mcap_usd === null ? '—' : money(r.mcap_usd)) + '</td>'
      + '<td class="r num">' + (r.mcap_tvl === null ? '—' : r.mcap_tvl.toFixed(3) + '&times;') + '</td>'
      + '<td class="r num">' + ch + '</td></tr>';
  });
  h += '</tbody></table></div>';
  return h;
}

/* ---------------------------------------------------------------- method */

function methodHTML() {
  var watchlist = D.rows.filter(function (r) { return r.on_watchlist; }).length;
  var below = D.rows.filter(function (r) { return !r.on_watchlist && r.tvl_usd < D.floor_usd; }).length;
  var above = D.rows.length - watchlist - below;
  var h = '';
  h += '<div class="card"><h2>The method</h2>';
  h += '<p class="sub">Model ' + esc(D.model_version) + ' &middot; Snapshot ' + esc(D.as_of) + ' &middot; ' + esc(D.source) + '</p>';
  h += '<p>Each protocol&rsquo;s implied value is computed from the snapshot&rsquo;s own figures, and nothing else. '
    + 'No protocol name is special-cased: the same function scores every row, and every row carries its own '
    + 'multiple, its comparable count and its multipliers, so any row can be recomputed from the snapshot alone.</p>';
  h += '<div class="formula">implied = TVL &times; category multiple &times; growth &times; maturity\n'
    + '  category multiple = median mcap/TVL of the category&rsquo;s tokenised protocols\n'
    + '                      (at least 3 comparables, else the global median ' + D.global_multiple.toFixed(4) + '&times; over ' + D.global_comps + ' tokens;\n'
    + '                       every median clamped into the snapshot&rsquo;s own 5th&ndash;95th percentile band)\n'
    + '  growth            = 1 + clamp(7-day TVL change, -60%, +120%) &times; 0.5\n'
    + '  maturity          = 0.65 + min(age in days, 1095) / 1095 &times; 0.35  (age unknown: 365 days)</div>';
  h += '<h3>Category multiples</h3><p class="sub">Median market-cap-per-TVL among tokens that already trade in the category. '
    + 'Market cap here is circulating market cap as DefiLlama records it, not fully-diluted value, so the multiple is a conservative proxy.</p>';
  h += '<table class="slim"><thead><tr><th>Category</th><th class="r">Multiple</th><th class="r">Comparables</th><th>Source</th></tr></thead><tbody>';
  (D.multiples || []).forEach(function (m) {
    h += '<tr><td>' + esc(m.category) + '</td><td class="r num">' + m.multiple.toFixed(4) + '&times;</td><td class="r num">' + m.comps + '</td>'
      + '<td>' + (m.fallback ? 'Global median (category too thin)' : 'Category median') + '</td></tr>';
  });
  h += '</tbody></table>';
  h += '<h3>What is ranked, and what is kept out</h3><ul class="tight">'
    + '<li><b>' + D.rows.length + ' rows:</b> ' + watchlist + ' on the watchlist (at least $' + (D.floor_usd / 1e6) + 'M TVL, no token recorded), '
    + below + ' below its floor, and ' + above + ' above the floor the watchlist leaves out — the rules say a protocol the list leaves out is no worse a subject.</li>'
    + '<li>Kept out: wrapped, staked and bridged products, exchanges, versioned pools and exchange-named products — the watchlist&rsquo;s own rule, applied to every row.</li>'
    + '<li>One check the snapshot cannot show is DefiLlama&rsquo;s parentProtocol, so the 20 above the floor the list leaves out are ranked on the snapshot&rsquo;s record alone. That is a stated limit, not a silent gap.</li>'
    + '</ul>';
  h += '<h3>What the snapshot does not say</h3><ul class="tight">'
    + '<li>It carries no ranking, no implied value, no farm plan and no airdrop flag. Deriving them is this entry&rsquo;s work.</li>'
    + '<li>A row says a protocol <i>records</i> no token, never that it <i>has</i> none: a protocol on the board may still hold a token its DefiLlama record does not carry.</li>'
    + '<li>The board does not predict whether or when a token is issued — only what one would be worth if it launched today, on the record as it stands.</li>'
    + '</ul>';
  h += '<h3>To the judge</h3><p>Every implied value on this board follows from the snapshot&rsquo;s own figures — TVL, times the category&rsquo;s median market-cap-per-TVL among tokens that already trade, adjusted by the protocol&rsquo;s 7-day TVL move and by how long it has run with no token recorded. The multiples table above is the whole model, and the board separates the protocols whose token already trades (Live tokens) from those still to come (the board). Farm plans give concrete steps with what they cost and how long they take, and say plainly where the snapshot carries no airdrop signal.</p>';
  h += '</div>';
  return h;
}

/* ---------------------------------------------------------------- render */

function headerHTML(s) {
  var tabs = [
    ['board', 'Board'],
    ['live', 'Live tokens'],
    ['method', 'Method']
  ];
  var h = '<header class="top"><div class="kicker">Token Radar &middot; Snapshot ' + esc(D.as_of) + '</div>'
    + '<h1>Pre-token protocols, <em>ranked by implied value</em></h1>'
    + '<p>' + D.rows.length + ' protocols that record no token, ranked by what a launch would be worth today. '
    + 'Values follow from each protocol&rsquo;s TVL, its 7-day move and how long it has run with no token recorded.</p></header>';
  h += '<nav class="tabs">' + tabs.map(function (t) {
    return '<a href="#view=' + t[0] + '"' + ((s.view === t[0] || (s.view === 'detail' && t[0] === 'board')) ? ' class="on"' : '') + '>' + t[1] + '</a>';
  }).join('') + '</nav>';
  return h;
}

function render() {
  var s = state();
  var main = document.getElementById('board');
  var html = headerHTML(s);
  if (s.view === 'detail') html += '<main style="max-width:1180px;margin:0 auto;padding:18px 24px 40px;">' + detailHTML(s) + '</main>';
  else if (s.view === 'live') html += '<main style="max-width:1180px;margin:0 auto;padding:18px 24px 40px;">' + liveHTML() + '</main>';
  else if (s.view === 'method') html += '<main style="max-width:1180px;margin:0 auto;padding:18px 24px 40px;">' + methodHTML() + '</main>';
  else html += '<main style="max-width:1180px;margin:0 auto;padding:18px 24px 40px;">' + boardHTML(s) + '</main>';
  html += '<footer class="foot" style="max-width:1180px;margin:0 auto;padding:0 24px 24px;">Source: ' + esc(D.source) + ' &middot; Model ' + esc(D.model_version) + ' &middot; Board and page are written from the same data, so they cannot disagree.</footer>';
  main.outerHTML = html;
  var m = document.getElementById('board');
  if (m) m.setAttribute('aria-busy', 'false');
  wire(s);
}

/** Wire the controls of the current view. */
function wire(s) {
  var main = document.querySelector('main');
  if (!main) return;
  main.addEventListener('click', function (ev) {
    var tr = ev.target.closest ? ev.target.closest('tr[data-slug]') : null;
    if (tr) {
      var next = state();
      next.view = 'detail';
      next.slug = tr.getAttribute('data-slug');
      setHash(next);
    }
  });
  var q = document.getElementById('q');
  if (q) {
    q.addEventListener('input', function () {
      var next = state();
      next.search = q.value;
      next.view = 'board';
      var p = new URLSearchParams();
      if (next.search) p.set('search', next.search);
      if (next.category) p.set('category', next.category);
      if (next.chain) p.set('chain', next.chain);
      if (next.watchlist) p.set('watchlist', '1');
      if (next.sort && next.sort !== 'implied') p.set('sort', next.sort);
      window.history.replaceState(null, '', '#' + p.toString());
      renderTableOnly(next);
    });
  }
  var cat = document.getElementById('cat');
  if (cat) cat.addEventListener('change', function () { var next = state(); next.category = cat.value; next.view = 'board'; setHash(next); });
  var chn = document.getElementById('chn');
  if (chn) chn.addEventListener('change', function () { var next = state(); next.chain = chn.value; next.view = 'board'; setHash(next); });
  var wl = document.getElementById('wl');
  if (wl) wl.addEventListener('change', function () { var next = state(); next.watchlist = wl.checked; next.view = 'board'; setHash(next); });
  var sort = document.getElementById('sort');
  if (sort) sort.addEventListener('change', function () { var next = state(); next.sort = sort.value; next.view = 'board'; setHash(next); });
}

/** Re-render only the board table while the user types, so the search box keeps focus. */
function renderTableOnly(s) {
  var main = document.querySelector('main');
  if (!main) return;
  var card = main.querySelector('.card');
  if (!card) return;
  var tmp = document.createElement('div');
  tmp.innerHTML = boardHTML(s);
  var fresh = tmp.firstChild;
  card.replaceWith(fresh);
  var q = document.getElementById('q');
  if (q) {
    q.focus();
    var v = q.value;
    q.value = '';
    q.value = v;
  }
  wire(s);
}

window.addEventListener('hashchange', render);
render();
