// Assistant Free stock (Admin): spread a free-stock quota per Model Code · Type · Color over the dealers of the TRs chosen,
// by sales need and target gap, never over the quota given. Plans are kept in Firestore (config/fsplan_*).
(function () {
  'use strict';
  const APP = window.APP, db = APP.db, TS = APP.TS;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const int = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
  const dec = (n, d) => (Number(n) || 0).toFixed(d == null ? 1 : d);
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) + '%' : '–');
  const P = (k) => dx.param(k);
  const DF = [['f_blk', 'blk'], ['f_tr', 'tr'], ['f_prov', 'province']];
  Object.assign(dx.defaults, {f_n: '3', f_w: '70', f_cov: '1', f_fill: '1', f_rows: 'dealer'});
  const KEY = (mc, mt, col) => [mc, mt, col].map((x) => String(x || '').trim().toUpperCase()).join('|');

  // ---------- Quota list and hand edits: kept on this device at once, and in Firestore (config/fsquota) a moment later.
  let Q = [], OV = new Map(), qLoaded = false, qTimer = null;
  try { const s = JSON.parse(localStorage.getItem('dls-fsq') || 'null'); if (s) { Q = s.q || []; OV = new Map(s.ov || []); } } catch (e) { /* private mode */ }
  const persist = (remote) => {
    try { localStorage.setItem('dls-fsq', JSON.stringify({q: Q, ov: [...OV]})); } catch (e) { /* private mode */ }
    if (remote === false) return;
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { db.doc('config/fsquota').set({q: Q, ov: [...OV].map(([k, v]) => ({k, v})), at: TS(), by: APP.profile.user}).catch((e) => console.warn('fsquota', e.message)); }, 800);
  };
  const loadRemote = async () => {
    if (qLoaded) return; qLoaded = true;
    try {
      const s = await db.doc('config/fsquota').get();
      if (s.exists && !Q.length) { const d = s.data(); Q = d.q || []; OV = new Map((d.ov || []).map((x) => [x.k, x.v])); persist(false); dash.refresh(); }
    } catch (e) { console.warn('fsquota', e.message); }
  };
  const changed = () => { persist(); dash.refresh(); };

  // ---------- Data: dealers, SKUs, targets, the months needed.
  const ok = (id) => { const d = dash.data(id); return d.status === 'ok' ? d.data : d.status === 'error' ? false : null; };
  const mid = (ym) => 'm_' + ym.replace('-', '_');
  let cache = {key: null};
  const base = () => {
    const dl = ok('dealers'), sk = ok('skus'), ms = ok('months'), as = ok('asof');
    if (!dl || !sk || !ms || !as) return null;
    const tg = ok('dtg');
    const a = as[0] || {}, cur = a.m0 || ms[ms.length - 1].ym;
    const all = ms.map((m) => m.ym).filter((ym) => ym <= cur).sort();
    const N = Math.max(1, Math.min(12, Number(P('f_n')) || 3));
    const prev = all.filter((ym) => ym < cur).slice(-N);
    const ytd = all.filter((ym) => ym.slice(0, 4) === cur.slice(0, 4));
    const need = [...new Set([...prev, ...ytd])];
    const got = {};
    for (const ym of need) { const r = ok(mid(ym)); if (r === null) return null; got[ym] = r || []; }
    return {dl, sk, tg: tg || [], tgMissing: tg === false, a, cur, prev, ytd, got, N};
  };
  const ymMonth = (ym) => Number(ym.slice(6));

  // Selected dealers in the TRs chosen (BLK and Province narrow the list).
  const pickD = (rows, p, upto) => {
    let out = rows;
    upto.forEach(([k, c]) => { const s = dx.pick(p[k]); if (s) out = out.filter((r) => s.has(String(r[c]))); });
    return out;
  };

  // ---------- Whole-number shares: floor, then the largest remainders.
  const apportion = (w, n) => {
    const out = new Array(w.length).fill(0), tot = w.reduce((s, x) => s + Math.max(0, x), 0);
    if (n <= 0 || !w.length) return out;
    const ws = tot > 0 ? w.map((x) => Math.max(0, x)) : w.map(() => 1), T = tot > 0 ? tot : w.length;
    let used = 0;
    const rem = ws.map((x, i) => { const v = (x / T) * n, f = Math.floor(v); out[i] = f; used += f; return [v - f, x, i]; });
    rem.sort((a, b) => b[0] - a[0] || b[1] - a[1] || a[2] - b[2]);
    for (let j = 0; used < n; j++, used++) out[rem[j % rem.length][2]]++;
    return out;
  };

  // ---------- The plan: every figure the table shows.
  const plan = () => {
    const b = base();
    if (!b) return null;
    const p = dash.params();
    const trs = dx.pick(p.f_tr);
    const w = Math.max(0, Math.min(100, Number(P('f_w')))) / 100, cov = Math.max(0, Number(P('f_cov')) || 0), fill = P('f_fill') === '1';
    const key = JSON.stringify([b.cur, b.N, b.dl.length, b.tg.length, p.f_blk, p.f_tr, p.f_prov, w, cov, fill, Q, [...OV]]);
    if (cache.key === key) return cache;
    const ds = trs ? pickD(b.dl, p, DF) : [];
    const codes = new Set(ds.map((d) => d.code));
    const skK = new Map(b.sk.map((s) => [String(s.sku), KEY(s.model_code, s.model_type, s.color)]));
    const skInfo = new Map();
    b.sk.forEach((s) => { const k = KEY(s.model_code, s.model_type, s.color); if (!skInfo.has(k)) skInfo.set(k, s); });
    // Quota rows merged by key; the order the user gave.
    const qmap = new Map();
    Q.forEach((q) => { const k = KEY(q.mc, q.mt, q.col); if (!q.mc) return; const o = qmap.get(k) || {k, mc: String(q.mc).trim().toUpperCase(), mt: String(q.mt || '').trim().toUpperCase(), col: String(q.col || '').trim().toUpperCase(), qty: 0}; o.qty += Math.max(0, Math.round(Number(q.qty) || 0)); qmap.set(k, o); });
    const qs = [...qmap.values()].map((q) => ({...q, info: skInfo.get(q.k) || null}));
    const qk = new Set(qs.map((q) => q.k));
    // Per dealer and per dealer × quota key.
    const D = new Map(ds.map((d) => [d.code, {d, avg: 0, ds0: 0, qnAcc: 0, qn0: 0, tgAcc: 0, tg0: 0, k0: 0, qb0: 0, by: new Map()}]));
    const cell = (x, k) => { let c = x.by.get(k); if (!c) { c = {avg: 0, ds0: 0, k0: 0, qb0: 0}; x.by.set(k, c); } return c; };
    for (const ym of b.prev) for (const r of b.got[ym]) {
      const x = D.get(r.code); if (!x) continue;
      const v = (Number(r.ds) || 0) / b.prev.length; x.avg += v;
      const k = skK.get(String(r.sku)); if (qk.has(k)) cell(x, k).avg += v;
    }
    for (const ym of b.ytd) for (const r of b.got[ym]) {
      const x = D.get(r.code); if (!x) continue;
      const qn = Number(r.qn) || 0; x.qnAcc += qn;
      if (ym === b.cur) {
        x.qn0 += qn; x.ds0 += Number(r.ds) || 0; x.k0 += Number(r.k) || 0; x.qb0 += Number(r.qb) || 0;
        const k = skK.get(String(r.sku));
        if (qk.has(k)) { const c = cell(x, k); c.ds0 += Number(r.ds) || 0; c.k0 += Number(r.k) || 0; c.qb0 += Number(r.qb) || 0; }
      }
    }
    const mNow = ymMonth(b.cur), tgBy = new Map(b.tg.map((t) => [t.code, t]));
    const sd = Math.max(1, Number(b.a.sales_day) || 1), dim = Number(b.a.days_in_month) || 30, rr = (n) => (n / sd) * dim;
    for (const x of D.values()) {
      const t = tgBy.get(x.d.code);
      if (t) { for (let m = 1; m <= mNow; m++) x.tgAcc += Number(t['t' + String(m).padStart(2, '0')]) || 0; x.tg0 = Number(t['t' + String(mNow).padStart(2, '0')]) || 0; }
      x.dem = (x.avg + rr(x.ds0)) / 2;
      x.gap = Math.max(0, x.tgAcc - x.qnAcc);
    }
    // Recommended fill per quota key.
    const rows = [...D.values()];
    const alloc = new Map(), why = new Map();
    for (const q of qs) {
      const parts = rows.map((x) => {
        const c = x.by.get(q.k) || {avg: 0, ds0: 0, k0: 0, qb0: 0};
        const dem = (c.avg + rr(c.ds0)) / 2;
        const sNeed = Math.max(0, dem * cov - (c.k0 + c.qb0));
        const share = x.avg > 0 ? c.avg / x.avg : x.ds0 > 0 ? c.ds0 / x.ds0 : 0;
        const tNeed = x.gap * share;
        const need = w * sNeed + (1 - w) * tNeed;
        why.set(x.d.code + '|' + q.k, {avg: c.avg, rr: rr(c.ds0), k0: c.k0, qb0: c.qb0, dem, sNeed, tNeed, need});
        return {x, dem, need};
      });
      const fixed = parts.filter((r) => OV.has(r.x.d.code + '|' + q.k));
      const sumFix = fixed.reduce((s, r) => s + OV.get(r.x.d.code + '|' + q.k), 0);
      const free = parts.filter((r) => !OV.has(r.x.d.code + '|' + q.k));
      const R = Math.max(0, q.qty - sumFix);
      const totNeed = free.reduce((s, r) => s + r.need, 0);
      let a = free.map(() => 0);
      if (free.length && R > 0) {
        if (totNeed >= R) a = apportion(free.map((r) => r.need), R);
        else {
          a = apportion(free.map((r) => r.need), Math.min(R, Math.round(totNeed)));
          const left = R - a.reduce((s, v) => s + v, 0);
          if (fill && left > 0) {
            let wt = free.map((r) => r.dem);
            if (!wt.some((v) => v > 0)) wt = free.map((r) => r.x.dem);
            apportion(wt, left).forEach((v, i) => { a[i] += v; });
          }
        }
      }
      free.forEach((r, i) => { if (a[i]) alloc.set(r.x.d.code + '|' + q.k, a[i]); });
      fixed.forEach((r) => { const v = OV.get(r.x.d.code + '|' + q.k); if (v) alloc.set(r.x.d.code + '|' + q.k, v); });
      q.used = [...rows].reduce((s, x) => s + (alloc.get(x.d.code + '|' + q.k) || 0), 0);
      q.need = parts.reduce((s, r) => s + r.need, 0);
    }
    rows.forEach((x) => { x.fill = qs.reduce((s, q) => s + (alloc.get(x.d.code + '|' + q.k) || 0), 0); });
    const ord = (x) => [x.d.blk, String(x.d.tr).padStart(5, '0'), x.d.code].join('|');
    rows.sort((a, c) => (ord(a) < ord(c) ? -1 : 1));
    cache = {key, b, trs, rows, qs, alloc, why, w, cov, fill, N: b.N, cur: b.cur};
    return cache;
  };

  // ---------- Filters.
  DF.forEach(([k, c], i) => dx.multi('ff-' + c, k, ['dealers'], c === 'tr' ? 'เลือก TR' : 'ALL', (p) => {
    const rows = pickD(ok('dealers') || [], p, DF.slice(0, i));
    return dx.uniq(rows, c).map((v) => [v, c === 'tr' ? 'TR ' + v : v]);
  }, DF.slice(i + 1).map(([q]) => q)));

  // ---------- Heading, KPIs, note.
  const curLabel = (ym) => (ym ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][ymMonth(ym) - 1] + ' ' + ym.slice(0, 4) : '');
  dash.draw('fs-sub', (el) => {
    loadRemote();
    const v = plan();
    el.textContent = v ? 'เดือน ' + curLabel(v.cur) + ' · DLS avg ' + v.N + ' เดือน (' + curLabel(v.b.prev[0]) + (v.N > 1 ? ' – ' + curLabel(v.b.prev[v.b.prev.length - 1]) : '') + ') · DLS ' + (v.b.a.sales_day || '') + ' วัน · STK ' + (v.b.a.stock_day || '') + ' ' + curLabel(v.cur) : 'Loading…';
  });
  dash.draw('fs-kpis', (el) => {
    const v = plan();
    // Controls follow the parameters.
    const n = $('fs-n'); if (n && !n.options.length) n.innerHTML = Array.from({length: 12}, (_, i) => '<option value="' + (i + 1) + '">' + (i + 1) + ' เดือน</option>').join('');
    if (n) n.value = P('f_n');
    const w = $('fs-w'); if (w && document.activeElement !== w) w.value = P('f_w');
    const wl = $('fs-wl'); if (wl) wl.textContent = 'ยอดขาย ' + P('f_w') + '% · Target ' + (100 - Number(P('f_w'))) + '%';
    const cv = $('fs-cov'); if (cv && document.activeElement !== cv) cv.value = P('f_cov');
    const fl = $('fs-fill'); if (fl) fl.checked = P('f_fill') === '1';
    document.querySelectorAll('#free-stock [data-fsrows]').forEach((b) => b.classList.toggle('on', b.dataset.fsrows === P('f_rows')));
    if (!v) { el.innerHTML = ''; return; }
    const qt = v.qs.reduce((s, q) => s + q.qty, 0), used = v.qs.reduce((s, q) => s + q.used, 0);
    const sum = (f) => v.rows.reduce((s, x) => s + x[f], 0);
    const tgA = sum('tgAcc'), qA = sum('qnAcc'), tg0 = sum('tg0'), qn0 = sum('qn0');
    const k = (ic, lab, val, sub, cls) => '<div class="fs-kpi' + (cls ? ' ' + cls : '') + '"><span class="fs-ki">' + ic + '</span><div><span class="fs-kl">' + lab + '</span><b>' + val + '</b><span class="fs-ks">' + sub + '</span></div></div>';
    el.innerHTML =
      k('<svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7"/></svg>', 'Free stock', int(qt), v.qs.length + ' รุ่น/สี', '') +
      k('<svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg>', 'เติมแล้ว', int(used), qt ? (qt - used ? 'เหลือ ' + int(qt - used) : 'ครบโควต้า') : '–', used > qt ? 'bad' : qt && used === qt ? 'good' : '') +
      k('<svg viewBox="0 0 24 24"><path d="M3 21V9l9-5 9 5v12"/></svg>', 'ดีลเลอร์', int(v.rows.length), v.trs ? 'TR ' + [...v.trs].join(', ') : 'ยังไม่เลือก TR', v.trs ? '' : 'warn') +
      k('<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/></svg>', 'Quota accum / Year TG', pct(qA, tgA) + ' → ' + pct(qA + used, tgA), int(qA) + ' → ' + int(qA + used) + ' / ' + int(tgA), '') +
      k('<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>', 'Quota ' + curLabel(v.cur) + ' / Month TG', pct(qn0, tg0) + ' → ' + pct(qn0 + used, tg0), int(qn0) + ' → ' + int(qn0 + used) + ' / ' + int(tg0), '');
  });
  dash.draw('fs-note', (el) => {
    const v = plan();
    el.textContent = !v ? '' : v.b.tgMissing ? '· ยังไม่มีข้อมูล Target (อัปโหลด dtg)' : OV.size ? '· แก้เอง ' + OV.size + ' ช่อง' : '';
  });

  // ---------- Quota list (left card).
  let skuLists = null;
  const lists = (sk) => {
    if (skuLists && skuLists.n === sk.length) return skuLists;
    const mc = new Map();
    sk.forEach((s) => { const k = s.model_code; if (!mc.has(k)) mc.set(k, {name: s.model_name, types: new Set(), cols: new Set()}); mc.get(k).types.add(s.model_type); mc.get(k).cols.add(s.color); });
    skuLists = {n: sk.length, mc};
    return skuLists;
  };
  dash.draw('fs-quota', (el) => {
    const sk = ok('skus');
    if (!sk) { el.innerHTML = '<p class="fs-msg">Loading…</p>'; return; }
    const v = plan(), L = lists(sk);
    const k = JSON.stringify([Q, v ? v.qs.map((q) => q.used) : null, sk.length]);
    if (el.dataset.k === k && el.firstChild) return;
    if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    el.dataset.k = k;
    const known = new Set(sk.map((s) => KEY(s.model_code, s.model_type, s.color)));
    const usedBy = new Map(v ? v.qs.map((q) => [q.k, q.used]) : []);
    let h = '<datalist id="fs-dl-mc">' + [...L.mc.keys()].sort().map((m) => '<option value="' + esc(m) + '">' + esc(L.mc.get(m).name) + '</option>').join('') + '</datalist>';
    h += '<table class="fs-q"><thead><tr><th>Model Code</th><th>Type</th><th>Color</th><th class="r">จำนวน</th><th class="r">เติม</th><th></th></tr></thead><tbody>';
    Q.forEach((q, i) => {
      const mc = String(q.mc || '').toUpperCase(), info = L.mc.get(mc);
      const kk = KEY(q.mc, q.mt, q.col), bad = q.mc && !known.has(kk);
      const u = usedBy.get(kk) || 0;
      h += '<tr' + (bad ? ' class="bad" title="ไม่พบ Model Code · Type · Color นี้ในระบบ: แนะนำตามยอดขายรวมของดีลเลอร์แทน"' : '') + '>' +
        '<td><input data-qi="' + i + '" data-qf="mc" list="fs-dl-mc" value="' + esc(q.mc || '') + '" placeholder="Model code"><small>' + esc(info ? info.name : '') + '</small></td>' +
        '<td><input data-qi="' + i + '" data-qf="mt" list="fs-dl-mt' + i + '" value="' + esc(q.mt || '') + '" class="s"><datalist id="fs-dl-mt' + i + '">' + (info ? [...info.types].sort().map((t) => '<option value="' + esc(t) + '">').join('') : '') + '</datalist></td>' +
        '<td><input data-qi="' + i + '" data-qf="col" list="fs-dl-col' + i + '" value="' + esc(q.col || '') + '" class="s"><datalist id="fs-dl-col' + i + '">' + (info ? [...new Set(sk.filter((s) => s.model_code === mc && (!q.mt || s.model_type === String(q.mt).toUpperCase())).map((s) => s.color))].sort().map((c) => '<option value="' + esc(c) + '">').join('') : '') + '</datalist></td>' +
        '<td class="r"><input data-qi="' + i + '" data-qf="qty" type="number" min="0" step="1" value="' + esc(q.qty || '') + '" class="n"></td>' +
        '<td class="r ' + (u === Number(q.qty) && u ? 'ok' : u < Number(q.qty) ? 'lt' : '') + '">' + (q.mc ? int(u) : '') + '</td>' +
        '<td><button type="button" class="fs-x" data-qdel="' + i + '" title="ลบแถว">×</button></td></tr>';
    });
    const qt = Q.reduce((s, q) => s + (Number(q.qty) || 0), 0);
    h += '</tbody><tfoot><tr><td colspan="3"><button type="button" class="fs-add" id="fs-qadd">+ เพิ่มรุ่น/สี</button></td><td class="r"><b>' + int(qt) + '</b></td><td class="r"><b>' + int([...usedBy.values()].reduce((s, n) => s + n, 0)) + '</b></td><td></td></tr></tfoot></table>';
    if (!Q.length) h += '<p class="fs-msg">ใส่โควต้า Free stock ได้ 3 ทาง: กด + เพิ่มรุ่น/สี, วางจาก Excel (ปุ่มคลิปบอร์ด) หรืออัปโหลดไฟล์ Excel / CSV ที่มีคอลัมน์ Model Code, Type, Color, จำนวน</p>';
    el.innerHTML = h;
  });

  // ---------- Plan table.
  dash.draw('fs-table', (el) => {
    const v = plan();
    if (!v) { el.innerHTML = '<p class="fs-msg">Loading…</p>'; return; }
    if (!v.trs) { el.innerHTML = '<div class="fs-empty"><svg viewBox="0 0 24 24"><path d="M3 21V9l9-5 9 5v12"/><path d="M9 21v-6h6v6"/></svg><b>เลือก TR ที่จะเติม</b><span>เลือกได้หลาย TR · โควต้าทั้งหมดจะเติมให้ดีลเลอร์ใน TR ที่เลือก</span></div>'; return; }
    const mode = P('f_rows');
    const k = JSON.stringify([v.key, mode]);
    if (el.dataset.k === k && el.firstChild) return;
    if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    el.dataset.k = k;
    const qs = v.qs.filter((q) => q.qty > 0);
    const A = (code, qk) => v.alloc.get(code + '|' + qk) || 0;
    // Groups: TR subtotals, BLK, grand total.
    const agg = (xs) => {
      const o = {tgAcc: 0, qnAcc: 0, tg0: 0, qn0: 0, fill: 0, q: new Map()};
      xs.forEach((x) => { ['tgAcc', 'qnAcc', 'tg0', 'qn0', 'fill'].forEach((f) => { o[f] += x[f]; }); qs.forEach((q) => o.q.set(q.k, (o.q.get(q.k) || 0) + A(x.d.code, q.k))); });
      return o;
    };
    let h = '<table class="fs-t"><thead><tr class="fs-h0">' +
      '<th colspan="5" class="fs-lh">Dealer</th><th colspan="6" class="fs-gb">ก่อนเติม</th>' +
      (qs.length ? '<th colspan="' + qs.length + '" class="fs-gq">Free stock ที่แนะนำ · Model Code &amp; Type &amp; Color</th>' : '') +
      '<th colspan="5" class="fs-ga">หลังเติม</th></tr><tr class="fs-h1">' +
      '<th class="fs-l0">BLK</th><th class="fs-l1">TR</th><th class="fs-l2">Prov.</th><th class="fs-l3">Code</th><th class="fs-l4">Name</th>' +
      '<th class="fs-b" title="Target สะสม ม.ค. – เดือนนี้">Year TG<br>accum</th><th class="fs-b" title="Quota net สะสม ม.ค. – เดือนนี้">Quota<br>accum</th><th class="fs-b">%</th>' +
      '<th class="fs-b">Month<br>TG</th><th class="fs-b" title="Quota net เดือนนี้">Quota<br>month</th><th class="fs-b">%</th>';
    qs.forEach((q) => {
      const left = q.qty - q.used;
      h += '<th class="fs-qh" title="' + esc((q.info ? q.info.series + ' · ' + q.info.model_name : 'ไม่พบในระบบ') + ' · ลิมิต ' + q.qty) + '"><span class="fs-qc">' + esc(q.mc) + '</span><span class="fs-qt">' + esc(q.mt) + ' · ' + esc(q.col) + '</span>' +
        '<span class="fs-ql ' + (left === 0 ? 'ok' : left < 0 ? 'bad' : 'lt') + '">' + int(q.used) + ' / ' + int(q.qty) + '</span></th>';
    });
    h += '<th class="fs-a">เติม<br>รวม</th><th class="fs-a">Quota<br>accum</th><th class="fs-a">% Year<br>TG</th><th class="fs-a">Quota<br>month</th><th class="fs-a">% Month<br>TG</th></tr></thead><tbody>';
    const nums = (o, edit, code) => {
      let t = '<td>' + int(o.tgAcc) + '</td><td>' + int(o.qnAcc) + '</td><td class="fs-p">' + pct(o.qnAcc, o.tgAcc) + '</td><td>' + int(o.tg0) + '</td><td>' + int(o.qn0) + '</td><td class="fs-p">' + pct(o.qn0, o.tg0) + '</td>';
      qs.forEach((q) => {
        if (edit) {
          const n = A(code, q.k), w = v.why.get(code + '|' + q.k) || {}, man = OV.has(code + '|' + q.k);
          const tip = 'DLS avg ' + v.N + 'M ' + dec(w.avg) + ' · Trend ' + dec(w.rr) + ' · STK ' + int(w.k0) + ' · QB ' + int(w.qb0) + '\nต้องการตามยอดขาย ' + dec(w.sNeed) + ' · ตามช่องว่าง Target ' + dec(w.tNeed) + ' → คะแนน ' + dec(w.need) + (man ? '\n(แก้เอง)' : '');
          t += '<td class="fs-qv' + (n ? ' on' : '') + (man ? ' man' : '') + '" title="' + esc(tip) + '"><input type="number" min="0" step="1" data-ov="' + esc(code + '|' + q.k) + '" value="' + (n || '') + '" placeholder="·"></td>';
        } else { const n = o.q.get(q.k) || 0; t += '<td class="fs-qv' + (n ? ' on' : '') + '">' + (n ? int(n) : '') + '</td>'; }
      });
      t += '<td class="fs-f">' + (o.fill ? int(o.fill) : '') + '</td><td>' + int(o.qnAcc + o.fill) + '</td><td class="fs-p ' + cls(o.qnAcc + o.fill, o.tgAcc) + '">' + pct(o.qnAcc + o.fill, o.tgAcc) + '</td><td>' + int(o.qn0 + o.fill) + '</td><td class="fs-p ' + cls(o.qn0 + o.fill, o.tg0) + '">' + pct(o.qn0 + o.fill, o.tg0) + '</td>';
      return t;
    };
    const cls = (a, b) => (b <= 0 ? '' : a / b >= 1 ? 'hi' : a / b < 0.9 ? 'lo' : '');
    const byTr = new Map();
    v.rows.forEach((x) => { const kk = x.d.blk + '|' + x.d.tr; if (!byTr.has(kk)) byTr.set(kk, []); byTr.get(kk).push(x); });
    for (const [kk, xs] of byTr) {
      const [blk, tr] = kk.split('|');
      if (mode === 'dealer') xs.forEach((x) => { h += '<tr><td class="fs-l0">' + esc(x.d.blk) + '</td><td class="fs-l1">' + esc(x.d.tr) + '</td><td class="fs-l2">' + esc(x.d.province) + '</td><td class="fs-l3">' + esc(x.d.code) + '</td><td class="fs-l4" title="' + esc(x.d.name) + '">' + esc(x.d.name) + '</td>' + nums(x, true, x.d.code) + '</tr>'; });
      h += '<tr class="fs-sub"><td class="fs-l0">' + esc(blk) + '</td><td class="fs-l1">' + esc(tr) + '</td><td class="fs-lsp" colspan="3">TR ' + esc(tr) + ' total · ' + xs.length + ' dealers</td>' + nums(agg(xs), false) + '</tr>';
    }
    h += '</tbody><tfoot><tr class="fs-gt"><td class="fs-lsp" colspan="5">Total · ' + v.rows.length + ' dealers</td>' + nums(agg(v.rows), false) + '</tr></tfoot></table>';
    el.innerHTML = h;
    el.querySelectorAll('thead tr').forEach((tr) => { const t = tr.offsetTop + 'px'; tr.querySelectorAll('th').forEach((th) => { th.style.top = t; }); });
    // Frozen dealer columns: each at the place the header gives it.
    el.classList.add('fs-measure');
    const hr = el.querySelector('.fs-h1'), lefts = {};
    if (hr) for (let i = 0; i < 5; i++) { const th = hr.querySelector('.fs-l' + i); if (th) lefts['fs-l' + i] = th.offsetLeft; }
    Object.entries(lefts).forEach(([c, x]) => el.querySelectorAll('.' + c).forEach((n) => { n.style.left = x + 'px'; }));
    el.classList.remove('fs-measure');
    el.querySelectorAll('tr.fs-sub .fs-lsp').forEach((n) => { n.style.left = (lefts['fs-l2'] || 0) + 'px'; });
  });

  // ---------- Reading a quota list from pasted text or a sheet.
  const parseRows = (aoa) => {
    const rows = aoa.map((r) => r.map((c) => String(c == null ? '' : c).trim())).filter((r) => r.some(Boolean));
    if (!rows.length) return [];
    const h = rows[0].map((c) => c.toLowerCase());
    const find = (re) => h.findIndex((c) => re.test(c));
    let iMc = find(/model.?code|^code|รหัส|^mc$/), iMt = find(/type|ประเภท/), iCol = find(/colou?r|สี/), iQ = find(/qty|quantity|quota|จำนวน|free|units?/);
    let body = rows;
    if (iMc >= 0 && iQ >= 0) body = rows.slice(1); else { iMc = 0; iMt = 1; iCol = 2; iQ = 3; if (!/\d/.test(rows[0][3] || '')) body = rows.slice(1); }
    return body.map((r) => ({mc: (r[iMc] || '').toUpperCase(), mt: iMt >= 0 ? (r[iMt] || '').toUpperCase() : '', col: iCol >= 0 ? (r[iCol] || '').toUpperCase() : '', qty: Math.max(0, Math.round(Number(String(r[iQ] || '').replace(/,/g, '')) || 0))})).filter((q) => q.mc && q.qty > 0);
  };
  const putQuota = (list, mode) => {
    if (!list.length) { say('ไม่พบแถวโควต้า: ต้องมี Model Code, Type, Color และจำนวน'); return; }
    Q = mode === 'replace' ? list : [...Q.filter((q) => q.mc), ...list];
    OV.clear(); changed();
    say('ใส่โควต้า ' + list.length + ' แถว · รวม ' + int(list.reduce((s, q) => s + q.qty, 0)) + ' คัน');
  };
  let XLSXp = null;
  const xlsx = () => XLSXp || (XLSXp = new Promise((res, rej) => {
    if (window.XLSX) return res(window.XLSX);
    const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    s.onload = () => res(window.XLSX); s.onerror = () => { XLSXp = null; rej(new Error('Excel library could not load')); }; document.head.appendChild(s);
  }));

  // ---------- Messages and the sheet (help, plans).
  let sayT = null;
  const say = (t) => { let b = document.querySelector('.fs-toast'); if (!b) { b = document.createElement('div'); b.className = 'fs-toast'; document.body.appendChild(b); } b.textContent = t; b.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => b.classList.remove('on'), 3200); };
  const sheet = (html) => { $('fs-sbox').innerHTML = '<button type="button" class="fs-sx" data-sclose title="ปิด">×</button>' + html; $('fs-sheet').hidden = false; };
  const help = () => sheet('<h3>วิธีคิดตัวเลขแนะนำ</h3><ol class="fs-hl">' +
    '<li><b>ความต้องการขาย (ต่อเดือน)</b> = ค่าเฉลี่ยของ <i>DLS avg ย้อนหลัง N เดือน</i> กับ <i>DLS trend เดือนนี้</i> (ยอดถึงวันนี้ ÷ วันขาย × วันในเดือน) ของรุ่น/สีนั้นในดีลเลอร์นั้น</li>' +
    '<li><b>ต้องการตามยอดขาย</b> = ความต้องการขาย × T/O เป้า − (STK + Quota balance) ถ้าติดลบถือเป็น 0</li>' +
    '<li><b>ต้องการตามช่องว่าง Target</b> = (Year TG accum − Quota accum) ของดีลเลอร์ × สัดส่วนยอดขายรุ่น/สีนั้นในดีลเลอร์</li>' +
    '<li><b>คะแนน</b> = น้ำหนักยอดขาย × ข้อ 2 + น้ำหนัก Target × ข้อ 3</li>' +
    '<li>แบ่งโควต้าแต่ละรุ่น/สีตามคะแนน เป็นจำนวนเต็ม <b>ไม่เกินลิมิต</b> ถ้าคะแนนรวมน้อยกว่าโควต้าและเลือก “เติมให้ครบโควต้า” ส่วนที่เหลือแบ่งตามความต้องการขาย</li>' +
    '<li>แก้ตัวเลขในช่องได้เอง ระบบจะแบ่งส่วนที่เหลือให้ดีลเลอร์อื่นใหม่ และไม่ยอมให้รวมเกินลิมิต · กด “ค่าแนะนำ” เพื่อล้างที่แก้</li></ol>' +
    '<p class="fs-hn">Quota accum = Quota net ม.ค. – เดือนนี้ · Year TG accum = Target ม.ค. – เดือนนี้ (จากชีต DLR TG) · หลังเติม = ก่อนเติม + จำนวนที่เติม</p>');
  let plansCache = [];
  const plansSheet = async () => {
    sheet('<h3>แผนการเติม</h3><div class="fs-psave"><input id="fs-pname" placeholder="ชื่อแผน เช่น Free stock ' + esc(curLabel((plan() || {}).cur)) + ' TR …"><button type="button" class="fs-btn fs-pri" id="fs-psave">บันทึกแผนนี้</button></div><div id="fs-plist" class="fs-plist"><p class="fs-msg">Loading…</p></div>');
    try { const s = await db.doc('config/fsplans').get(); plansCache = (s.exists && s.data().items) || []; } catch (e) { plansCache = []; }
    $('fs-plist').innerHTML = plansCache.length ? '<table class="fs-q"><thead><tr><th>ชื่อแผน</th><th>บันทึก</th><th class="r">คัน</th><th></th></tr></thead><tbody>' + plansCache.slice().reverse().map((p) => '<tr><td>' + esc(p.name) + '<small>TR ' + esc((p.tr || []).join(', ')) + '</small></td><td>' + esc(p.when || '') + '<small>' + esc(p.by || '') + '</small></td><td class="r">' + int(p.total) + '</td><td class="fs-pa"><button type="button" class="fs-btn" data-pload="' + esc(p.id) + '">เปิด</button><button type="button" class="fs-x" data-pdel="' + esc(p.id) + '" title="ลบแผน">×</button></td></tr>').join('') + '</tbody></table>' : '<p class="fs-msg">ยังไม่มีแผนที่บันทึกไว้</p>';
  };
  const savePlan = async () => {
    const v = plan(); if (!v || !v.trs) { say('เลือก TR ก่อนบันทึก'); return; }
    const name = ($('fs-pname').value || '').trim() || 'Free stock ' + curLabel(v.cur) + ' TR ' + [...v.trs].join(',');
    const id = 'fsplan_' + Date.now(), p = dash.params(), total = v.qs.reduce((s, q) => s + q.used, 0);
    const when = new Date().toLocaleString('en-GB', {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'});
    const alloc = []; v.alloc.forEach((n, kk) => { if (n) alloc.push(kk + '|' + n); });
    try {
      await db.doc('config/' + id).set({name, at: TS(), by: APP.profile.user, cur: v.cur, params: {f_blk: p.f_blk || '', f_tr: p.f_tr || '', f_prov: p.f_prov || '', f_n: P('f_n'), f_w: P('f_w'), f_cov: P('f_cov'), f_fill: P('f_fill')}, q: Q, ov: [...OV].map(([k, n]) => ({k, v: n})), alloc});
      const items = [...plansCache, {id, name, when, by: APP.profile.user, total, tr: [...v.trs]}];
      await db.doc('config/fsplans').set({items});
      say('บันทึกแผน “' + name + '” แล้ว'); plansSheet();
    } catch (e) { say('บันทึกไม่สำเร็จ: ' + e.message); }
  };
  const loadPlan = async (id) => {
    try {
      const s = await db.doc('config/' + id).get(); if (!s.exists) { say('ไม่พบแผนนี้'); return; }
      const d = s.data(); Q = d.q || []; OV = new Map((d.ov || []).map((x) => [x.k, x.v])); persist();
      dash.setParams(d.params || {}); $('fs-sheet').hidden = true; say('เปิดแผน “' + d.name + '”' + (d.cur && d.cur !== (plan() || {}).cur ? ' (บันทึกจากข้อมูล ' + curLabel(d.cur) + ' ตัวเลขคำนวณใหม่ด้วยข้อมูลล่าสุด)' : ''));
    } catch (e) { say('เปิดแผนไม่สำเร็จ: ' + e.message); }
  };
  const delPlan = async (id) => {
    try { await db.doc('config/' + id).delete(); const items = plansCache.filter((p) => p.id !== id); await db.doc('config/fsplans').set({items}); say('ลบแผนแล้ว'); plansSheet(); } catch (e) { say('ลบไม่สำเร็จ: ' + e.message); }
  };

  // ---------- Excel: the plan as on screen, one row per dealer × model, and the quota.
  const exportX = async () => {
    const v = plan(); if (!v || !v.trs) { say('เลือก TR ก่อน Export'); return; }
    let X; try { X = await xlsx(); } catch (e) { say(e.message); return; }
    const qs = v.qs.filter((q) => q.qty > 0), A = (c, k) => v.alloc.get(c + '|' + k) || 0;
    const head = ['BLK', 'TR', 'Province', 'Code', 'Name', 'Year TG accum', 'Quota accum', '% YTG', 'Month TG', 'Quota month', '% MTG', ...qs.map((q) => q.mc + ' ' + q.mt + ' ' + q.col), 'Fill total', 'Quota accum after', '% YTG after', 'Quota month after', '% MTG after'];
    const r2 = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 1000 : null);
    const rows = v.rows.map((x) => [x.d.blk, x.d.tr, x.d.province, x.d.code, x.d.name, x.tgAcc, x.qnAcc, r2(x.qnAcc, x.tgAcc), x.tg0, x.qn0, r2(x.qn0, x.tg0), ...qs.map((q) => A(x.d.code, q.k) || null), x.fill, x.qnAcc + x.fill, r2(x.qnAcc + x.fill, x.tgAcc), x.qn0 + x.fill, r2(x.qn0 + x.fill, x.tg0)]);
    const s = (f) => v.rows.reduce((t, x) => t + x[f], 0), T = {tgAcc: s('tgAcc'), qnAcc: s('qnAcc'), tg0: s('tg0'), qn0: s('qn0'), fill: s('fill')};
    rows.push(['Total', '', '', '', v.rows.length + ' dealers', T.tgAcc, T.qnAcc, r2(T.qnAcc, T.tgAcc), T.tg0, T.qn0, r2(T.qn0, T.tg0), ...qs.map((q) => q.used), T.fill, T.qnAcc + T.fill, r2(T.qnAcc + T.fill, T.tgAcc), T.qn0 + T.fill, r2(T.qn0 + T.fill, T.tg0)]);
    const info = [['Assistant Free stock · ' + curLabel(v.cur) + ' · TR ' + [...v.trs].join(', ') + ' · DLS avg ' + v.N + ' months · Sales ' + P('f_w') + '% / Target ' + (100 - Number(P('f_w'))) + '% · T/O ' + P('f_cov')], []];
    const ws1 = X.utils.aoa_to_sheet([...info, head, ...rows]);
    ws1['!cols'] = head.map((hh, i) => ({wch: i === 4 ? 26 : Math.max(8, Math.min(18, hh.length + 2))}));
    const pc = [7, 10, 13 + qs.length, 15 + qs.length]; // % columns
    for (let r = 3; r < 3 + rows.length + 1; r++) pc.forEach((c) => { const a = X.utils.encode_cell({r, c}); if (ws1[a] && typeof ws1[a].v === 'number') ws1[a].z = '0%'; });
    const long = [['BLK', 'TR', 'Province', 'Code', 'Name', 'Series', 'Model name', 'Model Code', 'Type', 'Color', 'Free stock', 'Edited']];
    v.rows.forEach((x) => qs.forEach((q) => { const n = A(x.d.code, q.k); if (n) long.push([x.d.blk, x.d.tr, x.d.province, x.d.code, x.d.name, q.info ? q.info.series : '', q.info ? q.info.model_name : '', q.mc, q.mt, q.col, n, OV.has(x.d.code + '|' + q.k) ? 'yes' : '']); }));
    const quota = [['Model Code', 'Type', 'Color', 'Series', 'Model name', 'Quota', 'Filled', 'Left'], ...v.qs.map((q) => [q.mc, q.mt, q.col, q.info ? q.info.series : '', q.info ? q.info.model_name : '', q.qty, q.used, q.qty - q.used])];
    const wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, ws1, 'Plan');
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(long), 'By dealer and model');
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(quota), 'Quota');
    X.writeFile(wb, 'Free stock plan ' + v.cur + ' TR ' + [...v.trs].join('-') + '.xlsx');
  };

  // ---------- Events.
  const root = () => $('free-stock');
  document.addEventListener('click', (e) => {
    if (!e.target.closest || !e.target.closest('#free-stock')) return;
    const t = e.target;
    if (t.closest('[data-sclose]') || t.id === 'fs-sheet') { $('fs-sheet').hidden = true; return; }
    if (t.closest('#fs-help')) { help(); return; }
    if (t.closest('#fs-plans')) { plansSheet(); return; }
    if (t.closest('#fs-psave')) { savePlan(); return; }
    const pl = t.closest('[data-pload]'); if (pl) { loadPlan(pl.dataset.pload); return; }
    const pd = t.closest('[data-pdel]'); if (pd) { delPlan(pd.dataset.pdel); return; }
    if (t.closest('#fs-xlsx')) { exportX(); return; }
    if (t.closest('#fs-reset')) { if (OV.size) { OV.clear(); changed(); say('กลับไปใช้ค่าแนะนำทั้งหมดแล้ว'); } return; }
    if (t.closest('#fs-qadd')) { Q.push({mc: '', mt: '', col: '', qty: ''}); persist(false); dash.draw('fs-quota'); const ins = root().querySelectorAll('.fs-q input[data-qf="mc"]'); if (ins.length) ins[ins.length - 1].focus(); return; }
    const qd = t.closest('[data-qdel]'); if (qd) { Q.splice(Number(qd.dataset.qdel), 1); changed(); return; }
    if (t.closest('#fs-qclear')) { if (Q.length) { Q = []; OV.clear(); changed(); say('ล้างโควต้าแล้ว'); } return; }
    if (t.closest('#fs-paste-t')) { const b = $('fs-paste'); b.hidden = !b.hidden; if (!b.hidden) $('fs-ptext').focus(); return; }
    if (t.closest('#fs-pgo')) { const txt = $('fs-ptext').value; putQuota(parseRows(txt.split(/\r?\n/).map((l) => l.split(l.includes('\t') ? '\t' : /[,;]/))), $('fs-pmode').value); $('fs-ptext').value = ''; $('fs-paste').hidden = true; return; }
    const rs = t.closest('[data-fsrows]'); if (rs) { dash.setParams({f_rows: rs.dataset.fsrows}); }
  });
  document.addEventListener('change', async (e) => {
    const t = e.target; if (!t.closest || !t.closest('#free-stock')) return;
    if (t.id === 'fs-n') { dash.setParams({f_n: t.value}); return; }
    if (t.id === 'fs-cov') { dash.setParams({f_cov: String(Math.max(0, Math.min(6, Number(t.value) || 0)))}); return; }
    if (t.id === 'fs-fill') { dash.setParams({f_fill: t.checked ? '1' : '0'}); return; }
    if (t.id === 'fs-w') { dash.setParams({f_w: t.value}); return; }
    if (t.dataset.qf) {
      const q = Q[Number(t.dataset.qi)]; if (!q) return;
      q[t.dataset.qf] = t.dataset.qf === 'qty' ? Math.max(0, Math.round(Number(t.value) || 0)) : t.value.trim().toUpperCase();
      // Hand edits beyond a smaller quota no longer fit: drop those of this model.
      if (t.dataset.qf === 'qty') { const kk = KEY(q.mc, q.mt, q.col); const sum = [...OV].filter(([k2]) => k2.endsWith('|' + kk)).reduce((s, [, n]) => s + n, 0); if (sum > q.qty) [...OV.keys()].filter((k2) => k2.endsWith('|' + kk)).forEach((k2) => OV.delete(k2)); }
      changed(); return;
    }
    if (t.dataset.ov) {
      const kk = t.dataset.ov, qk = kk.slice(kk.indexOf('|') + 1), v = plan();
      const q = v && v.qs.find((x) => x.k === qk); if (!q) return;
      if (t.value === '') { OV.delete(kk); changed(); return; }
      let n = Math.max(0, Math.round(Number(t.value) || 0));
      const others = [...OV].filter(([k2]) => k2 !== kk && k2.endsWith('|' + qk)).reduce((s, [, m]) => s + m, 0);
      const room = Math.max(0, q.qty - others);
      if (n > room) { n = room; say('เกินลิมิต ' + q.mc + ' ' + q.mt + ' ' + q.col + ' (' + int(q.qty) + ' คัน) · ปรับเป็น ' + int(n)); }
      OV.set(kk, n); changed(); return;
    }
    if (t.id === 'fs-file') {
      const f = t.files && t.files[0]; t.value = ''; if (!f) return;
      try {
        let aoa;
        if (/\.(csv|txt)$/i.test(f.name)) { const txt = await f.text(); aoa = txt.split(/\r?\n/).map((l) => l.split(l.includes('\t') ? '\t' : /[,;]/)); }
        else { const X = await xlsx(); const wb = X.read(await f.arrayBuffer(), {type: 'array'}); aoa = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header: 1, raw: false, defval: ''}); }
        putQuota(parseRows(aoa), Q.some((q) => q.mc) ? 'add' : 'replace');
      } catch (err) { say('อ่านไฟล์ไม่สำเร็จ: ' + err.message); }
    }
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'fs-w') { const l = $('fs-wl'); if (l) l.textContent = 'ยอดขาย ' + e.target.value + '% · Target ' + (100 - Number(e.target.value)) + '%'; } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest && e.target.closest('#free-stock') && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') e.target.blur(); if (e.key === 'Escape' && !$('fs-sheet').hidden) $('fs-sheet').hidden = true; });
  window.FSTOCK = {plan};
})();
