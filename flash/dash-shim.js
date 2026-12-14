/* Flash Report V17.2 — ตัวแทน runtime ของแดชบอร์ด (dash.*) สำหรับรันบน GitHub Pages
   ข้อมูล NP ดึงจากหลังบ้านกลาง (Firebase Storage: hub/np) · ไฟล์อ้างอิง (วันทำการ, แผนที่, ร้าน ZONTES) อยู่ในโฟลเดอร์นี้ */
(function () {
  'use strict';
  var ST = {}, DATA = {}, MSG = {}, calcs = {}, draws = {}, onD = [], params = {}, ver = 0, queued = false;
  try { params = JSON.parse(sessionStorage.getItem('fr-params') || '{}'); } catch (e) { params = {}; }
  var BRANDS = { HONDA: 'HONDA', YAMAHA: 'YAMAHA', ZONTES: 'ZONTES', VESPA: 'VESPA' };
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
    'ม.ค.': 1, 'ก.พ.': 2, 'มี.ค.': 3, 'เม.ย.': 4, 'พ.ค.': 5, 'มิ.ย.': 6, 'ก.ค.': 7, 'ส.ค.': 8, 'ก.ย.': 9, 'ต.ค.': 10, 'พ.ย.': 11, 'ธ.ค.': 12 };
  var two = function (n) { return String(n).padStart(2, '0'); };
  var yearOf = function (y) { y = Number(y); if (y < 100) y += 2000; if (y > 2400) y -= 543; return y; };
  // หัวคอลัมน์เดือน: 2026-11 · 11/2026 · Nov-26 · Nov 2026 · พ.ย. 69 · วันที่ Excel (ตัวเลข) → "YYYY-MM"
  function monthKey(h) {
    if (h == null || h === '') return null;
    if (typeof h === 'number' && h > 20000 && h < 80000) { var d = new Date(Math.round((h - 25569) * 864e5)); return d.getUTCFullYear() + '-' + two(d.getUTCMonth() + 1); }
    if (h instanceof Date) return h.getFullYear() + '-' + two(h.getMonth() + 1);
    var s = String(h).trim(), m;
    if ((m = /^(\d{4})[-\/.](\d{1,2})(?:[-\/.]\d{1,2})?$/.exec(s))) return yearOf(m[1]) + '-' + two(m[2]);
    if ((m = /^(\d{1,2})[-\/.](\d{4}|\d{2})$/.exec(s))) return yearOf(m[2]) + '-' + two(m[1]);
    if ((m = /^([A-Za-z]{3})[A-Za-z]*[\s\-'’.]*(\d{2,4})$/.exec(s)) && MON[m[1].toLowerCase()]) return yearOf(m[2]) + '-' + two(MON[m[1].toLowerCase()]);
    if ((m = /^([ก-๙.]+)\s*(\d{2,4})$/.exec(s)) && MON[m[1]]) return yearOf(Number(m[2]) < 100 ? Number(m[2]) + 2500 : m[2]) + '-' + two(MON[m[1]]);
    return null;
  }
  var norm = function (s) { return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' '); };
  var COLS = { block: /^(block|blk|บล็อก|บล๊อก)$/, tr: /^(tr|tr no\.?|เขต)$/, province: /^(province|จังหวัด|prov)$/, brand: /^(brand|maker|ยี่ห้อ|แบรนด์|make)$/ };
  // ตาราง (array of arrays) → แถว NP แบบเดียวกับไฟล์เดิม: block, tr, province, brand, YYYY-MM…
  function fromTable(aoa) {
    for (var hi = 0; hi < Math.min(aoa.length, 40); hi++) {
      var row = aoa[hi] || [], idx = {}, months = [];
      row.forEach(function (c, j) {
        var n = norm(c);
        Object.keys(COLS).forEach(function (k) { if (idx[k] == null && COLS[k].test(n)) idx[k] = j; });
        var mk = monthKey(c); if (mk) months.push([j, mk]);
      });
      if (idx.province == null || idx.brand == null) continue;
      if (months.length) {
        var out = [], keys = months.map(function (m) { return m[1]; });
        aoa.slice(hi + 1).forEach(function (r) {
          var prov = String(r[idx.province] == null ? '' : r[idx.province]).trim(); if (!prov || /total|รวม/i.test(prov)) return;
          var b = String(r[idx.brand] || '').trim().toUpperCase(); if (!b || /TOTAL|รวม|MARKET/.test(b)) return;
          var o = { block: idx.block != null ? two(String(r[idx.block]).replace(/\D/g, '') || '0') : '', tr: idx.tr != null ? two(String(r[idx.tr]).replace(/\D/g, '') || '0') : '', province: prov, brand: BRANDS[b] || 'OTHER' };
          months.forEach(function (m) { o[m[1]] = Number(String(r[m[0]] == null ? '' : r[m[0]]).replace(/,/g, '')) || 0; });
          out.push(o);
        });
        return merge(out, keys);
      }
      // แบบยาว: มีคอลัมน์เดือน (Month/เดือน) และจำนวน (Units/คัน/NP)
      var mi = row.findIndex(function (c) { return /^(month|เดือน|ym|period)$/.test(norm(c)); }), ui = row.findIndex(function (c) { return /^(units?|qty|np|จำนวน|คัน|sum of .*)$/.test(norm(c)); });
      if (mi >= 0 && ui >= 0) {
        var acc = {}, ks = {};
        aoa.slice(hi + 1).forEach(function (r) {
          var mk = monthKey(r[mi]); var prov = String(r[idx.province] || '').trim(); if (!mk || !prov) return;
          var b = String(r[idx.brand] || '').trim().toUpperCase(); b = BRANDS[b] || 'OTHER';
          var key = prov + '|' + b, o = acc[key] || (acc[key] = { block: idx.block != null ? two(String(r[idx.block]).replace(/\D/g, '') || '0') : '', tr: idx.tr != null ? two(String(r[idx.tr]).replace(/\D/g, '') || '0') : '', province: prov, brand: b });
          o[mk] = (o[mk] || 0) + (Number(String(r[ui]).replace(/,/g, '')) || 0); ks[mk] = 1;
        });
        return merge(Object.values(acc), Object.keys(ks));
      }
    }
    return null;
  }
  // รวมแถวซ้ำ (ยี่ห้ออื่นหลายแถว → OTHER) และเติม 0 ให้ทุกเดือน
  function merge(rows, keys) {
    keys = Array.from(new Set(keys)).sort();
    var m = {};
    rows.forEach(function (r) {
      var k = r.province + '|' + r.brand, o = m[k];
      if (!o) { o = m[k] = { block: r.block, tr: r.tr, province: r.province, brand: r.brand }; keys.forEach(function (x) { o[x] = 0; }); }
      keys.forEach(function (x) { o[x] += Number(r[x]) || 0; });
    });
    var out = Object.values(m); out.columns = ['block', 'tr', 'province', 'brand'].concat(keys); return out;
  }
  // Share by date (Dashboard Design): ชีต Flash report = Block · TR · ปี · เดือน × ยี่ห้อ/ประเภท (ไม่มีจังหวัด → ใช้ TR เป็นพื้นที่ย่อยสุด)
  var SHARE_BRAND = { HONDA: 'HONDA', YAMAHA: 'YAMAHA', ZONTES: 'ZONTES', VESPA: 'VESPA' };
  function fromFlashSheet(aoa) {
    var hi = aoa.findIndex(function (r) { return r && r.some(function (c) { return norm(c) === 'block no'; }) && r.some(function (c) { return norm(c) === 'dim month'; }); });
    if (hi < 0) return null;
    var hdr = aoa[hi].map(norm), bi = hdr.indexOf('block no'), ti = hdr.indexOf('tr no'), yi = hdr.indexOf('dim year'), mi = hdr.indexOf('dim month');
    var pi = hdr.findIndex(function (h) { return /province|จังหวัด/.test(h); });   // V17.2: มีคอลัมน์จังหวัด (PROVINCE DLT TH) → ระดับจังหวัด
    var brandRow = null;
    for (var k = hi - 1; k >= 0; k--) { if ((aoa[k] || []).some(function (c) { return String(c).trim().toUpperCase() === 'HONDA'; })) { brandRow = aoa[k]; break; } }
    if (!brandRow) return null;
    var cols = [];
    brandRow.forEach(function (c, j) { var b = String(c || '').trim().toUpperCase(); if (j > mi && b) cols.push([j, SHARE_BRAND[b] || 'OTHER']); });
    var acc = {}, keys = {}, year = '', lastTr = '', lastProv = '';
    aoa.slice(hi + 1).forEach(function (r) {
      if (!r) return;
      var tr = String(r[ti] == null ? '' : r[ti]).trim(), bl = String(r[bi] == null ? '' : r[bi]).trim();
      if (!tr || !bl || /total/i.test(bl)) return;
      if (tr !== lastTr) { lastTr = tr; lastProv = ''; }
      if (pi >= 0) { var pv = String(r[pi] == null ? '' : r[pi]).trim(); if (pv) lastProv = pv; }
      if (r[yi] !== '' && r[yi] != null) year = String(r[yi]).trim();
      var mm = /M?(\d{1,2})/i.exec(String(r[mi] || '')); if (!year || !mm) return;
      var ym = year + '-' + two(mm[1]); if (ym < '2021-01') return; keys[ym] = 1;
      var prov = pi >= 0 ? lastProv : 'TR ' + two(tr.replace(/\D/g, ''));
      if (!prov || /total|รวม/i.test(prov)) return;
      cols.forEach(function (c) {
        var v = Number(String(r[c[0]] == null ? '' : r[c[0]]).replace(/,/g, '')) || 0; if (!v) return;
        var key = prov + '|' + c[1], o = acc[key] || (acc[key] = { block: two(bl.replace(/\D/g, '')), tr: two(tr.replace(/\D/g, '')), province: prov, brand: c[1] });
        o[ym] = (o[ym] || 0) + v;
      });
    });
    var out = merge(Object.values(acc), Object.keys(keys)); out.level = pi >= 0 ? 'province' : 'tr'; return out;
  }
  function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error('โหลด ' + src + ' ไม่ได้')); }; document.head.appendChild(s); }); }
  async function parseNP(file) {
    var name = file.name || '';
    if (/\.csv$/i.test(name)) { var t = await file.text(); var r = fromTable(d3.csvParseRows(t.replace(/^﻿/, ''))); if (!r) throw new Error('ไฟล์ CSV ไม่มีคอลัมน์ province / brand / เดือน'); return r; }
    if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
    var wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
    var fs = wb.SheetNames.find(function (n) { return /^flash report$/i.test(n.trim()); });
    if (fs) { var fr = fromFlashSheet(XLSX.utils.sheet_to_json(wb.Sheets[fs], { header: 1, raw: true, defval: '' })); if (fr && fr.length) { fr.sheet = fs; return fr; } }
    var names = wb.SheetNames.slice().sort(function (a, b) { return (/np|data|pivot/i.test(b) ? 1 : 0) - (/np|data|pivot/i.test(a) ? 1 : 0); });
    for (var i = 0; i < names.length; i++) {
      var aoa = XLSX.utils.sheet_to_json(wb.Sheets[names[i]], { header: 1, raw: true, defval: '' });
      var rows = fromTable(aoa); if (rows && rows.length) { rows.sheet = names[i]; return rows; }
    }
    throw new Error('ไม่พบชีตที่มีคอลัมน์ Block / TR / Province / Brand และคอลัมน์เดือน (ชีตที่มี: ' + wb.SheetNames.join(', ') + ')');
  }
  var csvRows = async function (url) { var r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(url + ' ' + r.status); var rows = d3.csvParse(await r.text()); return rows; };
  var LOADERS = {
    np: async function () {
      // ใช้ไฟล์ที่อัปโหลดล่าสุดระหว่าง Share by date (Auto Upload จาก Dashboard Design) กับ NP data รายจังหวัด (ส่งเอง)
      var c = await Promise.all(['share', 'np'].map(function (s) { return HUB.current(s).then(function (m) { return { s: s, m: m }; }, function () { return null; }); }));
      c = c.filter(Boolean).sort(function (a, b) { return String(b.m.at).localeCompare(String(a.m.at)); });
      if (!c.length) throw new Error('ยังไม่มีไฟล์ Share by date หรือ NP data ในหลังบ้านกลาง');
      var slot = c[0].s;
      var got = await HUB.file(slot);
      got.meta.slot = slot;
      var rows = await parseNP(got.file);
      FR.npMeta = got.meta; FR.npSheet = rows.sheet || ''; FR.npLevel = rows.level || 'province';
      HUB.ack(slot, 'flash', got.meta);
      document.dispatchEvent(new CustomEvent('fr-np', { detail: got.meta }));
      return rows;
    },
    workdays: async function () { var r = await fetch('workdays.json', { cache: 'no-cache' }); return (await r.json()).rows; },
    th_provinces: function () { return csvRows('th_provinces.csv'); },
    zontes_outlets: function () { return csvRows('zontes_outlets.csv'); }
  };
  function load(id) {
    if (ST[id]) return; ST[id] = 'loading';
    LOADERS[id]().then(function (d) { DATA[id] = d; ST[id] = 'ok'; }).catch(function (e) { console.error(id, e); MSG[id] = (window.HUB ? HUB.explain(e) : e.message); ST[id] = 'error'; document.dispatchEvent(new CustomEvent('fr-error', { detail: { id: id, message: MSG[id] } })); }).then(bump);
  }
  function data(id) {
    var c = calcs[id];
    if (c) {
      if (c.ver !== ver) {
        c.ver = ver;
        var ins = c.inputs.map(data);
        if (ins.some(function (x) { return x.status === 'loading'; })) c.res = { status: 'loading', data: null };
        else if (ins.some(function (x) { return x.status === 'error'; })) c.res = { status: 'error', data: null };
        else { try { c.res = { status: 'ok', data: c.fn.apply(null, ins.map(function (x) { return x.data; })) }; } catch (e) { console.error('calc', id, e); c.res = { status: 'error', data: null }; } }
      }
      return c.res;
    }
    if (ST[id] === 'ok') return { status: 'ok', data: DATA[id], columns: DATA[id].columns };
    if (ST[id] === 'error') return { status: 'error', data: [], message: MSG[id] };
    if (LOADERS[id]) { load(id); return { status: 'loading', data: [] }; }
    return { status: 'missing', data: [] };
  }
  function run() {
    queued = false;
    onD.forEach(function (f) { try { f(); } catch (e) { console.error('onData', e); } });
    document.querySelectorAll('#dash-root [data-draw]').forEach(function (el) {
      if (el.closest('[hidden]')) return;
      var f = draws[el.dataset.draw];
      if (f) { try { f(el); } catch (e) { console.error('draw', el.dataset.draw, e); } }
    });
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(run); } }
  function bump() { ver++; schedule(); }
  var lastW = 0;
  window.addEventListener('resize', function () { if (innerWidth !== lastW) { lastW = innerWidth; schedule(); } });
  window.dash = {
    colors: ['#cc0c2f', '#1f5fd0', '#6b7280', '#16a34a', '#8b5cf6'],
    data: data,
    calc: function (id, def) { calcs[id] = Object.assign({}, def, { ver: -1, res: { status: 'loading', data: null } }); },
    loader: function () {},
    draw: function (name, fn) { if (fn) draws[name] = fn; else document.querySelectorAll('[data-draw="' + name + '"]').forEach(function (el) { if (draws[name]) draws[name](el); }); },
    onData: function (fn) { onD.push(fn); try { fn(); } catch (e) { /* ข้อมูลยังไม่มา */ } },
    params: function () { return Object.assign({}, params); },
    setParams: function (p) { Object.keys(p).forEach(function (k) { if (p[k] == null || p[k] === '') delete params[k]; else params[k] = p[k]; }); try { sessionStorage.setItem('fr-params', JSON.stringify(params)); } catch (e) { /* โหมดส่วนตัว */ } bump(); },
    resetParams: function () { var pg = params.page; params = pg ? { page: pg } : {}; try { sessionStorage.setItem('fr-params', JSON.stringify(params)); } catch (e) { /* โหมดส่วนตัว */ } bump(); },
    setLink: function (id) { history.replaceState(null, '', '#' + id); },
    refresh: function (id) { if (id) { delete ST[id]; delete DATA[id]; } bump(); }
  };
  // ปุ่ม Export ของหน้าเดิมเรียก claude.use('downloads'): ที่นี่บันทึกไฟล์ลงเครื่องตรง ๆ
  window.claude = { use: async function (name) {
    if (name !== 'downloads') return null;
    return { save: async function (o) { var b = o.data instanceof Blob ? o.data : new Blob([o.data]); var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = o.filename || 'download'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return true; } };
  } };
  var FR = window.FR = { reloadNP: function () { delete ST.np; delete DATA.np; delete MSG.np; bump(); }, parseNP: parseNP, monthKey: monthKey, start: bump };
})();
