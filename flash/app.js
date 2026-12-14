/* Drawing */
(() => {
  const NAME = {MARKET: 'Market', HONDA: 'Honda', YAMAHA: 'Yamaha', ZONTES: 'Zontes', VESPA: 'Vespa', OTHER: 'Other'};
  const BRANDS = ['MARKET', 'HONDA', 'YAMAHA', 'ZONTES', 'VESPA', 'OTHER'];
  const NA = 'n/a';
  const signed = (n, unit) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(1) + unit;
  const FMT = {
    int: (n) => (n == null ? NA : Math.round(n).toLocaleString('en-US')),
    pct: (n) => (n == null ? NA : n.toFixed(1) + '%'),
    idx: (n) => (n == null ? NA : n >= 1000 ? Math.round(n).toLocaleString('en-US') + '%' : n.toFixed(1) + '%'),
    spct: (n) => (n == null ? NA : signed(n, '%')),
    spts: (n) => (n == null ? NA : signed(n, '%')),
    num1: (n) => (n == null ? NA : n.toFixed(1)),
    text: (v) => (v == null ? NA : String(v)),
  };
  const tiny = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : FMT.int(n));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const compact = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : FMT.int(n));
  const h = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const SVG = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs, text) => {
    const e = document.createElementNS(SVG, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  };
  const mark = (e, source, field, where) => {
    e.setAttribute('data-source', source);
    e.setAttribute('data-field', field);
    if (where) e.setAttribute('data-where', where);
    return e;
  };
  const dot = (brand) => {
    const d = h('i', 'fr-dot');
    d.style.background = 'var(--fr-' + brand.toLowerCase() + ')';
    return d;
  };
  // What every drawing does first: skeleton while loading, a dash or a message when there is nothing to draw.
  const ready = (el, ids, what) => {
    const st = ids.map((id) => dash.data(id).status);
    el.classList.toggle('dash-skeleton', st.includes('loading'));
    if (st.every((x) => x === 'ok') && ids.every((id) => id !== 'ctx' || dash.data(id).data.length)) return true;
    if (st.includes('error')) el.replaceChildren(h(el.tagName === 'TABLE' ? 'caption' : 'p', 'fr-fail', "Couldn't load " + what + '.'));
    else if (el.tagName === 'TABLE' || el.tagName === 'SELECT') el.replaceChildren();
    else el.textContent = '—';
    return false;
  };
  const findRow = (el, rows) => {
    const w = el.getAttribute('data-where');
    if (!w) return rows[Number(el.getAttribute('data-row') || 0)];
    const conds = w.split('&').map((p) => p.split('=').map(decodeURIComponent));
    return rows.find((r) => conds.every(([k, v]) => String(r[k]) === v));
  };

  // Every number or word inside a sentence, a heading or a card's stat line.
  dash.draw('num', (el) => {
    const d = dash.data(el.getAttribute('data-source'));
    el.classList.toggle('dash-skeleton', d.status === 'loading');
    const row = d.status === 'ok' && Array.isArray(d.data) ? findRow(el, d.data) : null;
    el.textContent = row ? FMT[el.getAttribute('data-fmt') || 'int'](row[el.getAttribute('data-field')]) : '—';
  });

  // From and To. To is the period the page reports; From is where the charts start, any of the 11 months before To.
  dash.draw('month-select', (sel) => {
    const role = sel.getAttribute('data-role') || 'to';
    const m = dash.data('months'), c = dash.data('ctx');
    const all = m.status === 'ok' ? m.data : [];
    const cur = c.status === 'ok' ? c.data[0] : null;
    let list = all;
    if (role === 'from') {
      const at = cur ? all.findIndex((r) => r.ym === cur.ym) : -1;
      list = at < 0 ? [] : all.slice(at + 1, at + 12);
    }
    sel.replaceChildren(...list.map((r) => new Option(r.label, r.ym)));
    sel.disabled = !list.length;
    if (cur) sel.value = role === 'from' ? cur.from : cur.ym;
    sel.onchange = () => dash.setParams(role === 'from' ? {from: sel.value} : {month: sel.value});
  });

  // Block, TR and province filters. Each list narrows to what the level above allows; picking a TR or a province also sets the levels above it.
  dash.draw('area-select', (sel) => {
    const level = sel.getAttribute('data-level'), a = dash.data('areas'), p = dash.params();
    const all = a.status === 'ok' ? a.data : [];
    let list = all;
    if (level === 'tr' && p.block) list = all.filter((r) => r.block === p.block);
    if (level === 'province') list = all.filter((r) => (p.tr ? r.tr === p.tr : p.block ? r.block === p.block : true));
    const vals = [...new Set(list.map((r) => r[level]))];
    if (level === 'province') vals.sort((x, y) => x.localeCompare(y, 'th'));
    const any = {block: 'All Blocks', tr: 'All TRs', province: 'All provinces'}[level];
    const prefix = {block: 'Block ', tr: 'TR ', province: ''}[level];
    sel.replaceChildren(new Option(any, ''), ...vals.map((v) => new Option(prefix + v, v)));
    sel.value = vals.includes(p[level]) ? p[level] : '';
    sel.disabled = !all.length;
    sel.onchange = () => {
      const v = sel.value, row = all.find((r) => r[level] === v);
      if (level === 'block') dash.setParams({block: v, tr: '', province: ''});
      else if (level === 'tr') dash.setParams({block: row ? row.block : p.block || '', tr: v, province: ''});
      else dash.setParams({block: row ? row.block : p.block || '', tr: row ? row.tr : p.tr || '', province: v});
    };
  });

  // Column chart: one brand, a bar for each month from From to To, the last one in full color.
  // Bars are as tall as the average per working day; under each bar: month, share (Market: working days), CLM and CLY.
  dash.draw('chart', (el) => {
    if (!ready(el, ['trend'], 'this chart')) return;
    const brand = el.getAttribute('data-brand');
    const rows = dash.data('trend').data.filter((r) => r.brand === brand);
    if (!rows.length) { el.replaceChildren(h('p', 'fr-fail', 'No complete months in this range.')); return; }
    const W = Math.max(180, el.clientWidth || 280), H = Math.max(130, el.clientHeight || 160);
    const isMarket = brand === 'MARKET';
    const small = (W - 30) / rows.length < 38, gut = small ? 34 : 30, slot = (W - gut) / rows.length;
    const daily = rows.every((r) => r.per_day != null);
    const size = (r) => (daily ? r.per_day : r.units);
    const top = small ? 15 : daily ? 28 : 16, barH = H - top - 56;
    const bw = Math.min(26, slot * 0.56);
    const max = Math.max(...rows.map(size)) || 1;
    const last = rows.length - 1;
    // CLM and CLY are percentages of the earlier period: 100% = no change. Narrow bars get whole numbers.
    const chg = (v) => (v == null ? NA : !small ? FMT.idx(v) : v >= 999.5 ? (Math.round(v / 100) / 10) + 'K%' : Math.round(v) + '%');
    const under = (r) => (isMarket ? (r.working_days == null ? NA : String(r.working_days)) : r.share == null ? NA : small ? Math.round(r.share) + '%' : FMT.pct(r.share));
    // A value under a bar; on narrow bars the % sign is set smaller so neighbors keep apart.
    const row = (x, y, str, cur) => {
      const t = s('text', {x, y, 'text-anchor': 'middle', class: 'fr-sm' + cur});
      if (small && str.endsWith('%')) t.append(str.slice(0, -1), s('tspan', {class: 'fr-pc'}, '%'));
      else t.textContent = str;
      return t;
    };
    const svg = s('svg', {viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', class: small ? 'fr-tiny' : '',
      'aria-label': NAME[brand] + ' units, average per working day, ' + (isMarket ? 'working days' : 'share of market') + ', CLM and CLY, ' + rows[0].month + ' to ' + rows[last].month + ': ' +
        rows.map((r) => r.month + ' ' + FMT.int(r.units) + (daily ? ', ' + FMT.int(r.per_day) + ' per day' : '') + ', ' + under(r) + (isMarket ? ' working days' : ' share') + ', CLM ' + FMT.idx(r.mom_pct) + ', CLY ' + FMT.idx(r.yoy_pct)).join('; ')});
    const base = top + barH;
    svg.append(s('line', {x1: gut, x2: W, y1: base + 0.5, y2: base + 0.5, class: 'fr-base'}),
      s('text', {x: 0, y: base + 26, class: 'fr-rl'}, isMarket ? 'Days' : 'Share'),
      s('text', {x: 0, y: base + 38, class: 'fr-rl'}, 'CLM'),
      s('text', {x: 0, y: base + 50, class: 'fr-rl'}, 'CLY'));
    const tip = h('div', 'fr-tip');
    tip.hidden = true;
    const labels = [];
    const show = (r, x, y) => {
      tip.replaceChildren(
        h('div', 'fr-tip-h', NAME[brand] + ' · ' + r.month + "'" + r.ym.slice(2, 4)),
        h('div', null, FMT.int(r.units) + ' units'),
      );
      if (r.per_day != null) tip.append(h('div', null, FMT.int(r.per_day) + ' per working day (' + r.working_days + ' days)'));
      if (!isMarket) tip.append(h('div', null, 'Share ' + FMT.pct(r.share)));
      tip.append(h('div', 'fr-tip-m', 'CLM ' + FMT.idx(r.mom_pct) + ' · CLY ' + FMT.idx(r.yoy_pct)));
      tip.hidden = false;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = Math.max(0, Math.min(W - tw, x - tw / 2)) + 'px';
      tip.style.top = (y - th - 8 < -30 ? y + 12 : y - th - 8) + 'px';
    };
    rows.forEach((r, i) => {
      const cx = gut + slot * i + slot / 2, bh = Math.max(1, (size(r) / max) * barH), y = base - bh;
      const x0 = cx - bw / 2, x1 = cx + bw / 2, rr = Math.min(4, bw / 2, bh);
      const bar = s('path', {class: 'fr-bar' + (i === last ? ' fr-bar-cur' : ''),
        d: 'M' + x0 + ',' + base + 'V' + (y + rr) + 'Q' + x0 + ',' + y + ' ' + (x0 + rr) + ',' + y + 'H' + (x1 - rr) + 'Q' + x1 + ',' + y + ' ' + x1 + ',' + (y + rr) + 'V' + base + 'Z'});
      bar.style.fill = 'var(--fr-' + brand.toLowerCase() + ')';
      const cur = i === last ? ' fr-cur' : '';
      const two = daily && !small;
      const lab = s('text', {x: cx, y: y - (two ? 16 : 5), 'text-anchor': 'middle', class: 'fr-bl' + cur}, small ? tiny(r.units) : FMT.int(r.units));
      if (!small) labels.push([lab, r.units]);
      svg.append(bar);
      // Where bars stand closer than a label is wide, every second bar is labeled, counting back from the last.
      if (slot >= 24 || (last - i) % 2 === 0) svg.append(lab);
      if (two) svg.append(s('text', {x: cx, y: y - 4, 'text-anchor': 'middle', class: 'fr-bl' + cur}, '(' + FMT.int(r.per_day) + ')'));
      svg.append(
        s('text', {x: cx, y: base + 13, 'text-anchor': 'middle', class: 'fr-ax' + cur}, r.month),
        row(cx, base + 26, under(r), cur),
        row(cx, base + 38, chg(r.mom_pct), cur),
        row(cx, base + 50, chg(r.yoy_pct), cur));
      const hit = s('rect', {x: gut + slot * i, y: 0, width: slot, height: H, fill: 'transparent', tabindex: 0,
        'aria-label': r.month + ' ' + FMT.int(r.units) + ' units' + (daily ? ', ' + FMT.int(r.per_day) + ' per working day' : '') + ', ' + under(r) + (isMarket ? ' working days' : ' share') + ', CLM ' + FMT.idx(r.mom_pct) + ', CLY ' + FMT.idx(r.yoy_pct)});
      hit.addEventListener('pointerenter', () => show(r, cx, y));
      hit.addEventListener('focus', () => show(r, cx, y));
      hit.addEventListener('pointerleave', () => { tip.hidden = true; });
      hit.addEventListener('blur', () => { tip.hidden = true; });
      svg.append(hit);
    });
    el.replaceChildren(svg, tip);
    // The values under the bars shrink until neighbors keep a clear gap, never below 6px.
    const vals = [...svg.querySelectorAll('text.fr-sm')];
    const widest = Math.max(0, ...vals.map((t) => t.getBBox().width)), room = slot - 6;
    if (widest > room) {
      const fs = Math.max(6, parseFloat(getComputedStyle(vals[0]).fontSize) * room / widest);
      vals.forEach((t) => { t.style.fontSize = fs + 'px'; });
      svg.querySelectorAll('.fr-pc').forEach((t) => { t.style.fontSize = (fs * 0.75) + 'px'; });
    }
    // Full numbers where they fit between neighbors, short ones (139.5K) where they don't.
    if (labels.some(([t]) => t.getComputedTextLength() > slot - 3)) labels.forEach(([t, u]) => { t.textContent = compact(u); });
  });

  // Section 1: one group of rows for each brand, a column for each Block, TR or province inside the area picked.
  dash.draw('child-matrix', (el) => {
    if (!ready(el, ['by_child', 'ctx'], 'the breakdown table')) return;
    const rows = dash.data('by_child').data, c = dash.data('ctx').data[0];
    const areas = [...new Set(rows.map((r) => r.area))];
    const get = (k, b) => rows.find((r) => r.area === k && r.brand === b) || {};
    const head = h('tr');
    head.append(h('th', null, c.child_level), ...areas.map((k) => {
      const th = h('th', k === 'All' ? 'fr-tot' : 'fr-trunc', k === 'All' ? 'Total' : k);
      if (k !== 'All') th.title = c.child_level + ' ' + k;
      return th;
    }));
    const thead = h('thead');
    thead.append(head);
    const out = [thead];
    for (const b of BRANDS) {
      const body = h('tbody');
      const line = (label, field, fmt, cls) => {
        const tr = h('tr', cls), first = h('td');
        if (cls === 'fr-lead') first.append(dot(b), label);
        else first.textContent = label;
        tr.append(first, ...areas.map((k) => mark(h('td', k === 'All' ? 'fr-tot' : null, FMT[fmt](get(k, b)[field])), 'by_child', field, 'area=' + encodeURIComponent(k) + '&brand=' + b)));
        return tr;
      };
      body.append(line(NAME[b], 'units', 'int', 'fr-lead'));
      body.append(line('CLY', 'yoy_pct', 'idx', 'fr-minor'));
      if (b !== 'MARKET') body.append(line('Share', 'share', 'pct', 'fr-minor'));
      out.push(body);
    }
    el.classList.toggle('fr-dense', areas.length > 7);
    el.classList.remove('fr-xdense');
    el.replaceChildren(...out);
    // Cumulative views carry longer numbers: one more step down in size where the table would not fit its card.
    if (el.parentElement && el.offsetWidth > el.parentElement.clientWidth - 27) el.classList.add('fr-xdense');
  });

  // Section 1, second card: Honda share in each of those areas over the chart months, six at most.
  dash.draw('child-trend', (el) => {
    if (!ready(el, ['honda_child_trend', 'agg', 'ctx'], 'this table')) return;
    const rows = dash.data('honda_child_trend').data, c = dash.data('ctx').data[0];
    const all = dash.data('agg').data.months, to = all.indexOf(c.ym);
    const count = rows.length ? Object.keys(rows[0]).filter((k) => /^m\d+$/.test(k)).length : 0;
    const months = all.slice(to - count + 1, to + 1).map((ym) => MON[Number(ym.slice(5)) - 1]);
    const head = h('tr');
    head.append(mark(h('th', null, c.child_level), 'honda_child_trend', 'area'));
    months.forEach((m, j) => head.append(mark(h('th', j === months.length - 1 ? 'fr-cur' : null, m), 'honda_child_trend', 'm' + (j + 1))));
    const thead = h('thead'), body = h('tbody');
    thead.append(head);
    for (const r of rows) {
      const tr = h('tr', r.area === 'All' ? 'fr-total-row' : null);
      tr.setAttribute('data-key', r.area);
      tr.append(h('td', null, r.area === 'All' ? 'Total' : r.area));
      months.forEach((m, j) => tr.append(h('td', j === months.length - 1 ? 'fr-cur' : null, FMT.pct(r['m' + (j + 1)]))));
      body.append(tr);
    }
    el.classList.toggle('fr-dense', rows.length > 7);
    el.replaceChildren(thead, body);
  });

  // Section 3: the result card (data-kind="month") and the year-to-date card (data-kind="ytd"), a row for each brand.
  dash.draw('brand-table', (el) => {
    if (!ready(el, ['by_brand', 'ctx'], 'this table')) return;
    const rows = dash.data('by_brand').data, c = dash.data('ctx').data[0];
    const cols = el.getAttribute('data-kind') === 'ytd'
      ? [['ytd_units', c.ytd_label, 'int', 'fr-big'], ['ytd_prev_units', c.ytd_prev_label, 'int'], ['ytd_pct', 'CLY', 'idx'], ['ytd_share', 'Share', 'pct']]
      : [['units', 'Units', 'int', 'fr-big'], ['per_day', 'Per day', 'int'], ['mom_pct', 'CLM', 'idx'], ['yoy_pct', 'CLY', 'idx'], ['share', 'Share', 'pct']];
    const head = h('tr');
    head.append(mark(h('th', null, 'Brand'), 'by_brand', 'brand'), ...cols.map(([field, label]) => mark(h('th', null, label), 'by_brand', field)));
    const thead = h('thead'), body = h('tbody');
    thead.append(head);
    for (const b of BRANDS) {
      const r = rows.find((x) => x.brand === b);
      if (!r) continue;
      const tr = h('tr');
      tr.setAttribute('data-key', b);
      const name = h('td');
      name.append(dot(b), NAME[b]);
      tr.append(name, ...cols.map(([field, label, fmt, cls]) => h('td', cls || (/share$/.test(field) ? 'fr-gap' : null), b === 'MARKET' && /share/.test(field) ? '–' : FMT[fmt](r[field]))));
      body.append(tr);
    }
    el.replaceChildren(thead, body);
  });

  // The sentence about the areas below shows only when there are areas below; a single province gets the other one.
  dash.onData(() => {
    const n = dash.data('child_notes'), c = dash.data('ctx');
    const leaf = n.status === 'ok' && c.status === 'ok' && c.data.length > 0 && n.data.length === 0;
    document.querySelectorAll('.fr-if-children').forEach((e) => { e.hidden = leaf; });
    document.querySelectorAll('.fr-if-leaf').forEach((e) => { e.hidden = !leaf; });
    // The View control shows the view in use, after a Reset too.
    const roll = String(dash.params().roll || '1');
    document.querySelectorAll('.fr-roll').forEach((e) => { if (e.value !== roll && document.activeElement !== e) e.value = roll; });
  });

  // The page is a fixed 1600 × 900 sheet, scaled to the width it is given, or to the whole screen in full screen.
  const fit = () => document.querySelectorAll('.fr-fit').forEach((box) => {
    const stage = box.querySelector('.fr-stage');
    if (!stage) return;
    const full = document.fullscreenElement === box;
    const w = box.clientWidth, ht = box.clientHeight;
    if (!w) return;
    const k = full ? Math.min(w / 1600, ht / 900) : Math.max(w / 1600, 0.5);
    stage.style.transform = 'scale(' + k + ')';
    stage.style.left = (full ? Math.max(0, (w - 1600 * k) / 2) : 0) + 'px';
    stage.style.top = (full ? Math.max(0, (ht - 900 * k) / 2) : 0) + 'px';
    box.style.height = full ? '' : Math.round(900 * k) + 'px';
    box.querySelectorAll('.fr-full-on').forEach((e) => { e.hidden = full; });
    box.querySelectorAll('.fr-full-off').forEach((e) => { e.hidden = !full; });
  });
  fit();
  window.addEventListener('resize', fit);
  document.addEventListener('fullscreenchange', fit);
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(fit);
    document.querySelectorAll('.fr-fit').forEach((box) => ro.observe(box));
  }

  document.querySelectorAll('.fr-full').forEach((btn) => btn.addEventListener('click', () => {
    const box = btn.closest('.fr-fit');
    const blocked = () => document.querySelectorAll('.fr-full-note').forEach((e) => { e.hidden = false; });
    if (document.fullscreenElement) document.exitFullscreen();
    else if (box && box.requestFullscreen && document.fullscreenEnabled !== false) box.requestFullscreen().catch(blocked);
    else blocked();
  }));
  // Export: paints the sheet as it shows, without the row of controls, onto a 2560 × 1440 canvas and offers it as a PNG.
  const paint = (box) => {
    const stage = box.querySelector('.fr-stage');
    const sr = stage.getBoundingClientRect(), k = sr.width / 1600;
    const canvas = document.createElement('canvas');
    canvas.width = 2560;
    canvas.height = 1440;
    const g = canvas.getContext('2d');
    g.scale(1.6, 1.6);
    g.textBaseline = 'middle';
    const at = (r) => ({x: (r.left - sr.left) / k, y: (r.top - sr.top) / k, w: r.width / k, h: r.height / k});
    const clear = (c) => !c || c === 'transparent' || /,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);
    const font = (cs) => cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const round = (r, rad) => { g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, Math.max(0, Math.min(rad, r.w / 2, r.h / 2))); };
    const boxOf = (el, cs) => {
      const r = at(el.getBoundingClientRect());
      if (!r.w || !r.h) return;
      const rad = cs.borderTopLeftRadius.endsWith('%') ? Math.min(r.w, r.h) * parseFloat(cs.borderTopLeftRadius) / 100 : parseFloat(cs.borderTopLeftRadius) || 0;
      if (!clear(cs.backgroundColor)) { round(r, rad); g.fillStyle = cs.backgroundColor; g.fill(); }
      const side = (n) => (cs['border' + n + 'Style'] === 'none' ? 0 : parseFloat(cs['border' + n + 'Width']) || 0);
      const t = side('Top'), rt = side('Right'), b = side('Bottom'), l = side('Left');
      if (t && t === rt && t === b && t === l) {
        round({x: r.x + t / 2, y: r.y + t / 2, w: r.w - t, h: r.h - t}, rad);
        g.strokeStyle = cs.borderTopColor; g.lineWidth = t; g.stroke();
        return;
      }
      if (t) { g.fillStyle = cs.borderTopColor; g.fillRect(r.x, r.y, r.w, t); }
      if (b) { g.fillStyle = cs.borderBottomColor; g.fillRect(r.x, r.y + r.h - b, r.w, b); }
      if (l) { g.fillStyle = cs.borderLeftColor; g.fillRect(r.x, r.y, l, r.h); }
      if (rt) { g.fillStyle = cs.borderRightColor; g.fillRect(r.x + r.w - rt, r.y, rt, r.h); }
    };
    // Words go where the page put them, one at a time, so wrapped lines and spacing come out as shown.
    const words = (node, cs) => {
      const cut = node.parentElement.closest('.fr-lede,.fr-sub,.fr-tag,.fr-stat,.fr-foot,.fr-trunc');
      g.save();
      if (cut) { const c = at(cut.getBoundingClientRect()); g.beginPath(); g.rect(c.x, c.y - 2, c.w, c.h + 4); g.clip(); }
      g.font = font(cs);
      g.fillStyle = cs.color;
      const range = document.createRange(), re = /\S+/g;
      let m;
      while ((m = re.exec(node.nodeValue))) {
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const r = at(range.getBoundingClientRect());
        if (r.w) g.fillText(m[0], r.x, r.y + r.h / 2, r.w + 1);
      }
      g.restore();
    };
    const shape = (el, cs) => {
      const tag = el.tagName.toLowerCase();
      const o = at(el.ownerSVGElement ? el.ownerSVGElement.getBoundingClientRect() : el.getBoundingClientRect());
      g.save();
      if (tag === 'path') {
        // A map keeps its shapes inside its own box; strokes draw the borders between provinces and around dots.
        if (el.ownerSVGElement && el.ownerSVGElement.hasAttribute('data-clip')) { g.beginPath(); g.rect(o.x, o.y, o.w, o.h); g.clip(); }
        g.translate(o.x, o.y);
        const p = new Path2D(el.getAttribute('d')), op = parseFloat(cs.opacity || '1');
        if (cs.fill && cs.fill !== 'none') { g.globalAlpha = parseFloat(cs.fillOpacity) * op; g.fillStyle = cs.fill; g.fill(p); }
        const sw = parseFloat(cs.strokeWidth);
        if (cs.stroke && cs.stroke !== 'none' && sw > 0) {
          g.globalAlpha = parseFloat(cs.strokeOpacity) * op;
          g.strokeStyle = cs.stroke;
          g.lineWidth = sw;
          g.setLineDash(cs.strokeDasharray && cs.strokeDasharray !== 'none' ? cs.strokeDasharray.split(/[ ,]+/).map(parseFloat) : []);
          g.stroke(p);
        }
      } else if (tag === 'line') {
        g.strokeStyle = cs.stroke;
        g.lineWidth = parseFloat(cs.strokeWidth) || 1;
        g.beginPath();
        g.moveTo(o.x + Number(el.getAttribute('x1')), o.y + Number(el.getAttribute('y1')));
        g.lineTo(o.x + Number(el.getAttribute('x2')), o.y + Number(el.getAttribute('y2')));
        g.stroke();
      } else if (tag === 'text') {
        const r = at(el.getBoundingClientRect()), pc = el.querySelector('tspan');
        g.font = font(cs);
        g.fillStyle = cs.fill;
        if (!pc) { if (r.w) g.fillText(el.textContent, r.x, r.y + r.h / 2, r.w + 1); }
        else {
          // A value with a smaller % sign: the value ends where the sign starts.
          const p = at(pc.getBoundingClientRect()), ps = getComputedStyle(pc);
          g.textAlign = 'right';
          g.fillText(el.firstChild.nodeValue, p.x, r.y + r.h / 2);
          g.textAlign = 'left';
          g.font = font(ps);
          g.fillText(pc.textContent, p.x, r.y + r.h / 2);
        }
      }
      g.restore();
    };
    const walk = (el) => {
      if (el.hidden || el.matches('.fr-controls,.fr-tip,.fr-tabs')) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const drawn = el instanceof SVGElement;
      if (drawn) shape(el, cs);
      else boxOf(el, cs);
      for (const n of el.childNodes) {
        if (n.nodeType === 1) walk(n);
        else if (n.nodeType === 3 && !drawn && n.nodeValue.trim()) words(n, cs);
      }
    };
    walk(stage);
    return canvas;
  };
  // A zip in "stored" form: the pictures are PNG already, so they go in as they are. Names are UTF-8.
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const put = (view, fields) => fields.forEach(([at, v, w]) => (w === 4 ? view.setUint32(at, v, true) : view.setUint16(at, v, true)));
  const zip = (files, when) => {
    const enc = new TextEncoder(), parts = [], dir = [];
    const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
    const date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
    let off = 0;
    for (const f of files) {
      const name = enc.encode(f.path), crc = crc32(f.data), n = f.data.length;
      const head = new DataView(new ArrayBuffer(30));
      put(head, [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, n, 4], [22, n, 4], [26, name.length, 2], [28, 0, 2]]);
      const cen = new DataView(new ArrayBuffer(46));
      put(cen, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, n, 4], [24, n, 4], [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]]);
      parts.push(head, name, f.data);
      dir.push(cen, name);
      off += 30 + name.length + n;
    }
    const size = dir.reduce((t, p) => t + p.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    put(end, [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, off, 4], [20, 0, 2]]);
    return new Blob([...parts, ...dir, end], {type: 'application/zip'});
  };
  const two = (n) => String(n).padStart(2, '0');
  const stamp = (d) => two(d.getDate()) + '.' + two(d.getMonth() + 1) + '.' + String(d.getFullYear()).slice(2);
  const clean = (t) => t.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  // A file name for the area in view: Block-TR-Province, Block-TR, Block, or the whole country.
  const areaName = (p, day) => clean((p.block ? 'Block ' + p.block : 'All Thailand') + (p.tr ? '-TR ' + p.tr : '') + (p.province ? '-' + p.province : '') + '-Update ' + day);
  const png = (box) => new Promise((done) => paint(box).toBlob(done, 'image/png'));
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // After a filter changes, wait until the sheet shows the new area, then a moment for the drawings.
  const settle = async (want) => {
    for (let i = 0; i < 80; i++) {
      const c = dash.data('ctx');
      if (c.status === 'ok' && c.data[0] && c.data[0].scope_label === want) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    await frame();
    await new Promise((r) => setTimeout(r, 150));
    await frame();
  };

  document.querySelectorAll('.fr-export').forEach((btn) => btn.addEventListener('click', async () => {
    const box = btn.closest('.fr-fit');
    const note = (show) => document.querySelectorAll('.fr-export-note').forEach((e) => { e.hidden = !show; });
    const p0 = Object.assign({}, dash.params()), now = new Date(), day = stamp(now);
    btn.disabled = true;
    try {
      const downloads = await claude.use('downloads');
      if (!downloads) throw {code: 'unavailable'};
      // Every area in the export: the one picked if it is a TR or a province, else every TR and province of the Block picked or of the country.
      const areas = (dash.data('areas').status === 'ok' ? dash.data('areas').data : []).filter((a) => !p0.block || a.block === p0.block);
      // Province picked: that province. TR: its summary and its provinces. Block: its summary, its TRs and their provinces.
      // Nothing picked: the whole country's summary, then every Block, TR and province.
      const jobs = [];
      const addTr = (block, t) => {
        jobs.push({p: {block, tr: t, province: ''}, want: 'TR ' + t});
        areas.filter((a) => a.tr === t).sort((a, b) => a.province.localeCompare(b.province, 'th'))
          .forEach((a) => jobs.push({p: {block, tr: t, province: a.province}, want: a.province}));
      };
      const addBlock = (block) => {
        jobs.push({p: {block, tr: '', province: ''}, want: 'Block ' + block});
        [...new Set(areas.filter((a) => a.block === block).map((a) => a.tr))].sort().forEach((t) => addTr(block, t));
      };
      if (p0.province) {
        const a = areas.find((x) => x.province === p0.province);
        if (a) jobs.push({p: {block: a.block, tr: a.tr, province: a.province}, want: a.province});
      } else if (p0.tr) {
        const a = areas.find((x) => x.tr === p0.tr);
        if (a) addTr(a.block, a.tr);
      } else if (p0.block) {
        addBlock(p0.block);
      } else {
        jobs.push({p: {block: '', tr: '', province: ''}, want: 'All Thailand'});
        [...new Set(areas.map((a) => a.block))].sort().forEach(addBlock);
      }
      if (!jobs.length) throw {code: 'unavailable'};
      // Both pages of each area, in one zip with a folder for each Block.
      const PAGES = [['net', 'ZONTES Network'], ['flash', 'Flash Report']];
      const files = [], total = jobs.length * PAGES.length;
      btn.classList.add('fr-busy');
      btn.style.setProperty('--all', total);
      try {
        for (let i = 0; i < jobs.length; i++) {
          for (let k = 0; k < PAGES.length; k++) {
            btn.style.setProperty('--done', i * PAGES.length + k);
            dash.setParams(Object.assign({page: PAGES[k][0]}, jobs[i].p));
            await settle(jobs[i].want);
            const blob = await png(box);
            if (!blob) throw {code: 'unavailable'};
            files.push({path: (jobs[i].p.block ? 'Block ' + jobs[i].p.block + '/' : '') + clean(areaName(jobs[i].p, day) + ' - ' + PAGES[k][1]) + '.png', data: new Uint8Array(await blob.arrayBuffer())});
          }
        }
      } finally {
        btn.classList.remove('fr-busy');
        dash.setParams({page: p0.page === 'flash' ? 'flash' : 'net', block: p0.block || '', tr: p0.tr || '', province: p0.province || ''});
      }
      await downloads.save({filename: clean('Dashboard summary Update ' + day + ' - ' + two(now.getHours()) + '.' + two(now.getMinutes())) + '.zip', data: zip(files, now)});
      note(false);
    } catch (e) {
      // Saying no to the save prompt is not a fault; anything else is told at the foot of the page.
      note(!(e && (e.code === 'declined' || e.code === 'rate_limited')));
    }
    btn.disabled = false;
  }));

  document.querySelectorAll('.fr-roll').forEach((sel) => sel.addEventListener('change', () => dash.setParams({roll: sel.value})));
  // Reset clears the filters and keeps the page in view.
  document.querySelectorAll('.fr-reset').forEach((btn) => btn.addEventListener('click', () => {
    const page = dash.params().page;
    dash.resetParams();
    dash.setParams({page: page === 'flash' ? 'flash' : 'net'});
  }));
})();
