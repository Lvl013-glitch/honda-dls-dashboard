/* Page 1: the ZONTES outlet network against ZONTES registrations, by province. */

dash.calc('net_rows', {
  title: 'ZONTES outlets and units by province',
  description: 'For each province: its ZONTES outlets by type (Dealer, Exclusive, Experience) from the outlet list, and its ZONTES units and market units for the period shown (in a cumulative view the last N months added up), with ZONTES share of the province market and ZONTES units per outlet. in_scope = inside the Block, TR or province picked.',
  inputs: ['agg', 'ctx', 'zontes_outlets'],
  fn: (agg, ctx, outlets) => {
    const c = ctx && ctx[0];
    if (!agg || !agg.months || !c) return [];
    const p = dash.params();
    const has = (k) => Boolean(p[k]) && agg.areas.some((a) => a[k] === p[k]);
    const level = has('province') ? 'province' : has('tr') ? 'tr' : has('block') ? 'block' : 'all';
    const i = agg.months.indexOf(c.ym), roll = c.roll || 1;
    const sum = (arr, k) => { let t = 0; for (let j = k - roll + 1; j <= k; j++) t += (arr && arr[j]) || 0; return t; };
    const count = {};
    for (const o of outlets) {
      const q = (count[o.province] = count[o.province] || {Dealer: 0, Exclusive: 0, Experience: 0});
      if (o.type in q) q[o.type] += 1;
    }
    return agg.areas.map((a) => {
      const u = agg.units[a.province] || {}, q = count[a.province] || {Dealer: 0, Exclusive: 0, Experience: 0};
      const units = sum(u.ZONTES, i);
      let market = 0;
      for (const b in u) market += sum(u[b], i);
      const n = q.Dealer + q.Exclusive + q.Experience;
      return {
        province: a.province, block: a.block, tr: a.tr,
        in_scope: level === 'all' || a[level] === p[level] ? 'yes' : 'no',
        units, market, share: market ? Math.round((units / market) * 1000) / 10 : null,
        dealer: q.Dealer, exclusive: q.Exclusive, experience: q.Experience, outlets: n,
        per_outlet: n ? Math.round((units / n) * 10) / 10 : null,
      };
    });
  },
});

dash.calc('net_sum', {
  title: 'ZONTES network in the area picked',
  description: 'Totals over the provinces in the area picked: outlets by type, provinces with at least one outlet, ZONTES units for the period shown, units per outlet, ZONTES units in provinces with no outlet and their share of all ZONTES units, the provinces with the most such units, and the part of outlets and units in Greater Bangkok (Bangkok, Nonthaburi, Pathum Thani, Samut Prakan, Samut Sakhon, Nakhon Pathom).',
  inputs: ['net_rows'],
  fn: (net_rows) => {
    const rows = (net_rows || []).filter((r) => r.in_scope === 'yes');
    if (!rows.length) return [];
    const GBKK = ['กรุงเทพมหานคร', 'นนทบุรี', 'ปทุมธานี', 'สมุทรปราการ', 'สมุทรสาคร', 'นครปฐม'];
    const tot = (list, k) => list.reduce((t, r) => t + (r[k] || 0), 0);
    const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
    const none = rows.filter((r) => !r.outlets), some = rows.filter((r) => r.outlets);
    const gb = rows.filter((r) => GBKK.includes(r.province));
    const units = tot(rows, 'units'), outlets = tot(rows, 'outlets');
    const gaps = none.filter((r) => r.units > 0).sort((a, b) => b.units - a.units);
    const busy = some.filter((r) => r.outlets).sort((a, b) => b.per_outlet - a.per_outlet);
    return [{
      outlets, dealer: tot(rows, 'dealer'), exclusive: tot(rows, 'exclusive'), experience: tot(rows, 'experience'),
      provinces: rows.length, covered: some.length, uncovered: none.length,
      units, per_outlet: outlets ? Math.round((units / outlets) * 10) / 10 : null,
      units_none: tot(none, 'units'), units_none_pct: pct(tot(none, 'units'), units),
      gaps_with_units: gaps.length,
      gap_list: gaps.slice(0, 4).map((r) => r.province + ' ' + r.units.toLocaleString('en-US')).join(', ') || 'none',
      busiest: busy.length ? busy[0].province : null, busiest_per_outlet: busy.length ? busy[0].per_outlet : null,
      gbkk_outlets: tot(gb, 'outlets'), gbkk_outlets_pct: pct(tot(gb, 'outlets'), outlets),
      gbkk_exclusive: tot(gb, 'exclusive'), gbkk_units_pct: pct(tot(gb, 'units'), units),
    }];
  },
});

