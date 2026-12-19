(() => {
// Shared helpers, tabs and controls. Everything two scripts share is on window.dx.
const dx = window.dx = {};
dx.N = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
dx.r2 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000);
dx.r1 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const nf = new Intl.NumberFormat('en-US');
dx.fmt = {
  txt: (v) => (v == null || v === '' ? '' : String(v)),
  int: (v) => (v == null ? '—' : nf.format(v)),
  f2: (v) => (v == null ? '—' : (Math.round(v * 10 + 1e-7) / 10).toFixed(1)),
  pct: (v) => (v == null ? '—' : v.toFixed(1) + '%'),
};
dx.uniq = (rows, key) => [...new Set(rows.map((r) => r[key]).filter((v) => v != null && v !== ''))].sort((a, b) => String(a).localeCompare(String(b), 'en', {numeric: true}));
// T/O: stock over the month's sales at the run-rate. As in the workbook, 0 where there are no sales; null where stock is unknown.
dx.to = (stock, sales, salesDay, daysInMonth) => {
  if (stock == null) return null;
  if (!(sales > 0)) return 0;
  return dx.r2(salesDay && daysInMonth && salesDay !== daysInMonth ? stock / ((sales / salesDay) * daysInMonth) : stock / sales);
};
// T/O 3: (stock + unregistered sales) over the average No Plate of the two months before; 0 where that average is 0.
dx.to3 = (stock, wnp, np2, np1) => {
  if (stock == null || wnp == null || np2 == null || np1 == null) return null;
  const avg = (np2 + np1) / 2;
  return avg > 0 ? dx.r2((stock + wnp) / avg) : 0;
};
dx.ok = (...ids) => ids.every((id) => dash.data(id).status === 'ok');
dx.loading = (...ids) => ids.some((id) => dash.data(id).status === 'loading');
dx.failed = (...ids) => ids.some((id) => dash.data(id).status === 'error');

// A figure in a sentence or a card: one value from one row of a source.
dx.figure = (name, source, field, fmt, pick, after) => dash.draw(name, (el) => {
  const d = dash.data(source);
  if (d.status !== 'loading') el.classList.remove('dash-skeleton');
  const row = d.status === 'ok' && Array.isArray(d.data) ? (pick ? d.data.find(pick) : d.data[0]) : null;
  const v = row ? row[field] : null;
  el.textContent = row == null || v == null || v === '' ? '—' : fmt(typeof v === 'string' && fmt !== dx.fmt.txt ? Number(v) : v);
  if (after) after(el, row);
});

// A select whose choices come from data. opts() gives [value, label] pairs.
dx.select = (name, param, sources, anyLabel, opts, resets) => dash.draw(name, (sel) => {
  const ready = dx.ok(...sources);
  const cur = dash.params()[param] ?? '';
  const list = ready ? opts(dash.params()) : [];
  sel.replaceChildren(new Option(anyLabel, ''), ...list.map(([v, l]) => new Option(l, v)));
  if (cur && !list.some(([v]) => v === cur)) sel.append(new Option(cur, cur));
  sel.value = cur;
  sel.disabled = !ready;
  const box = sel.closest('.dx-f');
  if (box) box.classList.toggle('dx-on', cur !== '');
  sel.onchange = () => { const set = {[param]: sel.value}; (resets || []).forEach((p) => { set[p] = ''; }); dash.setParams(set); };
});

// A filter holds several choices in one text, joined by '|'. dx.pick gives them as a Set, or null when nothing is chosen.
dx.pick = (text) => (text ? new Set(String(text).split('|')) : null);
dx.inSet = (set, v) => !set || set.has(v);

// A filter that takes several choices at once: a button that opens a list of tick boxes. opts() gives [value, label] pairs.
dx.ms = {open: null, query: {}, scroll: {}};
dx.multi = (name, param, sources, anyLabel, opts, resets) => dash.draw(name, (box) => {
  const ready = dx.ok(...sources);
  const p = dash.params();
  const chosen = dx.pick(p[param]) || new Set();
  const list = ready ? opts(p) : [];
  const old = box.querySelector('.dx-msl');
  if (old) dx.ms.scroll[name] = old.scrollTop;
  const det = document.createElement('details');
  det.className = 'dx-msd';
  det.open = dx.ms.open === name;
  const sum = document.createElement('summary');
  sum.className = 'dx-mss';
  const labels = list.filter(([v]) => chosen.has(v)).map(([, l]) => l);
  sum.textContent = !chosen.size ? anyLabel : chosen.size === 1 ? (labels[0] || [...chosen][0]) : chosen.size + ' selected';
  det.append(sum);
  const pane = document.createElement('div');
  pane.className = 'dx-msp';
  const set = (next) => { const o = {[param]: [...next].join('|')}; (resets || []).forEach((k) => { o[k] = ''; }); dash.setParams(o); };
  const apply = (q) => { const t = q.trim().toLowerCase(); pane.querySelectorAll('label').forEach((l) => { l.style.display = !t || l.textContent.toLowerCase().includes(t) ? '' : 'none'; }); };
  if (list.length > 10) {
    const find = document.createElement('input');
    find.type = 'search'; find.className = 'dx-msq'; find.placeholder = 'Search'; find.value = dx.ms.query[name] || '';
    find.setAttribute('aria-label', 'Search the list');
    find.addEventListener('input', () => { dx.ms.query[name] = find.value; apply(find.value); });
    find.addEventListener('focus', () => { dx.ms.typing = name; });
    find.addEventListener('blur', () => { if (dx.ms.typing === name) dx.ms.typing = null; });
    pane.append(find);
  }
  const ul = document.createElement('div');
  ul.className = 'dx-msl';
  for (const [v, l] of list) {
    const lab = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.checked = chosen.has(v);
    cb.addEventListener('change', () => { const next = new Set(chosen); if (cb.checked) next.add(v); else next.delete(v); set(next); });
    const tx = document.createElement('span');
    tx.textContent = l;
    lab.append(cb, tx); ul.append(lab);
  }
  pane.append(ul);
  if (chosen.size) {
    const clr = document.createElement('button');
    clr.type = 'button'; clr.className = 'dx-msc'; clr.textContent = 'Clear';
    clr.addEventListener('click', () => set(new Set()));
    pane.append(clr);
  }
  det.append(pane);
  det.addEventListener('toggle', () => { if (det.open) dx.ms.open = name; else if (dx.ms.open === name) dx.ms.open = null; });
  // Opening a list that has a search box puts the cursor in it during the tap itself, so a tablet or phone shows its keyboard.
  sum.addEventListener('click', (e) => {
    const q = pane.querySelector('.dx-msq');
    if (det.open || !q) return;
    e.preventDefault(); det.open = true; dx.ms.open = name;
    q.focus({preventScroll: true});
  });
  box.replaceChildren(det);
  // A redraw while typing keeps the cursor in the search box.
  const q2 = pane.querySelector('.dx-msq');
  if (q2 && det.open && dx.ms.typing === name) { q2.focus({preventScroll: true}); const n = q2.value.length; try { q2.setSelectionRange(n, n); } catch (e) { /* search inputs in some browsers */ } }
  if (dx.ms.query[name]) apply(dx.ms.query[name]);
  if (dx.ms.scroll[name]) ul.scrollTop = dx.ms.scroll[name];
  const f = box.closest('.dx-f');
  if (f) f.classList.toggle('dx-on', chosen.size > 0);
});
document.addEventListener('click', (e) => {
  if (e.target.closest && e.target.closest('.dx-msd')) return;
  dx.ms.open = null;
  document.querySelectorAll('.dx-msd[open]').forEach((d) => { d.open = false; });
});

// The report month and the two before it. Each month's rows are a source of their own, read only when that month is shown.
dx.month = {key: null, m0: [], m1: [], m2: []};
dx.period = (months) => {
  if (!months || !months.length) return null;
  const want = dash.params().ym;
  const list = months.filter((m) => m.report);
  const cur = list.find((m) => m.ym === want) || list.find((m) => m.latest) || list[list.length - 1];
  if (!cur) return null;
  const at = months.findIndex((m) => m.ym === cur.ym);
  const m1 = months[at - 1] || null, m2 = months[at - 2] || null;
  return {ym: cur.ym, year: cur.year, month: cur.month, m0: cur.ym, m1: m1 ? m1.ym : '', m2: m2 ? m2.ym : '', latest: !!cur.latest,
    days: Number(cur.days), sales_to: Number(cur.sales_to), sales_day: cur.latest ? Number(cur.sales_day) : Number(cur.days), stock_day: Number(cur.stock_day),
    np0: !!cur.np, np1: !!(m1 && m1.np), np2: !!(m2 && m2.np), quota: cur.quota === undefined || cur.quota === '' || Number(cur.quota) === 1};
};
dx.monthId = (ym) => 'm_' + ym.replace('-', '_');
dx.ready = (per) => !!per && dx.month.key === per.ym;
dash.calc('period', {
  inputs: ['months'],
  title: 'The months on show',
  description: 'The report month chosen in the filter, or the latest month, with the two months before it, the last sales day counted and the stock date.',
  fn: (months) => { const per = dx.period(months); return per ? [per] : []; },
});
let monthToken = 0;
dash.onData(() => {
  const m = dash.data('months');
  if (m.status !== 'ok') return;
  const per = dx.period(m.data);
  if (!per || dx.month.key === per.ym) return;
  const got = [per.m0, per.m1, per.m2].map((ym) => (ym ? dash.data(dx.monthId(ym)) : {status: 'ok', data: []}));
  if (!got.every((g) => g.status === 'ok')) return;
  dx.month = {key: per.ym, m0: got[0].data, m1: got[1].data, m2: got[2].data};
  // The month's rows are in: a filter that changes makes every calc work its numbers out again.
  const token = per.ym + '@' + (++monthToken);
  setTimeout(() => dash.setParams({loaded: token}), 0);
});

// Column roles, as the workbook colours them: the report month in bold, earlier months grey,
// TH sales green, number plates purple, unregistered sales orange, quota neutral.
const CUR = {p1_rows: /^(s0|k0|to|to_blk|th0|qn|qb|np0)$/, p1_tr: /^(s0|k0|to|to_blk|th0|qn|qb|np0)$/, p2_rows: /^(s0|k0|to|th0|qn|qb|np0)$/};
const KIND = [[/^(th\d|res[01b]|ths[01b])$/, 'dx-kths'], [/^(np\d|npp[01b]|npb|sl[01b]|slp[01b]|tgsl[01b])$/, 'dx-knp'], [/^(wnp|wnpb|wnpa|wnpb_pct|wnpa_pct|to3|to3_blk)$/, 'dx-kwnp'], [/^(qn|qb)$/, 'dx-kq']];
document.querySelectorAll('table.dx-table').forEach((t) => {
  const cur = CUR[t.dataset.source];
  t.querySelectorAll('thead th[data-field]').forEach((th) => {
    const f = th.dataset.field;
    if (cur && cur.test(f)) th.classList.add('dx-cur');
    const k = KIND.find(([re]) => re.test(f));
    if (k) th.classList.add(k[1]);
  });
  t.querySelectorAll('thead tr.dx-gh th').forEach((th) => {
    if (th.querySelector('[data-draw="per-m0"]')) th.classList.add('dx-gcur');
    else if (/W\/O NP/.test(th.textContent)) th.classList.add('dx-gwnp');
  });
});

// A table body. Columns, their order and formats are read from the table's own header.
dx.table = (name, source, opt) => dash.draw(name, (body) => {
  const table = body.closest('table');
  const cols = table ? [...table.querySelectorAll('thead th[data-field]')] : [];
  const d = dash.data(source);
  const say = (text) => { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = cols.length || 1; td.className = 'dx-msg'; td.textContent = text; tr.append(td); body.replaceChildren(tr); };
  if (d.status === 'loading' || (opt.wait && opt.wait())) return say('Loading…');
  if (d.status === 'error') return say('This table did not load.');
  if (d.status !== 'ok') return say('—');
  const rows = d.data;
  if (!rows.length) return say('No rows match these filters.');
  const ctx = opt.before ? opt.before(rows) : null;
  const frag = document.createDocumentFragment();
  for (const row of rows) {
    const tr = document.createElement('tr');
    tr.dataset.key = encodeURIComponent(row[opt.key]);
    tr.tabIndex = -1;
    const rc = opt.rowClass ? opt.rowClass(row) : '';
    if (rc) tr.className = rc;
    for (const th of cols) {
      const f = th.dataset.field, td = document.createElement('td');
      td.textContent = dx.fmt[th.dataset.fmt || 'txt'](row[f]);
      let c = [...th.classList].filter((k) => /^dx-(c\d|c2b|l|gs|gm\d|gba|gbo|pv|cur|k[a-z]+)$/.test(k)).map((k) => (k === 'dx-l' ? 'dx-t' : k)).join(' ');
      const extra = opt.cell ? opt.cell(f, row, td, ctx) : '';
      if (extra) c += ' ' + extra;
      if (c) td.className = c.trim();
      tr.append(td);
    }
    frag.append(tr);
  }
  body.replaceChildren(frag);
});

// Status against a benchmark, as the workbook colours it: under 70% or over 130%.
dx.band = (v, bench) => (v == null || bench == null || !(bench > 0) ? '' : v < bench * 0.7 ? 'dx-lo' : v > bench * 1.3 ? 'dx-hi' : '');

// Tabs: sections of this page, all but the open one hidden.
const pages = () => [...document.querySelectorAll('.dx-page')];
const openTab = (id, link) => {
  if (!pages().some((p) => p.id === id)) return;
  pages().forEach((p) => { const off = p.id !== id; if (p.hidden !== off) p.hidden = off; });
  document.querySelectorAll('.dx-tab').forEach((t) => { t.setAttribute('aria-selected', String(t.dataset.tab === id)); t.tabIndex = t.dataset.tab === id ? 0 : -1; });
  document.querySelectorAll('.dx [data-for]').forEach((n) => { const off = !n.dataset.for.split(' ').includes(id); if (n.hidden !== off) n.hidden = off; });
  const back = document.getElementById('btn-back');
  if (back && id !== 'stock-detail' && !back.hidden) back.hidden = true;
  if (link) dash.setLink(id);
  if (dx.afterTab) dx.afterTab(id);
};
dx.openTab = openTab;
document.querySelectorAll('.dx-tab').forEach((t) => t.addEventListener('click', () => openTab(t.dataset.tab, true)));
if (location.hash.length > 1) openTab(decodeURIComponent(location.hash.slice(1)), false);

// Segmented buttons, static selects and Clear buttons set filters; their look follows the filters.
document.querySelectorAll('.dx-segb:not(.dx-colt)').forEach((b) => b.addEventListener('click', () => dash.setParams({[b.dataset.param]: b.dataset.val})));
document.querySelectorAll('select[data-param]').forEach((s) => s.addEventListener('change', () => dash.setParams({[s.dataset.param]: s.value})));
document.querySelectorAll('.dx-btn[data-reset]').forEach((b) => b.addEventListener('click', () => { const set = {}; b.dataset.reset.split(',').forEach((p) => { set[p] = dx.defaults[p] ?? ''; }); dash.setParams(set); }));
dx.defaults = {ym: '', sort: 'code', scope: 'blk', dir: 'desc', c_period: 'm1', c_level: 'dealer', c_sort: 'code'};
dx.param = (name) => { const v = dash.params()[name]; return v == null || v === '' ? dx.defaults[name] ?? '' : v; };

dash.onData(() => {
  const root = document.querySelector('.dx');
  if (root && dash.colors && dash.colors[0]) root.style.setProperty('--dx-series', dash.colors[0]);
  document.querySelectorAll('.dx-segb:not(.dx-colt)').forEach((b) => {
    const on = String(dx.param(b.dataset.param) === b.dataset.val);
    if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on);
    if (b.dataset.needs) { const [k, v] = b.dataset.needs.split('='); const off = dx.param(k) !== v; if (b.disabled !== off) b.disabled = off; }
  });
  document.querySelectorAll('select[data-param]').forEach((s) => {
    if (document.activeElement !== s) s.value = dx.param(s.dataset.param);
    if (s.dataset.needs) { const [k, v] = s.dataset.needs.split('='); const off = dx.param(k) !== v; if (s.disabled !== off) s.disabled = off; }
  });
  const p = dash.params();
  const show = (sel, on) => document.querySelectorAll(sel).forEach((n) => { if (n.hidden === on) n.hidden = !on; });
  show('#p1-modelnote', !!(p.mcat || p.pos || p.ser || p.mname || p.mcode || p.mtype || p.color));
  const pd = dash.data('period').data;
  show('.dx-histnote', !!(pd && pd[0] && !pd[0].latest));
  show('#p2-note', !!(p.d_blk || p.d_tr || p.d_code || p.d_mcat || p.d_pos));
  show('#p3-note', !!(p.c_mcat || p.c_pos));
  // Camp 2WWW: the period the cards use is in bold, the other months grey.
  const focus = 'dx-focus-' + dx.param('c_period');
  document.querySelectorAll('table[data-source="p3_rows"]').forEach((t) => ['dx-focus-m1', 'dx-focus-m0', 'dx-focus-both'].forEach((c) => { if (t.classList.contains(c) !== (c === focus)) t.classList.toggle(c, c === focus); }));
  document.querySelectorAll('select[data-param="c_status"]').forEach((s) => { const off = !!(p.c_mcat || p.c_pos); if (s.disabled !== off) s.disabled = off; });
});

