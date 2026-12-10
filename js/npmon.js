// Monitor NP: units sold since 2023 that have no number plate yet, by sale month and model, with a one-page A4 list.
(function () {
  'use strict';
  const AGES = [
    {k: 'a1', th: '≤ 15 วัน', en: '≤15 days', max: 15, c: '#16a34a'},
    {k: 'a2', th: '16–30 วัน', en: '16–30 days', max: 30, c: '#65a30d'},
    {k: 'a3', th: '31–60 วัน', en: '31–60 days', max: 60, c: '#d97706'},
    {k: 'a4', th: '61–90 วัน', en: '61–90 days', max: 90, c: '#ea580c'},
    {k: 'a5', th: '> 90 วัน', en: '>90 days', max: Infinity, c: '#b91c1c'},
  ];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DF = [['n_blk', 'blk'], ['n_tr', 'tr'], ['n_prov', 'province'], ['n_code', 'code']];
  const MF = [['n_mcat', 'mcat'], ['n_pos', 'pos'], ['n_ser', 'ser']];
  const FONT = '"AP HONDA LOOP","AP Honda Loop","Honda Loop",system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Thai",sans-serif';
  Object.assign(dx.defaults, {n_depth: '3', n_grp: 'age'});
  // Years shown with their months: the latest year until the viewer folds or unfolds any.
  const openSet = (v) => { const raw = dash.params().n_open; if (raw != null) return new Set(String(raw).split('|').filter(Boolean)); const ys = v ? v.rows.map((r) => r.y) : []; return new Set(ys.length ? [ys.reduce((a, b) => (a > b ? a : b))] : []); };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const int = (n) => Number(n || 0).toLocaleString('en-US');
  const P = (k) => dx.param(k);

  // ---------- Units: the chunks joined once, each with its age group.
  let U = null, asof = null, meta = null, missing = false;
  const MISSING = 'No unit list in the system yet. An Admin uploads it in System Management → Data update (the last part of the data package).';
  const units = () => {
    if (U) return U;
    const m = dash.data('npu_meta');
    if (m.status === 'error') { missing = true; return null; }
    if (m.status !== 'ok' || !m.data.length) return null;
    meta = m.data[0];
    const n = Number(meta.chunks) || 0, parts = [];
    for (let i = 1; i <= n; i++) { const c = dash.data('npu_' + i); if (c.status === 'error') { missing = true; return null; } if (c.status !== 'ok') return null; parts.push(c.data); }
    asof = new Date(meta.asof_iso + 'T00:00:00');
    const out = [], dayT = new Map();
    for (const rows of parts) for (const r of rows) {
      const d = r.d || '';
      let t = dayT.get(d);
      if (t === undefined) { t = Math.max(0, Math.round((asof - new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8))) / 864e5)); dayT.set(d, t); }
      const age = t;
      out.push({code: r.code, d, y: d.slice(0, 4), ym: d.slice(0, 4) + '-' + d.slice(4, 6), age, ag: AGES.find((a) => age <= a.max).k, mcat: r.mcat || '—', pos: r.pos || '—', ser: r.series || '—', vin: r.vin});
    }
    U = out;
    return U;
  };
  const dealers = () => { const d = dash.data('dealers'); return d.status === 'ok' ? d.data : null; };
  const pickD = (rows, p, upto) => {
    let out = rows;
    upto.forEach(([k, c]) => { const s = dx.pick(p[k]); if (s) out = out.filter((r) => s.has(String(r[c]))); });
    return out;
  };

  // ---------- The units in view, cached on the filters.
  let cache = {key: null};
  const view = () => {
    const u = units(), ds = dealers();
    if (!u || !ds) return null;
    const p = dash.params();
    const key = JSON.stringify([u.length, ds.length, ...DF.map(([k]) => p[k]), ...MF.map(([k]) => p[k]), p.n_age]);
    if (cache.key === key) return cache;
    const dset = new Set(pickD(ds, p, DF).map((r) => r.code));
    const ms = MF.map(([k, c]) => [c, dx.pick(p[k])]);
    const ag = dx.pick(p.n_age);
    const base = u.filter((r) => dset.has(r.code) && ms.every(([c, s]) => !s || s.has(r[c])));
    const rows = ag ? base.filter((r) => ag.has(r.ag)) : base;
    const byAge = Object.fromEntries(AGES.map((a) => [a.k, 0]));
    base.forEach((r) => { byAge[r.ag]++; });
    cache = {key, rows, base, byAge, dset, dn: new Map(ds.map((d) => [d.code, d]))};
    return cache;
  };

  // ---------- Filters: dealers narrow one another, then models.
  DF.forEach(([k, c], i) => dx.multi('nf-' + c, k, ['dealers'], 'ALL', (p) => {
    const rows = pickD(dealers() || [], p, DF.slice(0, i));
    return c === 'code' ? rows.map((x) => [x.code, x.code + ' · ' + x.name]) : dx.uniq(rows, c).map((v) => [v, c === 'tr' ? 'TR ' + v : v]);
  }, ['n_sel', ...DF.slice(i + 1).map(([q]) => q)]));
  MF.forEach(([k, c], i) => dx.multi('nf-' + c, k, ['npu_meta'], 'ALL', (p) => {
    const u = units(); if (!u) return [];
    let rows = u;
    MF.slice(0, i).forEach(([q, f]) => { const s = dx.pick(p[q]); if (s) rows = rows.filter((r) => s.has(r[f])); });
    return [...new Set(rows.map((r) => r[c]))].sort().map((v) => [v, v]);
  }, ['n_sel', ...MF.slice(i + 1).map(([q]) => q)]));

  // ---------- Heading and age chips (a filter too).
  dash.draw('nm-sub', (el) => {
    const v = view();
    el.textContent = v ? 'W/O NP · ' + int(v.rows.length) + ' units · ' + v.dset.size + ' dealers · as of ' + (meta.asof || '') : missing ? 'W/O NP · unit list not uploaded yet' : 'Loading units…';
  });
  dash.draw('nm-ages', (el) => {
    const v = view();
    if (!v) { el.innerHTML = '<span class="nm-load">' + (missing ? '' : 'Loading…') + '</span>'; return; }
    const on = dx.pick(P('n_age'));
    const tot = v.base.length || 1;
    el.innerHTML = AGES.map((a) => '<button type="button" class="nm-age' + (on && on.has(a.k) ? ' on' : '') + (on && !on.has(a.k) ? ' off' : '') + '" data-age="' + a.k + '" style="--ac:' + a.c + '">' +
      '<i></i><span class="nm-al">' + a.th + '</span><b>' + int(v.byAge[a.k]) + '</b><span class="nm-ap">' + Math.round((v.byAge[a.k] / tot) * 100) + '%</span>' +
      '<span class="nm-abar"><span style="width:' + ((v.byAge[a.k] / tot) * 100).toFixed(1) + '%"></span></span></button>').join('') +
      '<div class="nm-avg"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span>Avg</span><b>' +
      (v.rows.length ? Math.round(v.rows.reduce((s, r) => s + r.age, 0) / v.rows.length) : 0) + '</b><span>days</span></div>';
  });

  // ---------- Table: year rows (fold out to months) by main category › position › series.
  const colKey = (r, depth) => (depth === 1 ? r.mcat : depth === 2 ? r.mcat + '\u0001' + r.pos : r.mcat + '\u0001' + r.pos + '\u0001' + r.ser);
  const monthLabel = (ym) => MON[+ym.slice(5) - 1] + ' ' + ym.slice(0, 4);
  dash.draw('nm-table', (el) => {
    const v = view();
    document.querySelectorAll('#np-monitor [data-depth]').forEach((b) => b.classList.toggle('on', b.dataset.depth === P('n_depth')));
    document.querySelectorAll('#np-monitor [data-grp]').forEach((b) => b.classList.toggle('on', b.dataset.grp === P('n_grp')));
    if (!v) { el.innerHTML = '<p class="nm-msg' + (missing ? ' nm-miss' : '') + '">' + (missing ? MISSING : 'Loading units…') + '</p>'; return; }
    const depth = Number(P('n_depth')) || 3, sel = P('n_sel') || '', open = openSet(v);
    const k = JSON.stringify([cache.key, depth, sel, [...open]]);
    if (el.dataset.k === k && el.firstChild) return;
    el.dataset.k = k;
    if (!v.rows.length) { el.innerHTML = '<p class="nm-msg">No W/O NP units for these filters.</p>'; return; }
    // Columns ordered by size within their group.
    const tot = new Map(), mcT = new Map(), cell = new Map(), yT = new Map(), mT = new Map(), cY = new Map(), cM = new Map();
    for (const r of v.rows) {
      const ck = colKey(r, depth);
      tot.set(ck, (tot.get(ck) || 0) + 1); mcT.set(r.mcat, (mcT.get(r.mcat) || 0) + 1);
      cY.set('Y' + r.y + '|' + ck, (cY.get('Y' + r.y + '|' + ck) || 0) + 1); cM.set(r.ym + '|' + ck, (cM.get(r.ym + '|' + ck) || 0) + 1);
      cY.set('Y' + r.y + '|M' + r.mcat, (cY.get('Y' + r.y + '|M' + r.mcat) || 0) + 1); cM.set(r.ym + '|M' + r.mcat, (cM.get(r.ym + '|M' + r.mcat) || 0) + 1);
      yT.set(r.y, (yT.get(r.y) || 0) + 1); mT.set(r.ym, (mT.get(r.ym) || 0) + 1);
    }
    const cols = [...tot.keys()].map((ck) => ({ck, path: ck.split('\u0001')}));
    const sz = (path) => [...tot.entries()].filter(([c]) => c.startsWith(path)).reduce((s, [, n]) => s + n, 0);
    cols.sort((a, b) => { for (let i = 0; i < a.path.length; i++) { if (a.path[i] !== b.path[i]) { const pa = a.path.slice(0, i + 1).join('\u0001'), pb = b.path.slice(0, i + 1).join('\u0001'); return sz(pb) - sz(pa) || pa.localeCompare(pb); } } return 0; });
    const mcats = [...new Set(cols.map((c) => c.path[0]))];
    const max = Math.max(1, ...[...cM.entries()].filter(([k2]) => !k2.includes('|M')).map(([, n]) => n));
    const selR = sel.split('~')[0] || '', selC = sel.split('~')[1] || '';
    // Header rows.
    let h = '<table class="nm-t nm-d' + depth + '"><thead>';
    for (let lv = 0; lv < depth; lv++) {
      h += '<tr class="nm-h' + lv + '">' + (lv === 0 ? '<th class="nm-rh" rowspan="' + depth + '"><span>Year · Month</span></th>' : '');
      mcats.forEach((mc) => {
        const inMc = cols.filter((c) => c.path[0] === mc);
        if (lv === 0) h += '<th colspan="' + (inMc.length + (depth > 1 ? 1 : 0)) + '" class="nm-g0' + (selC === mc ? ' sel' : '') + '" data-col="' + esc(mc) + '">' + esc(mc) + '</th>';
        else {
          let run = null; const flush = () => { if (run) { h += '<th colspan="' + run.n + '" class="nm-g' + lv + (selC === run.k ? ' sel' : '') + '" data-col="' + esc(run.k) + '"' + (lv === depth - 1 ? '' : '') + '>' + esc(run.l) + '</th>'; run = null; } };
          inMc.forEach((c) => { const kk = c.path.slice(0, lv + 1).join('\u0001'); if (run && run.k === kk) run.n++; else { flush(); run = {k: kk, n: 1, l: c.path[lv]}; } });
          flush();
          if (lv === 1) h += '<th rowspan="' + (depth - 1) + '" class="nm-sub" data-col="' + esc(mc) + '">Σ ' + esc(mc) + '</th>';
        }
      });
      if (lv === 0) h += '<th rowspan="' + depth + '" class="nm-tot' + (selC === '' && selR === '' ? '' : '') + '" data-col="">Total</th>';
      h += '</tr>';
    }
    h += '</thead><tbody>';
    const cellTd = (rk, c, map, cls) => {
      const n = map.get(rk + '|' + c.ck) || 0, a = n / max;
      const isSel = selR === rk && selC === c.ck;
      return '<td class="nm-c' + (cls || '') + (isSel ? ' sel' : '') + '" data-r="' + rk + '" data-c="' + esc(c.ck) + '"' + (n && !cls ? ' style="--h:' + Math.min(1, a).toFixed(3) + '"' : '') + '>' + (n ? int(n) : '') + '</td>';
    };
    const line = (rk, label, map, totN, cls, toggle) => {
      let t = '<tr class="' + cls + '"><th class="nm-rl' + (selR === rk && !selC ? ' sel' : '') + '" data-r="' + rk + '"><div class="nm-rlw">' + (toggle || '') + '<span>' + label + '</span></div></th>';
      mcats.forEach((mc) => {
        cols.filter((c) => c.path[0] === mc).forEach((c) => { t += cellTd(rk, c, map, cls === 'nm-yr' ? ' nm-yc' : ''); });
        if (depth > 1) { const n = map.get(rk + '|M' + mc) || 0; t += '<td class="nm-c nm-sub' + (selR === rk && selC === mc ? ' sel' : '') + '" data-r="' + rk + '" data-c="' + esc(mc) + '">' + (n ? int(n) : '') + '</td>'; }
      });
      return t + '<td class="nm-c nm-tot' + (selR === rk && !selC ? ' sel' : '') + '" data-r="' + rk + '" data-c="">' + int(totN) + '</td></tr>';
    };
    const years = [...yT.keys()].sort().reverse();
    for (const y of years) {
      const isOpen = open.has(y);
      h += line('Y' + y, y, cY, yT.get(y), 'nm-yr' + (isOpen ? ' open' : ''), '<button type="button" class="nm-tg" data-y="' + y + '" aria-expanded="' + isOpen + '" title="' + (isOpen ? 'Collapse' : 'Expand') + '"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>');
      if (isOpen) [...mT.keys()].filter((m) => m.startsWith(y)).sort().reverse().forEach((ym) => { h += line(ym, monthLabel(ym), cM, mT.get(ym), 'nm-mo'); });
    }
    // Grand total.
    const gT = new Map();
    for (const [kk, n] of cY) { const c = kk.slice(kk.indexOf('|') + 1); gT.set('|' + c, (gT.get('|' + c) || 0) + n); }
    h += line('', 'Total', gT, v.rows.length, 'nm-gt');
    el.innerHTML = h + '</tbody></table>';
    el.querySelectorAll('thead tr').forEach((tr) => { const t = tr.offsetTop + 'px'; tr.querySelectorAll('th').forEach((th) => { th.style.top = t; }); });
  });
  const rowMatch = (r, rk) => (!rk ? true : rk[0] === 'Y' ? r.y === rk.slice(1) : r.ym === rk);
  const colMatch = (r, ck) => {
    if (!ck) return true;
    const p = ck.split('\u0001');
    return r.mcat === p[0] && (p.length < 2 || r.pos === p[1]) && (p.length < 3 || r.ser === p[2]);
  };

  // ---------- Clicks: toggles, cells, columns, rows.
  document.addEventListener('click', (e) => {
    const root = e.target.closest && e.target.closest('#np-monitor');
    if (!root) return;
    const tg = e.target.closest('.nm-tg');
    if (tg) { const o = openSet(view()); o.has(tg.dataset.y) ? o.delete(tg.dataset.y) : o.add(tg.dataset.y); dash.setParams({n_open: [...o].join('|')}); return; }
    const rows = e.target.closest('[data-rows]');
    if (rows) { const v = view(); dash.setParams({n_open: rows.dataset.rows === 'open' && v ? [...new Set(v.rows.map((r) => r.y))].join('|') : ''}); return; }
    const dp = e.target.closest('[data-depth]');
    if (dp) { dash.setParams({n_depth: dp.dataset.depth, n_sel: ''}); return; }
    const gp = e.target.closest('[data-grp]');
    if (gp) { dash.setParams({n_grp: gp.dataset.grp}); return; }
    const age = e.target.closest('[data-age]');
    if (age) { const s = dx.pick(P('n_age')) || new Set(); s.has(age.dataset.age) ? s.delete(age.dataset.age) : s.add(age.dataset.age); dash.setParams({n_age: [...s].join('|'), n_sel: ''}); return; }
    if (e.target.closest('#nm-clear')) { const o = {n_sel: '', n_age: ''}; [...DF, ...MF].forEach(([k]) => { o[k] = ''; }); dash.setParams(o); return; }
    if (e.target.closest('#nm-export')) { exportPng(); return; }
    if (e.target.closest('#nm-back')) { dx.openTab('sort-by-code', true); return; }
    const c = e.target.closest('td.nm-c, th.nm-rl, th[data-col]');
    if (c && c.closest('.nm-t')) {
      const rk = c.dataset.r != null ? (c.closest('tr').classList.contains('nm-gt') ? '' : c.dataset.r) : '';
      const ck = c.dataset.c != null ? c.dataset.c : c.dataset.col != null ? c.dataset.col : '';
      const next = rk + '~' + ck;
      dash.setParams({n_sel: P('n_sel') === next || next === '~' ? '' : next});
    }
  });

  // ---------- A4: the units of the selection on one page, sized to fit.
  const dmy = (d) => d.slice(6, 8) + '/' + d.slice(4, 6) + '/' + d.slice(0, 4);
  const selection = () => {
    const v = view();
    if (!v) return null;
    const sel = P('n_sel') || '', rk = sel.split('~')[0] || '', ck = sel.split('~')[1] || '';
    const rows = v.rows.filter((r) => rowMatch(r, rk) && colMatch(r, ck)).sort((a, b) => b.age - a.age || a.code.localeCompare(b.code) || a.vin.localeCompare(b.vin));
    return {rows, rk, ck, v};
  };
  const describe = (s) => {
    const p = dash.params(), bits = [];
    const codes = dx.pick(p.n_code);
    const dl = codes && codes.size === 1 ? s.v.dn.get([...codes][0]) : null;
    if (dl) bits.push(dl.code + ' ' + dl.name, 'BLK ' + dl.blk, 'TR ' + dl.tr, dl.province);
    else {
      [['n_blk', 'BLK '], ['n_tr', 'TR '], ['n_prov', '']].forEach(([k, pre]) => { const x = dx.pick(p[k]); if (x) bits.push(pre + [...x].join(', ')); });
      if (codes) bits.push(codes.size + ' dealers');
      if (!bits.length) bits.push('All dealers');
    }
    MF.forEach(([k]) => { const x = dx.pick(p[k]); if (x) bits.push([...x].join(', ')); });
    if (s.rk) bits.push(s.rk[0] === 'Y' ? s.rk.slice(1) : monthLabel(s.rk));
    if (s.ck) bits.push(s.ck.split('\u0001').join(' › '));
    const ag = dx.pick(p.n_age);
    if (ag) bits.push(AGES.filter((a) => ag.has(a.k)).map((a) => a.th).join(', '));
    return bits;
  };
  const W = 1240, H = 1754, M = 72;
  const draw = (cv, scale) => {
    const s = selection();
    const ctx = cv.getContext('2d');
    cv.width = W * scale; cv.height = H * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic';
    const F = (sz, w) => (w || 400) + ' ' + sz + 'px ' + FONT;
    // Header.
    ctx.fillStyle = '#cc0000'; ctx.fillRect(M, M - 6, 56, 6);
    ctx.fillStyle = '#0f172a'; ctx.font = F(34, 700); ctx.fillText('W/O NP · Unit list', M, M + 40);
    ctx.font = F(17); ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right'; ctx.fillText('As of ' + ((meta && meta.asof) || ''), W - M, M + 40); ctx.textAlign = 'left';
    if (!s) { ctx.fillText(missing ? 'No unit list uploaded yet.' : 'Loading…', M, M + 90); return; }
    const desc = describe(s).join('  ·  ');
    ctx.font = F(19, 600); ctx.fillStyle = '#334155';
    let line1 = desc; while (ctx.measureText(line1).width > W - 2 * M && line1.length > 4) line1 = line1.slice(0, -2);
    ctx.fillText(line1 === desc ? desc : line1 + '…', M, M + 76);
    // Age summary chips.
    let x = M; const y0 = M + 100;
    ctx.font = F(16, 600);
    const cnt = Object.fromEntries(AGES.map((a) => [a.k, 0])); s.rows.forEach((r) => { cnt[r.ag]++; });
    const totalTxt = int(s.rows.length) + ' units';
    ctx.fillStyle = '#0f172a'; ctx.font = F(22, 700); ctx.fillText(totalTxt, x, y0 + 24); x += ctx.measureText(totalTxt).width + 28;
    ctx.font = F(16, 600);
    AGES.forEach((a) => {
      if (!cnt[a.k]) return;
      ctx.fillStyle = a.c; ctx.beginPath(); ctx.arc(x + 7, y0 + 18, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#334155'; const t = a.th + '  ' + int(cnt[a.k]); ctx.fillText(t, x + 20, y0 + 24); x += ctx.measureText(t).width + 44;
    });
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M, y0 + 46); ctx.lineTo(W - M, y0 + 46); ctx.stroke();
    // Footer.
    const fy = H - M + 30;
    ctx.beginPath(); ctx.moveTo(M, H - M); ctx.lineTo(W - M, H - M); ctx.stroke();
    ctx.font = F(15); ctx.fillStyle = '#94a3b8';
    ctx.fillText('Honda Thailand · Dealer Sales & Stock · Monitor NP', M, fy);
    ctx.textAlign = 'right'; const now = new Date();
    ctx.fillText('Printed ' + now.getDate() + ' ' + MON[now.getMonth()] + ' ' + now.getFullYear() + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + '  ·  Page 1 / 1', W - M, fy); ctx.textAlign = 'left';
    // Body: groups, laid out in columns; the largest type that fits one page.
    const top = y0 + 70, bottom = H - M - 24, bw = W - 2 * M, bh = bottom - top;
    if (!s.rows.length) { ctx.font = F(20); ctx.fillStyle = '#64748b'; ctx.fillText('No units in this selection.', M, top + 30); return; }
    const byAge = P('n_grp') !== 'series';
    const multi = new Set(s.rows.map((r) => r.code)).size > 1;
    const groups = [];
    if (byAge) AGES.forEach((a) => { const r = s.rows.filter((u) => u.ag === a.k); if (r.length) groups.push({t: a.th, c: a.c, rows: r}); });
    else {
      const m = new Map(); s.rows.forEach((u) => { if (!m.has(u.ser)) m.set(u.ser, []); m.get(u.ser).push(u); });
      [...m.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).forEach(([k2, r]) => groups.push({t: k2, c: '#334155', rows: r}));
    }
    // Each unit's cells: by age = [dealer] series, VIN, date; by series = [dealer] VIN, date, days.
    const cellsOf = (u) => (byAge ? [...(multi ? [u.code] : []), u.ser, u.vin, dmy(u.d)] : [...(multi ? [u.code] : []), u.vin, dmy(u.d), u.age + ' d']);
    const sample = s.rows.reduce((a, u) => (u.ser.length > a.ser.length ? u : a), s.rows[0]);
    const lines = groups.reduce((n, g) => n + g.rows.length + 2, 0);
    let fit = null;
    for (let f = 26; f >= 6; f -= 0.5) {
      // Each column as wide as its widest entry, in the weight it is drawn in (VINs bold, days bold).
      const vi = cellsOf(sample).length - (byAge ? 2 : 3);
      const widths = cellsOf(sample).map((_, j) => {
        ctx.font = F(f, j === vi ? 600 : !byAge && j === cellsOf(sample).length - 1 ? 700 : 400);
        return Math.max(...s.rows.slice(0, 400).map((u) => ctx.measureText(cellsOf(u)[j]).width), j === vi ? ctx.measureText('MLHJA1406R5298925').width : 0) + f * 0.9;
      });
      const colW = widths.reduce((a, b) => a + b, 0) + f * 1.6, lh = f * 1.42;
      const cols = Math.max(1, Math.floor((bw + f * 1.6) / colW)), per = Math.floor(bh / lh);
      if (cols * per >= lines + cols) { fit = {f, lh, cols, per, colW: (bw - (cols - 1) * f * 1.6) / cols, widths, gap: f * 1.6}; break; }
    }
    if (!fit) {
      ctx.font = F(22, 600); ctx.fillStyle = '#b91c1c';
      ctx.fillText(int(s.rows.length) + ' units do not fit one A4 page.', M, top + 34);
      ctx.font = F(18); ctx.fillStyle = '#475569';
      ctx.fillText('Pick one dealer, a month, a series or a day range in the table to list the units.', M, top + 70);
      ctx.fillText('Summary of this selection:', M, top + 120);
      groups.slice(0, 40).forEach((g, i) => { const yy = top + 160 + i * 30; ctx.fillStyle = g.c; ctx.fillRect(M, yy - 14, 10, 14); ctx.fillStyle = '#0f172a'; ctx.fillText(g.t, M + 22, yy); ctx.textAlign = 'right'; ctx.fillText(int(g.rows.length), M + 520, yy); ctx.textAlign = 'left'; });
      return;
    }
    let col = 0, row = 0;
    const X = () => M + col * (fit.colW + fit.gap), Y = () => top + (row + 1) * fit.lh;
    const next = (need) => { if (row + need > fit.per) { col++; row = 0; } };
    groups.forEach((g, gi) => {
      if (gi && row) { row += 0.5; }
      next(2);
      ctx.fillStyle = g.c; ctx.fillRect(X(), Y() - fit.f * 0.8, fit.f * 0.32, fit.f * 0.95);
      ctx.font = F(fit.f, 700); ctx.fillStyle = '#0f172a'; ctx.fillText(g.t, X() + fit.f * 0.6, Y());
      ctx.font = F(fit.f, 600); ctx.fillStyle = '#64748b'; ctx.textAlign = 'right'; ctx.fillText(int(g.rows.length), X() + fit.colW - fit.f * 0.4, Y()); ctx.textAlign = 'left';
      row++;
      g.rows.forEach((u, i) => {
        next(1);
        if (i % 2 === 0) { ctx.fillStyle = '#f8fafc'; ctx.fillRect(X(), Y() - fit.f * 1.05, fit.colW, fit.lh); }
        let xx = X() + fit.f * 0.6;
        ctx.font = F(fit.f);
        cellsOf(u).forEach((t, j, arr) => {
          const isVin = t === u.vin, isLast = j === arr.length - 1;
          ctx.fillStyle = isVin ? '#0f172a' : '#475569';
          ctx.font = F(fit.f, isVin ? 600 : 400);
          if (isLast && !byAge) { ctx.fillStyle = AGES.find((a) => a.k === u.ag).c; ctx.font = F(fit.f, 700); }
          ctx.fillText(t, xx, Y());
          xx += fit.widths[j];
        });
        row++;
      });
    });
  };
  // The A4 card is as wide as an A4 page of the height left on screen.
  const fitA4 = () => {
    const body = document.querySelector('#np-monitor .nm-body'), card = document.querySelector('#np-monitor .nm-acard');
    if (!body || !card || !body.clientHeight) return;
    if (getComputedStyle(body).gridTemplateColumns.split(' ').length < 2) { card.style.removeProperty('--nm-aw'); return; }
    card.style.setProperty('--nm-aw', Math.max(260, Math.round((body.clientHeight - 70) * 0.7071) + 22) + 'px');
  };
  window.addEventListener('resize', fitA4);
  dash.draw('nm-a4', (el) => {
    fitA4();
    const cv = el.querySelector('canvas');
    const k = JSON.stringify([cache.key, P('n_sel'), P('n_grp'), !!U, missing]);
    if (cv.dataset.k === k) return;
    cv.dataset.k = k;
    draw(cv, 1);
  });
  const exportPng = () => {
    const cv = document.createElement('canvas');
    draw(cv, 2);
    const s = selection(), d = s ? describe(s)[0].replace(/[^\w฀-๿ -]+/g, '').trim().slice(0, 40) : '';
    const name = 'W-O NP ' + (d || 'All') + ' ' + ((meta && meta.asof_iso) || '') + '.png';
    cv.toBlob((b) => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    }, 'image/png');
  };

  // ---------- From Summary: double-tap a W/O NP cell to open its units here.
  let last = null;
  const go = (td) => {
    const tr = td.closest('tr'), table = td.closest('table');
    if (!tr || !table) return;
    const key = decodeURIComponent(tr.dataset.key || ''), src = table.dataset.source, p = dash.params(), ds = dealers() || [];
    const set = {n_blk: '', n_tr: '', n_prov: '', n_code: '', n_sel: '', n_age: '', n_mcat: p.mcat || '', n_pos: p.pos || '', n_ser: ''};
    if (src === 'p1_rows') { const d = ds.find((x) => x.code === key); set.n_code = key; if (d) { set.n_blk = d.blk; set.n_tr = d.tr; set.n_prov = d.province; } }
    else if (/^TR /.test(key)) { const t = key.slice(3), d = ds.find((x) => x.tr === t); set.n_tr = t; if (d) set.n_blk = d.blk; }
    else if (/^BLK .+ total$/.test(key)) set.n_blk = key.slice(4, -6);
    else { set.n_blk = p.blk || ''; set.n_tr = p.tr || ''; set.n_prov = p.prov || ''; }
    dash.setParams(set);
    dx.openTab('np-monitor', true);
    const b = document.getElementById('nm-back'); if (b) b.hidden = false;
    window.scrollTo(0, 0);
  };
  document.addEventListener('click', (e) => {
    const td = e.target.closest && e.target.closest('td.dx-wjump');
    if (!td) { last = null; return; }
    const now = Date.now();
    if (last && last.td === td && now - last.t < 450) { last = null; go(td); } else last = {td, t: now};
  });
  // Fetch the unit list quietly a little after the dashboard opens, so the page is ready when it is opened.
  setTimeout(() => { try { units(); } catch (e) { /* not ready */ } }, 6000);
  window.NPMON = {open() {}};
})();
