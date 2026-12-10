(() => {
// Page 1: Sort by Code, with Sum by TR above it.
const dx = window.dx;
const MODEL = ['mcat', 'pos', 'ser', 'mname', 'mcode', 'mtype', 'color'];
const MCOL = {mcat: 'main_category', pos: 'position', ser: 'series', mname: 'model_name', mcode: 'model_code', mtype: 'model_type', color: 'color'};
const SUMS = ['s2', 'k2', 'th2', 'np2', 's1', 'k1', 'th1', 'np1', 's0', 'k0', 'th0', 'qn', 'qb', 'np0', 'wnp', 'wnpb'];

// The models a model filter leaves: a Set of model ids, or null when no model filter is on.
dx.models = (skus, p, keys, cols) => {
  const on = keys.filter((k) => p[k]);
  if (!on.length) return null;
  const sets = on.map((k) => [cols[k], dx.pick(p[k])]);
  const out = new Set();
  for (const s of skus) if (sets.every(([c, set]) => set.has(s[c]))) out.add(s.sku);
  return out;
};
// Every dealer with the report month and the two before it, counted for the models the model filter leaves, and each block's benchmark.
dash.calc('p1_base', {
  inputs: ['dealers', 'skus', 'wnp', 'months'],
  title: 'Dealer measures for the months on show',
  description: 'For each dealer on the dealer list: sales, stock, TH sales, quota and No Plate of the report month and the two months before it, counted for the chosen models, from the sales cube by dealer and model. Sales without number plate are a count as of today, so they show only for the latest month.',
  fn: (dealers, skus, wnp, months) => {
    const p = dash.params();
    const per = dx.period(months);
    if (!dx.ready(per)) return null;
    const models = dx.models(skus, p, MODEL, MCOL);
    const by = new Map(dealers.map((d) => { const t = {}; SUMS.forEach((k) => { t[k] = 0; }); return [d.code, t]; }));
    const add = (rows, n) => {
      for (const r of rows) {
        if (models && !models.has(r.sku)) continue;
        const t = by.get(r.code);
        if (!t) continue;
        t['s' + n] += Number(r.ds) || 0; t['k' + n] += Number(r.k) || 0; t['th' + n] += Number(r.th) || 0; t['np' + n] += Number(r.np) || 0;
        if (n === '0') { t.qn += Number(r.qn) || 0; t.qb += Number(r.qb) || 0; }
      }
    };
    add(dx.month.m0, '0'); add(dx.month.m1, '1'); add(dx.month.m2, '2');
    if (per.latest) for (const r of wnp) {
      if (models && !models.has(r.sku)) continue;
      const t = by.get(r.code);
      if (t) { t.wnp += Number(r.wnp) || 0; t.wnpb += Number(r.wnpb) || 0; }
    }
    const rows = dealers.map((d) => {
      const r = {code: d.code, ord: Number(d.ord), blk: d.blk, tr: d.tr, name: d.name, province: d.province, grade: d.grade, ...by.get(d.code)};
      // What a month does not hold is left empty: No Plate before the number-plate records begin, and unregistered sales for a past month.
      ['0', '1', '2'].forEach((n) => { if (!per['np' + n]) r['np' + n] = null; });
      if (!per.latest) { r.wnp = null; r.wnpb = null; }
      // The sales cube holds no quota for some months (2022-M11): left empty, not 0.
      if (!per.quota) { r.qn = null; r.qb = null; }
      if (!per.m1) ['s1', 'k1', 'th1'].forEach((k) => { r[k] = null; });
      if (!per.m2) ['s2', 'k2', 'th2'].forEach((k) => { r[k] = null; });
      return r;
    });
    const salesDay = per.latest ? per.sales_day : 0, dim = per.days;
    const add2 = (into, r) => { SUMS.forEach((k) => { into[k] = r[k] == null || into[k] === null ? null : (into[k] || 0) + r[k]; }); into.dealers = (into.dealers || 0) + 1; return into; };
    const bench = {};
    const nat = {};
    rows.forEach((r) => { add2((bench[r.blk] = bench[r.blk] || {}), r); add2(nat, r); });
    const ratio = (t) => ({to: dx.to(t.k0, t.s0, salesDay, dim), to3: dx.to3(t.k0, t.wnp, t.np2, t.np1)});
    Object.keys(bench).forEach((b) => Object.assign(bench[b], ratio(bench[b])));
    Object.assign(nat, ratio(nat));
    // Rank by the report month's sales; equal sales keep the dealer list's order.
    const order = (list) => [...list].sort((x, y) => y.s0 - x.s0 || x.ord - y.ord);
    order(rows).forEach((r, i) => { r.rank_all = i + 1; });
    // Rank inside each block, TR and province.
    [['blk', 'rank_blk'], ['tr', 'rank_tr'], ['province', 'rank_prov']].forEach(([g, k]) => [...new Set(rows.map((r) => r[g]))].forEach((v) => order(rows.filter((r) => r[g] === v)).forEach((r, i) => { r[k] = i + 1; })));
    return {modelOn: !!models, latest: per.latest, salesDay, dim, rows, bench, nat};
  },
});

const inView = (base) => { const p = dash.params(), blk = dx.pick(p.blk), tr = dx.pick(p.tr), prov = dx.pick(p.prov); return base.rows.filter((r) => dx.inSet(blk, r.blk) && dx.inSet(tr, r.tr) && dx.inSet(prov, r.province)); };
// Before and After: unregistered sales split at September 2024, each as a share of the whole (0 where there are none).
const split = (t) => (t.wnp == null ? {wnpa: null, wnpb_pct: null, wnpa_pct: null} : {wnpa: t.wnp - t.wnpb, wnpb_pct: t.wnp > 0 ? dx.r1((t.wnpb / t.wnp) * 100) : 0, wnpa_pct: t.wnp > 0 ? dx.r1(((t.wnp - t.wnpb) / t.wnp) * 100) : 0});
const total = (list) => { const t = {dealers: list.length}; SUMS.forEach((k) => { t[k] = list.some((r) => r[k] == null) ? null : list.reduce((s, r) => s + r[k], 0); }); return t; };

dash.calc('p1_rows', {
  inputs: ['p1_base'],
  title: 'Dealers, ranked and sorted',
  description: 'The dealers the dealer filters leave, each with its T/O, its block benchmark and its rank by current-month sales across Thailand or inside its block, TR or province. Their total is the Total line of Sum by TR.',
  fn: (base) => {
    if (!base) return [];
    const scope = dx.param('scope'), sort = dx.param('sort'), dir = dx.param('dir');
    const rows = inView(base).map((r) => {
      const b = base.bench[r.blk] || {};
      return {...r, rank: {all: r.rank_all, blk: r.rank_blk, tr: r.rank_tr, prov: r.rank_prov}[scope] ?? r.rank_blk,
        to: dx.to(r.k0, r.s0, base.salesDay, base.dim), to_blk: b.to ?? null,
        to3: dx.to3(r.k0, r.wnp, r.np2, r.np1), to3_blk: b.to3 ?? null, ...split(r)};
    });
    const sign = dir === 'asc' ? -1 : 1;
    // Ranked within a block, TR or province: the groups in turn, each ranked inside.
    const grp = {blk: 'blk', tr: 'tr', prov: 'province'}[scope];
    if (sort === 'sales') rows.sort((x, y) => (grp ? String(x[grp]).localeCompare(String(y[grp]), 'th', {numeric: true}) : 0) || sign * (x.rank - y.rank));
    else rows.sort((x, y) => x.ord - y.ord);
    // The total of these dealers is the Total line of Sum by TR just above, so it is not repeated here.
    return rows;
  },
});

dash.calc('p1_tr', {
  inputs: ['p1_base'],
  title: 'Sum by TR',
  description: 'The dealers in view added up by TR, by block and in all, each line once: a block total only for a block with more than one TR in view, and the grand total only where it adds up more than the line above it. T/O BLK and T/O 3 BLK are the whole block, whatever the dealer filters.',
  fn: (base) => {
    if (!base) return [];
    const list = inView(base), out = [];
    const line = (key, level, blk, part, b) => {
      const t = total(part);
      return {key, level, blk, ...t, ...split(t), to: dx.to(t.k0, t.s0, base.salesDay, base.dim), to3: dx.to3(t.k0, t.wnp, t.np2, t.np1), to_blk: b.to ?? null, to3_blk: b.to3 ?? null};
    };
    // Each line once: a block total only where the block has more than one TR in view, the grand total only where it adds up more than the last line.
    const blks = [...new Set(list.map((r) => r.blk))];
    for (const blk of blks) {
      const inBlk = list.filter((r) => r.blk === blk), b = base.bench[blk] || {};
      const trs = [...new Set(inBlk.map((r) => r.tr))];
      trs.forEach((tr) => out.push(line('TR ' + tr, 'tr', blk, inBlk.filter((r) => r.tr === tr), b)));
      if (trs.length > 1) out.push(line('BLK ' + blk + ' total', 'blk', blk, inBlk, b));
    }
    if (list.length && out[out.length - 1].dealers !== list.length) out.push(line('Total', 'all', '', list, base.nat));
    return out;
  },
});

dash.calc('p1_kpi', {
  inputs: ['p1_base'],
  title: 'Totals for the dealers in view',
  description: 'Sums over the dealers the filters leave. Run-rate is sales to date over selling days so far, times the days in the month; its change compares it with last month.',
  fn: (base) => {
    if (!base) return [];
    const t = total(inView(base));
    const proj = !base.latest ? t.s0 : t.s0 > 0 && base.salesDay ? Math.round((t.s0 / base.salesDay) * base.dim) : null;
    return [{...t, proj, chg: proj != null && t.s1 > 0 ? dx.r1((proj / t.s1 - 1) * 100) : null,
      to: dx.to(t.k0, t.s0, base.salesDay, base.dim), to3: dx.to3(t.k0, t.wnp, t.np2, t.np1)}];
  },
});

[['s0', 'int'], ['k0', 'int'], ['to', 'f2'], ['th0', 'int'], ['qb', 'int'], ['wnp', 'int'], ['to3', 'f2'], ['proj', 'int']].forEach(([f, fmt]) => dx.figure('k1-' + f, 'p1_kpi', f, dx.fmt[fmt]));
dx.figure('k1-chg', 'p1_kpi', 'chg', (v) => (v > 0 ? '+' : '') + v.toFixed(1) + '%', null, (el, row) => { const v = row ? row.chg : null; el.classList.toggle('dx-up', v > 0); el.classList.toggle('dx-down', v < 0); });
dx.figure('p1-count', 'p1_kpi', 'dealers', dx.fmt.int);

// Filters. Each takes several choices, and each choice narrows the lists after it.
const dealerRows = () => dash.data('dealers').data;
const among = (rows, p, keys) => { const sets = keys.map((k) => [k[1], dx.pick(p[k[0]])]); return rows.filter((r) => sets.every(([c, set]) => dx.inSet(set, r[c]))); };
dx.multi('f-blk', 'blk', ['dealers'], 'ALL', () => dx.uniq(dealerRows(), 'blk').map((v) => [v, v]), ['tr', 'prov']);
dx.multi('f-tr', 'tr', ['dealers'], 'ALL', (p) => dx.uniq(among(dealerRows(), p, [['blk', 'blk']]), 'tr').map((v) => [v, 'TR ' + v]), ['prov']);
dx.multi('f-prov', 'prov', ['dealers'], 'ALL', (p) => dx.uniq(among(dealerRows(), p, [['blk', 'blk'], ['tr', 'tr']]), 'province').map((v) => [v, v]));
// The models found in the months on show, so a list offers only what those months hold.
let shown = {key: null, rows: []};
dx.modelsShown = () => {
  const skus = dash.data('skus'), wnp = dash.data('wnp'), pd = dash.data('period').data;
  const per = pd && pd[0];
  if (skus.status !== 'ok' || !dx.ready(per)) return [];
  if (shown.key !== per.ym) {
    const ids = new Set();
    [dx.month.m0, dx.month.m1, dx.month.m2].forEach((rows) => rows.forEach((r) => ids.add(r.sku)));
    if (per.latest && wnp.status === 'ok') wnp.data.forEach((r) => ids.add(r.sku));
    shown = {key: per.ym, rows: skus.data.filter((s) => ids.has(s.sku))};
  }
  return shown.rows;
};
MODEL.forEach((k, i) => dx.multi('f-' + k, k, ['skus', 'period'], 'ALL', (p) => {
  const before = MODEL.slice(0, i).filter((q) => p[q]).map((q) => [q, MCOL[q]]);
  return dx.uniq(among(dx.modelsShown(), p, before), MCOL[k]).map((v) => [v, v]);
}, MODEL.slice(i + 1)));

const flag = (f, row) => {
  if (f === 'to') return dx.band(row.to, row.to_blk);
  if (f === 'to3') return dx.band(row.to3, row.to3_blk);
  if (f === 'wnp') return row.np1 != null && row.wnp > row.np1 ? 'dx-al' : '';
  if (/_blk$/.test(f) || f === 'grade' || f === 'tr') return 'dx-mu';
  return '';
};
const waiting = () => { const pd = dash.data('period').data; return !dx.ready(pd && pd[0]); };
dx.table('p1-body', 'p1_rows', {
  key: 'code',
  wait: waiting,
  rowClass: (row) => (row.level === 'all' ? 'dx-tot' : ''),
  before: (rows) => ({max: Math.max(1, ...rows.filter((r) => r.level !== 'all').map((r) => r.s0))}),
  cell: (f, row, td, ctx) => {
    if (row.level === 'all') return f === 'rank' || /_blk$/.test(f) ? 'dx-mu' : '';
    if (f === 's0') { td.style.setProperty('--dx-w', Math.round((row.s0 / ctx.max) * 100) + '%'); return 'dx-bar'; }
    if (f === 'k0') return 'dx-jump';
    if (f === 'wnp') return ('dx-wjump ' + (flag(f, row) || '')).trim();
    if (f === 'rank') return row.rank <= 10 ? 'dx-top' : 'dx-mu';
    return flag(f, row);
  },
});
dx.table('p1-tr', 'p1_tr', {key: 'key', wait: waiting, rowClass: (row) => (row.level === 'blk' ? 'dx-sub' : row.level === 'all' ? 'dx-tot' : ''), cell: (f, row) => (f === 'k0' ? 'dx-jump' : f === 'wnp' ? ('dx-wjump ' + (flag(f, row) || '')).trim() : flag(f, row))});

})();