// Printing shows every page.
let wasHidden = null;
window.addEventListener('beforeprint', () => { if (!wasHidden) { wasHidden = pages().filter((p) => p.hidden); wasHidden.forEach((p) => { p.hidden = false; }); } });
window.addEventListener('afterprint', () => { (wasHidden || []).forEach((p) => { p.hidden = true; }); wasHidden = null; });

// Month labels.
['m2', 'm1', 'm0'].forEach((m) => dx.figure('lbl-' + m, 'asof', m, dx.fmt.txt));
dx.figure('lbl-b1', 'asof', 'camp_m1_basis', dx.fmt.txt);
dx.figure('lbl-b0', 'asof', 'camp_m0_basis', dx.fmt.txt);
dx.figure('lbl-sd', 'period', 'stock_day', dx.fmt.int);
dx.figure('lbl-day', 'period', 'sales_to', dx.fmt.int);
['m2', 'm1', 'm0'].forEach((m) => dx.figure('per-' + m, 'period', m, dx.fmt.txt));
// Year and month of the report month: one choice each.
const monthRows = () => dash.data('months').data.filter((m) => m.report);
const single = (name, fill) => dash.draw(name, (sel) => {
  const ok = dx.ok('months');
  sel.disabled = !ok;
  if (!ok) { sel.replaceChildren(new Option('—', '')); return; }
  fill(sel, dx.period(dash.data('months').data));
});
['f-year'].forEach((name) => single(name, (sel, per) => {
  const years = [...new Set(monthRows().map((m) => String(m.year)))].sort().reverse();
  sel.replaceChildren(...years.map((y) => new Option(y, y)));
  sel.value = String(per.year);
  sel.onchange = () => { const inYear = monthRows().filter((m) => String(m.year) === sel.value); const same = inYear.find((m) => m.month === per.month) || inYear[inYear.length - 1]; dash.setParams({ym: same.ym}); };
}));
['f-month'].forEach((name) => single(name, (sel, per) => {
  const inYear = monthRows().filter((m) => String(m.year) === String(per.year));
  sel.replaceChildren(...inYear.map((m) => new Option(m.month, m.ym)));
  sel.value = per.ym;
  sel.onchange = () => dash.setParams({ym: sel.value});
}));


