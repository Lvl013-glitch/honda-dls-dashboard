// Admin-only user manual: 16:9 slides, one or two per page of the app, with numbered markers on real screenshots.
(function () {
  'use strict';
  const IMG = 'manual/';
  const V = '?v=20261210m';
  // Chapters: colour and icon match the tab colours of the app.
  const CH = {
    start: {n: 'เริ่มต้น', c: '#c8102e', i: '🚀'},
    sum: {n: 'Summary', c: '#c8102e', i: '📊'},
    stk: {n: 'Stock detail', c: '#1d4ed8', i: '📦'},
    camp: {n: 'Campaign', c: '#c2410c', i: '🚩'},
    ratio: {n: 'Ratio Summary', c: '#7c3aed', i: '🥧'},
    cmp: {n: 'Compare', c: '#047857', i: '⚖️'},
    mgmt: {n: 'System Management', c: '#334155', i: '⚙️'},
    data: {n: 'อัปเดตข้อมูล', c: '#0e7490', i: '🔄'},
  };
  // Each slide: chapter, title, picture, markers [x%, y%] in the order of the steps, steps [icon, text].
  const S = [
    {ch: 'start', cover: true},
    {ch: 'start', t: 'เข้าสู่ระบบ', img: 'login', m: [[33.9, 42.65, 32.2, 6.33], [33.9, 53.5, 32.2, 6.33], [33.9, 61.78, 1.69, 3.01], [33.9, 70.77, 32.2, 6.48]], s: [
      ['👤', 'ใส่ <b>User ID</b>'],
      ['🔢', 'ใส่ <b>PIN 6 หลัก</b>'],
      ['✅', 'ติ๊ก <b>จำการเข้าระบบ</b> = ไม่ต้องใส่ PIN ซ้ำในเครื่องนี้'],
      ['➡️', 'กด <b>เข้าสู่ระบบ</b>'],
    ], tip: '🔒 ลืม PIN → ให้ Admin กด Re-PIN'},
    {ch: 'start', t: 'แถบด้านบน', img: 'header', m: [[1.53, 13.53, 82.0, 6.78], [92.24, 15.26, 6.24, 3.31], [62.19, 9.01, 6.93, 3.61], [69.62, 9.01, 6.11, 3.61], [76.24, 9.01, 8.07, 3.61], [84.82, 9.01, 7.58, 3.61], [92.91, 9.01, 5.57, 3.61]], s: [
      ['🗂️', '<b>แท็บหน้า</b> แตะเพื่อสลับหน้า'],
      ['🎚️', '<b>Filters</b> เปิด / ซ่อนตัวกรอง'],
      ['⟳', '<b>Refresh</b> โหลดข้อมูลล่าสุด'],
      ['⬇️', '<b>Install</b> ลงเป็นแอป (คอม / iPad / มือถือ)'],
      ['⛶', '<b>Full screen</b> เต็มจอ'],
      ['🔑', '<b>Change PIN</b> เปลี่ยน PIN ตัวเอง'],
      ['🚪', '<b>Log out</b> ออกจากระบบ'],
    ]},
    {ch: 'start', t: 'ตัวกรอง (ใช้ได้ทุกหน้า)', img: 'filters', m: [[2.46, 22.87, 18.98, 11.14], [23.22, 27.84, 8.14, 4.82], [23.81, 37.78, 8.14, 3.46], [81.56, 15.26, 7.35, 3.31], [89.59, 15.26, 8.89, 3.31]], s: [
      ['🧩', 'ตัวกรองแบ่ง <b>กลุ่ม</b>: เดือน · ดีลเลอร์ · รุ่นรถ'],
      ['🔽', 'แตะช่อง = <b>เปิดรายการ</b>'],
      ['☑️', 'ติ๊กได้ <b>หลายค่า</b> · กรอบแดง = กำลังกรองอยู่'],
      ['🧹', '<b>Clear filters</b> ล้างทั้งหมด'],
      ['🔢', '<b>Filters · n on</b> = จำนวนตัวกรองที่ใช้'],
    ]},
    {ch: 'sum', t: 'Summary · ภาพรวม', img: 'summary1', m: [[1.53, 21.21, 15.73, 8.69], [1.61, 48.97, 96.78, 6.17], [80.17, 55.3, 33.56, 3.77], [88.99, 62.43, 3.22, 2.92]], s: [
      ['🧮', '<b>การ์ดตัวเลข</b> DLS · STK · T/O · THS · W/O NP'],
      ['▾', '<b>Sum by TR</b> แตะหัวข้อ = พับ / ขยาย'],
      ['📅', 'กรอบแดง = <b>เดือนปัจจุบัน</b> · ซ้าย = 2 เดือนก่อน'],
      ['🎨', 'T/O <span class="mn-c r">แดง</span> สูงกว่า BLK · <span class="mn-c y">เหลือง</span> ต่ำกว่า BLK'],
    ]},
    {ch: 'sum', t: 'Summary · ตารางดีลเลอร์', img: 'summary2', m: [[5.66, 20.81, 8.14, 4.22], [21.35, 20.81, 8.22, 4.22], [50.53, 20.73, 22.58, 4.37], [5.6, 34.8, 2.7, 2.92], [84.74, 34.8, 4.32, 2.92]], s: [
      ['↕️', '<b>Sort by</b> เรียงตามรหัส หรือ ยอด'],
      ['🏆', '<b>Rank within</b> จัดอันดับใน BLK / TR / ทั้งหมด'],
      ['🗓️', '<b>Select Data</b> เลือกเดือนที่โชว์ · Before/After'],
      ['🥇', '<b>อันดับ 1–10</b> เป็นสีแดง'],
      ['👆👆', 'แตะ <b>STK</b> 2 ครั้ง → ไปหน้า Stock detail ของดีลเลอร์นั้น'],
    ]},
    {ch: 'stk', t: 'Stock detail', img: 'stock', m: [[1.53, 21.21, 23.86, 8.69], [1.61, 69.44, 7.08, 2.92], [70.89, 60.69, 2.94, 2.92]], s: [
      ['🧮', '<b>การ์ดตัวเลข</b> ตามตัวกรองที่เลือก'],
      ['📑', 'แถวสีเทา = <b>รวมย่อย</b> ของแต่ละกลุ่ม'],
      ['🎨', 'T/O <span class="mn-c r">แดง</span> สูง · <span class="mn-c y">เหลือง</span> ต่ำ เทียบค่าเฉลี่ย'],
    ], tip: '🎯 เลือกดีลเลอร์ / Series ในตัวกรองเพื่อดูละเอียด'},
    {ch: 'camp', t: 'Campaign summary', img: 'camp', m: [[1.53, 21.21, 23.86, 8.69], [67.19, 60.69, 4.44, 2.92], [58.04, 60.69, 4.44, 2.92], [1.61, 92.79, 4.6, 2.92]], s: [
      ['🧮', '<b>การ์ดตัวเลข</b> เป้า vs ผลงาน'],
      ['🔴', '<span class="mn-c r">แดง</span> = <b>ต่ำกว่าเป้า</b>'],
      ['🟢', '<span class="mn-c g">เขียว</span> = <b>120% ขึ้นไป</b>'],
      ['📑', 'แถวสีเทา = <b>รวม TR</b>'],
    ]},
    {ch: 'camp', t: 'Campaign · ตัวกรอง', img: 'campf', m: [[3.39, 27.84, 12.54, 4.82], [16.78, 27.84, 12.71, 4.82], [3.39, 40.49, 10.34, 4.82], [14.58, 40.49, 16.1, 4.82]], s: [
      ['🗓️', '<b>Period</b> ช่วงแคมเปญ'],
      ['🧱', '<b>Level</b> ดูระดับ ดีลเลอร์ / TR / BLK'],
      ['🚦', '<b>Status</b> กรองเฉพาะ ถึง / ไม่ถึงเป้า'],
      ['↕️', '<b>Sort</b> เรียงลำดับ'],
    ]},
    {ch: 'ratio', t: 'Ratio Summary · ตั้งค่า', img: 'ratio1', m: [[3.39, 27.84, 10.59, 4.82], [14.83, 27.84, 8.39, 4.82], [33.31, 27.84, 12.71, 4.82], [3.39, 40.49, 8.32, 4.82]], s: [
      ['📅', '<b>เดือนปัจจุบัน</b> หรือ <b>สะสม (Accum)</b>'],
      ['↔️', 'สะสม: เลือก <b>จาก เดือน/ปี → ถึง เดือน/ปี</b>'],
      ['🧱', '<b>แถว</b> BLK / TR / Province / Dealer'],
      ['🏍️', 'เลือก <b>Series / Model</b> ที่ต้องการ'],
    ], tip: '📦 STK = วันล่าสุดเสมอ'},
    {ch: 'ratio', t: 'Ratio Summary · อ่านตาราง', img: 'ratio2', m: [[1.61, 18.16, 96.78, 5.57], [10.7, 23.88, 38.26, 4.37], [50.15, 23.88, 37.82, 4.37], [15.22, 32.62, 5.03, 4.37], [1.61, 83.37, 96.78, 5.57]], s: [
      ['🗃️', '4 กล่อง: <b>DLS · THS · Quota net · Stock</b> · แตะหัว = พับ/ขยาย'],
      ['🔢', 'ซ้าย = <b>Unit</b> (คัน)'],
      ['％', 'ขวา = <b>Ratio</b> (% ของแถว)'],
      ['Σ', '<b>Total</b> ขวาสุดของแต่ละรุ่น · Total รวมแถวล่างสุด'],
      ['⬇️', 'เลื่อนลงดูกล่องถัดไป'],
    ]},
    {ch: 'cmp', t: 'Compare · ตั้งค่า', img: 'compare1', m: [[3.39, 25.73, 8.22, 4.82], [12.46, 25.73, 8.22, 4.82], [21.53, 25.73, 8.14, 4.82], [32.37, 25.73, 10.59, 4.82], [3.39, 38.38, 8.14, 4.82], [3.39, 51.33, 13.31, 4.82], [17.54, 51.03, 10.46, 5.12]], s: [
      ['🅰️', 'ตัววัด <b>A</b>: DLS / THS / Quota net / NP'],
      ['🅱️', 'ตัววัด <b>B</b> ที่จะเทียบ'],
      ['🏆', '<b>Summary</b> หรือ <b>Ranking</b>'],
      ['📅', '<b>ช่วงเวลา</b> เดือนเดียว / สะสม'],
      ['🧱', '<b>Rows by</b> BLK / TR / Province / Dealer'],
      ['🏍️', '<b>Columns by</b> Total / Series / Model / Code &amp; Type / Color'],
      ['🔀', '<b>Total</b> = รวม · <b>Detail</b> = แตกย่อยทุกระดับ'],
    ]},
    {ch: 'cmp', t: 'Compare · อ่านผล', img: 'compare2', m: [[50.25, 19.25, 23.86, 8.69], [6.5, 50, 10, 4], [73.53, 53.85, 12.45, 13.1], [12.6, 84.29, 4.72, 3.24], [12.6, 71.32, 4.72, 3.24]], s: [
      ['％', '<b>% = A ÷ B</b> และ <b>Gap = A − B</b>'],
      ['🪜', 'หัวตารางซ้อน: Series → Code&amp;Type → Color'],
      ['Σ', '<b>Total</b> ปิดท้ายทุกกลุ่ม'],
      ['🟢', '<span class="mn-c g">เขียว</span> ≥ 100%'],
      ['🔴', '<span class="mn-c r">แดง</span> &lt; 80%'],
    ]},
    {ch: 'mgmt', t: 'ผู้ใช้ และ PIN', img: 'mgmt1', m: [[2.8, 29.85, 18.81, 4.22], [41.44, 29.85, 7.46, 4.22], [49.41, 29.85, 13.67, 3.61], [34.36, 39.15, 11.53, 5.91], [28.45, 40.2, 3.38, 3.67], [68.12, 40.2, 6.69, 3.67]], s: [
      ['👤', 'ใส่ <b>User ID</b> + ชื่อ'],
      ['🛡️', 'เลือก <b>Member / Admin</b>'],
      ['➕', '<b>Add user</b> = ได้ PIN สุ่ม 6 หลัก'],
      ['👁️', 'แตะ <b>••••••</b> = ดู PIN'],
      ['⏻', '<b>On / Off</b> เปิด-ปิดสิทธิ์เข้าใช้'],
      ['🔁', '<b>Re-PIN</b> = ออก PIN ใหม่ (PIN เก่าใช้ไม่ได้)'],
    ], tip: '🔒 หน้านี้เห็นเฉพาะ Admin'},
    {ch: 'mgmt', t: 'ติดตามการใช้งาน', img: 'mgmt2', m: [[2.8, 29.8, 18.81, 4.22], [57.71, 39.41, 12.05, 3.73], [69.76, 39.41, 27.36, 3.73]], s: [
      ['🔍', '<b>ค้นหา</b> ผู้ใช้ / IP / อุปกรณ์'],
      ['🌐', '<b>IP address</b> เครือข่ายที่เข้าใช้'],
      ['📱', '<b>Device</b> อุปกรณ์ + ขนาดจอ'],
    ], tip: '🕒 ล่าสุดอยู่บนสุด · เก็บ 500 รายการ'},
    {ch: 'mgmt', t: 'ซ่อนดีลเลอร์ / รุ่นรถ', img: 'mgmt3', m: [[3.9, 44.09, 1.1, 1.96], [28.6, 29.77, 4.34, 3.61], [2.8, 29.77, 18.81, 4.22]], s: [
      ['☑️', '<b>เอาติ๊กออก</b> = ซ่อนจากทุกหน้า + ยอดรวม'],
      ['💾', 'กด <b>Save</b>'],
      ['🔍', '<b>Find</b> ค้นหา · <b>Show all</b> แสดงกลับทั้งหมด'],
    ], tip: '🏍️ Model management ใช้วิธีเดียวกัน'},
    {ch: 'mgmt', t: 'อัปโหลดข้อมูล', img: 'mgmt4', m: [[2.8, 86.42, 20.08, 3.01], [23.39, 86.12, 5.39, 3.61]], s: [
      ['📁', 'เลือกไฟล์ <b>DLS Data Vn part k.json</b>'],
      ['⬆️', 'กด <b>Upload</b> · ทุกเครื่องเห็นข้อมูลใหม่ทันที'],
    ], tip: '🤖 ปกติ Claude อัปโหลดให้'},
    {ch: 'data', t: 'อัปเดตข้อมูล (ทุกวัน)', flow: [
      ['💻', 'ปิด Excel', 'ทุกไฟล์'],
      ['🖱️', 'ดับเบิลคลิก', 'DLS_Refresh.vbs', '≈ 7 นาที'],
      ['💬', 'พิมพ์บอก Claude', '“รีเฟรชเสร็จแล้ว อัปเดต Dashboard DLS”'],
      ['🤖', 'Claude อัปเดต', 'ทั้ง 2 เว็บ', '≈ 10–15 นาที'],
      ['⟳', 'กด Refresh', 'เห็นข้อมูลใหม่'],
    ], tip: '📂 ไฟล์อยู่ที่ Documents\\Claude_Pivot · มกราคม 2027 ต้องเพิ่มไฟล์ Cube_Hist_2027'},
    {ch: 'data', t: 'สีและสัญลักษณ์', legend: [
      ['<span class="mn-sw r"></span>', 'แดง', 'T/O สูงกว่าค่าเฉลี่ย · ต่ำกว่าเป้า · % &lt; 80'],
      ['<span class="mn-sw y"></span>', 'เหลือง', 'T/O ต่ำกว่าค่าเฉลี่ย'],
      ['<span class="mn-sw g"></span>', 'เขียว', 'ถึงเป้า · % ≥ 100 (Campaign ≥ 120)'],
      ['<span class="mn-sw s"></span>', 'เทา', 'แถวรวมย่อย / Total'],
      ['<span class="mn-sw f"></span>', 'กรอบแดง', 'เดือนปัจจุบัน · ตัวกรองที่ใช้อยู่'],
      ['<b class="mn-sy">T/O</b>', 'Turnover', 'สต็อก ÷ ยอดขาย (เดือน)'],
      ['<b class="mn-sy">W/O NP</b>', 'ยังไม่จดทะเบียน', 'ขายแล้ว ยังไม่ได้ป้าย'],
      ['<b class="mn-sy">QN / QB</b>', 'Quota', 'Quota net / Quota balance'],
    ]},
  ];
  // Zooms each screenshot on the part its markers point at: the boxes of the marked controls plus a margin.
  function crop(x) {
    if (x.crop) return x.crop;
    const b = x.m.map((q) => [Math.max(0, q[0]), Math.max(0, q[1]), Math.min(100, q[0] + q[2]), Math.min(100, q[1] + q[3])]);
    let x0 = Math.min(...b.map((q) => q[0])) - 4, y0 = Math.min(...b.map((q) => q[1])) - 6, x1 = Math.max(...b.map((q) => q[2])) + 4, y1 = Math.max(...b.map((q) => q[3])) + 8;
    let w = Math.max(x1 - x0, 46), h = y1 - y0;
    const ar = () => (w * 16) / (h * 9);
    if (ar() > 3.4) h = (w * 16) / (3.4 * 9);
    if (ar() < 1.25) w = Math.min(100, (h * 9 * 1.25) / 16);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    x0 = Math.max(0, Math.min(100 - w, cx - w / 2)); y0 = Math.max(0, Math.min(100 - h, Math.min(y0, cy - h / 2)));
    return [x0, y0, w, Math.min(h, 100)];
  }
  // A marker sits on the top-left corner of its control, so it does not cover the label.
  const spot = (q) => [Math.min(97, Math.max(1.5, q[0] + 0.4)), Math.max(1.5, q[1] + 0.5)];
  let cur = 0, root, built = false;
  const h = (s) => s;
  function chips() {
    return Object.keys(CH).map((k) => `<button type="button" class="mn-chip" data-ch="${k}" style="--c:${CH[k].c}"><span>${CH[k].i}</span>${CH[k].n}</button>`).join('');
  }
  function slide(x, i) {
    const ch = CH[x.ch];
    if (x.cover) {
      return `<div class="mn-cover"><div class="mn-clogo">📘</div><div class="mn-ctitle">คู่มือการใช้งาน</div><div class="mn-csub">Dealer Sales &amp; Stock</div>
        <div class="mn-cgrid">${Object.keys(CH).filter((k) => k !== 'start').map((k) => `<button type="button" class="mn-ccard" data-ch="${k}" style="--c:${CH[k].c}"><span class="mn-cico">${CH[k].i}</span><span>${CH[k].n}</span></button>`).join('')}</div>
        <div class="mn-chint">⬅️ ➡️ ปัดหรือกดลูกศรเพื่อเปลี่ยนหน้า</div></div>`;
    }
    let body;
    if (x.flow) {
      body = `<div class="mn-flow">${x.flow.map((f, j) => `${j ? '<div class="mn-arr">➜</div>' : ''}<div class="mn-fstep"><div class="mn-fn">${j + 1}</div><div class="mn-fico">${f[0]}</div><div class="mn-ft">${f[1]}</div><div class="mn-fs">${f[2]}</div>${f[3] ? `<div class="mn-ftime">⏱ ${f[3]}</div>` : ''}</div>`).join('')}</div>`;
    } else if (x.legend) {
      body = `<div class="mn-legend">${x.legend.map((l) => `<div class="mn-li"><div class="mn-lk">${l[0]}</div><div><b>${l[1]}</b><span>${l[2]}</span></div></div>`).join('')}</div>`;
    } else {
      const c = crop(x), ar = (c[2] * 16) / (c[3] * 9), wide = ar > 2.1;
      x.wide = wide;
      body = `<div class="mn-shot" style="aspect-ratio:${ar.toFixed(4)};width:min(100%,calc(${wide ? (x.tip ? 27 : 30) : 37}cqw * ${ar.toFixed(4)}))"><img src="${IMG + x.img}.jpg${V}" alt="" draggable="false" style="width:${(10000 / c[2]).toFixed(2)}%;left:${(-c[0] * 100 / c[2]).toFixed(2)}%;top:${(-c[1] * 100 / c[3]).toFixed(2)}%">${x.m.map((q, j) => { const p = spot(q); return `<span class="mn-mk" style="left:${((p[0] - c[0]) * 100 / c[2]).toFixed(2)}%;top:${((p[1] - c[1]) * 100 / c[3]).toFixed(2)}%">${j + 1}</span>`; }).join('')}</div>
        <ol class="mn-steps">${x.s.map((s, j) => `<li><span class="mn-n">${j + 1}</span><span class="mn-i">${s[0]}</span><span class="mn-tx">${s[1]}</span></li>`).join('')}</ol>`;
    }
    return `<div class="mn-head"><span class="mn-hico">${ch.i}</span><span class="mn-hch">${ch.n}</span><span class="mn-ht">${h(x.t)}</span><span class="mn-pg">${i} / ${S.length - 1}</span></div>
      <div class="mn-body${x.flow || x.legend ? ' mn-full' : ''}${x.wide ? ' mn-wide' : ''}">${body}</div>${x.tip ? `<div class="mn-tip">${x.tip}</div>` : ''}`;
  }
  function build() {
    root = document.getElementById('manual');
    if (!root) return;
    root.innerHTML = `<div class="mn">
      <div class="mn-chips">${chips()}</div>
      <div class="mn-stage"><button type="button" class="mn-nav mn-prev" aria-label="ก่อนหน้า">‹</button>
        <div class="mn-frame"><div class="mn-slide" style="--c:#c8102e"></div></div>
        <button type="button" class="mn-nav mn-next" aria-label="ถัดไป">›</button></div>
      <div class="mn-dots">${S.map((x, i) => `<button type="button" class="mn-dot" data-i="${i}" style="--c:${CH[x.ch].c}" aria-label="${i}"></button>`).join('')}</div>
      <div class="mn-bar"><button type="button" class="mn-btn" data-act="full">⛶ เต็มจอ</button></div></div>`;
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.classList.contains('mn-prev')) go(cur - 1);
      else if (b.classList.contains('mn-next')) go(cur + 1);
      else if (b.dataset.i) go(+b.dataset.i);
      else if (b.dataset.ch) go(S.findIndex((x) => x.ch === b.dataset.ch && (!x.cover)));
      else if (b.dataset.act === 'full') {
        const f = root.querySelector('.mn-frame');
        try { document.fullscreenElement ? document.exitFullscreen() : (f.requestFullscreen || f.webkitRequestFullscreen).call(f); } catch (err) { /* no full screen here */ }
      }
    });
    document.addEventListener('keydown', (e) => {
      if (root.hidden || /INPUT|SELECT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { go(cur + 1); e.preventDefault(); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { go(cur - 1); e.preventDefault(); }
    });
    let x0 = null;
    const fr = root.querySelector('.mn-frame');
    fr.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, {passive: true});
    fr.addEventListener('touchend', (e) => { if (x0 == null) return; const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 50) go(cur + (d < 0 ? 1 : -1)); x0 = null; });
    built = true;
  }
  function go(i) {
    cur = Math.max(0, Math.min(S.length - 1, i));
    const x = S[cur], el = root.querySelector('.mn-slide');
    el.style.setProperty('--c', CH[x.ch].c);
    el.className = 'mn-slide' + (x.cover ? ' mn-iscover' : '');
    el.innerHTML = slide(x, cur);
    root.querySelectorAll('.mn-dot').forEach((d, j) => d.classList.toggle('on', j === cur));
    root.querySelectorAll('.mn-chip').forEach((c) => c.classList.toggle('on', c.dataset.ch === x.ch));
    root.querySelector('.mn-prev').disabled = cur === 0;
    root.querySelector('.mn-next').disabled = cur === S.length - 1;
  }
  window.MANUAL = {open() { if (!built) build(); if (root) go(cur); }, go};
})();
