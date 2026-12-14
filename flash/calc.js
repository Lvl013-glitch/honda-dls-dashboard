/* Calculations: every figure on the page comes from one of these. */

dash.calc('agg', {
  title: 'Units by province, brand and month',
  description: 'Reads the file into units for each province and brand, month by month, and notes which TR and Block each province belongs to.',
  inputs: ['np'],
  fn: (np) => {
    const months = np.length ? Object.keys(np[0]).filter((k) => /^\d{4}-\d{2}$/.test(k)).sort() : [];
    const areas = {}, units = {};
    for (const r of np) {
      if (!r.province || !r.brand) continue;
      areas[r.province] = {block: r.block, tr: r.tr, province: r.province};
      const p = (units[r.province] = units[r.province] || {});
      const a = (p[r.brand] = p[r.brand] || months.map(() => 0));
      months.forEach((m, i) => { a[i] += Number(r[m]) || 0; });
    }
    const list = Object.values(areas).sort((a, b) => a.block.localeCompare(b.block) || a.tr.localeCompare(b.tr) || a.province.localeCompare(b.province, 'th'));
    return {months, areas: list, units};
  },
});

dash.calc('areas', {
  title: 'Blocks, TRs and provinces',
  description: 'Every province in the file with its TR and Block; the choices in the three area filters.',
  inputs: ['agg'],
  fn: (agg) => (agg && agg.areas ? agg.areas : []),
});

dash.calc('months', {
  title: 'Months in the file',
  description: 'The months that can be picked, newest first.',
  inputs: ['agg'],
  fn: (agg) => {
    if (!agg || !agg.months) return [];
    const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return agg.months.slice().reverse().map((ym) => ({ym, label: M[Number(ym.slice(5)) - 1] + "'" + ym.slice(2, 4)}));
  },
});

dash.calc('scope', {
  title: 'Area selected',
  description: 'Units by brand and month for the Block, TR or province picked in the filters (the whole country when none is picked), and for each area one level below it. Market = all brands including Other. In a cumulative view each month holds the sum of the last N months ending with it; raw keeps the single months.',
  inputs: ['agg'],
  fn: (agg) => {
    if (!agg || !agg.months || !agg.months.length) return {level: 'all', roll: 1, label: '', child_level: '', raw: null, total: null, children: []};
    const p = dash.params();
    const roll = [1, 2, 3, 6, 12].includes(Number(p.roll)) ? Number(p.roll) : 1;
    const has = (k) => Boolean(p[k]) && agg.areas.some((a) => a[k] === p[k]);
    const level = has('province') ? 'province' : has('tr') ? 'tr' : has('block') ? 'block' : 'all';
    const inScope = agg.areas.filter((a) => level === 'all' || a[level] === p[level]);
    const childKey = {all: 'block', block: 'tr', tr: 'province'}[level] || null;
    const sum = (list) => {
      const t = {MARKET: agg.months.map(() => 0)};
      for (const a of list) {
        for (const b in agg.units[a.province]) {
          const src = agg.units[a.province][b], dst = (t[b] = t[b] || agg.months.map(() => 0));
          for (let i = 0; i < src.length; i++) { dst[i] += src[i]; t.MARKET[i] += src[i]; }
        }
      }
      return t;
    };
    const rolled = (t) => {
      if (roll === 1) return t;
      const out = {};
      for (const b in t) out[b] = t[b].map((v, k) => (k < roll - 1 ? null : t[b].slice(k - roll + 1, k + 1).reduce((x, y) => x + y, 0)));
      return out;
    };
    const names = childKey ? [...new Set(inScope.map((a) => a[childKey]))] : [];
    const whole = sum(inScope);
    return {
      level, roll,
      label: {all: 'All Thailand', block: 'Block ' + p.block, tr: 'TR ' + p.tr, province: p.province}[level],
      child_level: {block: 'Block', tr: 'TR', province: 'Province'}[childKey] || '',
      raw: whole, total: rolled(whole),
      children: names.map((n) => ({name: n, total: rolled(sum(inScope.filter((a) => a[childKey] === n)))})),
    };
  },
});