// Column groups: older months, Before/After and Both months can be hidden so a table fits the screen.
// Until the viewer presses a Columns button, groups are hidden in their order only as far as the page needs to fit.
const colPicked = {};
const colBtns = (page) => [...page.querySelectorAll('.dx-colt')];
const setGrp = (page, grp, show) => {
  page.querySelectorAll('table.dx-table').forEach((t) => { if (t.classList.contains('dx-hide-' + grp) === show) t.classList.toggle('dx-hide-' + grp, !show); });
  colBtns(page).filter((b) => b.dataset.grp === grp).forEach((b) => { if (b.getAttribute('aria-pressed') !== String(show)) b.setAttribute('aria-pressed', String(show)); });
};
const fitPage = (page) => {
  if (!page || page.hidden || colPicked[page.id]) return;
  const btns = colBtns(page);
  if (!btns.length) return;
  btns.forEach((b) => setGrp(page, b.dataset.grp, true));
  const over = () => [...page.querySelectorAll('.dx-scroll')].some((s) => s.offsetParent && s.scrollWidth > s.clientWidth + 1);
  // A group that holds the period the page is set to is hidden last.
  const kept = (b) => { const [pn, val] = (b.dataset.keep || ':').split(':'); return !!pn && dx.param(pn) === val; };
  const rank = (b) => (kept(b) ? 100 : 0) + Number(b.dataset.order);
  for (const b of [...btns].sort((x, y) => rank(x) - rank(y))) { if (!over()) break; setGrp(page, b.dataset.grp, false); }
};
// Summary works out which column groups fit at its smallest font, since its font shrinks to fit the screen.
const fitShown = () => { if (window.dxUnalign) window.dxUnalign(); const pg = pages().find((p) => !p.hidden); if (pg && pg.id === 'sort-by-code') p1Font(p1Tables(), P1MIN); fitPage(pg); if (window.dxAlign) window.dxAlign(); };
let fitTimer = null;
const fitSoon = (ms) => { clearTimeout(fitTimer); fitTimer = setTimeout(fitShown, ms); };
document.querySelectorAll('.dx-colt').forEach((b) => b.addEventListener('click', () => {
  const page = b.closest('.dx-page');
  colPicked[page.id] = true;
  setGrp(page, b.dataset.grp, b.getAttribute('aria-pressed') !== 'true');
}));
window.addEventListener('resize', () => fitSoon(200));
document.querySelectorAll('.dx-tab').forEach((t) => t.addEventListener('click', () => fitSoon(60)));
document.querySelectorAll('.dx-segb:not(.dx-colt)').forEach((b) => b.addEventListener('click', () => fitSoon(300)));
dash.onData(() => fitSoon(400));
fitSoon(600);

