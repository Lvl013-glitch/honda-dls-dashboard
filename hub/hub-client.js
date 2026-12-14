/* HUB client V1.1 — หลังบ้านกลาง (Data Hub) บน Firebase Storage: honda-dls.firebasestorage.app
   ใช้ร่วมกันทุกระบบ: V14.6 Dashboard · ระบบแคมเปญ 2W Wing Win · ระบบยอดจอง · Flash Report
   ไฟล์ทุกชุดอยู่ใต้ hub/<slot>/ :
     hub/<slot>/current.json            ตัวชี้ไปเวอร์ชันที่ใช้งานอยู่ {ver, name, path, size, at, by, note, parts?}
     hub/<slot>/versions/<stamp>__<ชื่อไฟล์>   ไฟล์ทุกเวอร์ชันที่เคยอัปโหลด (ย้อนกลับได้)
   แต่ละระบบเรียก HUB.attach(...) เพื่อเพิ่มปุ่ม "ดึงจากหลังบ้านกลาง" ข้างช่องเลือกไฟล์เดิม
   ปุ่มจะดึงไฟล์ล่าสุดจากถัง แล้วส่งเข้าช่องเลือกไฟล์เดิม — ตัวอ่าน/การคำนวณของแต่ละระบบไม่เปลี่ยน */