dash.calc('ctx', {
  title: 'Period and area shown',
  description: 'The month picked as To (the latest in the file by default) or, in a cumulative view, the N months ending with it; the period before (CLM) and the same period a year earlier (CLY); their government working days; the first month of the charts (From); the year-to-date range and the name of the area picked.',
  inputs: ['agg', 'scope', 'workdays'],
  fn: (agg, scope, workdays) => {
    if (!agg || !agg.months || !agg.months.length || !scope || !scope.total) return [];
    const ms = agg.months, roll = scope.roll || 1, p = dash.params();
    const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const one = (ym) => M[Number(ym.slice(5)) - 1] + "'" + ym.slice(2, 4);
    // A period is named by its last month; in a cumulative view the name shows where it starts too.
    const lab = (k) => {
      if (k == null || k < roll - 1) return 'n/a';
      if (roll === 1) return one(ms[k]);
      const a = ms[k - roll + 1], b = ms[k];
      return (a.slice(0, 4) === b.slice(0, 4) ? M[Number(a.slice(5)) - 1] : one(a)) + '–' + one(b);
    };
    const days = (k) => {
      if (k == null || k < roll - 1) return null;
      let total = 0;
      for (let j = k - roll + 1; j <= k; j++) {
        const r = (workdays || []).find((x) => x.ym === ms[j]);
        if (!r) return null;
        total += Number(r.working_days);
      }
      return total;
    };
    const i = ms.includes(p.month) ? ms.indexOf(p.month) : ms.length - 1;
    const ym = ms[i];
    const ip = i > 0 ? i - 1 : null;
    const y1 = String(Number(ym.slice(0, 4)) - 1) + ym.slice(4);
    const iy = ms.includes(y1) ? ms.indexOf(y1) : null;
    // The charts start at From: any of the 11 months before To, five months back if none is picked.
    let fi = ms.indexOf(p.from);
    if (fi < Math.max(0, i - 11) || fi >= i) fi = Math.max(0, i - 5);
    const ytd = ms.filter((m) => m.slice(0, 4) === ym.slice(0, 4) && m <= ym);
    const range = (yy) => (ytd.length > 1 ? M[Number(ytd[0].slice(5)) - 1] + '–' : '') + M[Number(ym.slice(5)) - 1] + "'" + yy;
    return [{
      ym, label: lab(i), prev: ip == null ? null : ms[ip], prev_label: lab(ip), yoy: iy == null ? null : ms[iy], yoy_label: lab(iy),
      from: ms[fi], range_label: one(ms[fi]) + '–' + one(ym), roll,
      view_label: roll === 1 ? 'monthly' : 'cumulative last ' + roll + ' months',
      ytd_label: range(ym.slice(2, 4)), ytd_prev_label: range(y1.slice(2, 4)),
      scope_label: scope.label, child_level: scope.child_level || 'Area',
      child_word: {Block: 'Block', TR: 'TR', Province: 'province'}[scope.child_level] || 'area',
      children: scope.children.length,
      working_days: days(i), prev_working_days: days(ip), yoy_working_days: days(iy),
    }];
  },
});