// When the data was read, and the days each figure covers in the report month.
const MON = {M01: 'Jan', M02: 'Feb', M03: 'Mar', M04: 'Apr', M05: 'May', M06: 'Jun', M07: 'Jul', M08: 'Aug', M09: 'Sep', M10: 'Oct', M11: 'Nov', M12: 'Dec'};
dash.draw('upd', (el) => {
  const pd = dash.data('period'), as = dash.data('asof');
  const per = pd.status === 'ok' && pd.data && pd.data[0];
  const a = as.status === 'ok' && as.data && as.data[0];
  if (!per || !a) { el.textContent = '—'; return; }
  const mon = (MON[per.month] || per.month) + ' ' + per.year;
  const item = (label, value) => { const s = document.createElement('span'); s.className = 'dx-updi'; const b = document.createElement('b'); b.textContent = label; s.append(b, document.createTextNode(value)); return s; };
  el.replaceChildren(
    item('Data updated', String(a.cube_asof || '—')),
    item('DLS / THS / QN', (per.sales_to > 1 ? '1–' + per.sales_to : '1') + ' ' + mon),
    item('STK', per.stock_day + ' ' + mon),
    item('NP / W/O NP', 'as of ' + String(a.plate_asof || '—')),
  );
});

// Camp 2WWW: the period the cards, the % THS filter and the sort use.
dash.draw('f3-period', (sel) => {
  const a = dash.data('asof'), r = a.status === 'ok' && a.data && a.data[0];
  sel.disabled = !r;
  if (!r) { sel.replaceChildren(new Option('—', '')); return; }
  sel.replaceChildren(new Option(r.m1 + ' · ' + r.camp_m1_basis, 'm1'), new Option(r.m0 + ' · ' + r.camp_m0_basis, 'm0'), new Option('Both months', 'both'));
  sel.value = dx.param('c_period');
  sel.onchange = () => dash.setParams({c_period: sel.value});
});
document.querySelectorAll('.dx-fbox select, .dx-toolbar select').forEach((s) => s.addEventListener('change', () => fitSoon(300)));
// Picking a ranking scope while the list is in code order switches it to the ranking, so Order can be used too.
const scopeSel = document.querySelector('#p1-sort select[data-param="scope"]');
if (scopeSel) scopeSel.addEventListener('change', () => { if (dx.param('sort') !== 'sales') dash.setParams({sort: 'sales'}); });