(() => {
  const TYPES = [['Dealer', 'fr-o-dealer'], ['Exclusive', 'fr-o-excl'], ['Experience', 'fr-o-exp']];
  const NA = 'n/a';
  const int = (n) => (n == null ? NA : Math.round(n).toLocaleString('en-US'));
  const SVG = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs, text) => {
    const e = document.createElementNS(SVG, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  };
  const h = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const mark = (e, source, field) => { e.setAttribute('data-source', source); e.setAttribute('data-field', field); return e; };
  const ok = (el, ids, what) => {
    const st = ids.map((id) => dash.data(id).status);
    el.classList.toggle('dash-skeleton', st.includes('loading'));
    if (st.every((x) => x === 'ok') && ids.every((id) => (dash.data(id).data || []).length)) return true;
    if (st.includes('error')) el.replaceChildren(h('p', 'fr-fail', "Couldn't load " + what + '.'));
    else el.textContent = '—';
    return false;
  };
  // Five shades of one hue for ZONTES units; each step is a size of the period shown, so a cumulative view keeps the same colors.
  const STEPS = [1, 10, 30, 100, 300];
  const shade = (u, roll) => (u <= 0 ? 0 : STEPS.filter((x) => u >= x * roll).length);
  const circle = (x, y, r) => 'M' + (x - r) + ' ' + y + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0Z';
  // Outlines: the whole-country set; close up, the finer outlines around Bangkok are laid over it, so the two sets leave no gaps.
  const rings = (fine) => dash.data('th_provinces').data
    .filter((r) => fine || r.level !== 'bangkok')
    .sort((a, b) => (a.level === 'bangkok') - (b.level === 'bangkok'))
    .map((r) => ({province: r.province, pts: String(r.path).split(' ').map((p) => p.split(',').map(Number))}));
  // Pointing at an outlet, on the map or in the list, lights it up in both.
  const light = (id, on) => document.querySelectorAll('[data-outlet="' + id + '"]').forEach((e) => e.classList.toggle('fr-hl', on));
  const roll = () => { const c = dash.data('ctx'); return c.status === 'ok' && c.data[0] ? c.data[0].roll || 1 : 1; };

  const short = (p) => ({กรุงเทพมหานคร: 'กรุงเทพฯ', นครศรีธรรมราช: 'นครศรีฯ', ประจวบคีรีขันธ์: 'ประจวบฯ', พระนครศรีอยุธยา: 'อยุธยา', สุราษฎร์ธานี: 'สุราษฎร์ฯ', อุบลราชธานี: 'อุบลฯ'}[p] || p);
  const WHOLE = [97.3, 105.7, 5.55, 20.5];
  // The area picked sets where the map opens: the box around its provinces, with a margin, or the whole country.
  const picked = () => { const p = dash.params(); return Boolean(p.block || p.tr || p.province); };
  const scopeBox = () => {
    const n = dash.data('net_rows');
    if (!picked() || n.status !== 'ok') return WHOLE;
    const inside = new Set(n.data.filter((r) => r.in_scope === 'yes').map((r) => r.province));
    let a = 180, b = -180, c = 90, d = -90;
    for (const r of rings(true)) {
      if (!inside.has(r.province)) continue;
      for (const [x, y] of r.pts) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
    }
    if (a > b) return WHOLE;
    const m = Math.max(0.06, Math.max(b - a, d - c) * 0.05);
    return [a - m, b + m, c - m, d + m];
  };

  // The one map: provinces shaded by ZONTES units, a dot for each outlet. It opens on the area picked;
  // the wheel zooms where the pointer is, a drag moves it, and a double-click goes back to the area picked.
  dash.draw('net-map', (el) => {
    if (!ok(el, ['net_rows', 'th_provinces', 'zontes_outlets', 'ctx'], 'the map')) return;
    const W = Math.max(200, el.clientWidth || 800), H = Math.max(200, el.clientHeight || 640);
    const p = dash.params(), key = [p.block, p.tr, p.province].join('|');
    const st = el.__view && el.__view.key === key ? el.__view : (el.__view = {key, box: null});
    const home = scopeBox();
    const byProv = Object.fromEntries(dash.data('net_rows').data.map((r) => [r.province, r]));
    const rl = roll(), outlets = dash.data('zontes_outlets').data;
    const tip = h('div', 'fr-tip');
    tip.hidden = true;
    const show = (lines, x, y) => {
      tip.replaceChildren(...lines.map((t, k) => h('div', k ? 'fr-tip-m' : 'fr-tip-h', t)));
      tip.hidden = false;
      tip.style.left = Math.min(Math.max(0, x + 12), W - tip.offsetWidth) + 'px';
      tip.style.top = Math.max(0, y - tip.offsetHeight - 10) + 'px';
    };
    // A box in degrees, widened or heightened to the card's shape, so the map fills the whole card.
    const fit = ([x0, x1, y0, y1]) => {
      const kx = Math.cos(((y0 + y1) / 2) * Math.PI / 180), w = (x1 - x0) * kx, hh = y1 - y0;
      const sc = Math.min((W - 10) / w, (H - 10) / hh), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const hw = W / sc / kx / 2, hh2 = H / sc / 2;
      return {x0: cx - hw, x1: cx + hw, y0: cy - hh2, y1: cy + hh2, kx, sc};
    };
    const homeSpan = fit(home).y1 - fit(home).y0;
    let raf = 0;
    const render = () => {
      raf = 0;
      const v = fit(st.box || home);
      const X = (lng) => (lng - v.x0) * v.kx * v.sc, Y = (lat) => (v.y1 - lat) * v.sc;
      const span = v.y1 - v.y0, near = span < 4, z = Math.sqrt(Math.max(1, homeSpan / span));
      const svg = s('svg', {viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'data-clip': '1',
        'aria-label': 'Map of Thailand: provinces shaded by ZONTES units, a dot for each ZONTES outlet'});
      const shapes = rings(near || picked());
      const g = s('g');
      for (const r of shapes) {
        const d = 'M' + r.pts.map(([a, b]) => X(a).toFixed(1) + ' ' + Y(b).toFixed(1)).join('L') + 'Z';
        const row = byProv[r.province];
        const path = s('path', {d, class: 'fr-prov fr-sh' + (row ? shade(row.units, rl) : 0) + (row && row.in_scope === 'no' ? ' fr-out' : '')});
        if (row) {
          const lines = [r.province, 'ZONTES ' + int(row.units) + ' units · share ' + (row.share == null ? NA : row.share.toFixed(1) + '%'),
            row.outlets ? row.outlets + ' outlets: Dealer ' + row.dealer + ' · Exclusive ' + row.exclusive + ' · Experience ' + row.experience : 'No ZONTES outlet'];
          path.addEventListener('pointermove', (e) => { if (st.drag) return; const b = el.getBoundingClientRect(), k = b.width / W || 1; show(lines, (e.clientX - b.left) / k, (e.clientY - b.top) / k); });
          path.addEventListener('pointerleave', () => { tip.hidden = true; });
        }
        g.append(path);
      }
      svg.append(g);
      // Dealers first, then Exclusive and Experience on top: the rarer types stay visible in a cluster. Dots grow a little as the map closes in.
      const r0 = Math.min(6, 4 * Math.sqrt(z));
      for (const [type, cls] of TYPES) {
        for (const o of outlets.filter((q) => q.type === type)) {
          const lat = Number(o.lat), lng = Number(o.lng);
          if (!(lng >= v.x0 && lng <= v.x1 && lat >= v.y0 && lat <= v.y1)) continue;
          const row = byProv[o.province];
          const dot = s('path', {d: circle(X(lng), Y(lat), type === 'Dealer' ? r0 : r0 + 0.8), class: 'fr-o ' + cls + (row && row.in_scope === 'no' ? ' fr-out' : ''), 'data-outlet': o.outlet});
          const lines = [o.name || 'ZONTES ' + type, type + ' · ' + [o.district, o.province].filter(Boolean).join(', '), o.phone ? 'Tel. ' + o.phone : ''].filter(Boolean);
          dot.addEventListener('pointerenter', () => { if (st.drag) return; show(lines, X(lng), Y(lat)); light(o.outlet, true); });
          dot.addEventListener('pointerleave', () => { tip.hidden = true; light(o.outlet, false); });
          svg.append(dot);
        }
      }
      // Names with outlet counts: the provinces of the area picked first, the busiest first; one that would cover another is left out.
      const cent = {};
      for (const r of shapes) {
        const c = (cent[r.province] = cent[r.province] || {x: 0, y: 0, a: 0});
        const n = r.pts.length;
        if (n > c.a) { c.x = r.pts.reduce((t, q) => t + q[0], 0) / n; c.y = r.pts.reduce((t, q) => t + q[1], 0) / n; c.a = n; }
      }
      const rows = dash.data('net_rows').data.slice()
        .sort((a, b) => (a.in_scope === b.in_scope ? 0 : a.in_scope === 'yes' ? -1 : 1) || b.outlets - a.outlets || b.units - a.units);
      const labs = [];
      for (const r of rows) {
        const c = cent[r.province];
        if (!c || c.x < v.x0 || c.x > v.x1 || c.y < v.y0 || c.y > v.y1) continue;
        if (r.in_scope === 'no' && !near) continue;
        if (!r.outlets && !r.units && !near) continue;
        labs.push(s('text', {class: 'fr-maplab' + (r.outlets ? '' : ' fr-maplab-gap'), x: X(c.x), y: Y(c.y) - 7, 'text-anchor': 'middle'}, short(r.province) + ' ' + r.outlets));
      }
      el.replaceChildren(svg, tip);
      const placed = [];
      for (const t of labs) {
        svg.append(t);
        const b = t.getBBox();
        if (b.x < 1 || b.y < 1 || b.x + b.width > W - 1 || b.y + b.height > H - 1) t.remove();
        else if (placed.some((q) => b.x < q.x + q.width + 2 && q.x < b.x + b.width + 2 && b.y < q.y + q.height && q.y < b.y + b.height)) t.remove();
        else placed.push(b);
      }
    };
    const redraw = () => { if (!raf) raf = requestAnimationFrame(render); };
    // Pointer position on the map, in degrees.
    const at = (e) => {
      const b = el.getBoundingClientRect(), v = fit(st.box || home), k = b.width / W || 1;
      return [v.x0 + (e.clientX - b.left) / k / v.sc / v.kx, v.y1 - (e.clientY - b.top) / k / v.sc];
    };
    el.onwheel = (e) => {
      e.preventDefault();
      const v = fit(st.box || home), [gx, gy] = at(e), f = e.deltaY < 0 ? 0.8 : 1.25;
      const w = (v.x1 - v.x0) * f, hgt = (v.y1 - v.y0) * f;
      if (hgt < 0.15 || hgt > (WHOLE[3] - WHOLE[2]) * 1.6) return;
      const rx = (gx - v.x0) / (v.x1 - v.x0), ry = (gy - v.y0) / (v.y1 - v.y0);
      st.box = [gx - rx * w, gx + (1 - rx) * w, gy - ry * hgt, gy + (1 - ry) * hgt];
      tip.hidden = true;
      redraw();
    };
    el.onpointerdown = (e) => { st.drag = {x: e.clientX, y: e.clientY, box: [fit(st.box || home)].map((v) => [v.x0, v.x1, v.y0, v.y1])[0], moved: false}; };
    el.onpointermove = (e) => {
      const d = st.drag;
      if (!d) return;
      const b = el.getBoundingClientRect(), v = fit(d.box), k = b.width / W || 1;
      const dx = (e.clientX - d.x) / k / v.sc / v.kx, dy = (e.clientY - d.y) / k / v.sc;
      if (!d.moved && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 4) return;
      d.moved = true;
      tip.hidden = true;
      st.box = [d.box[0] - dx, d.box[1] - dx, d.box[2] + dy, d.box[3] + dy];
      redraw();
    };
    el.onpointerup = el.onpointerleave = () => { st.drag = null; };
    el.ondblclick = () => { st.box = null; redraw(); };
    render();
  });


  // Shade key: the unit ranges of the five shades, for the period shown.
  dash.draw('net-key', (el) => {
    if (!ok(el, ['ctx'], 'the key')) return;
    const rl = roll();
    const lab = ['0', ...STEPS.map((x, k) => (k < STEPS.length - 1 ? int(x * rl) + '–' + int(STEPS[k + 1] * rl - 1) : int(x * rl) + '+'))];
    el.replaceChildren(...lab.map((t, k) => { const i = h('span', 'fr-key'); i.append(h('i', 'fr-sw fr-sh' + k), t); return i; }));
  });

  // Provinces in the area, most ZONTES units first, with their outlets; provinces with sales and no outlet stand out.
  dash.draw('net-table', (el) => {
    if (!ok(el, ['net_rows'], 'this table')) return;
    const all = dash.data('net_rows').data.filter((r) => r.in_scope === 'yes').sort((a, b) => b.units - a.units || b.outlets - a.outlets);
    const rows = all.slice(0, Number(el.getAttribute('data-max') || 16));
    const cols = [['units', 'Units', int], ['share', 'Share of mkt', (v) => (v == null ? NA : v.toFixed(1) + '%')], ['dealer', 'Dealer'], ['exclusive', 'Excl.'], ['experience', 'Exp.'], ['outlets', 'Outlets'], ['per_outlet', 'Units / outlet', (v) => (v == null ? '–' : v.toFixed(1))]];
    const head = h('tr');
    head.append(mark(h('th', null, 'Province'), 'net_rows', 'province'), ...cols.map(([f, l]) => mark(h('th', null, l), 'net_rows', f)));
    const body = h('tbody');
    for (const r of rows) {
      const tr = h('tr', r.outlets ? null : 'fr-gaprow');
      tr.setAttribute('data-key', r.province);
      tr.append(h('td', null, r.province), ...cols.map(([f, , fmt]) => h('td', f === 'outlets' ? 'fr-cur' : null, fmt ? fmt(r[f]) : r[f] ? String(r[f]) : '–')));
      body.append(tr);
    }
    const thead = h('thead');
    thead.append(head);
    el.replaceChildren(thead, body);
  });
  // The outlets of the province picked: Experience, then Exclusive, then Dealer, each by name.
  dash.draw('net-list', (el) => {
    if (!ok(el, ['zontes_outlets'], 'the outlets')) return;
    const prov = dash.params().province;
    const mine = dash.data('zontes_outlets').data.filter((o) => o.province === prov);
    if (!prov) { el.replaceChildren(); return; }
    if (!mine.length) { el.replaceChildren(h('p', 'fr-fail', 'No ZONTES outlet in this province.')); return; }
    const tight = mine.length > 20;
    el.classList.toggle('fr-tight', tight);
    el.classList.toggle('fr-two', mine.length > 8);
    const out = [];
    for (const [type, cls, label] of [['Experience', 'fr-o-exp', 'Experience'], ['Exclusive', 'fr-o-excl', 'Exclusive'], ['Dealer', 'fr-o-dealer', 'Dealer']]) {
      const list = mine.filter((o) => o.type === type).sort((a, b) => String(a.name).localeCompare(String(b.name), 'th'));
      if (!list.length) continue;
      const head = h('div', 'fr-ogroup');
      head.append(h('i', 'fr-ldot ' + cls), label + ' · ' + list.length);
      out.push(head);
      for (const o of list) {
        const item = h('div', 'fr-oitem');
        item.setAttribute('data-outlet', o.outlet);
        item.title = [o.name, o.district, o.phone ? 'Tel. ' + o.phone : ''].filter(Boolean).join(' · ');
        item.append(h('i', 'fr-ldot ' + cls), h('span', 'fr-oname', o.name || 'Outlet ' + o.outlet));
        if (!tight) item.append(h('span', 'fr-ometa', [o.district, o.phone].filter(Boolean).join(' · ')));
        item.addEventListener('pointerenter', () => light(o.outlet, true));
        item.addEventListener('pointerleave', () => light(o.outlet, false));
        out.push(item);
      }
    }
    el.replaceChildren(...out);
  });

  // How many of the area's provinces the table lists.
  dash.draw('net-more', (el) => {
    if (!ok(el, ['net_rows'], 'the count')) return;
    const n = dash.data('net_rows').data.filter((r) => r.in_scope === 'yes').length, max = Number(el.getAttribute('data-max') || 16);
    el.textContent = n > max ? 'Top ' + max + ' of ' + n + ' provinces by ZONTES units' : n + ' provinces by ZONTES units';
  });

  // The Greater Bangkok point shows only when the area picked has outlets there.
  // With a province picked, its outlet list takes the place of the Bangkok map.
  dash.onData(() => {
    const prov = Boolean(dash.params().province);
    document.querySelectorAll('.fr-when-prov,.fr-when-all').forEach((e) => {
      const off = e.classList.contains('fr-when-prov') ? !prov : prov;
      if (e.classList.contains('fr-slot')) e.classList.toggle('fr-off', off);
      else e.hidden = off;
    });
    const n = dash.data('net_sum');
    const none = n.status === 'ok' && n.data[0] && !n.data[0].gbkk_outlets;
    document.querySelectorAll('.fr-if-gbkk').forEach((e) => { e.hidden = Boolean(none); });
  });

  // Which page shows: the tabs set it, and every part of the sheet that belongs to one page follows.
  dash.onData(() => {
    const pg = dash.params().page === 'flash' ? 'flash' : 'net';
    // The two bodies share one place on the sheet; the one not shown keeps its size, so its drawings fit when it comes back.
    document.querySelectorAll('[data-page]').forEach((e) => {
      const off = e.getAttribute('data-page') !== pg;
      if (e.classList.contains('fr-layer')) e.classList.toggle('fr-off', off);
      else e.hidden = off;
    });
    document.querySelectorAll('.fr-tab').forEach((b) => {
      const on = b.getAttribute('data-to') === pg;
      b.classList.toggle('fr-tab-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  });
  document.querySelectorAll('.fr-tab').forEach((b) => b.addEventListener('click', () => dash.setParams({page: b.getAttribute('data-to')})));
})();