dash.calc('by_brand', {
  title: 'Month shown, by brand',
  description: 'Units, average per government working day and share of market in the area picked for the period shown, with CLM (the period as a percentage of the one ending a month earlier), CLY (as a percentage of the same period last year; 100 = no change) and the calendar year to date. Shares, CLM and CLY are rounded to one decimal; pts = change in share in percentage points.',
  inputs: ['agg', 'scope', 'ctx'],
  fn: (agg, scope, ctx) => {
    const c = ctx && ctx[0];
    if (!agg || !scope || !scope.total || !c) return [];
    const T = scope.total, ms = agg.months;
    const r1 = (x) => (x == null ? null : x >= 1000 ? Math.round(x) : Math.round(x * 10) / 10 + 0);
    const u = (b, k) => (k < 0 ? null : T[b] ? T[b][k] : 0);
    const sh = (b, k) => (k < 0 || !T.MARKET[k] ? null : (u(b, k) / T.MARKET[k]) * 100);
    const pct = (a, b) => (a == null || !b ? null : (a / b) * 100);
    const diff = (a, b) => (a == null || b == null ? null : a - b);
    const i = ms.indexOf(c.ym), ip = c.prev ? ms.indexOf(c.prev) : -1, iy = c.yoy ? ms.indexOf(c.yoy) : -1;
    const yr = c.ym.slice(0, 4), py = String(Number(yr) - 1);
    const ytdI = ms.map((m, k) => (m.slice(0, 4) === yr && m <= c.ym ? k : -1)).filter((k) => k >= 0);
    const ytdP = ytdI.map((k) => ms.indexOf(py + ms[k].slice(4)));
    const hasP = ytdP.every((k) => k >= 0);
    const R = scope.raw;
    const sum = (b, idx) => idx.reduce((s, k) => s + (R[b] ? R[b][k] : 0), 0);
    const win = ms.map((m, k) => k).slice(Math.max(0, i - 5), i + 1);
    const perDay = (units, days) => (units == null || !days ? null : units / days);
    return ['MARKET', 'HONDA', 'YAMAHA', 'ZONTES', 'VESPA', 'OTHER'].map((b) => {
      const s = sh(b, i);
      // Market is ranked on units, a brand on its share.
      const series = win.map((k) => (b === 'MARKET' ? u(b, k) : sh(b, k))).filter((v) => v != null);
      const now = b === 'MARKET' ? u(b, i) : s;
      const what = b === 'MARKET' ? 'units ' : 'share ';
      let note = '';
      if (now != null && series.length > 2) {
        if (now >= Math.max(...series)) note = what + 'highest in ' + series.length + ' months';
        else if (now <= Math.min(...series)) note = what + 'lowest in ' + series.length + ' months';
      }
      const ytd = sum(b, ytdI), ytdM = sum('MARKET', ytdI);
      const yp = hasP ? sum(b, ytdP) : null, ypM = hasP ? sum('MARKET', ytdP) : null;
      const ys = ytdM ? (ytd / ytdM) * 100 : null, yps = ypM ? (yp / ypM) * 100 : null;
      return {
        brand: b, units: u(b, i), share: r1(s), rank_note: note,
        per_day: perDay(u(b, i), c.working_days) == null ? null : Math.round(perDay(u(b, i), c.working_days)),
        per_day_mom_pct: r1(pct(perDay(u(b, i), c.working_days), perDay(u(b, ip), c.prev_working_days))),
        per_day_yoy_pct: r1(pct(perDay(u(b, i), c.working_days), perDay(u(b, iy), c.yoy_working_days))),
        mom_pct: r1(pct(u(b, i), u(b, ip))),
        share_mom_pts: r1(diff(s, sh(b, ip))),
        yoy_units: u(b, iy),
        yoy_pct: r1(pct(u(b, i), u(b, iy))),
        share_yoy_pts: r1(diff(s, sh(b, iy))),
        ytd_units: ytd, ytd_prev_units: yp, ytd_pct: r1(pct(ytd, yp)),
        ytd_share: r1(ys), ytd_share_pts: r1(diff(ys, yps)),
      };
    });
  },
});

dash.calc('trend', {
  title: 'Chart months, by brand',
  description: 'For each month from From to To, in the area picked: units (the last N months added up in a cumulative view), government working days, average per working day, share of market, CLM (units as a percentage of the month before) and CLY (as a percentage of the same month last year; 100 = no change).',
  inputs: ['agg', 'scope', 'ctx', 'workdays'],
  fn: (agg, scope, ctx, workdays) => {
    const c = ctx && ctx[0];
    if (!agg || !scope || !scope.total || !c) return [];
    const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const T = scope.total, ms = agg.months, roll = scope.roll || 1;
    const r1 = (x) => (x == null ? null : x >= 1000 ? Math.round(x) : Math.round(x * 10) / 10 + 0);
    const pct = (a, b) => (a == null || !b ? null : (a / b) * 100);
    const days = (k) => {
      if (k < roll - 1) return null;
      let total = 0;
      for (let j = k - roll + 1; j <= k; j++) {
        const r = (workdays || []).find((x) => x.ym === ms[j]);
        if (!r) return null;
        total += Number(r.working_days);
      }
      return total;
    };
    const out = [];
    for (let k = Math.max(0, ms.indexOf(c.from)); k <= ms.indexOf(c.ym); k++) {
      if (T.MARKET[k] == null) continue;
      const ky = ms.indexOf(String(Number(ms[k].slice(0, 4)) - 1) + ms[k].slice(4));
      const d = days(k);
      for (const b of ['MARKET', 'HONDA', 'YAMAHA', 'ZONTES', 'VESPA', 'OTHER']) {
        const at = (j) => (j < 0 ? null : T[b] ? T[b][j] : 0);
        const v = at(k);
        out.push({
          ym: ms[k], month: M[Number(ms[k].slice(5)) - 1], brand: b, units: v,
          working_days: d, per_day: d ? Math.round(v / d) : null,
          share: r1(T.MARKET[k] ? (v / T.MARKET[k]) * 100 : null),
          mom_pct: r1(pct(v, at(k - 1))), yoy_pct: r1(pct(v, at(ky))),
        });
      }
    }
    return out;
  },
});