// The header stays on screen; the tables take the height left under it.
const dxRoot = document.querySelector('.dx'), head = document.getElementById('dx-head');
const setHH = () => { if (dxRoot && head) dxRoot.style.setProperty('--dx-hh', head.offsetHeight + 'px'); };
if (head && window.ResizeObserver) new ResizeObserver(setHH).observe(head);
setHH();

// The filter box opens and closes; its button is marked while a filter of the page on show is on.
const fbox = document.getElementById('dx-fbody'), ftog = document.getElementById('btn-ftog');
const FKEYS = {'sort-by-code': ['ym', 'blk', 'tr', 'prov', 'mcat', 'pos', 'ser', 'mname', 'mcode', 'mtype', 'color'], 'stock-detail': ['ym', 'd_blk', 'd_tr', 'd_code', 'd_mcat', 'd_pos'], 'camp-2www': ['c_blk', 'c_tr', 'c_prov', 'c_mcat', 'c_pos', 'c_status'], 'type-color': ['t_mode', 't_from', 't_to', 't_blk', 't_tr', 't_prov', 't_code', 't_ser', 't_mname'], 'compare': ['v_mode', 'v_from', 'v_to', 'v_blk', 'v_tr', 'v_prov', 'v_code', 'v_mcat', 'v_pos', 'v_ser', 'v_mname', 'v_mct', 'v_color'], 'sale-perf': ['w_blk', 'w_tr', 'w_prov', 'w_code', 'w_ab', 'w_ser', 'w_mname', 'w_mct']};
const shownId = () => (pages().find((p) => !p.hidden) || {}).id;
// The Filters button shows how many filters of the page on show are on.
const markFon = () => { if (!ftog) return; const p = dash.params(); const n = (FKEYS[shownId()] || []).filter((k) => p[k]).length; const on = n > 0; if (ftog.classList.contains('dx-fon') !== on) ftog.classList.toggle('dx-fon', on); const t = on ? 'Filters · ' + n + ' on' : 'Filters'; if (ftog.textContent !== t) ftog.textContent = t; };
const setFbox = (open) => { if (!fbox || !ftog) return; fbox.hidden = !open; ftog.setAttribute('aria-expanded', String(open)); setHH(); };
if (ftog) ftog.addEventListener('click', () => setFbox(fbox.hidden));
if (window.innerWidth < 700) setFbox(false);
// Each filter group gets a short heading.
const FT = {'sort-by-code stock-detail': ['Report month'], 'sort-by-code': ['Dealer', 'Model'], 'stock-detail': ['Dealer', 'Model'], 'camp-2www': ['View', 'Dealer', 'Model', 'Status & sort'], 'type-color': ['Period & rows', 'Dealer', 'Model']};
document.querySelectorAll('.dx-fset').forEach((fs) => (FT[fs.dataset.for] || []).forEach((t, i) => { const g = fs.querySelectorAll(':scope > .dx-fgroup')[i]; if (g && !g.dataset.title) g.dataset.title = t; }));
dash.onData(markFon);
dx.afterTab = () => { markFon(); setHH(); };