(function () {
  'use strict';
  if (window.HUB) return;
  var CFG = {
    apiKey: 'AIzaSyBskZv0VuvssMnY4XB4qo61or2ff5RYrP4',
    authDomain: 'honda-dls.firebaseapp.com',
    projectId: 'honda-dls',
    storageBucket: 'honda-dls.firebasestorage.app',
    messagingSenderId: '572215442034',
    appId: '1:572215442034:web:a4281ee43e75b4c99560eb'
  };
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.5/';
  var HUB_URL = 'https://lvl013-glitch.github.io/honda-dls-dashboard/hub/';
  var SLOTS = {
    v146:  { th: 'V14_6 DLS and Stock Pivot', use: 'V14.6 Dashboard', ext: '.xlsx/.xlsm + DLS Data package (.json)', c: '#cc0000' },
    quota: { th: 'Raw data update Quota', use: 'ระบบยอดจอง (Allocation Quota)', ext: '.xlsx', c: '#1d4ed8' },
    camp:  { th: 'Campaign target / result (by code · by owner)', use: 'ระบบแคมเปญ 2W Wing Win', ext: '.xlsx/.csv', c: '#c2410c' },
    np:    { th: 'NP data (Market share รายจังหวัด)', use: 'Flash Report (ไฟล์ส่งเอง)', ext: '.xlsx/.csv', c: '#7c3aed' },
    share: { th: 'Share by date (Dashboard Design)', use: 'Flash Report V17.2 (รายจังหวัด)', ext: '.xlsx', c: '#0f766e' }
  };
  // ระบบที่ดึงข้อมูลแต่ละหัวข้อ (ใช้แสดงสถานะ "ดึงแล้วหรือยัง")
  var CONSUMERS = { v146: ['v146'], quota: ['booking'], camp: ['campaign'], np: ['flash'], share: ['flash'] };
  var SYSNAME = { v146: 'V14.6 Dashboard', booking: 'ระบบยอดจอง', campaign: 'ระบบแคมเปญ', flash: 'Flash Report' };

  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[data-hub-src="' + src + '"]')) return res();
      var s = document.createElement('script'); s.src = src; s.async = false; s.setAttribute('data-hub-src', src);
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error('โหลด ' + src + ' ไม่ได้ (เครือข่ายอาจบล็อก gstatic.com)')); };
      document.head.appendChild(s);
    });
  }
  var ready = null;
  // ใช้ app หลักถ้าหน้านั้นล็อกอิน Firebase อยู่แล้ว (V14.6 / หน้า Hub) ไม่เช่นนั้นสร้าง app ชื่อ "hub" แล้วเข้าแบบ Anonymous
  function init() {
    if (ready) return ready;
    ready = (async function () {
      if (!window.firebase || !firebase.initializeApp) await loadScript(SDK + 'firebase-app-compat.js');
      if (!firebase.auth) await loadScript(SDK + 'firebase-auth-compat.js');
      if (!firebase.storage) await loadScript(SDK + 'firebase-storage-compat.js');
      var app = null;
      try { var d = firebase.app(); if (d.options && d.options.projectId === CFG.projectId) app = d; } catch (e) { /* ยังไม่มี app หลัก */ }
      if (!app) { try { app = firebase.app('hub'); } catch (e) { app = firebase.initializeApp(CFG, 'hub'); } }
      var auth = app.auth();
      if (!auth.currentUser) {
        await new Promise(function (res) { var off = auth.onAuthStateChanged(function () { off(); res(); }); });
        if (!auth.currentUser) await auth.signInAnonymously();
      }
      return { app: app, auth: auth, st: app.storage() };
    })();
    ready.catch(function () { ready = null; });
    return ready;
  }
  function explain(e) {
    var c = (e && e.code) || '', m = (e && e.message) || String(e);
    if (/unauthorized|permission/i.test(c + m)) return 'ไม่มีสิทธิ์อ่าน/เขียนถังนี้ (ตรวจ Storage Rules หรือบัญชีที่ล็อกอิน)';
    if (/object-not-found/i.test(c)) return 'ยังไม่มีไฟล์ในหลังบ้านกลางสำหรับหัวข้อนี้';
    if (/admin-restricted|operation-not-allowed/i.test(c + m)) return 'ยังไม่ได้เปิด Anonymous sign-in ใน Firebase Authentication';
    if (/Failed to fetch|NetworkError|CORS/i.test(m)) return 'ดาวน์โหลดไม่ได้ — ถังยังไม่ได้ตั้งค่า CORS หรือเครือข่ายบล็อก';
    return m;
  }
  async function current(slot) {
    var x = await init();
    var url = await x.st.ref('hub/' + slot + '/current.json').getDownloadURL();
    var r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error('อ่านตัวชี้เวอร์ชันไม่ได้ (' + r.status + ')');
    return r.json();
  }
  async function bytes(path, onProgress) {
    var x = await init();
    var url = await x.st.ref(path).getDownloadURL();
    var r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error('ดาวน์โหลดไม่ได้ (' + r.status + ')');
    if (!onProgress || !r.body || !r.headers.get('content-length')) return r.arrayBuffer();
    var total = +r.headers.get('content-length'), got = 0, chunks = [], rd = r.body.getReader();
    for (;;) { var s = await rd.read(); if (s.done) break; chunks.push(s.value); got += s.value.length; onProgress(got / total); }
    var out = new Uint8Array(got), o = 0; chunks.forEach(function (c) { out.set(c, o); o += c.length; });
    return out.buffer;
  }
  // ไฟล์หลักของ slot (เวอร์ชันปัจจุบัน) เป็น File object
  async function file(slot, onProgress) {
    var cur = await current(slot);
    var buf = await bytes(cur.path, onProgress);
    return { file: new File([buf], cur.name, { type: cur.type || 'application/octet-stream' }), meta: cur };
  }
  // ไฟล์ package ของ V14.6 (หลาย part) ตามลำดับ
  async function parts(slot, onProgress) {
    var cur = await current(slot);
    var list = cur.parts || [];
    if (!list.length) throw new Error('เวอร์ชันนี้ยังไม่มีไฟล์ DLS Data package (.json)');
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var buf = await bytes(list[i].path, onProgress && function (p) { onProgress((i + p) / list.length); });
      out.push({ name: list[i].name, text: new TextDecoder('utf-8').decode(buf) });
    }
    return { parts: out, meta: cur };
  }
  // บันทึกว่าระบบนี้ดึงเวอร์ชันไหนไปแล้ว → hub/<slot>/pulled/<system>.json (หลังบ้านกลางและ Honda Control อ่านไปแสดงสถานะ)
  async function ack(slot, system, meta, by) {
    try {
      var x = await init();
      var o = { slot: slot, system: system, ver: meta && meta.ver || '', stamp: meta && meta.stamp || '', name: meta && meta.name || '', src: meta && meta.src || null, at: new Date().toISOString(), by: by || (x.auth.currentUser && (x.auth.currentUser.isAnonymous ? 'ผู้จัด' : (x.auth.currentUser.email || '').split('@')[0])) || '' };
      await x.st.ref('hub/' + slot + '/pulled/' + system + '.json').put(new Blob([JSON.stringify(o)], { type: 'application/json' }), { contentType: 'application/json', cacheControl: 'no-cache' });
      try { localStorage.setItem('hub-pulled-' + slot + '-' + system, o.stamp); } catch (e) { /* โหมดส่วนตัว */ }
      return o;
    } catch (e) { console.warn('HUB ack', slot, system, e); return null; }
  }
  async function pulled(slot) {
    var x = await init(), out = {};
    var list = CONSUMERS[slot] || [];
    await Promise.all(list.map(async function (sys) {
      try { var u = await x.st.ref('hub/' + slot + '/pulled/' + sys + '.json').getDownloadURL(); var r = await fetch(u, { cache: 'no-store' }); if (r.ok) out[sys] = await r.json(); } catch (e) { /* ยังไม่เคยดึง */ }
    }));
    return out;
  }
  function when(t) {
    var d = t ? new Date(t) : null;
    return d && !isNaN(d) ? d.toLocaleString('th-TH', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '–';
  }

  /* ปุ่ม "ดึงจากหลังบ้านกลาง" ข้างช่องเลือกไฟล์ของระบบ
     opts: { input: '#id' หรือ element, slot: 'quota', label?, after?: element ที่จะวางปุ่มต่อท้าย } */
  function attach(opts) {
    var inp = typeof opts.input === 'string' ? document.querySelector(opts.input) : opts.input;
    if (!inp || inp.dataset.hubAttached) return null;
    inp.dataset.hubAttached = '1';
    var S = SLOTS[opts.slot] || { th: opts.slot, c: '#cc0000' };
    var box = document.createElement('div');
    box.className = 'hub-pull';
    box.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0;padding:8px 10px;border:1px dashed ' + S.c + ';border-radius:10px;background:color-mix(in srgb,' + S.c + ' 6%,#fff);font:13px/1.4 "AP HONDA LOOP","AP Honda Loop",system-ui,sans-serif;color:#222';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '📥 ' + (opts.label || 'ดึงจากหลังบ้านกลาง');
    btn.style.cssText = 'border:0;border-radius:8px;padding:7px 12px;background:' + S.c + ';color:#fff;font:inherit;font-weight:700;cursor:pointer';
    var info = document.createElement('span'); info.textContent = S.th + ' — กำลังตรวจเวอร์ชันล่าสุด…'; info.style.opacity = '.8';
    var link = document.createElement('a'); link.href = HUB_URL; link.target = '_blank'; link.rel = 'noopener'; link.textContent = 'เปิดหลังบ้านกลาง ↗'; link.style.cssText = 'margin-left:auto;color:' + S.c + ';font-weight:600';
    box.appendChild(btn); box.appendChild(info); box.appendChild(link);
    var anchor = opts.after || inp.closest('.bar,.rowx,.ap-row') || inp;
    anchor.parentNode.insertBefore(box, anchor.nextSibling);
    var show = function (cur) {
      var seen = ''; try { seen = localStorage.getItem('hub-pulled-' + opts.slot + '-' + (opts.system || '')) || ''; } catch (e) { /* โหมดส่วนตัว */ }
      var fresh = opts.system && cur.stamp && seen !== cur.stamp;
      info.textContent = (fresh ? '🔔 มีข้อมูลใหม่ยังไม่ได้ดึง · ' : (opts.system && seen ? '✓ ดึงเวอร์ชันล่าสุดแล้ว · ' : '')) + S.th + ' · ' + (cur.ver || '') + ' · ' + cur.name + ' · อัปโหลด ' + when(cur.at) + (cur.by ? ' โดย ' + cur.by : '');
      box.style.borderStyle = fresh ? 'solid' : 'dashed';
    };
    current(opts.slot).then(show).catch(function (e) { info.textContent = S.th + ' — ' + explain(e); });
    btn.addEventListener('click', async function () {
      btn.disabled = true; var old = btn.textContent; btn.textContent = '⏳ กำลังดึง…';
      try {
        var got = await file(opts.slot, function (p) { btn.textContent = '⏳ ' + Math.round(p * 100) + '%'; });
        show(got.meta);
        if (opts.onFile) await opts.onFile(got.file, got.meta);
        else {
          var dt = new DataTransfer(); dt.items.add(got.file); inp.files = dt.files;
          inp.dispatchEvent(new Event('change', { bubbles: true }));
          inp.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (opts.system) { await ack(opts.slot, opts.system, got.meta); show(got.meta); }
        btn.textContent = '✅ ดึงแล้ว ' + (got.meta.ver || '');
        setTimeout(function () { btn.textContent = old; btn.disabled = false; }, 2500);
      } catch (e) {
        info.textContent = S.th + ' — ' + explain(e); btn.textContent = old; btn.disabled = false;
      }
    });
    return box;
  }

  window.HUB = { CFG: CFG, SLOTS: SLOTS, CONSUMERS: CONSUMERS, SYSNAME: SYSNAME, ack: ack, pulled: pulled, URL: HUB_URL, init: init, current: current, bytes: bytes, file: file, parts: parts, attach: attach, explain: explain, when: when };
})();