dash.calc('by_child', {
  title: 'Month shown, one level below the area picked',
  description: "Units, CLY (units as a percentage of the same month last year; 100 = no change), share of each area's market and the change in share vs last year in pts, for each Block, TR or province inside the area picked. Area All is the area picked itself.",
  inputs: ['agg', 'scope', 'ctx'],
  fn: (agg, scope, ctx) => {
    const c = ctx && ctx[0];
    if (!agg || !scope || !scope.total || !c) return [];
    const r1 = (x) => (x == null ? null : x >= 1000 ? Math.round(x) : Math.round(x * 10) / 10 + 0);
    const i = agg.months.indexOf(c.ym), iy = c.yoy ? agg.months.indexOf(c.yoy) : -1;
    const u = (t, b, k) => (t[b] ? t[b][k] : 0);
    const sh = (t, b, k) => (k < 0 || !t.MARKET[k] ? null : (u(t, b, k) / t.MARKET[k]) * 100);
    const out = [];
    for (const ch of [...scope.children, {name: 'All', total: scope.total}]) {
      for (const b of ['MARKET', 'HONDA', 'YAMAHA', 'ZONTES', 'VESPA', 'OTHER']) {
        const s = sh(ch.total, b, i), sy = sh(ch.total, b, iy);
        out.push({
          area: ch.name, brand: b, units: u(ch.total, b, i), share: r1(s),
          yoy_pct: r1(iy < 0 || !u(ch.total, b, iy) ? null : (u(ch.total, b, i) / u(ch.total, b, iy)) * 100),
          share_yoy_pts: r1(s == null || sy == null ? null : s - sy),
        });
      }
    }
    return out;
  },
});

dash.calc('honda_child_trend', {
  title: 'Honda share one level below the area picked',
  description: "Honda units ÷ each area's market units, for the period shown (the last column) and the chart months before it, six at most. Area All is the area picked itself.",
  inputs: ['agg', 'scope', 'ctx'],
  fn: (agg, scope, ctx) => {
    const c = ctx && ctx[0];
    if (!agg || !scope || !scope.total || !c) return [];
    const i = agg.months.indexOf(c.ym), from = Math.max(0, i - 5, agg.months.indexOf(c.from));
    return [...scope.children, {name: 'All', total: scope.total}].map((ch) => {
      const row = {area: ch.name};
      for (let k = from; k <= i; k++) {
        const m = ch.total.MARKET[k], hnd = ch.total.HONDA ? ch.total.HONDA[k] : 0;
        row['m' + (k - from + 1)] = m ? Math.round((hnd / m) * 1000) / 10 : null;
      }
      return row;
    });
  },
});

dash.calc('child_notes', {
  title: 'Highlights one level below the area picked',
  description: 'Where Honda share is highest and lowest among the Blocks, TRs or provinces inside the area picked, and in how many of them it is below the same month last year. Empty when a single province is picked.',
  inputs: ['by_child', 'ctx'],
  fn: (byChild, ctx) => {
    const c = ctx && ctx[0];
    const rows = (byChild || []).filter((r) => r.area !== 'All' && r.brand === 'HONDA' && r.share != null);
    if (!c || rows.length < 2) return [];
    const name = (r) => (c.child_level === 'Block' ? 'Block ' : c.child_level === 'TR' ? 'TR ' : '') + r.area;
    const top = (list, f) => list.reduce((a, r) => (f(r) > f(a) ? r : a));
    const hi = top(rows, (r) => r.share), lo = top(rows, (r) => -r.share);
    const moved = rows.filter((r) => r.share_yoy_pts != null);
    return [{
      areas: rows.length, areas_down: moved.filter((r) => r.share_yoy_pts < 0).length,
      hi_name: name(hi), hi_share: hi.share, lo_name: name(lo), lo_share: lo.share,
    }];
  },
});