// Double-click or double-tap the report month's STK: Dealer Stock Detail opens for that dealer, TR or block. Back returns to the row.
const backBtn = document.getElementById('btn-back');
let jumpBack = null, lastTap = null;
const goStock = (td) => {
  const tr = td.closest('tr'), table = td.closest('table');
  if (!tr || !table) return;
  const key = decodeURIComponent(tr.dataset.key), src = table.dataset.source, p = dash.params();
  const set = {d_blk: '', d_tr: '', d_code: '', d_mcat: p.mcat || '', d_pos: p.pos || ''};
  if (src === 'p1_rows') set.d_code = key;
  else if (/^TR /.test(key)) set.d_tr = key.slice(3);
  else if (/^BLK .+ total$/.test(key)) set.d_blk = key.slice(4, -6);
  else { set.d_blk = p.blk || ''; set.d_tr = p.tr || ''; if (p.prov) set.d_code = (dash.data('p1_rows').data || []).map((r) => r.code).join('|'); }
  jumpBack = {params: {d_blk: p.d_blk || '', d_tr: p.d_tr || '', d_code: p.d_code || '', d_mcat: p.d_mcat || '', d_pos: p.d_pos || ''}, key: tr.dataset.key, src, y: window.scrollY};
  dash.setParams(set);
  openTab('stock-detail', true);
  if (backBtn) backBtn.hidden = false;
  window.scrollTo(0, 0);
};
document.addEventListener('click', (e) => {
  const td = e.target.closest && e.target.closest('td.dx-jump');
  if (!td) { lastTap = null; return; }
  const now = Date.now();
  if (lastTap && lastTap.td === td && now - lastTap.t < 450) { lastTap = null; goStock(td); }
  else lastTap = {td, t: now};
});
if (backBtn) backBtn.addEventListener('click', () => {
  const b = jumpBack;
  if (b) dash.setParams(b.params);
  openTab('sort-by-code', true);
  backBtn.hidden = true;
  if (!b) return;
  setTimeout(() => {
    const row = document.querySelector('table[data-source="' + b.src + '"] tbody tr[data-key="' + CSS.escape(b.key) + '"]');
    if (row) { row.scrollIntoView({block: 'center'}); row.focus({preventScroll: true}); } else window.scrollTo(0, b.y);
  }, 450);
});

