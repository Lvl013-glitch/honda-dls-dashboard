(() => {
// Page 2: Dealer Stock Detail. Page 3: Camp 2WWW.
const dx = window.dx;
// A ratio in percent; 0 where the base is 0, as the workbook's IFERROR gives.
const pct = (a, b) => (b > 0 ? dx.r1((a / b) * 100) : 0);
const sumOf = (list, keys) => { const t = {}; keys.forEach((k) => { t[k] = list.some((r) => r[k] == null) ? null : list.reduce((s, r) => s + r[k], 0); }); return t; };

// ---------- Page 2
const S2 = ['s2', 'k2', 'th2', 'np2', 's1', 'k1', 'th1', 'np1', 's0', 'k0', 'th0', 'qn', 'qb', 'np0', 'wnp'];
dash.calc('p2_rows', {
  inputs: ['series', 'skus', 'wnp', 'dealers', 'months'],
  title: 'Sales and stock by series',
  description: 'Sales, stock, TH sales, quota and No Plate by series for the report month and the two months before it, from the sales cube by dealer and model, each total line shown once. With no dealer filter every dealer in the cube counts; with one, the chosen dealers on the dealer list. Sales without number plate show only for the latest month.',
  fn: (series, skus, wnp, dealers, months) => {
    const p = dash.params();
    const per = dx.period(months);
    if (!dx.ready(per)) return [];
    const blk = dx.pick(p.d_blk), tr = dx.pick(p.d_tr), code = dx.pick(p.d_code), mcat = dx.pick(p.d_mcat), pos = dx.pick(p.d_pos);
    const dealerOn = !!(blk || tr || code), modelOn = !!(mcat || pos);
    const codes = dealerOn ? new Set(dealers.filter((d) => dx.inSet(blk, d.blk) && dx.inSet(tr, d.tr) && dx.inSet(code, d.code)).map((d) => d.code)) : null;
    const group = new Map();
    for (const s of skus) if (dx.inSet(mcat, s.main_category) && dx.inSet(pos, s.position)) group.set(s.sku, s.series_group);
    const by = new Map(series.map((s) => { const r = {category: s.category, key: s.series, level: 'series'}; S2.forEach((k) => { r[k] = 0; }); return [s.series, r]; }));
    const add = (rows, n) => {
      for (const m of rows) {
        if (codes && !codes.has(m.code)) continue;
        const g = group.get(m.sku);
        if (g === undefined) continue;
        const t = by.get(g) || by.get('Oths');
        if (!t) continue;
        t['s' + n] += Number(m.ds) || 0; t['k' + n] += Number(m.k) || 0; t['th' + n] += Number(m.th) || 0; t['np' + n] += Number(m.np) || 0;
        if (n === '0') { t.qn += Number(m.qn) || 0; t.qb += Number(m.qb) || 0; }
      }
    };
    add(dx.month.m0, '0'); add(dx.month.m1, '1'); add(dx.month.m2, '2');
    // Unregistered sales always come from the dealer-level counts, so the total here equals the total on Sort by Code, block 08-CH included.
    if (per.latest) for (const m of wnp) {
      if (codes && !codes.has(m.code)) continue;
      const g = group.get(m.sku);
      if (g === undefined) continue;
      const t = by.get(g) || by.get('Oths');
      if (t) t.wnp += Number(m.wnp) || 0;
    }
    let rows = [...by.values()];
    // What a month does not hold is left empty: No Plate before the number-plate records begin, and unregistered sales for a past month.
    rows.forEach((r) => {
      ['0', '1', '2'].forEach((n) => { if (!per['np' + n]) r['np' + n] = null; });
      if (!per.latest) r.wnp = null;
      if (!per.quota) { r.qn = null; r.qb = null; }
      if (!per.m1) ['s1', 'k1', 'th1'].forEach((k) => { r[k] = null; });
      if (!per.m2) ['s2', 'k2', 'th2'].forEach((k) => { r[k] = null; });
    });
    // Under a model filter, a series with nothing in it is left out.
    if (modelOn) rows = rows.filter((r) => S2.some((k) => r[k]));
    const salesDay = per.latest ? per.sales_day : 0, dim = per.days;
    const all = sumOf(rows, S2), out = [];
    const finish = (r) => ({...r, to2: r.k2 != null && r.s2 > 0 ? dx.r2(r.k2 / r.s2) : null, to1: r.k1 != null && r.s1 > 0 ? dx.r2(r.k1 / r.s1) : null,
      to: dx.to(r.k0, r.s0, salesDay, dim), to3: dx.to3(r.k0, r.wnp, r.np2, r.np1)});
    // Each line once: a category total only where the category has more than one series and more than one category shows; the grand total only for more than one series.
    const cats = [...new Set(rows.map((r) => r.category))];
    cats.forEach((cat) => {
      const part = rows.filter((r) => r.category === cat);
      part.forEach((r) => out.push(finish(r)));
      if (part.length > 1 && cats.length > 1) out.push(finish({category: cat, key: cat + ' total', level: 'cat', ...sumOf(part, S2)}));
    });
    if (rows.length > 1) out.push(finish({category: '', key: 'Total', level: 'all', ...all}));
    else if (out.length === 1) out[0] = {...out[0], solo: true};
    return out;
  },
});
const isTotal = (r) => r.key === 'Total' || r.solo === true;
[['s0', 'int'], ['k0', 'int'], ['to', 'f2'], ['to3', 'f2']].forEach(([f, fmt]) => dx.figure('k2-' + f, 'p2_rows', f, dx.fmt[fmt], isTotal));
const dl = () => dash.data('dealers').data;
const pickRows = (rows, p, keys) => { const sets = keys.map((k) => [k[1], dx.pick(p[k[0]])]); return rows.filter((r) => sets.every(([c, set]) => dx.inSet(set, r[c]))); };
dx.multi('f2-blk', 'd_blk', ['dealers'], 'ALL', () => dx.uniq(dl(), 'blk').map((v) => [v, v]), ['d_tr', 'd_code']);
dx.multi('f2-tr', 'd_tr', ['dealers'], 'ALL', (p) => dx.uniq(pickRows(dl(), p, [['d_blk', 'blk']]), 'tr').map((v) => [v, 'TR ' + v]), ['d_code']);
dx.multi('f2-code', 'd_code', ['dealers'], 'ALL', (p) => pickRows(dl(), p, [['d_blk', 'blk'], ['d_tr', 'tr']]).map((d) => [d.code, d.code + ' · ' + d.name]));
// Main category and position: on page 2 from the models of the months on show, on page 3 from the campaign's own months.
const catOpts = (mcat, pos, sources, rows) => {
  dx.multi(mcat[0], mcat[1], sources, 'ALL', () => dx.uniq(rows(), 'main_category').map((v) => [v, v]), [pos[1]]);
  dx.multi(pos[0], pos[1], sources, 'ALL', (p) => dx.uniq(pickRows(rows(), p, [[mcat[1], 'main_category']]), 'position').map((v) => [v, v]));
};
catOpts(['f2-mcat', 'd_mcat'], ['f2-pos', 'd_pos'], ['skus', 'period'], () => dx.modelsShown());
const waiting2 = () => { const pd = dash.data('period').data; return !dx.ready(pd && pd[0]); };
dx.table('p2-body', 'p2_rows', {
  key: 'key',
  wait: waiting2,
  rowClass: (row) => (row.level === 'cat' ? 'dx-sub' : row.level === 'all' ? 'dx-tot' : ''),
  before: (rows) => ({all: rows.find(isTotal) || {}, max: Math.max(1, ...rows.filter((r) => r.level === 'series').map((r) => r.s0))}),
  cell: (f, row, td, ctx) => {
    if (f === 's0' && row.level === 'series') { td.style.setProperty('--dx-w', Math.round((row.s0 / ctx.max) * 100) + '%'); return 'dx-bar'; }
    if (f === 'to' && row.level !== 'all') return dx.band(row.to, ctx.all.to);
    if (f === 'to3' && row.level !== 'all') return dx.band(row.to3, ctx.all.to3);
    if (f === 'wnp') return row.np1 != null && row.wnp > row.np1 ? 'dx-al' : '';
    if (f === 'category') return 'dx-mu';
    return '';
  },
});

// ---------- Page 3
const C3 = ['tg1', 'res1', 'np1', 'sl1', 'tg0', 'res0', 'np0', 'sl0', 'tgsl', 'wnp', 'd_k0', 'd_np2', 'd_np1'];
const PERIOD = {m1: '1', m0: '0', both: 'b'};
// One line of the sheet: the three periods side by side, each ratio worked out on the line's own sums.
const campLine = (r, bench) => {
  const o = {...r, tgsl1: r.tgsl, tgsl0: r.tgsl, tgb: r.tg1 + r.tg0, resb: r.res1 + r.res0, npb: r.np1 + r.np0, tgslb: r.tgsl * 2, slb: r.sl1 + r.sl0};
  // Targets are not split by model, so under a model filter % THS is not worked out.
  ['1', '0', 'b'].forEach((p) => { o['ths' + p] = r.mf ? null : pct(o['res' + p], o['tg' + p]); o['npp' + p] = pct(o['np' + p], o['res' + p]); o['slp' + p] = pct(o['sl' + p], o['tgsl' + p]); });
  o.to3 = dx.to3(r.d_k0, r.wnp, r.d_np2, r.d_np1);
  o.to3_blk = bench ? dx.to3(bench.d_k0, bench.wnp, bench.d_np2, bench.d_np1) : null;
  return o;
};
// Dealers of the campaign after the dealer filters and the % THS filter, with each block's and the network's benchmark.
const campView = (camp, dealers, modelSales) => {
  const p = dash.params(), per = PERIOD[dx.param('c_period')] || '1';
  const mf = !!(p.c_mcat || p.c_pos), status = mf ? '' : p.c_status || '';
  const fBlk = dx.pick(p.c_blk), fTr = dx.pick(p.c_tr), fProv = dx.pick(p.c_prov), fCat = dx.pick(p.c_mcat), fPos = dx.pick(p.c_pos);
  let d = new Map(dealers.map((x) => [x.code, x]));
  if (mf) {
    // Each dealer's figures for the chosen models only.
    const M = ['k0', 'th1', 'qn', 'np2', 'np1', 'np0', 'wnp'];
    const by = new Map(dealers.map((x) => { const t = {code: x.code, blk: x.blk, tr: x.tr}; M.forEach((k) => { t[k] = 0; }); return [x.code, t]; }));
    for (const m of modelSales) {
      if (!dx.inSet(fCat, m.main_category) || !dx.inSet(fPos, m.position)) continue;
      const t = by.get(m.code);
      if (t) M.forEach((k) => { t[k] += Number(m[k]); });
    }
    d = by; dealers = [...by.values()];
  }
  // As the sheet does, T/O 3 of a TR, a block and the network is read from the whole dealer list, not from the dealers in view.
  const bench = {}, trs = {}, nat = {d_k0: 0, wnp: 0, d_np2: 0, d_np1: 0};
  dealers.forEach((x) => {
    const b = (bench[x.blk] = bench[x.blk] || {d_k0: 0, wnp: 0, d_np2: 0, d_np1: 0});
    const t3 = (trs[x.tr] = trs[x.tr] || {d_k0: 0, wnp: 0, d_np2: 0, d_np1: 0});
    [b, t3, nat].forEach((t) => { t.d_k0 += Number(x.k0); t.wnp += Number(x.wnp); t.d_np2 += Number(x.np2); t.d_np1 += Number(x.np1); });
  });
  const t3of = (t) => (t ? dx.to3(t.d_k0, t.wnp, t.d_np2, t.d_np1) : null);
  const rows = camp.filter((c) => dx.inSet(fBlk, c.blk) && dx.inSet(fTr, c.tr) && dx.inSet(fProv, c.province)).map((c) => {
    const x = d.get(c.code) || {};
    const own = mf ? {res1: Number(x.th1 || 0), np1: Number(x.np1 || 0), res0: Number(x.qn || 0), np0: Number(x.np0 || 0)} : {res1: Number(c.res1), np1: Number(c.np1), res0: Number(c.res0), np0: Number(c.np0)};
    return campLine({blk: c.blk, tr: c.tr, key: c.code, name: c.name, province: c.province, grade: c.grade, ord: Number(c.ord), level: 'dealer', mf,
      tg1: Number(c.tg1), sl1: Number(c.sl1), tg0: Number(c.tg0), sl0: Number(c.sl0), tgsl: Number(c.tgsl), ...own,
      wnp: Number(x.wnp || 0), d_k0: Number(x.k0 || 0), d_np2: Number(x.np2 || 0), d_np1: Number(x.np1 || 0)}, bench[c.blk]);
  }).filter((r) => { const v = r['ths' + per]; return !status || (status === 'below' ? v < 100 : status === 'met' ? v >= 100 : v >= 120); });
  return {rows, bench, nat, per, mf, own: {tr: (tr) => t3of(trs[tr]), blk: (blk) => t3of(bench[blk]), all: () => t3of(nat)}};
};

dash.calc('p3_rows', {
  inputs: ['camp', 'dealers', 'model_sales', 'asof'],
  title: 'Camp 2WWW, laid out as the sheet',
  description: 'Each dealer with target, result or quota and number plates for both months and the two together, then a Total TR row, a BLK Total row and a Grand Total, each adding up the dealers in view and each shown only where it adds up more than the line above it. Unregistered sales and T/O 3 come from the dealer figures; on a total row T/O 3 is that of the whole TR, block or network. Under a model filter, result or quota, number plates, unregistered sales and T/O 3 count the chosen models only, and % THS is left out because targets are not split by model.',
  fn: (camp, dealers, modelSales) => {
    const {rows, bench, nat, per, own, mf} = campView(camp, dealers, modelSales);
    const level = dx.param('c_level'), sort = dx.param('c_sort');
    const sum = (key, lvl, part, blk, tr, b) => ({n: part.length, ...campLine({blk, tr, key, name: '', province: '', grade: '', level: lvl, mf, ...sumOf(part, C3)}, b), to3: lvl === 'tr' ? own.tr(tr) : lvl === 'blk' ? own.blk(blk) : own.all()});
    const by = {ths_desc: ['ths', -1], ths_asc: ['ths', 1], npp_asc: ['npp', 1], slp_asc: ['slp', 1]}[sort];
    const order = (list) => (by ? [...list].sort((x, y) => by[1] * ((x[by[0] + per] ?? 0) - (y[by[0] + per] ?? 0)) || x.ord - y.ord) : list);
    const out = [];
    const blks = [...new Set(rows.map((r) => r.blk))];
    if (level === 'dealer' && by) out.push(...order(rows));
    else if (level === 'dealer') {
      blks.forEach((blk) => {
        const inBlk = rows.filter((r) => r.blk === blk);
        // Each line once: a TR total only for more than one dealer, a block total only for more than one TR.
        const trs = [...new Set(inBlk.map((r) => r.tr))];
        trs.forEach((tr) => { const part = inBlk.filter((r) => r.tr === tr); out.push(...part); if (part.length > 1) out.push(sum('Total TR ' + tr, 'tr', part, blk, tr, bench[blk])); });
        if (trs.length > 1) out.push(sum('BLK ' + blk + ' Total', 'blk', inBlk, blk, '', nat));
      });
    } else if (level === 'tr') {
      const lines = [];
      blks.forEach((blk) => { const inBlk = rows.filter((r) => r.blk === blk); [...new Set(inBlk.map((r) => r.tr))].forEach((tr) => lines.push({...sum('Total TR ' + tr, 'tr', inBlk.filter((r) => r.tr === tr), blk, tr, bench[blk]), ord: lines.length})); });
      out.push(...order(lines));
    } else {
      out.push(...order(blks.map((blk, i) => ({...sum('BLK ' + blk + ' Total', 'blk', rows.filter((r) => r.blk === blk), blk, '', nat), ord: i}))));
    }
    // The grand total only where it adds up more than the line above it.
    if (rows.length && (out[out.length - 1].n || 1) !== rows.length) out.push(sum('Grand Total', 'all', rows, '', '', nat));
    return out;
  },
});
dash.calc('p3_kpi', {
  inputs: ['camp', 'dealers', 'model_sales', 'asof'],
  title: 'Camp 2WWW totals for the dealers in view',
  description: 'Sums for the chosen period and filters, each ratio worked out on the sums, and how many dealers reach 100% and 120% THS.',
  fn: (camp, dealers, modelSales) => {
    const {rows, nat, per, mf} = campView(camp, dealers, modelSales);
    const t = campLine({mf, ...sumOf(rows, C3)}, nat);
    const pick = (f) => t[f + per];
    return [{dealers: rows.length, tg: pick('tg'), res: pick('res'), ths: pick('ths'), np: pick('np'), npp: pick('npp'), tgsl: pick('tgsl'), sl: pick('sl'), slp: pick('slp'),
      met: mf ? null : rows.filter((r) => r['ths' + per] >= 100).length, star: mf ? null : rows.filter((r) => r['ths' + per] >= 120).length}];
  },
});
[['ths', 'pct'], ['res', 'int'], ['tg', 'int'], ['npp', 'pct'], ['np', 'int'], ['slp', 'pct'], ['sl', 'int'], ['tgsl', 'int'], ['met', 'int'], ['star', 'int']].forEach(([f, fmt]) => dx.figure('k3-' + f, 'p3_kpi', f, dx.fmt[fmt]));
dx.figure('k3-n', 'p3_kpi', 'dealers', dx.fmt.int);
const cp = () => dash.data('camp').data;
dx.multi('f3-blk', 'c_blk', ['camp'], 'ALL', () => dx.uniq(cp(), 'blk').map((v) => [v, v]), ['c_tr', 'c_prov']);
dx.multi('f3-tr', 'c_tr', ['camp'], 'ALL', (p) => dx.uniq(pickRows(cp(), p, [['c_blk', 'blk']]), 'tr').map((v) => [v, 'TR ' + v]), ['c_prov']);
dx.multi('f3-prov', 'c_prov', ['camp'], 'ALL', (p) => dx.uniq(pickRows(cp(), p, [['c_blk', 'blk'], ['c_tr', 'tr']]), 'province').map((v) => [v, v]));
catOpts(['f3-mcat', 'c_mcat'], ['f3-pos', 'c_pos'], ['model_sales'], () => dash.data('model_sales').data);
// The sheet's colours: under target in red, 120% or more in blue.
const grade = (v, low) => (v == null ? '' : v < low ? 'dx-hi' : v >= 120 ? 'dx-ok' : '');
dx.table('p3-body', 'p3_rows', {
  key: 'key',
  rowClass: (row) => (row.level === 'tr' ? 'dx-sub' : row.level === 'blk' || row.level === 'all' ? 'dx-tot' : ''),
  cell: (f, row) => {
    if (/^(ths|slp)/.test(f)) return grade(row[f], 100);
    if (/^npp/.test(f)) return grade(row[f], 95);
    if (f === 'to3' && row.level !== 'all') return dx.band(row.to3, row.to3_blk);
    if (f === 'to3_blk' || f === 'grade' || f === 'tr') return 'dx-mu';
    return '';
  },
});

// ---------- Page 4: Summary by Type & Color
// Rows: block, TR, province and dealer. Columns: model code, model type and colour. Each cell: units and its share of the row total.
// Four boxes: DLS, THS, Quota net and STK, for the latest month or months added up over a chosen range.
Object.assign(dx.defaults, {t_mode: 'cur', t_level: 'dealer', t_open: 'ds'});
const T4 = [['ds', 'DLS', 'Dealer sales'], ['th', 'THS', 'TH sales'], ['qn', 'Quota net', 'Quota net'], ['k', 'STK', 'Dealer stock']];
const rep4 = () => (dash.data('months').data || []).filter((m) => m.report);
const last4 = () => { const l = rep4(); const x = l.find((m) => m.latest) || l[l.length - 1]; return x ? x.ym : ''; };
// The stock date of the latest month, e.g. 8 Dec 2026.
const stkLabel = () => { const l = rep4(); const x = l.find((m) => m.latest) || l[l.length - 1]; return x ? x.stock_day + ' ' + ymLabel(x.ym) : '—'; };
const ymLabel = (ym) => { const [y, m] = String(ym).split('-'); return (MON4[m] || m) + ' ' + y; };
const MON4 = {M01: 'Jan', M02: 'Feb', M03: 'Mar', M04: 'Apr', M05: 'May', M06: 'Jun', M07: 'Jul', M08: 'Aug', M09: 'Sep', M10: 'Oct', M11: 'Nov', M12: 'Dec'};
// The months the page adds up: the latest month, or From–To (each a year and month; swapped if given the wrong way round).
const range4 = () => {
  const list = rep4().map((m) => m.ym), last = last4(), p = dash.params();
  if (!last) return null;
  if (dx.param('t_mode') !== 'acc') return {from: last, to: last, months: [last], acc: false};
  let to = list.includes(p.t_to) ? p.t_to : last;
  let from = list.includes(p.t_from) ? p.t_from : (list.find((v) => v.slice(0, 4) === to.slice(0, 4)) || to);
  if (from > to) [from, to] = [to, from];
  return {from, to, months: list.filter((v) => v >= from && v <= to), acc: true};
};
const d4 = () => dash.data('dealers').data || [];
const s4 = () => dash.data('skus').data || [];
const pick4 = (rows, p, keys) => { const sets = keys.map(([k, c]) => [c, dx.pick(p[k])]); return rows.filter((r) => sets.every(([c, set]) => dx.inSet(set, r[c]))); };
let agg4 = {key: null, val: null};
// Adds up the chosen months for the chosen dealers and models: per dealer, per model code + type + colour.
const data4 = () => {
  if (!dx.ok('months', 'dealers', 'skus')) return {wait: 'Loading…'};
  const r = range4();
  if (!r) return {wait: '—'};
  // Stock is always the latest stock date, whatever the period: the latest month's rows are read too.
  const lastYm = last4(), stk = dash.data(dx.monthId(lastYm));
  const got = r.months.map((ym) => dash.data(dx.monthId(ym)));
  if (got.some((g) => g.status === 'error') || stk.status === 'error') return {wait: 'Some months did not load. Tap Refresh and try again.'};
  const n = got.filter((g) => g.status === 'ok').length;
  if (n < got.length || stk.status !== 'ok') return {wait: 'Loading ' + n + ' of ' + got.length + ' months…'};
  const p = dash.params();
  const key = JSON.stringify([r.from, r.to, p.t_blk, p.t_tr, p.t_prov, p.t_code, p.t_ser, p.t_mname, d4().length, s4().length]);
  if (agg4.key === key) return agg4.val;
  const dealers = pick4(d4(), p, [['t_blk', 'blk'], ['t_tr', 'tr'], ['t_prov', 'province'], ['t_code', 'code']]);
  const dset = new Set(dealers.map((d) => d.code));
  const ser = dx.pick(p.t_ser), mn = dx.pick(p.t_mname);
  const col = new Map();
  for (const s of s4()) if (dx.inSet(ser, s.series) && dx.inSet(mn, s.model_name)) col.set(s.sku, [s.model_code, s.model_type, s.color]);
  const acc = new Map(), cols = new Map();
  [...got, {data: stk.data, stock: true}].forEach((g) => {
    for (const row of g.data) {
      if (!dset.has(row.code)) continue;
      const c = col.get(row.sku);
      if (!c) continue;
      const ck = c.join('\u0001');
      if (!cols.has(ck)) cols.set(ck, {key: ck, code: c[0], type: c[1], color: c[2], ds: 0, th: 0, qn: 0, k: 0});
      let m = acc.get(row.code);
      if (!m) acc.set(row.code, (m = new Map()));
      let v = m.get(ck);
      if (!v) m.set(ck, (v = {ds: 0, th: 0, qn: 0, k: 0}));
      const ds = g.stock ? 0 : Number(row.ds) || 0, th = g.stock ? 0 : Number(row.th) || 0, qn = g.stock ? 0 : Number(row.qn) || 0, k = g.stock ? Number(row.k) || 0 : 0;
      v.ds += ds; v.th += th; v.qn += qn; v.k += k;
      const t = cols.get(ck); t.ds += ds; t.th += th; t.qn += qn; t.k += k;
    }
  });
  const order = (a, b) => String(a).localeCompare(String(b), 'en', {numeric: true});
  const colList = [...cols.values()].sort((a, b) => order(a.code, b.code) || order(a.type, b.type) || order(a.color, b.color));
  const tot = {ds: 0, th: 0, qn: 0, k: 0};
  colList.forEach((c) => T4.forEach(([f]) => { tot[f] += c[f]; }));
  agg4 = {key, val: {r, dealers, acc, cols: colList, tot}};
  return agg4.val;
};

const esc4 = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
const int4 = (v) => (v ? dx.fmt.int(v) : '');
// Units and their share of the row's total, in two cells side by side.
const cell4 = (v, base, cls) => '<td class="t4u' + cls + '">' + int4(v) + '</td><td class="t4p' + cls + '">' + (v ? (base > 0 ? ((v / base) * 100).toFixed(1) : '0.0') + '%' : '') + '</td>';
const MAXC4 = 160;
const built4 = {};
// One box: a table for one measure. Built as one piece of HTML, and only rebuilt when its numbers or layout change.
const box4 = (f) => dash.draw('p4-' + f, (el) => {
  const open = (dx.param('t_open') || '').split('|').includes(f);
  const d = data4();
  const level = dx.param('t_level');
  const key = d.wait ? 'w:' + d.wait : [agg4.key, level, open].join('#');
  if (built4[f] === key && el.firstChild) return;
  built4[f] = key;
  if (!open) { el.innerHTML = ''; return; }
  if (d.wait) { el.innerHTML = '<p class="t4msg">' + esc4(d.wait) + '</p>'; return; }
  const cols = d.cols.filter((c) => c[f]);
  if (!cols.length) { el.innerHTML = '<p class="t4msg">No ' + esc4(T4.find((t) => t[0] === f)[1]) + ' for these filters.</p>'; return; }
  if (cols.length > MAXC4) { el.innerHTML = '<p class="t4msg">' + cols.length + ' model / type / colour columns: too many to show. Pick a Series or Model name in the filters.</p>'; return; }
  const LBL = {dealer: [['blk', 'BLK'], ['tr', 'TR'], ['province', 'Province'], ['code', 'Code'], ['name', 'Dealer']], prov: [['blk', 'BLK'], ['tr', 'TR'], ['province', 'Province']], tr: [['blk', 'BLK'], ['tr', 'TR']], blk: [['blk', 'BLK']]}[level] || [];
  const nl = LBL.length;
  // Columns: one group per model code and type, its colours, then its Total. Header: code and type, then Total or colour, then Unit and Ratio.
  const items = [];
  cols.forEach((c, i) => {
    items.push({c, idx: i});
    const nx = cols[i + 1];
    if (!nx || nx.code !== c.code || nx.type !== c.type) {
      const members = [];
      for (let j = i; j >= 0 && cols[j].code === c.code && cols[j].type === c.type; j--) members.push(j);
      items.push({c, sub: true, members});
    }
  });
  const span = (keyOf) => { const out = []; items.forEach((it) => { const k = keyOf(it); const lastG = out[out.length - 1]; if (lastG && lastG.k === k) lastG.n++; else out.push({k, n: 1, c: it.c}); }); return out; };
  // Two halves side by side: units on the left (with the line's Total), ratios on the right, the same groups in the same order.
  const groups = span((it) => it.c.code + '\u0001' + it.c.type);
  const nItems = items.length;
  const grpHead = (sec) => groups.map((g) => '<th colspan="' + g.n + '" class="t4g ' + sec + '">' + esc4(g.c.code) + ' <span class="t4ty">' + esc4(g.c.type) + '</span></th>').join('');
  const colHead = (sec) => items.map((it) => (it.sub ? '<th class="t4sub ' + sec + '">Total</th>' : '<th class="' + sec + '">' + esc4(it.c.color) + '</th>')).join('');
  let h = '<table class="dx-table t4"><thead>';
  h += '<tr class="t4h0">' + LBL.map(([, l], i) => '<th rowspan="3" class="dx-l t4l t4l' + i + '">' + l + '</th>').join('') +
    '<th colspan="' + (nItems + 1) + '" class="t4sec t4su">Unit</th><th rowspan="3" class="t4gap"></th><th colspan="' + nItems + '" class="t4sec t4sp">Ratio</th></tr>';
  h += '<tr class="t4h1">' + grpHead('t4u') + '<th rowspan="2" class="t4tot t4u">Total</th>' + grpHead('t4p') + '</tr>';
  h += '<tr class="t4h3">' + colHead('t4u') + colHead('t4p') + '</tr></thead><tbody>';
  // Each line: units per colour and per model type, then each one's share of the line's own total.
  const line = (labels, codes, cls) => {
    const v = new Array(cols.length).fill(0);
    let t = 0;
    codes.forEach((code) => { const m = d.acc.get(code); if (!m) return; cols.forEach((c, i) => { const x = m.get(c.key); if (x && x[f]) { v[i] += x[f]; t += x[f]; } }); });
    if (!t) return '';
    const vals = items.map((it) => (it.sub ? it.members.reduce((s2, j) => s2 + v[j], 0) : v[it.idx]));
    const units = vals.map((x, i) => '<td class="t4u' + (items[i].sub ? ' t4sub' : '') + '">' + int4(x) + '</td>').join('');
    const ratios = vals.map((x, i) => '<td class="t4p' + (items[i].sub ? ' t4sub' : '') + '">' + (x ? ((x / t) * 100).toFixed(1) + '%' : '') + '</td>').join('');
    return '<tr class="' + cls + '">' + labels.map((l, i) => '<td class="dx-t t4l t4l' + i + '">' + esc4(l) + '</td>').join('') + units + '<td class="t4tot t4u">' + int4(t) + '</td><td class="t4gap"></td>' + ratios + '</tr>';
  };
  const blank = (n) => new Array(n).fill('');
  const all = d.dealers.map((x) => x.code);
  let body = '';
  const blks = [...new Set(d.dealers.map((x) => x.blk))];
  for (const blk of blks) {
    const inB = d.dealers.filter((x) => x.blk === blk);
    const trs = [...new Set(inB.map((x) => x.tr))];
    if (level === 'blk') { body += line([blk], inB.map((x) => x.code), ''); continue; }
    for (const tr of trs) {
      const inT = inB.filter((x) => x.tr === tr);
      if (level === 'tr') { body += line([blk, 'TR ' + tr], inT.map((x) => x.code), ''); continue; }
      const provs = [...new Set(inT.map((x) => x.province))];
      if (level === 'prov') { provs.forEach((pv) => { body += line([blk, 'TR ' + tr, pv], inT.filter((x) => x.province === pv).map((x) => x.code), ''); }); continue; }
      inT.forEach((x) => { body += line([x.blk, x.tr, x.province, x.code, x.name], [x.code], ''); });
      if (inT.length > 1) body += line([blk, 'TR ' + tr + ' total', '', '', ''], inT.map((x) => x.code), 'dx-sub');
    }
    if (level === 'dealer' && trs.length > 1) body += line(['BLK ' + blk + ' total', '', '', '', ''], inB.map((x) => x.code), 'dx-tot');
  }
  // The grand total closes the table.
  body += line(['Total', ...blank(nl - 1)], all, 'dx-tot t4grand');
  el.innerHTML = h + body + '</tbody></table>';
});
T4.forEach(([f]) => box4(f));
// The box heading: what it counts and for which months.
T4.forEach(([f, short, long]) => dash.draw('p4-h-' + f, (el) => {
  const d = data4();
  const r = d.r || range4();
  const when = !r ? '' : f === 'k' ? 'stock on ' + stkLabel() + ' (latest)' : !r.acc ? ymLabel(r.to) + ' (latest month)' : 'accum ' + ymLabel(r.from) + ' – ' + ymLabel(r.to);
  el.textContent = long + ' · ' + when + (d.cols ? ' · ' + d.cols.filter((c) => c[f]).length + ' columns' : '');
}));
// Opening or closing a box is kept as a filter, so a closed box costs nothing to draw.
document.querySelectorAll('details.t4box').forEach((det) => det.addEventListener('toggle', () => {
  const on = new Set((dx.param('t_open') || '').split('|').filter(Boolean));
  if (det.open) on.add(det.dataset.m); else on.delete(det.dataset.m);
  const next = [...on].join('|');
  if (next !== dx.param('t_open')) dash.setParams({t_open: next || 'none'});
}));
dash.onData(() => { const on = (dx.param('t_open') || '').split('|'); document.querySelectorAll('details.t4box').forEach((det) => { const o = on.includes(det.dataset.m); if (det.open !== o) det.open = o; }); });
// The four summary cards.
T4.forEach(([f]) => dash.draw('k4-' + f, (el) => { const d = data4(); el.classList.toggle('dash-skeleton', !!d.wait); el.textContent = d.wait ? '—' : dx.fmt.int(d.tot[f]); }));
dash.draw('k4-per', (el) => { const r = range4(); el.textContent = !r ? '—' : !r.acc ? ymLabel(r.to) : ymLabel(r.from) + ' – ' + ymLabel(r.to); });
dash.draw('k4-stkper', (el) => { el.textContent = dx.ok('months') ? 'On ' + stkLabel() : '—'; });
// Filters.
dx.multi('f4-blk', 't_blk', ['dealers'], 'ALL', () => dx.uniq(d4(), 'blk').map((v) => [v, v]), ['t_tr', 't_prov', 't_code']);
dx.multi('f4-tr', 't_tr', ['dealers'], 'ALL', (p) => dx.uniq(pick4(d4(), p, [['t_blk', 'blk']]), 'tr').map((v) => [v, 'TR ' + v]), ['t_prov', 't_code']);
dx.multi('f4-prov', 't_prov', ['dealers'], 'ALL', (p) => dx.uniq(pick4(d4(), p, [['t_blk', 'blk'], ['t_tr', 'tr']]), 'province').map((v) => [v, v]), ['t_code']);
dx.multi('f4-code', 't_code', ['dealers'], 'ALL', (p) => pick4(d4(), p, [['t_blk', 'blk'], ['t_tr', 'tr'], ['t_prov', 'province']]).map((x) => [x.code, x.code + ' · ' + x.name]));
dx.multi('f4-ser', 't_ser', ['skus'], 'ALL', () => dx.uniq(s4(), 'series').map((v) => [v, v]), ['t_mname']);
dx.multi('f4-mname', 't_mname', ['skus'], 'ALL', (p) => dx.uniq(pick4(s4(), p, [['t_ser', 'series']]), 'model_name').map((v) => [v, v]));
// From and To: a month each, used when Period is Accum.
['from', 'to'].forEach((which) => dash.draw('f4-' + which, (sel) => {
  const ok = dx.ok('months');
  const r = ok ? range4() : null;
  const acc = dx.param('t_mode') === 'acc';
  sel.disabled = !ok || !acc;
  if (!ok || !r) { sel.replaceChildren(new Option('—', '')); return; }
  const list = rep4().map((m) => m.ym).reverse();
  sel.replaceChildren(...list.map((ym) => new Option(ymLabel(ym), ym)));
  sel.value = which === 'from' ? r.from : r.to;
  const box = sel.closest('.dx-f');
  if (box) box.classList.toggle('dx-off', !acc);
  sel.onchange = () => dash.setParams({['t_' + which]: sel.value, t_mode: 'acc'});
}));

// ---------- Page 5: Compare
// One measure against another (DLS, THS or Quota net) for rows of dealers and columns of models, as a summary or a ranking.
Object.assign(dx.defaults, {v_a: 'ds', v_b: 'qn', v_mode: 'cur', v_level: 'dealer', v_col: 'series', v_view: 'summary', v_det: 'total'});
const M5 = {ds: 'DLS', th: 'THS', qn: 'Quota net', np: 'NP'};
// Column levels for each Columns-by choice: the chosen level, then each level under it down to colour.
const COL5 = {total: ['_all'], series: ['series', 'model_name', 'ct', 'color'], mname: ['model_name', 'ct', 'color'], mcode: ['ct', 'color'], mtype: ['ct', 'color'], color: ['color']};
const range5 = () => {
  const list = rep4().map((m) => m.ym), last = last4(), p = dash.params();
  if (!last) return null;
  if (dx.param('v_mode') !== 'acc') return {from: last, to: last, months: [last], acc: false};
  let to = list.includes(p.v_to) ? p.v_to : last;
  let from = list.includes(p.v_from) ? p.v_from : (list.find((v) => v.slice(0, 4) === to.slice(0, 4)) || to);
  if (from > to) [from, to] = [to, from];
  return {from, to, months: list.filter((v) => v >= from && v <= to), acc: true};
};
const MF5 = [['v_mcat', 'main_category'], ['v_pos', 'position'], ['v_ser', 'series'], ['v_mname', 'model_name'], ['v_mct', 'ct'], ['v_color', 'color']];
// Model code and type as one value, for the Model Code & Type filter.
const withCT = (rows) => { for (const r of rows) if (r.ct === undefined) r.ct = (r.model_code || '—') + ' ' + (r.model_type || '—'); return rows; };
const DF5 = [['v_blk', 'blk'], ['v_tr', 'tr'], ['v_prov', 'province'], ['v_code', 'code']];
let agg5 = {key: null, val: null};
const data5 = () => {
  if (!dx.ok('months', 'dealers', 'skus')) return {wait: 'Loading…'};
  const r = range5();
  if (!r) return {wait: '—'};
  const got = r.months.map((ym) => dash.data(dx.monthId(ym)));
  if (got.some((g) => g.status === 'error')) return {wait: 'Some months did not load. Tap Refresh and try again.'};
  const n = got.filter((g) => g.status === 'ok').length;
  if (n < got.length) return {wait: 'Loading ' + n + ' of ' + got.length + ' months…'};
  // Total shows the chosen level only; Detail breaks it down to colour.
  const p = dash.params(), lv = COL5[dx.param('v_col')] || COL5.series, colBy = dx.param('v_det') === 'detail' ? lv : lv.slice(0, 1);
  const key = JSON.stringify([r.from, r.to, dx.param('v_col'), dx.param('v_det'), ...DF5.map(([k]) => p[k]), ...MF5.map(([k]) => p[k]), d4().length, s4().length]);
  if (agg5.key === key) return agg5.val;
  const dealers = pick4(d4(), p, DF5);
  const dset = new Set(dealers.map((d) => d.code));
  const col = new Map();
  const meta = new Map();
  for (const s of pick4(withCT(s4()), p, MF5)) { const path = colBy.map((c) => s[c] || '—'); const ck = path.join('\u0001'); col.set(s.sku, ck); meta.set(ck, path); }
  const acc = new Map(), cols = new Map();
  for (const g of got) for (const row of g.data) {
    if (!dset.has(row.code)) continue;
    const ck = col.get(row.sku);
    if (ck === undefined) continue;
    const add = {ds: Number(row.ds) || 0, th: Number(row.th) || 0, qn: Number(row.qn) || 0, np: Number(row.np) || 0};
    if (!add.ds && !add.th && !add.qn && !add.np) continue;
    let m = acc.get(row.code);
    if (!m) acc.set(row.code, (m = new Map()));
    let v = m.get(ck);
    if (!v) m.set(ck, (v = {ds: 0, th: 0, qn: 0, np: 0}));
    let t = cols.get(ck);
    if (!t) cols.set(ck, (t = {key: ck, path: meta.get(ck), ds: 0, th: 0, qn: 0, np: 0}));
    for (const f of ['ds', 'th', 'qn', 'np']) { v[f] += add[f]; t[f] += add[f]; }
  }
  const cmp = (a, b) => { for (let i = 0; i < a.path.length; i++) { const r = String(a.path[i]).localeCompare(String(b.path[i]), 'en', {numeric: true}); if (r) return r; } return 0; };
  const colList = [...cols.values()].sort(cmp);
  const tot = {ds: 0, th: 0, qn: 0, np: 0};
  colList.forEach((c) => { tot.ds += c.ds; tot.th += c.th; tot.qn += c.qn; tot.np += c.np; });
  agg5 = {key, val: {r, dealers, acc, cols: colList, tot}};
  return agg5.val;
};
const pct5 = (a, b) => (b > 0 ? (a / b) * 100 : null);
const pcell5 = (a, b) => { const v = pct5(a, b); return v == null ? '<td class="t5p"></td>' : '<td class="t5p ' + (v >= 100 ? 't5ok' : v < 80 ? 't5lo' : '') + '">' + v.toFixed(1) + '%</td>'; };
const MAXC5 = 90;
let built5 = null;
dash.draw('p5-table', (el) => {
  const d = data5();
  const A = dx.param('v_a'), B = dx.param('v_b'), level = dx.param('v_level'), view = dx.param('v_view');
  const key = d.wait ? 'w:' + d.wait : [agg5.key, A, B, level, view].join('#');
  if (built5 === key && el.firstChild) return;
  built5 = key;
  if (d.wait) { el.innerHTML = '<p class="t4msg">' + esc4(d.wait) + '</p>'; return; }
  const cols = d.cols.filter((c) => c[A] || c[B]);
  if (!cols.length) { el.innerHTML = '<p class="t4msg">Nothing to compare for these filters.</p>'; return; }
  if (cols.length > MAXC5) { el.innerHTML = '<p class="t4msg">' + cols.length + ' columns: too many to show. Pick fewer models in the Model filters, or show columns by Series or Model name.</p>'; return; }
  const LBL = {dealer: [['blk', 'BLK'], ['tr', 'TR'], ['province', 'Province'], ['code', 'Code'], ['name', 'Dealer']], prov: [['blk', 'BLK'], ['tr', 'TR'], ['province', 'Province']], tr: [['blk', 'BLK'], ['tr', 'TR']], blk: [['blk', 'BLK']]}[level] || [];
  const rank = view === 'rank';
  const la = esc4(M5[A]), lb = esc4(M5[B]);
  // Columns nest from the chosen level down to colour; every group is closed on its right by its own Total.
  const L = cols[0].path.length;
  const same = (x, y, j) => { for (let k = 0; k <= j; k++) if (x.path[k] !== y.path[k]) return false; return true; };
  const items = [];
  // Columns by Total: no model columns, only each row's total.
  if (dx.param('v_col') !== 'total') cols.forEach((c, i) => {
    items.push({c, idx: i});
    const nx = cols[i + 1];
    for (let j = L - 2; j >= 0; j--) {
      if (nx && same(nx, c, j)) continue;
      const members = [];
      for (let k = i; k >= 0 && same(cols[k], c, j); k--) members.push(k);
      items.push({c, sub: true, lv: j, members});
    }
  });
  const trio = (sub) => '<th class="t5a' + (sub ? ' t4sub' : '') + '">' + la + '</th><th class="t5b' + (sub ? ' t4sub' : '') + '">' + lb + '</th><th class="t5p' + (sub ? ' t4sub' : '') + '">%</th>';
  const totTop = '<th colspan="3" rowspan="' + L + '" class="t4tot">Total</th>';
  let h = '<table class="dx-table t4 t5 t5L' + L + '"><thead>';
  for (let r = 0; r < L; r++) {
    h += '<tr class="t5r' + r + (r === 0 ? ' t4h1' : '') + '">';
    if (r === 0) h += (rank ? '<th rowspan="' + (L + 1) + '" class="dx-l t4l t4l0">Rank</th>' : '') + LBL.map(([, l], i) => '<th rowspan="' + (L + 1) + '" class="dx-l t4l t4l' + (i + (rank ? 1 : 0)) + '">' + l + '</th>').join('') + (rank ? totTop : '');
    let run = null;
    const flush = () => { if (run) { h += '<th colspan="' + run.n * 3 + '" class="t4g t5lv' + r + '">' + esc4(run.label) + '</th>'; run = null; } };
    items.forEach((it) => {
      if (it.sub && it.lv < r) {
        flush();
        if (r === it.lv + 1) h += '<th colspan="3" rowspan="' + (L - 1 - it.lv) + '" class="t4sub t5s' + it.lv + '">Total</th>';
        return;
      }
      const k = it.c.path.slice(0, r + 1).join('\u0001');
      if (run && run.k === k) run.n++; else { flush(); run = {k, n: 1, label: it.c.path[r]}; }
    });
    flush();
    if (r === 0 && !rank) h += totTop;
    h += '</tr>';
  }
  h += '<tr class="t4h3">' + (rank ? trio(true) : '') + items.map((it) => trio(it.sub)).join('') + (rank ? '' : trio(true)) + '</tr></thead><tbody>';
  // One line: A and B per column (and per model code and type) and in total, and A as a share of B.
  const sums = (codes) => {
    const v = cols.map(() => ({a: 0, b: 0})); let ta = 0, tb = 0;
    codes.forEach((code) => { const m = d.acc.get(code); if (!m) return; cols.forEach((c, i) => { const x = m.get(c.key); if (x) { v[i].a += x[A]; v[i].b += x[B]; ta += x[A]; tb += x[B]; } }); });
    return {v, ta, tb};
  };
  const cell = (a, b, sub) => '<td class="t5a' + sub + '">' + int4(a) + '</td><td class="t5b' + sub + '">' + int4(b) + '</td>' + pcell5(a, b).replace('class="t5p', 'class="t5p' + sub);
  const line = (labels, s, cls, rk) => {
    if (!s.ta && !s.tb) return '';
    const tot = cell(s.ta, s.tb, ' t4sub');
    const body = items.map((it) => {
      if (!it.sub) return cell(s.v[it.idx].a, s.v[it.idx].b, '');
      let a = 0, b = 0; it.members.forEach((j) => { a += s.v[j].a; b += s.v[j].b; });
      return cell(a, b, ' t4sub t5s' + it.lv);
    }).join('');
    return '<tr class="' + cls + '">' + (rank ? '<td class="t4l t4l0 t5rk">' + (rk || '') + '</td>' : '') +
      labels.map((l, i) => '<td class="dx-t t4l t4l' + (i + (rank ? 1 : 0)) + '">' + esc4(l) + '</td>').join('') +
      (rank ? tot : '') + body + (rank ? '' : tot) + '</tr>';
  };
  const blank = (n) => new Array(n).fill('');
  const units = [];
  const blks = [...new Set(d.dealers.map((x) => x.blk))];
  for (const blk of blks) {
    const inB = d.dealers.filter((x) => x.blk === blk);
    if (level === 'blk') { units.push({labels: [blk], codes: inB.map((x) => x.code)}); continue; }
    for (const tr of [...new Set(inB.map((x) => x.tr))]) {
      const inT = inB.filter((x) => x.tr === tr);
      if (level === 'tr') { units.push({labels: [blk, 'TR ' + tr], codes: inT.map((x) => x.code)}); continue; }
      if (level === 'prov') { [...new Set(inT.map((x) => x.province))].forEach((pv) => units.push({labels: [blk, 'TR ' + tr, pv], codes: inT.filter((x) => x.province === pv).map((x) => x.code)})); continue; }
      inT.forEach((x) => units.push({labels: [x.blk, x.tr, x.province, x.code, x.name], codes: [x.code], blk, tr}));
    }
  }
  units.forEach((u) => { u.s = sums(u.codes); });
  let body = '';
  if (rank) {
    // Ranking: highest share of B first; lines without B after them, by A.
    const live = units.filter((u) => u.s.ta || u.s.tb);
    live.sort((x, y) => { const px = pct5(x.s.ta, x.s.tb), py = pct5(y.s.ta, y.s.tb); if (px == null && py == null) return y.s.ta - x.s.ta; if (px == null) return 1; if (py == null) return -1; return py - px || y.s.ta - x.s.ta; });
    live.forEach((u, i) => { body += line(u.labels, u.s, i < 10 ? 't5top' : '', i + 1); });
  } else if (level === 'dealer') {
    // Summary: dealers with a TR total and a block total under them.
    for (const blk of blks) {
      const inB = units.filter((u) => u.blk === blk);
      const trs = [...new Set(inB.map((u) => u.tr))];
      for (const tr of trs) {
        const inT = inB.filter((u) => u.tr === tr);
        inT.forEach((u) => { body += line(u.labels, u.s, ''); });
        if (inT.length > 1) body += line([blk, 'TR ' + tr + ' total', '', '', ''], sums(inT.flatMap((u) => u.codes)), 'dx-sub');
      }
      if (trs.length > 1) body += line(['BLK ' + blk + ' total', '', '', '', ''], sums(inB.flatMap((u) => u.codes)), 'dx-tot');
    }
  } else units.forEach((u) => { body += line(u.labels, u.s, ''); });
  body += line(['Total', ...blank(LBL.length - 1)], sums(d.dealers.map((x) => x.code)), 'dx-tot t4grand', '');
  el.innerHTML = h + body + '</tbody></table>';
  // Each header row sticks just under the one above it, whatever its height.
  el.querySelectorAll('thead tr').forEach((tr) => { const t = tr.offsetTop + 'px'; tr.querySelectorAll('th').forEach((th) => { if (th.parentNode === tr) th.style.top = t; }); });
});
// Cards and headings.
dash.draw('k5-a', (el) => { const d = data5(); el.classList.toggle('dash-skeleton', !!d.wait); el.textContent = d.wait ? '—' : dx.fmt.int(d.tot[dx.param('v_a')]); });
dash.draw('k5-b', (el) => { const d = data5(); el.classList.toggle('dash-skeleton', !!d.wait); el.textContent = d.wait ? '—' : dx.fmt.int(d.tot[dx.param('v_b')]); });
dash.draw('k5-p', (el) => { const d = data5(); const v = d.wait ? null : pct5(d.tot[dx.param('v_a')], d.tot[dx.param('v_b')]); el.classList.toggle('dash-skeleton', !!d.wait); el.textContent = v == null ? '—' : v.toFixed(1) + '%'; });
dash.draw('k5-gap', (el) => { const d = data5(); el.classList.toggle('dash-skeleton', !!d.wait); el.textContent = d.wait ? '—' : dx.fmt.int(d.tot[dx.param('v_a')] - d.tot[dx.param('v_b')]); });
['k5-al', 'k5-al2'].forEach((n) => dash.draw(n, (el) => { el.textContent = M5[dx.param('v_a')]; }));
['k5-bl', 'k5-bl2'].forEach((n) => dash.draw(n, (el) => { el.textContent = M5[dx.param('v_b')]; }));
['k5-per', 'p5-per'].forEach((n) => dash.draw(n, (el) => { const r = dx.ok('months') ? range5() : null; el.textContent = !r ? '—' : !r.acc ? ymLabel(r.to) + ' (latest month)' : ymLabel(r.from) + ' – ' + ymLabel(r.to); }));
// Filters: dealers, then models, each list narrowed by the ones before it.
DF5.forEach(([k, c], i) => dx.multi('f5-' + c, k, ['dealers'], 'ALL', (p) => {
  const rows = pick4(d4(), p, DF5.slice(0, i));
  return c === 'code' ? rows.map((x) => [x.code, x.code + ' · ' + x.name]) : dx.uniq(rows, c).map((v) => [v, c === 'tr' ? 'TR ' + v : v]);
}, DF5.slice(i + 1).map(([q]) => q)));
MF5.forEach(([k, c], i) => dx.multi('f5-' + c, k, ['skus', 'period'], 'ALL', (p) => dx.uniq(pick4(withCT(dx.modelsShown()), p, MF5.slice(0, i)), c).map((v) => [v, v]), MF5.slice(i + 1).map(([q]) => q)));
['from', 'to'].forEach((which) => dash.draw('f5-' + which, (sel) => {
  const ok = dx.ok('months');
  const r = ok ? range5() : null;
  const acc = dx.param('v_mode') === 'acc';
  sel.disabled = !ok || !acc;
  if (!ok || !r) { sel.replaceChildren(new Option('—', '')); return; }
  const list = rep4().map((m) => m.ym).reverse();
  sel.replaceChildren(...list.map((ym) => new Option(ymLabel(ym), ym)));
  sel.value = which === 'from' ? r.from : r.to;
  const box = sel.closest('.dx-f');
  if (box) box.classList.toggle('dx-off', !acc);
  sel.onchange = () => dash.setParams({['v_' + which]: sel.value, v_mode: 'acc'});
}));

// ================= PAGE 6: Sale performance =================
// The latest month by dealer and model: DLS so far, two sales forecasts for the month, stock now and at month end,
// turnover now and at month end, and the forecast against quota net (over or short).
Object.assign(dx.defaults, {w_view: 'summary', w_col: 'total', w_det: 'total', w_m: 'all', w_rk: 'fc', w_ord: 'desc'});
const M6 = [
  ['ds', 'DLS', 'Current DLS, month to date'],
  ['fc', 'DLS Fcst', 'Forecast this month at the run-rate: DLS so far ÷ selling days × days in month'],
  ['f5', 'Fcst N-5', 'Forecast from the sales trend: DLS of the 5 months before, accumulated ÷ 5'],
  ['k', 'STK', 'Stock on the stock date'],
  ['qb', 'Quota bal.', 'Quota balance: quota net not yet delivered by TH this month'],
  ['kf', 'STK EOM', 'Forecast stock at month end: stock + quota balance − DLS still to come (DLS Fcst − DLS)'],
  ['to', 'T/O', 'Turnover now: stock ÷ DLS Fcst'],
  ['tob', 'T/O BLK', 'Turnover of the dealer\'s block for the same models: block STK ÷ block DLS Fcst'],
  ['tof', 'T/O EOM', 'Turnover at month end: STK EOM ÷ DLS Fcst'],
  ['dq', 'Diff Quota', 'STK EOM − T/O BLK × DLS Fcst: + stock over the block norm (เกิน), − short of it (ขาด)'],
];
const M6L = Object.fromEntries(M6.map(([k, s]) => [k, s]));
const DF6 = [['w_blk', 'blk'], ['w_tr', 'tr'], ['w_prov', 'province'], ['w_code', 'code'], ['w_ab', 'grade']];
const MF6 = [['w_ser', 'series'], ['w_mname', 'model_name'], ['w_mct', 'ct']];
const COL6 = {total: ['_all'], series: ['series', 'model_name', 'ct', 'color'], mname: ['model_name', 'ct', 'color'], mct: ['ct', 'color'], color: ['color']};
// The latest month and the five before it.
const months6 = () => {
  const all = (dash.data('months').data || []).slice().sort((a, b) => Number(a.ord) - Number(b.ord));
  const i = all.findIndex((m) => Number(m.latest) === 1 || m.latest === true || m.latest === '1');
  const at = i >= 0 ? i : all.length - 1;
  if (at < 0) return null;
  const cur = all[at];
  const days = Number(cur.days) || 30, sd = Number(cur.sales_day) || days;
  return {cur: cur.ym, prev: all.slice(Math.max(0, at - 5), at).map((m) => m.ym), days, sd, stockDay: cur.stock_day};
};
// Derived figures from summed base figures: ds, h5 (5-month DLS), k, qn, qb.
const fig6 = (b, per) => {
  const fc = per.sd > 0 && per.sd < per.days ? (b.ds / per.sd) * per.days : b.ds;
  const f5 = b.h5 / 5;
  const kf = b.k + b.qb - Math.max(0, fc - b.ds);
  // Diff quota: stock at month end against the stock the block's turnover calls for (T/O BLK × DLS Fcst, summed cell by cell).
  return {ds: b.ds, fc, f5, k: b.k, kf, to: fc > 0 ? b.k / fc : 0, tof: fc > 0 ? kf / fc : 0, tob: fc > 0 ? b.tg / fc : 0, dq: kf - b.tg, qn: b.qn, qb: b.qb, tg: b.tg};
};
const zero6 = () => ({ds: 0, h5: 0, k: 0, qn: 0, qb: 0, tg: 0});
const add6 = (into, x) => { into.ds += x.ds; into.h5 += x.h5; into.k += x.k; into.qn += x.qn; into.qb += x.qb; into.tg += x.tg || 0; return into; };
let agg6 = {key: null, val: null};
const data6 = () => {
  if (!dx.ok('months', 'dealers', 'skus')) return {wait: 'Loading…'};
  const per = months6();
  if (!per) return {wait: '—'};
  const ids = [per.cur, ...per.prev];
  const got = ids.map((ym) => dash.data(dx.monthId(ym)));
  if (got.some((g) => g.status === 'error')) return {wait: 'Some months did not load. Tap Refresh and try again.'};
  const n = got.filter((g) => g.status === 'ok').length;
  if (n < got.length) return {wait: 'Loading ' + n + ' of ' + got.length + ' months…'};
  const p = dash.params(), lv = COL6[dx.param('w_col')] || COL6.total, colBy = dx.param('w_det') === 'detail' ? lv : lv.slice(0, 1);
  const key = JSON.stringify([ids, dx.param('w_col'), dx.param('w_det'), ...DF6.map(([k]) => p[k]), ...MF6.map(([k]) => p[k]), d4().length, s4().length]);
  if (agg6.key === key) return agg6.val;
  const dealers = pick4(d4(), p, DF6);
  const dset = new Set(dealers.map((d) => d.code));
  const col = new Map(), meta = new Map();
  for (const s of pick4(withCT(s4()), p, MF6)) { const path = colBy.map((c) => s[c] || '—'); const ck = path.join('\u0001'); col.set(s.sku, ck); meta.set(ck, path); }
  // Block turnover for each model column, from every dealer of the block (dealer filters aside).
  const fcOf = (ds) => (per.sd > 0 && per.sd < per.days ? (ds / per.sd) * per.days : ds);
  const blkOf = new Map(d4().map((x) => [x.code, x.blk]));
  const bk = new Map();
  for (const row of got[0].data) {
    const ck = col.get(row.sku), blk = blkOf.get(row.code);
    if (ck === undefined || blk === undefined) continue;
    const kk = blk + '\u0002' + ck, v = bk.get(kk) || {k: 0, ds: 0};
    v.k += Number(row.k) || 0; v.ds += Number(row.ds) || 0; bk.set(kk, v);
  }
  const toB = (blk, ck) => { const v = bk.get(blk + '\u0002' + ck); const f = v ? fcOf(v.ds) : 0; return f > 0 ? v.k / f : 0; };
  const acc = new Map(), cols = new Map();
  got.forEach((g, gi) => {
    for (const row of g.data) {
      if (!dset.has(row.code)) continue;
      const ck = col.get(row.sku);
      if (ck === undefined) continue;
      const x = gi === 0 ? {ds: Number(row.ds) || 0, h5: 0, k: Number(row.k) || 0, qn: Number(row.qn) || 0, qb: Number(row.qb) || 0, tg: 0} : {ds: 0, h5: Number(row.ds) || 0, k: 0, qn: 0, qb: 0, tg: 0};
      if (gi === 0 && x.ds) x.tg = toB(blkOf.get(row.code), ck) * fcOf(x.ds);
      if (!x.ds && !x.h5 && !x.k && !x.qn && !x.qb) continue;
      let m = acc.get(row.code);
      if (!m) acc.set(row.code, (m = new Map()));
      add6(m.get(ck) || (m.set(ck, zero6()), m.get(ck)), x);
      if (!cols.has(ck)) cols.set(ck, {key: ck, path: meta.get(ck), b: zero6()});
      add6(cols.get(ck).b, x);
    }
  });
  const cmp = (a, b) => { for (let i = 0; i < a.path.length; i++) { const r = String(a.path[i]).localeCompare(String(b.path[i]), 'en', {numeric: true}); if (r) return r; } return 0; };
  const colList = [...cols.values()].sort(cmp);
  // Over and short: summed dealer by dealer, so one dealer's surplus does not hide another's shortfall.
  let over = 0, short = 0;
  const tot = zero6();
  for (const d of dealers) {
    const m = acc.get(d.code); if (!m) continue;
    const b = zero6(); m.forEach((x) => add6(b, x)); add6(tot, b);
    const q = fig6(b, per).dq; if (q > 0) over += q; else short += q;
  }
  agg6 = {key, val: {per, dealers, acc, cols: colList, tot: fig6(tot, per), over, short}};
  return agg6.val;
};
const fmt6 = (f, v) => {
  if (v == null || !Number.isFinite(v)) return '';
  if (f === 'to' || f === 'tof' || f === 'tob') return v < 0 ? '0.0' : v ? v.toFixed(1) : '';
  const r = Math.round(v);
  if (f === 'dq') return r > 0 ? '+' + dx.fmt.int(r) : r < 0 ? '−' + dx.fmt.int(-r) : '0';
  return r ? dx.fmt.int(r) : '';
};
// Diff quota in red (stock over the block norm) or blue (short of it); turnover of 1.5 months or more in red; stock running out by month end in red.
const cls6 = (f, v) => (f === 'dq' ? (Math.round(v) > 0 ? ' t6exc' : Math.round(v) < 0 ? ' t6lack' : '') : (f === 'tof' || f === 'to') && v >= 1.5 ? ' t6hi' : (f === 'kf' || f === 'tof') && v < 0 ? ' t6neg' : '');
const MAXC6 = 460;
let built6 = null;
dash.draw('p6-table', (el) => {
  const d = data6();
  const view = dx.param('w_view'), mSel = dx.param('w_m'), rkBy = dx.param('w_rk'), ord = dx.param('w_ord');
  const key = d.wait ? 'w:' + d.wait : [agg6.key, view, mSel, rkBy, ord].join('#');
  if (built6 === key && el.firstChild) return;
  built6 = key;
  if (d.wait) { el.innerHTML = '<p class="t4msg">' + esc4(d.wait) + '</p>'; return; }
  const ms = mSel === 'all' ? M6.map(([k]) => k) : [mSel];
  const nm = ms.length;
  const cols = d.cols;
  if (!cols.length) { el.innerHTML = '<p class="t4msg">No sales or stock for these filters.</p>'; return; }
  const byTotal = dx.param('w_col') === 'total';
  const L = cols[0].path.length;
  const same = (x, y, j) => { for (let k = 0; k <= j; k++) if (x.path[k] !== y.path[k]) return false; return true; };
  const items = [];
  if (!byTotal) cols.forEach((c, i) => {
    items.push({c, idx: i});
    const nx = cols[i + 1];
    for (let j = L - 2; j >= 0; j--) {
      if (nx && same(nx, c, j)) continue;
      const members = [];
      for (let k = i; k >= 0 && same(cols[k], c, j); k--) members.push(k);
      items.push({c, sub: true, lv: j, members});
    }
  });
  if ((items.length + 1) * nm > MAXC6) { el.innerHTML = '<p class="t4msg">' + (items.length + 1) * nm + ' columns: too many to show. Show one measure, pick fewer models, or show Total instead of Detail.</p>'; return; }
  const rank = view === 'rank';
  const LBL = [['blk', 'BLK'], ['tr', 'TR'], ['code', 'Code'], ['name', 'Dealer'], ['province', 'Prov.'], ['grade', 'A/B']];
  const tip = Object.fromEntries(M6.map(([k, , t]) => [k, t]));
  const heads = (sub) => ms.map((f) => '<th class="t6m t6' + f + (sub ? ' t4sub' : '') + '" title="' + esc4(tip[f]) + '">' + esc4(M6L[f]) + '</th>').join('');
  const HL = byTotal ? 0 : L;
  const totTop = byTotal ? '' : '<th colspan="' + nm + '" rowspan="' + L + '" class="t4tot">Total</th>';
  let h = '<table class="dx-table t4 t5 t6 t5L' + HL + '"><thead>';
  for (let r = 0; r < HL; r++) {
    h += '<tr class="t5r' + r + (r === 0 ? ' t4h1' : '') + '">';
    if (r === 0) h += (rank ? '<th rowspan="' + (L + 1) + '" class="dx-l t4l t4l0">Rank</th>' : '') + LBL.map(([, l], i) => '<th rowspan="' + (L + 1) + '" class="dx-l t4l t4l' + (i + (rank ? 1 : 0)) + '">' + l + '</th>').join('') + (rank ? totTop : '');
    let run = null;
    const flush = () => { if (run) { h += '<th colspan="' + run.n * nm + '" class="t4g t5lv' + r + '">' + esc4(run.label) + '</th>'; run = null; } };
    items.forEach((it) => {
      if (it.sub && it.lv < r) {
        flush();
        if (r === it.lv + 1) h += '<th colspan="' + nm + '" rowspan="' + (L - 1 - it.lv) + '" class="t4sub t5s' + it.lv + '">Total</th>';
        return;
      }
      const k = it.c.path.slice(0, r + 1).join('\u0001');
      if (run && run.k === k) run.n++; else { flush(); run = {k, n: 1, label: it.c.path[r]}; }
    });
    flush();
    if (r === 0 && !rank) h += totTop;
    h += '</tr>';
  }
  const labHead = HL ? '' : (rank ? '<th class="dx-l t4l t4l0">Rank</th>' : '') + LBL.map(([, l], i) => '<th class="dx-l t4l t4l' + (i + (rank ? 1 : 0)) + '">' + l + '</th>').join('');
  h += '<tr class="t4h3">' + labHead + (rank ? heads(true) : '') + items.map((it) => heads(it.sub)).join('') + (rank ? '' : heads(true)) + '</tr></thead><tbody>';
  const sums = (codes) => {
    const v = cols.map(() => zero6()), t = zero6();
    codes.forEach((code) => { const m = d.acc.get(code); if (!m) return; cols.forEach((c, i) => { const x = m.get(c.key); if (x) { add6(v[i], x); add6(t, x); } }); });
    return {v, t};
  };
  const cells = (b, sub) => { const f = fig6(b, d.per); return ms.map((k) => '<td class="t6m' + sub + cls6(k, f[k]) + '">' + fmt6(k, f[k]) + '</td>').join(''); };
  const line = (labels, s, cls, rk) => {
    if (!s.t.ds && !s.t.h5 && !s.t.k && !s.t.qn && !s.t.qb) return '';
    const tot = cells(s.t, ' t4sub');
    const body = items.map((it) => {
      if (!it.sub) return cells(s.v[it.idx], '');
      const b = zero6(); it.members.forEach((j) => add6(b, s.v[j]));
      return cells(b, ' t4sub t5s' + it.lv);
    }).join('');
    return '<tr class="' + cls + '">' + (rank ? '<td class="t4l t4l0 t5rk">' + (rk || '') + '</td>' : '') +
      labels.map((l, i) => '<td class="dx-t t4l t4l' + (i + (rank ? 1 : 0)) + '">' + esc4(l) + '</td>').join('') +
      (rank ? tot : '') + body + (rank ? '' : tot) + '</tr>';
  };
  const units = d.dealers.map((x) => ({labels: [x.blk, x.tr, x.code, x.name, x.province, x.grade], codes: [x.code], blk: x.blk, tr: x.tr}));
  units.forEach((u) => { u.s = sums(u.codes); });
  let body = '';
  const blks = [...new Set(d.dealers.map((x) => x.blk))];
  if (rank) {
    const live = units.filter((u) => u.s.t.ds || u.s.t.h5 || u.s.t.k || u.s.t.qn);
    const val = (u) => fig6(u.s.t, d.per)[rkBy] || 0;
    live.sort((x, y) => (ord === 'asc' ? val(x) - val(y) : val(y) - val(x)));
    live.forEach((u, i) => { body += line(u.labels, u.s, i < 10 ? 't5top' : '', i + 1); });
  } else {
    for (const blk of blks) {
      const inB = units.filter((u) => u.blk === blk);
      const trs = [...new Set(inB.map((u) => u.tr))];
      for (const tr of trs) {
        const inT = inB.filter((u) => u.tr === tr);
        inT.forEach((u) => { body += line(u.labels, u.s, ''); });
        if (inT.length > 1) body += line([blk, 'TR ' + tr + ' total', '', '', '', ''], sums(inT.flatMap((u) => u.codes)), 'dx-sub');
      }
      if (trs.length > 1) body += line(['BLK ' + blk + ' total', '', '', '', '', ''], sums(inB.flatMap((u) => u.codes)), 'dx-tot');
    }
  }
  body += line(['Total', '', '', '', '', ''], sums(d.dealers.map((x) => x.code)), 'dx-tot t4grand', '');
  el.innerHTML = h + body + '</tbody></table>';
  el.querySelectorAll('thead tr').forEach((tr) => { const t = tr.offsetTop + 'px'; tr.querySelectorAll('th').forEach((th) => { if (th.parentNode === tr) th.style.top = t; }); });
});
// Cards.
const k6 = (name, fn) => dash.draw(name, (el) => { const d = data6(); el.classList.toggle('dash-skeleton', !!d.wait); el.textContent = d.wait ? '—' : fn(d); });
k6('k6-ds', (d) => fmt6('ds', d.tot.ds));
k6('k6-fc', (d) => fmt6('fc', d.tot.fc));
k6('k6-f5', (d) => 'Trend N-5: ' + fmt6('f5', d.tot.f5));
k6('k6-k', (d) => fmt6('k', d.tot.k));
k6('k6-kf', (d) => 'End of month: ' + fmt6('kf', d.tot.kf));
k6('k6-to', (d) => fmt6('to', d.tot.to) || '0.0');
k6('k6-tof', (d) => 'End of month: ' + (fmt6('tof', d.tot.tof) || '0.0'));
k6('k6-over', (d) => '+' + dx.fmt.int(Math.round(d.over)));
k6('k6-short', (d) => '−' + dx.fmt.int(Math.round(-d.short)));
k6('k6-qn', (d) => 'Stock above T/O BLK · net ' + fmt6('dq', d.tot.dq));
dash.draw('k6-per', (el) => { const per = dx.ok('months') ? months6() : null; el.textContent = per ? ymLabel(per.cur) + ', selling day ' + per.sd + ' of ' + per.days : '—'; });
dash.draw('p6-per', (el) => { const per = dx.ok('months') ? months6() : null; el.textContent = per ? ymLabel(per.cur) + ' · DLS to selling day ' + per.sd + ' of ' + per.days + ' · stock day ' + per.stockDay + ' · trend from ' + (per.prev.length ? ymLabel(per.prev[0]) + ' – ' + ymLabel(per.prev[per.prev.length - 1]) : '—') : '—'; });
// Filters: dealers, then models, each list narrowed by the ones before it.
DF6.forEach(([k, c], i) => dx.multi('f6-' + c, k, ['dealers'], 'ALL', (p) => {
  const rows = pick4(d4(), p, DF6.slice(0, i));
  return c === 'code' ? rows.map((x) => [x.code, x.code + ' · ' + x.name]) : dx.uniq(rows, c).map((v) => [v, c === 'tr' ? 'TR ' + v : v]);
}, DF6.slice(i + 1).map(([q]) => q)));
MF6.forEach(([k, c], i) => dx.multi('f6-' + c, k, ['skus', 'period'], 'ALL', (p) => dx.uniq(pick4(withCT(dx.modelsShown()), p, MF6.slice(0, i)), c).map((v) => [v, v]), MF6.slice(i + 1).map(([q]) => q)));

})();
