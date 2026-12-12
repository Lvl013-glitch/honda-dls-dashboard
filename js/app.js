// Honda DLS dashboard on GitHub Pages: sign-in with User ID + PIN (Firebase Auth), Member/Admin roles (Firestore),
// the dashboard's data read from Firestore, and a small stand-in for the dashboard runtime the page scripts expect.
(() => {
  'use strict';
  const CFG = window.FIREBASE_CONFIG || {};
  const DOMAIN = 'honda-dls.app';
  const SCREENS = ['scr-config', 'scr-loading', 'scr-login', 'scr-setup', 'scr-app'];
  const $ = (id) => document.getElementById(id);
  const show = (id) => SCREENS.forEach((s) => { const el = $(s); if (el) el.hidden = s !== id; });
  const say = (id, text) => { const el = $(id); if (!el) return; el.textContent = text || ''; el.hidden = !text; };
  // A User ID's sign-in e-mail; each Re-PIN moves it to a new generation: <user>.g<n>@…
  const emailOf = (u, gen) => String(u || '').trim().toLowerCase() + (Number(gen) > 0 ? '.g' + Number(gen) : '') + '@' + DOMAIN;
  const genOf = async (u) => { try { const s = await firebase.firestore().doc('logins/' + String(u).trim().toLowerCase()).get(); return s.exists ? Number(s.data().gen) || 0 : 0; } catch (e) { return 0; } };
  const validUser = (u) => /^[a-z0-9._-]{3,30}$/i.test(String(u || '').trim());
  const validPin = (p) => /^\d{6}$/.test(String(p || ''));

  if (!CFG.apiKey || /PASTE/i.test(CFG.apiKey)) { show('scr-config'); return; }
  firebase.initializeApp(CFG);
  const auth = firebase.auth(), db = firebase.firestore();
  const TS = () => firebase.firestore.FieldValue.serverTimestamp();
  // The browser's install prompt can come before the dashboard scripts load: kept for the Install button.
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__dlsBip = e; });
  window.addEventListener('appinstalled', () => { window.__dlsBip = null; });
  const APP = window.APP = {auth, db, CFG, DOMAIN, emailOf, validUser, validPin, TS, profile: null};

  // ---------- Who is signing in: IP as the browser sees it, and the device.
  // Several services in turn, since ad blockers and company networks often block one of them.
  const IP_SOURCES = [
    ['https://api64.ipify.org?format=json', (j) => j.ip],
    ['https://api.ipify.org?format=json', (j) => j.ip],
    ['https://ipapi.co/json/', (j) => j.ip],
    ['https://api.seeip.org/jsonip', (j) => j.ip],
    ['https://ipwho.is/', (j) => j.ip],
  ];
  let ipCache = null;
  APP.ip = async () => {
    if (ipCache) return ipCache;
    for (const [url, pick] of IP_SOURCES) {
      try {
        const c = new AbortController(); const t = setTimeout(() => c.abort(), 3000);
        const r = await fetch(url, {signal: c.signal, cache: 'no-store'}); clearTimeout(t);
        if (!r.ok) continue;
        const ip = pick(await r.json());
        if (ip) { ipCache = String(ip); return ipCache; }
      } catch (e) { /* try the next service */ }
    }
    return '';
  };
  const device = () => {
    const ua = navigator.userAgent || '';
    const os = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Other';
    const br = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    return os + ' · ' + br + ' · ' + screen.width + '×' + screen.height;
  };
  APP.log = async (event, extra) => {
    const p = APP.profile; if (!p) return;
    try { await db.collection('logs').add({uid: p.uid, user: p.user, name: p.name || '', role: p.role, event, ip: await APP.ip(), device: device(), ua: (navigator.userAgent || '').slice(0, 300), at: TS(), ...(extra || {})}); } catch (e) { console.warn('log', e); }
  };

  // ---------- Sign-in, first Admin, PIN change.
  let pendingLogin = false, typedPin = null;
  // The PIN register: pins/<User ID> = {user, pin, at, by}; Admins read it in Management.
  APP.savePin = (user, pin, by) => db.doc('pins/' + String(user).toLowerCase()).set({user: String(user).toLowerCase(), pin, at: TS(), by: by || user}).catch((e) => console.warn('PIN register:', e.message));
  $('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const u = $('login-user').value, pin = $('login-pin').value;
    if (!validUser(u)) return say('login-msg', 'User ID: 3–30 letters, digits, dot, dash or underscore.');
    if (!validPin(pin)) return say('login-msg', 'PIN must be 6 digits.');
    say('login-msg', ''); $('login-go').disabled = true; pendingLogin = true; typedPin = pin;
    // Stay signed in: the sign-in is kept on this device until Log out; otherwise only until the app is closed.
    const keep = $('login-keep').checked;
    try { localStorage.setItem('dls-keep', keep ? '1' : '0'); if (keep) localStorage.setItem('dls-last-user', u.trim().toLowerCase()); else localStorage.removeItem('dls-last-user'); } catch (x) { /* private mode */ }
    try { await auth.setPersistence(keep ? firebase.auth.Auth.Persistence.LOCAL : firebase.auth.Auth.Persistence.SESSION); } catch (x) { /* keeps the default */ }
    try { await auth.signInWithEmailAndPassword(emailOf(u, await genOf(u)), pin); }
    catch (err) { pendingLogin = false; typedPin = null; say('login-msg', /too-many/.test(err.code) ? 'Too many tries. Wait a few minutes and try again.' : 'User ID or PIN is not right.'); }
    finally { $('login-go').disabled = false; }
  });
  try { const k = localStorage.getItem('dls-keep'); $('login-keep').checked = k !== '0'; const lu = localStorage.getItem('dls-last-user'); if (lu && k !== '0') $('login-user').value = lu; } catch (x) { /* private mode */ }
  $('go-setup').addEventListener('click', () => show('scr-setup'));
  $('back-login').addEventListener('click', () => show('scr-login'));
  $('form-setup').addEventListener('submit', async (e) => {
    e.preventDefault();
    const u = $('setup-user').value.trim(), name = $('setup-name').value.trim(), pin = $('setup-pin').value, pin2 = $('setup-pin2').value;
    if (!validUser(u)) return say('setup-msg', 'User ID: 3–30 letters, digits, dot, dash or underscore.');
    if (!name) return say('setup-msg', 'Enter a name.');
    if (!validPin(pin)) return say('setup-msg', 'PIN must be 6 digits.');
    if (pin !== pin2) return say('setup-msg', 'The two PINs are not the same.');
    say('setup-msg', ''); pendingLogin = true; settingUp = true; typedPin = pin;
    try {
      const cred = await auth.createUserWithEmailAndPassword(emailOf(u, 0), pin);
      const b = db.batch();
      b.set(db.doc('users/' + cred.user.uid), {user: u.toLowerCase(), name, role: 'admin', active: true, createdAt: TS(), createdBy: 'setup'});
      b.set(db.doc('config/bootstrap'), {uid: cred.user.uid, at: TS()});
      await b.commit();
      settingUp = false; await enter(cred.user);
    } catch (err) {
      settingUp = false; pendingLogin = false;
      say('setup-msg', err.code === 'auth/email-already-in-use' ? 'That User ID is taken.' : err.code === 'permission-denied' ? 'An Admin already exists. Sign in, or ask an Admin to add you.' : 'Could not create the Admin: ' + (err.message || err));
      try { if (auth.currentUser) await auth.signOut(); } catch (x) { /* nothing more to do */ }
    }
  });
  let settingUp = false;
  const pinSheet = $('pin-sheet');
  APP.openPin = () => { ['pin-old', 'pin-new', 'pin-new2'].forEach((i) => { $(i).value = ''; }); say('pin-msg', ''); pinSheet.hidden = false; $('pin-old').focus(); };
  $('pin-cancel').addEventListener('click', () => { pinSheet.hidden = true; });
  $('form-pin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const o = $('pin-old').value, n = $('pin-new').value, n2 = $('pin-new2').value;
    if (!validPin(n)) return say('pin-msg', 'New PIN must be 6 digits.');
    if (n !== n2) return say('pin-msg', 'The two new PINs are not the same.');
    try {
      const u = auth.currentUser;
      await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, o));
      await u.updatePassword(n);
      await APP.savePin(APP.profile.user, n, APP.profile.user);
      APP.log('pin-change'); pinSheet.hidden = true;
    } catch (err) { say('pin-msg', /wrong-password|invalid-credential|invalid-login/.test(err.code) ? 'Current PIN is not right.' : 'Could not change the PIN: ' + (err.message || err)); }
  });

  // Whether the first Admin is still to be made: the log-in page then offers setup.
  const checkBootstrap = () => db.doc('config/bootstrap').get().then((s) => { $('go-setup').hidden = s.exists; }).catch(() => { $('go-setup').hidden = true; });

  auth.onAuthStateChanged(async (user) => {
    if (settingUp) return;
    if (!user) { APP.profile = null; show('scr-login'); checkBootstrap(); return; }
    await enter(user);
  });

  let lastEnter = {uid: '', at: 0};
  async function enter(user) {
    // Firebase can report the same sign-in twice (after first-Admin setup, for one): count it once.
    if (lastEnter.uid === user.uid && Date.now() - lastEnter.at < 5000) return;
    lastEnter = {uid: user.uid, at: Date.now()};
    let snap;
    try { snap = await db.doc('users/' + user.uid).get(); } catch (e) { snap = null; }
    if (!snap || !snap.exists || snap.data().active !== true) {
      typedPin = null; await auth.signOut();
      say('login-msg', 'This account is not active. Ask an Admin.'); show('scr-login'); return;
    }
    APP.profile = {uid: user.uid, ...snap.data()};
    if (typedPin) { APP.savePin(APP.profile.user, typedPin, APP.profile.user); typedPin = null; }
    const fresh = pendingLogin; pendingLogin = false;
    if (fresh || !sessionStorage.getItem('dls-open-' + user.uid)) { sessionStorage.setItem('dls-open-' + user.uid, '1'); APP.log(fresh ? 'login' : 'open'); }
    startApp();
  }
  // Refresh: fetch the newest app files and data again (an installed app on iPad has no reload button of its own). Stays signed in.
  APP.refresh = async () => {
    const b = $('btn-refresh'); if (b) { b.disabled = true; b.lastChild.textContent = ' Refreshing…'; }
    try { const r = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } catch (x) { /* offline */ }
    try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (x) { /* no cache */ }
    location.replace(location.pathname + '?r=' + Date.now() + location.hash);
  };
  APP.logout = async () => { await APP.log('logout'); sessionStorage.clear(); await auth.signOut(); location.hash = ''; location.reload(); };

  // ---------- Data: each dataset is a gzip'd CSV, base64, in data/<name>.
  const BASE = ['skus', 'dealers', 'model_sales', 'series', 'camp', 'asof', 'months', 'wnp'];
  const RAW = {}, DATA = {}, ST = {};
  APP.hidden = {dealers: new Set(), models: new Set()};
  APP.gunzip = async (b64) => {
    const str = atob(b64), bin = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) bin[i] = str.charCodeAt(i);
    return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  };
  // CSV to objects. Lines without quotes are split directly (nearly all of them); a quoted line is read character by character.
  APP.parseCSV = (text) => {
    const quoted = (line) => {
      const out = []; let cell = '', q = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (q) { if (ch === '"') { if (line[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
        else if (ch === '"') q = true;
        else if (ch === ',') { out.push(cell); cell = ''; }
        else cell += ch;
      }
      out.push(cell);
      return out;
    };
    const lines = text.split(/\r?\n/);
    const head = lines[0].indexOf('"') < 0 ? lines[0].split(',') : quoted(lines[0]);
    const n = head.length, rows = [];
    for (let li = 1; li < lines.length; li++) {
      let line = lines[li];
      if (!line) continue;
      // A quoted cell may hold a line break: join lines until the quotes close.
      if (line.indexOf('"') >= 0) { while ((line.split('"').length - 1) % 2 && li + 1 < lines.length) line += '\n' + lines[++li]; }
      const r = line.indexOf('"') < 0 ? line.split(',') : quoted(line);
      if (r.length === 1 && r[0] === '') continue;
      const o = {};
      for (let j = 0; j < n; j++) { const v = r[j]; o[head[j]] = v === undefined || v === '' ? null : v; }
      rows.push(o);
    }
    return rows;
  };
  // Each dataset is kept on the device with the stamp it was uploaded under (config/manifest):
  // when the stamp has not changed, it opens from the device instead of being downloaded again.
  const idb = (() => {
    let dbp = null;
    const open = () => (dbp = dbp || new Promise((res) => {
      try { const rq = indexedDB.open('dls-cache', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('sets'); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null); } catch (e) { res(null); }
    }));
    const tx = async (mode, fn) => { const d = await open(); if (!d) return null; return new Promise((res) => { try { const t = d.transaction('sets', mode), st = t.objectStore('sets'), rq = fn(st); t.oncomplete = () => res(rq && rq.result); t.onerror = () => res(null); t.onabort = () => res(null); } catch (e) { res(null); } }); };
    return {get: (k) => tx('readonly', (st) => st.get(k)), put: (k, v) => tx('readwrite', (st) => st.put(v, k))};
  })();
  let manifestP = null;
  const manifest = () => (manifestP = manifestP || db.doc('config/manifest').get().then((d) => (d.exists ? d.data() : {})).catch(() => ({})));
  APP.fetchSet = async (id) => {
    const stamp = (await manifest())[id];
    if (stamp) { const c = await idb.get(id); if (c && c.stamp === stamp && c.gz) return APP.parseCSV(await APP.gunzip(c.gz)); }
    const s = await db.doc('data/' + id).get();
    if (!s.exists) throw new Error('No data for ' + id);
    const gz = s.data().gz;
    if (stamp) idb.put(id, {stamp, gz});
    return APP.parseCSV(await APP.gunzip(gz));
  };
  let hiddenSku = new Set();
  const transform = (id, rows) => {
    const hd = APP.hidden.dealers, hm = APP.hidden.models;
    if (!hd.size && !hm.size) return rows;
    if (id === 'skus') return rows.filter((r) => !hm.has(r.model_name));
    if (id === 'dealers' || id === 'camp') return rows.filter((r) => !hd.has(r.code));
    if (id === 'model_sales') return rows.filter((r) => !hd.has(r.code) && !hm.has(r.model_name));
    if (/^npu_\d/.test(id)) return rows.filter((r) => !hd.has(r.code));
    if (id === 'wnp' || /^m_/.test(id)) return rows.filter((r) => !hd.has(r.code) && !hiddenSku.has(r.sku));
    return rows;
  };
  const rebuildHidden = () => { hiddenSku = new Set((RAW.skus || []).filter((r) => APP.hidden.models.has(r.model_name)).map((r) => r.sku)); };
  let skusReady = null;
  const load = (id) => {
    if (ST[id]) return;
    ST[id] = 'loading';
    (async () => {
      try {
        // Downloads run side by side; only the hidden-model filter waits for the model list.
        if (id !== 'skus' && !skusReady) load('skus');
        RAW[id] = await APP.fetchSet(id);
        if (id !== 'skus') await skusReady;
        if (id === 'skus') rebuildHidden();
        DATA[id] = transform(id, RAW[id]); ST[id] = 'ok';
      } catch (e) { console.error('data', id, e); ST[id] = 'error'; }
      bump();
    })();
    if (id === 'skus') skusReady = new Promise((res) => { const t = setInterval(() => { if (ST.skus !== 'loading') { clearInterval(t); res(); } }, 30); });
  };
  // Dealers and models an Admin has hidden: applied to every dataset, and again when an Admin changes them.
  APP.applyVisibility = (vis) => {
    APP.hidden = {dealers: new Set((vis && vis.dealers) || []), models: new Set((vis && vis.models) || [])};
    rebuildHidden();
    Object.keys(RAW).forEach((id) => { DATA[id] = transform(id, RAW[id]); });
    if (window.dx && dx.month) dx.month.key = null;
    bump();
  };
  APP.raw = RAW;

  // ---------- The runtime the dashboard scripts were written for: calcs, drawings, filters in the address.
  const calcs = {}, draws = {}, onD = [];
  let params = {}, ver = 0, queued = false;
  try { params = JSON.parse(sessionStorage.getItem('dls-params') || '{}'); } catch (e) { params = {}; }
  const data = (id) => {
    const c = calcs[id];
    if (c) {
      if (c.ver !== ver) {
        c.ver = ver;
        const ins = c.inputs.map(data);
        if (ins.some((x) => x.status === 'loading')) c.res = {status: 'loading', data: null};
        else if (ins.some((x) => x.status === 'error')) c.res = {status: 'error', data: null};
        else { try { c.res = {status: 'ok', data: c.fn(...ins.map((x) => x.data))}; } catch (e) { console.error('calc', id, e); c.res = {status: 'error', data: null}; } }
      }
      return c.res;
    }
    if (ST[id] === 'ok') return {status: 'ok', data: DATA[id]};
    if (ST[id] === 'error') return {status: 'error', data: []};
    if (BASE.includes(id) || /^m_\d{4}_M\d\d$/.test(id) || /^npu_(meta|\d+)$/.test(id) || id === 'dtg') { load(id); return {status: 'loading', data: []}; }
    return {status: 'error', data: []};
  };
  const run = () => {
    queued = false;
    onD.forEach((f) => { try { f(); } catch (e) { console.error('onData', e); } });
    document.querySelectorAll('#scr-app [data-draw]').forEach((el) => {
      if (el.closest('[hidden]')) return;
      const f = draws[el.dataset.draw];
      if (f) { try { f(el); } catch (e) { console.error('draw', el.dataset.draw, e); } }
    });
  };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
  const bump = () => { ver++; schedule(); };
  window.dash = {
    colors: ['#cc0000'],
    data,
    calc: (id, def) => { calcs[id] = {...def, ver: -1, res: {status: 'loading', data: null}}; },
    draw: (name, fn) => { if (fn) draws[name] = fn; else document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => draws[name] && draws[name](el)); },
    onData: (fn) => { onD.push(fn); },
    params: () => ({...params}),
    setParams: (p) => { Object.assign(params, p); const keep = {...params}; delete keep.loaded; try { sessionStorage.setItem('dls-params', JSON.stringify(keep)); } catch (e) { /* private mode */ } bump(); },
    resetParams: () => { params = {}; bump(); },
    setLink: (id) => { history.replaceState(null, '', '#' + id); },
    refresh: () => bump(),
  };

  // ---------- Start the dashboard once, for the signed-in user.
  let started = false;
  // Scripts fetched side by side but run in the order given.
  const addScripts = (list) => Promise.all(list.map((src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src + '?v=' + (window.DLS_VERSION || ''); s.async = false; s.onload = res; s.onerror = rej; document.body.append(s); })));
  const addScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src + '?v=' + (window.DLS_VERSION || ''); s.onload = res; s.onerror = rej; document.body.append(s); });
  async function startApp() {
    show('scr-app');
    const p = APP.profile, admin = p.role === 'admin';
    $('app-user').textContent = (p.name || p.user) + ' · ' + (admin ? 'Admin' : 'Member');
    document.querySelectorAll('.ap-admin').forEach((el) => { el.hidden = !admin; });
    if (!admin && /management|manual|free-stock/.test(location.hash)) history.replaceState(null, '', '#sort-by-code');
    if (started) return;
    started = true;
    // Everything at once: hidden dealers/models, the data and the page scripts load side by side.
    const vis = db.doc('config/visibility').get().then((v) => { if (v.exists) APP.applyVisibility(v.data()); }).catch((e) => console.warn('visibility', e));
    BASE.forEach(load);
    await Promise.all([vis, addScripts(['js/dash/core.js', 'js/dash/p1.js', 'js/dash/p23.js', 'js/npmon.js', ...(admin ? ['js/mgmt.js', 'js/manual.js', 'js/fstock.js'] : [])])]);
    // The Management page has no filters or summary cards.
    const root = document.querySelector('.dx'), was = window.dx && dx.afterTab;
    if (window.dx) dx.afterTab = (id) => { if (was) was(id); root.classList.toggle('dx-on-management', id === 'management'); root.classList.toggle('dx-on-manual', id === 'manual'); root.classList.toggle('dx-on-npmon', id === 'np-monitor'); root.classList.toggle('dx-on-fstock', id === 'free-stock'); if (id === 'management' && window.MGMT) MGMT.open(); if (id === 'manual' && window.MANUAL) MANUAL.open(); };
    const cur = (location.hash || '').slice(1);
    if (cur && window.dx && dx.openTab) dx.openTab(cur, false);
    new MutationObserver((ms) => { if (ms.some((m) => (m.oldValue === null) !== (m.target.getAttribute('hidden') === null))) schedule(); })
      .observe(root, {attributes: true, attributeFilter: ['hidden'], attributeOldValue: true, subtree: true});
    $('btn-logout').addEventListener('click', APP.logout);
    $('btn-pin').addEventListener('click', APP.openPin);
    $('btn-refresh').addEventListener('click', APP.refresh);
    bump();
  }

  // ---------- Offline shell and install.
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