// Install: the browser's own prompt where it offers one, otherwise the steps for each system.
const sheet = document.getElementById('install-sheet');
let installEvt = window.__dlsBip || null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; const b = document.getElementById('btn-install-now'); if (b) b.hidden = false; });
const ua = navigator.userAgent || '';
const os = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'windows';
const openSheet = (open, mode) => { if (!sheet) return; sheet.hidden = !open; const ins = document.getElementById('install-done'); if (ins) ins.hidden = mode !== 'installed'; if (open) { sheet.querySelectorAll('.dx-os').forEach((d) => d.classList.toggle('dx-mine', d.dataset.os === os)); const c = document.getElementById('btn-install-close'); if (c) c.focus(); } else { const b = document.getElementById('btn-install'); if (b) b.focus(); } };
const onClick = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
// On a computer or Android with Chrome or Edge, Install goes straight to the browser's own install prompt.
// iPad / iPhone have no install prompt any page can open: Install shows where Share → Add to Home Screen is.
const promptInstall = () => { if (!installEvt) return false; const e = installEvt; e.prompt(); const done = (c) => { installEvt = null; const n = document.getElementById('btn-install-now'); if (n) n.hidden = true; if (c && c.outcome === 'accepted') { const i = document.getElementById('btn-install'); if (i) i.hidden = true; } }; (e.userChoice || Promise.resolve()).then(done, () => done()); return true; };
const isPhone = /iPhone|iPod/.test(ua);
const iosCoach = () => {
  let c = document.getElementById('ios-coach');
  if (!c) {
    c = document.createElement('div'); c.id = 'ios-coach'; c.className = 'dx-coach ' + (isPhone ? 'dx-coach-b' : 'dx-coach-t'); c.setAttribute('role', 'dialog'); c.setAttribute('aria-modal', 'true'); c.setAttribute('aria-label', 'Add to Home Screen');
    c.innerHTML = '<div class="dx-coachc"><p class="dx-coacht">Add to Home Screen</p><ol class="dx-coachl"><li>Tap <b>Share</b> <span class="dx-share" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 11v9h14v-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span> ' + (isPhone ? 'at the bottom of Safari' : 'at the top right of Safari') + '.</li><li>Choose <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>. The icon opens the dashboard full screen.</li></ol><button type="button" class="dx-act dx-primary" data-coach-close>OK</button></div><div class="dx-coacha" aria-hidden="true">' + (isPhone ? '⬇' : '⬆') + '</div>';
    c.addEventListener('click', (e) => { if (e.target === c || e.target.closest('[data-coach-close]')) c.hidden = true; });
    document.body.appendChild(c);
  }
  c.hidden = false; const b = c.querySelector('[data-coach-close]'); if (b) b.focus();
};
const installedAlready = async () => { try { const a = navigator.getInstalledRelatedApps ? await navigator.getInstalledRelatedApps() : []; return a.length > 0; } catch (e) { return false; } };
const waitPrompt = (ms) => new Promise((res) => { if (installEvt) return res(true); const t = setTimeout(() => res(false), ms); window.addEventListener('beforeinstallprompt', () => { clearTimeout(t); setTimeout(() => res(true), 0); }, {once: true}); });
let installBusy = false;
onClick('btn-install', async () => {
  if (promptInstall()) return;
  if (os === 'ios') { iosCoach(); return; }
  if (installBusy) return; installBusy = true;
  const btn = document.getElementById('btn-install'), lab = btn && btn.innerHTML;
  if (btn) btn.innerHTML = '<span aria-hidden="true">⤓</span> Installing…';
  try {
    if (await installedAlready()) { openSheet(true, 'installed'); return; }
    if (await waitPrompt(3000) && promptInstall()) return;
    openSheet(true);
  } finally { if (btn) btn.innerHTML = lab; installBusy = false; }
});
// Opened as the installed app already: no Install button.
const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const hideInstall = () => { const i = document.getElementById('btn-install'); if (i && standalone()) i.hidden = true; };
hideInstall();
window.addEventListener('appinstalled', () => { installEvt = null; const i = document.getElementById('btn-install'); if (i) i.hidden = true; openSheet(false); });
onClick('btn-install-close', () => openSheet(false));
if (sheet) sheet.addEventListener('click', (e) => { if (e.target === sheet) openSheet(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet && !sheet.hidden) openSheet(false); });
onClick('btn-install-now', () => { promptInstall(); });
onClick('btn-copy', () => {
  const inp = document.getElementById('install-link'), a = document.querySelector('.dx-copy-a'), b = document.querySelector('.dx-copy-b');
  const ok = () => { if (a && b) { a.hidden = true; b.hidden = false; setTimeout(() => { a.hidden = false; b.hidden = true; }, 1800); } };
  const old = () => { try { inp.focus(); inp.select(); if (document.execCommand('copy')) ok(); } catch (e) { /* the link stays selected to copy by hand */ } };
  try { navigator.clipboard.writeText(inp.value).then(ok, old); } catch (e) { old(); }
});

// Full screen: the browser's full-screen mode where it allows one, otherwise a compact view that leaves the tables the room.
const fullBtn = document.getElementById('btn-full');
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
const syncFull = () => {
  if (!fullBtn || !dxRoot) return;
  const onNow = !!fsEl() || dxRoot.classList.contains('dx-max');
  fullBtn.setAttribute('aria-pressed', String(onNow));
  fullBtn.querySelector('.dx-full-on').hidden = onNow;
  fullBtn.querySelector('.dx-full-off').hidden = !onNow;
  setHH(); fitSoon(200);
};
const compact = () => { dxRoot.classList.add('dx-max'); syncFull(); };
if (fullBtn) fullBtn.addEventListener('click', () => {
  if (fsEl()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
  if (dxRoot.classList.contains('dx-max')) { dxRoot.classList.remove('dx-max'); syncFull(); return; }
  const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req || !(document.fullscreenEnabled || document.webkitFullscreenEnabled)) { compact(); return; }
  try { const r = req.call(el); if (r && r.catch) r.catch(compact); } catch (e) { compact(); }
});
document.addEventListener('fullscreenchange', syncFull);
document.addEventListener('webkitfullscreenchange', syncFull);

// Summary: Sum by TR and the dealer list share their column widths, so each month's columns line up, and scroll sideways together.
const LABELS = ['blk', 'key', 'rank', 'tr', 'code', 'name', 'province', 'grade'];
// The two tables also fill the screen's width on every device: the font (and the cells, sized in em) grow or shrink
// until the columns fit across, between 8 and 16 px; past that the extra width is shared out among the columns.
const P1MIN = 8, P1MAX = 16, P1BASE = 11;
const p1Tables = () => [document.querySelector('table[data-source="p1_tr"]'), document.getElementById('p1-table')].filter((t) => t && t.offsetParent);
const p1Room = (ts) => Math.min(...ts.map((t) => t.closest('.dx-scroll').clientWidth)) - 1;
const p1Font = (ts, f) => ts.forEach((t) => { t.style.fontSize = f + 'px'; });
const alignP1 = () => {
  const ts = p1Tables();
  if (!ts.length) return;
  const heads = (t) => [...t.querySelectorAll('thead tr:not(.dx-gh) th[data-field]')];
  const shown = (th) => th.offsetParent !== null;
  const w = (th) => th.getBoundingClientRect().width;
  const isLab = (th) => LABELS.includes(th.dataset.field);
  // Natural width of the columns at a given font, measured with the tables at their own width.
  const measure = () => {
    const hs = ts.map(heads), all = hs.flat();
    all.forEach((th) => { th.style.width = ''; th.style.minWidth = ''; th.style.maxWidth = ''; });
    ts.forEach((t) => { t.style.width = 'max-content'; });
    const W = {};
    all.filter((th) => !isLab(th) && shown(th)).forEach((th) => { W[th.dataset.field] = Math.max(W[th.dataset.field] || 0, w(th)); });
    const labs = hs.map((h) => h.filter((th) => isLab(th) && shown(th)).reduce((sum, th) => sum + w(th), 0));
    const L = Math.max(...labs);
    return {hs, W, labs, L, total: L + Object.values(W).reduce((x, y) => x + y, 0)};
  };
  const room = p1Room(ts);
  // Whole-pixel widths at the current font: no column narrower than its content.
  const plan = () => {
    const m = measure(), W = {};
    Object.keys(m.W).forEach((key) => { W[key] = Math.ceil(m.W[key]); });
    const sizes = m.hs.map((h) => h.filter((th) => isLab(th) && shown(th)).map((th) => [th, Math.ceil(w(th))]));
    const L = Math.max(...sizes.map((z) => z.reduce((x, q) => x + q[1], 0)));
    return {m, W, sizes, L, total: L + Object.values(W).reduce((x, y) => x + y, 0)};
  };
  p1Font(ts, P1BASE);
  let p = plan();
  let f = Math.max(P1MIN, Math.min(P1MAX, Math.floor((P1BASE * room / p.total) * 4) / 4));
  p1Font(ts, f); p = plan();
  while (p.total > room && f > P1MIN) { f = Math.max(P1MIN, f - 0.25); p1Font(ts, f); p = plan(); }
  // A phone cannot fit the columns even at the smallest font, so it keeps a readable size and scrolls sideways.
  const pg1 = document.getElementById('sort-by-code'), allOff = pg1 && !colBtns(pg1).some((b) => b.getAttribute('aria-pressed') === 'true');
  if (p.total > room && room < 600 && (allOff || colPicked['sort-by-code'])) { f = 10.5; p1Font(ts, f); p = plan(); }
  // Any width left over is shared out among the figure columns, so the tables reach the right edge.
  const W = p.W, figs = Object.keys(W);
  if (p.total < room && figs.length) {
    const k = (room - p.L) / (p.total - p.L);
    figs.forEach((key) => { W[key] = Math.floor(W[key] * k); });
  }
  const L = p.total < room ? room - Object.values(W).reduce((x, y) => x + y, 0) : p.L;
  const set = (th, v) => { th.style.width = v + 'px'; th.style.minWidth = v + 'px'; th.style.maxWidth = v + 'px'; };
  p.m.hs.forEach((h) => h.filter((th) => !isLab(th) && shown(th)).forEach((th) => set(th, W[th.dataset.field])));
  // Every label column keeps its width; the label width left over goes to the TR column above and the dealer name below.
  p.sizes.forEach((z, i) => {
    const field = ts[i].id === 'p1-table' ? 'name' : 'key';
    const rest = L - z.filter((q) => q[0].dataset.field !== field).reduce((x, q) => x + q[1], 0);
    z.forEach((q) => set(q[0], q[0].dataset.field === field ? rest : q[1]));
  });
  const total = L + Object.values(W).reduce((x, y) => x + y, 0);
  ts.forEach((t) => { t.style.width = total + 'px'; });
  // Still too wide at the smallest font: one more column group goes (older month first), unless the viewer chose the groups.
  const page = document.getElementById('sort-by-code');
  if (total > room + 1 && page && !colPicked[page.id]) {
    const kept = (b) => { const [pn, val] = (b.dataset.keep || ':').split(':'); return !!pn && dx.param(pn) === val; };
    const next = colBtns(page).filter((b) => b.getAttribute('aria-pressed') === 'true').sort((x, y) => ((kept(x) ? 100 : 0) + Number(x.dataset.order)) - ((kept(y) ? 100 : 0) + Number(y.dataset.order)))[0];
    if (next) { setGrp(page, next.dataset.grp, false); alignP1(); }
  }
};
const syncScroll = () => {
  const a = document.querySelector('table[data-source="p1_tr"]'), b = document.getElementById('p1-table');
  const sa = a && a.closest('.dx-scroll'), sb = b && b.closest('.dx-scroll');
  if (!sa || !sb || sa.dataset.sync) return;
  sa.dataset.sync = '1';
  let busy = false;
  const link = (from, to) => from.addEventListener('scroll', () => { if (busy) return; busy = true; to.scrollLeft = from.scrollLeft; requestAnimationFrame(() => { busy = false; }); });
  link(sa, sb); link(sb, sa);
};
syncScroll();
let alignTimer = null;
const alignSoon = () => { clearTimeout(alignTimer); alignTimer = setTimeout(() => requestAnimationFrame(alignP1), 120); };
dash.onData(alignSoon);
window.addEventListener('resize', alignSoon);
document.querySelectorAll('.dx-tab, .dx-colt').forEach((b) => b.addEventListener('click', () => setTimeout(alignSoon, 80)));
const sumDet = document.getElementById('sum-by-tr');
if (sumDet) sumDet.addEventListener('toggle', alignSoon);
window.dxAlign = alignSoon;
// Before the page works out which column groups fit, the two tables go back to their own widths.
window.dxUnalign = () => { const A = document.querySelector('table[data-source="p1_tr"]'), B = document.getElementById('p1-table'); [A, B].forEach((t) => { if (!t) return; t.style.width = ''; t.querySelectorAll('thead th[data-field]').forEach((th) => { th.style.width = ''; th.style.minWidth = ''; th.style.maxWidth = ''; }); }); };

})();
