// Management page, for Admins: user tracking, users and PINs, dealers and models shown, what changed, and data upload.
(() => {
  'use strict';
  const APP = window.APP, db = APP.db, TS = APP.TS;
  const sec = document.getElementById('management');
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'text') el.textContent = v; else el.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => { if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return el;
  };
  const when = (t) => { const d = t && t.toDate ? t.toDate() : t ? new Date(t) : null; return d ? d.toLocaleString('en-GB', {day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'}) : '—'; };
  const note = async (action, detail) => { try { await db.collection('changes').add({type: 'admin', action, detail: detail || '', by: APP.profile.user, at: TS()}); } catch (e) { console.warn(e); } };
  const card = (id, title, hint) => {
    const body = h('div', {class: 'mg-body'});
    const d = h('details', {class: 'mg-card', id, open: true}, h('summary', {class: 'mg-sum'}, h('span', {class: 'mg-title', text: title}), hint ? h('span', {class: 'mg-hint', text: hint}) : null), body);
    return {d, body};
  };
  const table = (cols, rows, rowFn) => {
    const t = h('table', {class: 'dx-table mg-table'});
    t.append(h('thead', {}, h('tr', {}, cols.map((c) => h('th', {class: c[1] || 'dx-l', text: c[0]})))));
    const tb = h('tbody'); rows.forEach((r) => tb.append(rowFn(r))); t.append(tb);
    return h('div', {class: 'dx-scroll mg-scroll'}, t);
  };
  const td = (text, cls) => h('td', {class: cls || 'dx-t', text: text == null ? '' : String(text)});
  const msg = () => h('p', {class: 'ap-msg', hidden: true});
  const many = (n, one, more) => n + ' ' + (n === 1 ? one : more);
  const tell = (el, text, ok) => { el.textContent = text || ''; el.hidden = !text; el.classList.toggle('ap-ok', !!ok); };

  let built = false;
  const MGMT = window.MGMT = {open: () => { if (!built) build(); }};

  function build() {
    built = true;
    const bar = h('div', {class: 'mg-bar'},
      h('p', {class: 'mg-lede', text: 'Admin tools. Changes to dealers and models shown apply to every user at their next page load.'}),
      h('div', {class: 'ap-row'},
        h('button', {type: 'button', class: 'dx-act', onclick: () => sec.querySelectorAll('details.mg-card').forEach((d) => { d.open = true; })}, '⊕ Expand all'),
        h('button', {type: 'button', class: 'dx-act', onclick: () => sec.querySelectorAll('details.mg-card').forEach((d) => { d.open = false; })}, '⊖ Collapse all')));
    // The page banner, as on the other pages.
    const hero = document.createElement('div');
    hero.className = 'dx-hero'; hero.dataset.c = 'mgmt';
    const icon = '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>';
    hero.innerHTML = '<span class="dx-hico"><svg viewBox="0 0 24 24" aria-hidden="true">' + icon + '</svg></span><div class="dx-htx"><h2 class="dx-ht">System Management</h2><p class="dx-hd">Users and PINs, sign-in tracking, which dealers and models show, and data updates. Admins only.</p></div><svg class="dx-hbg" viewBox="0 0 24 24" aria-hidden="true">' + icon + '</svg>';
    sec.replaceChildren(hero, bar);
    [tracking, users, dealers, models, summary, upload].forEach((f) => sec.append(f()));
  }

  // ---------- User tracking
  function tracking() {
    const c = card('mg-track', 'User tracking', 'Sign-ins with User, IP address and device, newest first');
    const find = h('input', {type: 'search', class: 'mg-input', placeholder: 'Find user, IP or device'});
    const out = h('div'), m = msg();
    let all = [];
    const draw = () => {
      const q = find.value.trim().toLowerCase();
      const rows = all.filter((r) => !q || [r.user, r.name, r.ip, r.device, r.event].join(' ').toLowerCase().includes(q));
      out.replaceChildren(table([['Time'], ['User'], ['Name'], ['Role'], ['Event'], ['IP address'], ['Device']], rows,
        (r) => h('tr', {}, td(when(r.at)), td(r.user), td(r.name), td(r.role), td(r.event), td(r.ip || '—'), td(r.device))));
    };
    const load = async () => {
      tell(m, 'Loading…', true);
      try { const s = await db.collection('logs').orderBy('at', 'desc').limit(500).get(); all = s.docs.map((d) => d.data()); tell(m, many(all.length, 'entry', 'entries') + ' (latest 500).', true); draw(); }
      catch (e) { tell(m, 'Could not read the log: ' + e.message); }
    };
    find.addEventListener('input', draw);
    c.body.append(h('div', {class: 'ap-row'}, find, h('button', {type: 'button', class: 'dx-act', onclick: load}, 'Refresh')), m, out,
      h('p', {class: 'mg-foot', text: 'IP address is the public address of the network the user signs in from, read from public IP services at sign-in and at each new browser session; people on one company network share an address. A dash means every IP service was blocked on that device.'}));
    load();
    return c.d;
  }

  // ---------- Users and PIN
  // A random 6-digit PIN, never all one digit or a run like 123456.
  const randPin = () => {
    const a = new Uint32Array(1); let p;
    do { crypto.getRandomValues(a); p = String(a[0] % 1000000).padStart(6, '0'); } while (/^(\d)\1{5}$/.test(p) || '01234567890'.includes(p) || '09876543210'.includes(p));
    return p;
  };
  // The PIN shown once to the Admin, to hand to the user.
  const pinBox = h('div', {class: 'mg-pinbox', hidden: true});
  const showPin = (user, pin, what) => {
    const copy = h('button', {type: 'button', class: 'dx-act'}, 'Copy');
    copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(pin); copy.textContent = 'Copied'; } catch (e) { copy.textContent = 'Select and copy'; } });
    pinBox.replaceChildren(h('p', {class: 'mg-pint'}, what + ' for ', h('b', {text: user}), ':'), h('p', {class: 'mg-pinv', text: pin}), h('div', {class: 'ap-row'}, copy, h('button', {type: 'button', class: 'dx-act', onclick: () => { pinBox.hidden = true; pinBox.replaceChildren(); }}, 'Done')),
      h('p', {class: 'mg-foot', text: 'Saved in the PIN register. Give it to the user; they can change it with Change PIN after signing in.'}));
    pinBox.hidden = false; pinBox.scrollIntoView({block: 'nearest'});
  };
  const second = () => firebase.apps.find((a) => a.name === 'add-user') || firebase.initializeApp(APP.CFG, 'add-user');

  function users() {
    const c = card('mg-users', 'Users and PIN', 'Add Members and Admins with a random PIN, Re-PIN, change roles, turn access off');
    const m = msg(), out = h('div');
    const fUser = h('input', {class: 'mg-input', placeholder: 'User ID', autocapitalize: 'none', spellcheck: 'false'});
    const fName = h('input', {class: 'mg-input', placeholder: 'Name'});
    const fRole = h('select', {class: 'dash-select'}, h('option', {value: 'member'}, 'Member'), h('option', {value: 'admin'}, 'Admin'));
    const load = async () => {
      try {
        const [s, ps] = await Promise.all([db.collection('users').get(), db.collection('pins').get().catch(() => null)]);
        const pins = {}; if (ps) ps.docs.forEach((d) => { pins[d.id] = d.data(); });
        // A profile replaced by a Re-PIN is kept for the record but not listed.
        const rows = s.docs.map((d) => ({uid: d.id, ...d.data()})).filter((r) => !r.replacedBy).sort((a, b) => String(a.user).localeCompare(String(b.user)));
        out.replaceChildren(table([['User ID'], ['Name'], ['Role'], ['Access'], ['PIN'], ['PIN set'], [''], ['Added'], ['']], rows, (r) => {
          const me = r.uid === APP.profile.uid;
          const role = h('select', {class: 'dash-select', disabled: me}, h('option', {value: 'member'}, 'Member'), h('option', {value: 'admin'}, 'Admin'));
          role.value = r.role;
          role.addEventListener('change', async () => { await db.doc('users/' + r.uid).update({role: role.value}); note('Role changed', r.user + ' → ' + role.value); tell(m, r.user + ' is now ' + role.value + '.', true); });
          const act = h('button', {type: 'button', class: 'dx-act' + (r.active ? '' : ' mg-off'), disabled: me}, r.active ? 'On' : 'Off');
          act.addEventListener('click', async () => { await db.doc('users/' + r.uid).update({active: !r.active}); note(r.active ? 'Access turned off' : 'Access turned on', r.user); load(); });
          // Re-PIN asks for a second tap, so one stray tap changes nothing.
          const re = h('button', {type: 'button', class: 'dx-act', disabled: me, title: me ? 'Use Change PIN for your own PIN' : 'Give this user a new random PIN'}, '↻ Re-PIN');
          let armed = null;
          re.addEventListener('click', async () => {
            if (!armed) { re.textContent = 'Tap again to confirm'; re.classList.add('mg-off'); armed = setTimeout(() => { armed = null; re.textContent = '↻ Re-PIN'; re.classList.remove('mg-off'); }, 4000); return; }
            clearTimeout(armed); armed = null; re.disabled = true; re.textContent = 'Working…';
            try { const pin = await rePin(r); showPin(r.user, pin, 'New PIN'); tell(m, ''); load(); }
            catch (e) { tell(m, 'Could not Re-PIN: ' + e.message); re.disabled = false; re.textContent = '↻ Re-PIN'; }
          });
          const pv = pins[String(r.user).toLowerCase()];
          const pinCell = h('td', {class: 'dx-t mg-pin'}, pv ? h('button', {type: 'button', class: 'mg-pinshow', title: 'Tap to show or hide', onclick: (e) => { const b = e.currentTarget; const on = b.dataset.on !== '1'; b.dataset.on = on ? '1' : '0'; b.textContent = on ? pv.pin : '••••••'; }}, '••••••') : h('span', {class: 'mg-muted', text: '— (signs in next)'}));
          return h('tr', {}, td(r.user), td(r.name), h('td', {class: 'dx-t'}, role), h('td', {class: 'dx-t'}, act), pinCell, td(pv ? when(pv.at) + ' · ' + (pv.by || '') : ''), h('td', {class: 'dx-t'}, re), td(when(r.rePinAt || r.createdAt)), td(me ? 'You' : ''));
        }));
      } catch (e) { tell(m, 'Could not read users: ' + e.message); }
    };
    // A new PIN: a new sign-in account for the same User ID; the old account's profile is turned off at once.
    const rePin = async (r) => {
      const gen = (Number(r.gen) || 0) + 1, pin = randPin(), two = second();
      const cred = await two.auth().createUserWithEmailAndPassword(APP.emailOf(r.user, gen), pin);
      await two.auth().signOut();
      const b = db.batch();
      b.set(db.doc('users/' + cred.user.uid), {user: r.user, name: r.name || '', role: r.role, active: r.active !== false, gen, createdAt: r.createdAt || TS(), createdBy: r.createdBy || '', rePinAt: TS(), rePinBy: APP.profile.user});
      b.update(db.doc('users/' + r.uid), {active: false, replacedBy: cred.user.uid});
      b.set(db.doc('logins/' + r.user), {gen});
      b.set(db.doc('pins/' + String(r.user).toLowerCase()), {user: String(r.user).toLowerCase(), pin, at: TS(), by: APP.profile.user});
      await b.commit();
      note('PIN reset', r.user);
      return pin;
    };
    const add = async () => {
      const u = fUser.value.trim().toLowerCase(), name = fName.value.trim(), pin = randPin();
      if (!APP.validUser(u)) return tell(m, 'User ID: 3–30 letters, digits, dot, dash or underscore.');
      if (!name) return tell(m, 'Enter a name.');
      tell(m, 'Adding…', true);
      try {
        const two = second();
        const cred = await two.auth().createUserWithEmailAndPassword(APP.emailOf(u, 0), pin);
        await two.auth().signOut();
        await db.doc('users/' + cred.user.uid).set({user: u, name, role: fRole.value, active: true, gen: 0, createdAt: TS(), createdBy: APP.profile.user});
        await db.doc('pins/' + u).set({user: u, pin, at: TS(), by: APP.profile.user});
        note('User added', u + ' (' + fRole.value + ')');
        tell(m, 'Added ' + u + '.', true);
        showPin(u, pin, 'PIN');
        fUser.value = ''; fName.value = '';
        load();
      } catch (e) { tell(m, e.code === 'auth/email-already-in-use' ? 'That User ID is taken. Pick another, or use Re-PIN on it.' : 'Could not add: ' + e.message); }
    };
    c.body.append(h('div', {class: 'ap-row mg-form'}, fUser, fName, fRole, h('button', {type: 'button', class: 'dx-act dx-primary', onclick: add}, '+ Add user (random PIN)')), m, pinBox, out,
      h('p', {class: 'mg-foot', text: 'Each new user gets a random 6-digit PIN. Every PIN is kept in the PIN register (Admins only): tap •••••• to show it. It updates on Add, Re-PIN, Change PIN and each sign-in. Forgotten PIN: Re-PIN gives a new random PIN and the old one stops working.'}));
    load();
    return c.d;
  }

  // ---------- Dealers and models shown
  const saveVis = async (patch, what) => {
    const ref = db.doc('config/visibility'); const s = await ref.get();
    const cur = s.exists ? s.data() : {dealers: [], models: []};
    const next = {dealers: cur.dealers || [], models: cur.models || [], ...patch, at: TS(), by: APP.profile.user};
    await ref.set(next);
    APP.applyVisibility(next);
    note(what.action, what.detail);
    return next;
  };
  const picker = (id, title, hint, rowsFn, keyOf, cols, cellsOf, field, noun) => {
    const c = card(id, title, hint);
    const find = h('input', {type: 'search', class: 'mg-input', placeholder: 'Find'});
    const m = msg(), out = h('div'), count = h('p', {class: 'mg-foot'});
    let hidden = new Set(), rows = [];
    const draw = () => {
      const q = find.value.trim().toLowerCase();
      const list = rows.filter((r) => !q || cellsOf(r).join(' ').toLowerCase().includes(q));
      out.replaceChildren(table([['Shown', 'dx-l'], ...cols], list, (r) => {
        const k = keyOf(r), cb = h('input', {type: 'checkbox'}); cb.checked = !hidden.has(k);
        cb.addEventListener('change', () => { if (cb.checked) hidden.delete(k); else hidden.add(k); count.textContent = many(hidden.size, noun.slice(0, -1), noun) + ' hidden (not saved yet).'; });
        return h('tr', {class: hidden.has(k) ? 'mg-hid' : ''}, h('td', {class: 'dx-t'}, cb), ...cellsOf(r).map((v) => td(v)));
      }));
      count.textContent = many(hidden.size, noun.slice(0, -1), noun) + ' hidden.';
    };
    const save = async () => {
      try {
        const before = new Set(APP.hidden[field]);
        const off = [...hidden].filter((k) => !before.has(k)), on = [...before].filter((k) => !hidden.has(k));
        await saveVis({[field]: [...hidden]}, {action: title + ' saved', detail: (off.length ? 'Hidden: ' + off.join(', ') : '') + (off.length && on.length ? ' · ' : '') + (on.length ? 'Shown again: ' + on.join(', ') : '') || 'No change'});
        tell(m, 'Saved. ' + many(hidden.size, noun.slice(0, -1), noun) + ' hidden from every page.', true); draw();
      } catch (e) { tell(m, 'Could not save: ' + e.message); }
    };
    const init = () => {
      rows = rowsFn(); hidden = new Set(APP.hidden[field]);
      if (!rows.length) { tell(m, 'Waiting for data…', true); setTimeout(init, 800); return; }
      tell(m, ''); draw();
    };
    find.addEventListener('input', draw);
    c.body.append(h('div', {class: 'ap-row'}, find,
      h('button', {type: 'button', class: 'dx-act', onclick: () => { hidden = new Set(); draw(); }}, 'Show all'),
      h('button', {type: 'button', class: 'dx-act dx-primary', onclick: save}, 'Save')), m, count, out);
    init();
    return c.d;
  };
  function dealers() {
    return picker('mg-dealers', 'Dealer management', 'Tick off a dealer to take it out of every page and total; tick it again to bring it back',
      () => APP.raw.dealers || [], (r) => r.code, [['Code'], ['Dealer'], ['BLK'], ['TR'], ['Province'], ['A/B']], (r) => [r.code, r.name, r.blk, r.tr, r.province, r.grade], 'dealers', 'dealers');
  }
  function models() {
    const rowsFn = () => {
      const by = new Map();
      for (const s of APP.raw.skus || []) { const k = s.model_name; if (!k) continue; const o = by.get(k) || {model_name: k, series: s.series_group || s.series, main_category: s.main_category, position: s.position, n: 0}; o.n++; by.set(k, o); }
      return [...by.values()].sort((a, b) => String(a.series).localeCompare(String(b.series)) || String(a.model_name).localeCompare(String(b.model_name)));
    };
    return picker('mg-models', 'Model management', 'Tick off a model name to take all its codes and colors out of every page',
      rowsFn, (r) => r.model_name, [['Series'], ['Model name'], ['Main category'], ['Position'], ['Codes', 'dx-r']], (r) => [r.series, r.model_name, r.main_category, r.position, r.n], 'models', 'models');
  }

  // ---------- What changed
  function summary() {
    const c = card('mg-summary', 'Summary of changes', 'Each data update compared with the one before it, and every Admin change');
    const out = h('div'), m = msg();
    const load = async () => {
      try {
        const s = await db.collection('changes').orderBy('at', 'desc').limit(60).get();
        const list = s.docs.map((d) => d.data());
        if (!list.length) { out.replaceChildren(h('p', {class: 'mg-foot', text: 'No changes yet.'})); return; }
        out.replaceChildren(...list.map((x) => x.type === 'data' ? dataCard(x) : h('div', {class: 'mg-chg'},
          h('p', {class: 'mg-chgt'}, h('b', {text: x.action}), ' · ' + (x.by || '') + ' · ' + when(x.at)), x.detail ? h('p', {class: 'mg-chgd', text: x.detail}) : null)));
      } catch (e) { tell(m, 'Could not read changes: ' + e.message); }
    };
    MGMT.reloadSummary = load;
    c.body.append(h('div', {class: 'ap-row'}, h('button', {type: 'button', class: 'dx-act', onclick: load}, 'Refresh')), m, out);
    load();
    return c.d;
  }
  const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));
  const delta = (a, b) => (a == null || b == null ? '' : (b - a >= 0 ? '+' : '') + (b - a).toLocaleString('en-US'));
  function dataCard(x) {
    const s = x.summary || {};
    const li = (label, arr) => (arr && arr.length ? h('li', {}, h('b', {text: label + ' (' + arr.length + '): '}), arr.slice(0, 40).join(', ') + (arr.length > 40 ? ' …' : '')) : null);
    const tot = s.totals || {};
    return h('div', {class: 'mg-chg mg-data'},
      h('p', {class: 'mg-chgt'}, h('b', {text: 'Data update ' + (s.version || '')}), ' · ' + (x.by || '') + ' · ' + when(x.at)),
      h('p', {class: 'mg-chgd', text: s.first ? 'First upload.' : 'Sales Cube read ' + (s.asofOld || '—') + ' → ' + (s.asofNew || '—') + '. Report month ' + (s.monthOld || '—') + ' → ' + (s.monthNew || '—') + '.'}),
      s.first ? null : h('div', {class: 'mg-kv'}, ['DLS', 'STK', 'THS', 'W/O NP'].map((k) => {
        const t = tot[k] || {};
        return h('div', {class: 'mg-k'}, h('span', {text: k}), h('b', {text: fmt(t.new)}), h('small', {text: delta(t.old, t.new) + ' vs before (' + fmt(t.old) + ')'}));
      })),
      h('ul', {class: 'mg-list'}, li('Dealers added', s.dealersAdded), li('Dealers removed', s.dealersRemoved), li('Models added', s.modelsAdded), li('Models removed', s.modelsRemoved), li('Months added', s.monthsAdded),
        !s.first && !(s.dealersAdded || []).length && !(s.dealersRemoved || []).length && !(s.modelsAdded || []).length && !(s.modelsRemoved || []).length ? h('li', {text: 'Same dealers and models as before.'}) : null));
  }

  // ---------- Data upload
  function upload() {
    const c = card('mg-upload', 'Data update', 'Upload the data package files (DLS Data Vn part k.json) that come with each update, part 1 first');
    const file = h('input', {type: 'file', accept: '.json,application/json', class: 'mg-file'});
    const m = msg(), bar = h('progress', {class: 'mg-prog', max: '100', value: '0', hidden: true});
    const go = async () => {
      const f = file.files && file.files[0];
      if (!f) return tell(m, 'Choose the package file first.');
      let pkg;
      try { pkg = JSON.parse(await f.text()); } catch (e) { return tell(m, 'That file is not a data package.'); }
      return apply(pkg);
    };
    // One package part into Firestore. noReload: the Data Hub pull reloads once, after its last part.
    const apply = async (pkg, noReload) => {
      if (!pkg || pkg.kind !== 'honda-dls-data' || !pkg.files || !Object.keys(pkg.files).length) return tell(m, 'That file is not a data package.');
      const part = pkg.parts > 1 ? ' (part ' + pkg.part + ' of ' + pkg.parts + ')' : '';
      const full = !!pkg.files.dealers;
      const names = Object.keys(pkg.files);
      tell(m, full ? 'Comparing with the data now online…' : 'Uploading' + part + '…', true);
      const parse = async (b64) => APP.parseCSV(await APP.gunzip(b64));
      const old = {};
      if (full) for (const n of ['dealers', 'skus', 'months', 'asof']) { try { old[n] = await APP.fetchSet(n); } catch (e) { old[n] = null; } }
      const nw = {};
      if (full) for (const n of ['dealers', 'skus', 'months', 'asof']) nw[n] = pkg.files[n] ? await parse(pkg.files[n]) : null;
      const sum = {version: pkg.version || '', builtAt: pkg.builtAt || ''};
      if (!full) { /* a later part: months only, no summary */ } else if (!old.dealers) sum.first = true;
      else {
        const dOld = new Map(old.dealers.map((r) => [r.code, r.name])), dNew = new Map(nw.dealers.map((r) => [r.code, r.name]));
        sum.dealersAdded = [...dNew].filter(([k]) => !dOld.has(k)).map(([k, v]) => k + ' ' + v);
        sum.dealersRemoved = [...dOld].filter(([k]) => !dNew.has(k)).map(([k, v]) => k + ' ' + v);
        const mOld = new Set((old.skus || []).map((r) => r.model_name)), mNew = new Set((nw.skus || []).map((r) => r.model_name));
        sum.modelsAdded = [...mNew].filter((k) => k && !mOld.has(k)); sum.modelsRemoved = [...mOld].filter((k) => k && !mNew.has(k));
        const yOld = new Set((old.months || []).map((r) => r.ym));
        sum.monthsAdded = (nw.months || []).map((r) => r.ym).filter((k) => !yOld.has(k));
        const total = (rows, k) => rows.reduce((t, r) => t + (Number(r[k]) || 0), 0);
        sum.totals = {DLS: {old: total(old.dealers, 's0'), new: total(nw.dealers, 's0')}, STK: {old: total(old.dealers, 'k0'), new: total(nw.dealers, 'k0')}, THS: {old: total(old.dealers, 'th0'), new: total(nw.dealers, 'th0')}, 'W/O NP': {old: total(old.dealers, 'wnp'), new: total(nw.dealers, 'wnp')}};
        const a0 = (old.asof || [])[0] || {}, a1 = (nw.asof || [])[0] || {};
        sum.asofOld = a0.cube_asof; sum.asofNew = a1.cube_asof || a0.cube_asof; sum.monthOld = a0.m0; sum.monthNew = a1.m0 || a0.m0;
      }
      bar.hidden = false; bar.value = 0;
      try {
        for (let i = 0; i < names.length; i++) {
          tell(m, 'Uploading ' + names[i] + ' (' + (i + 1) + ' of ' + names.length + ')…', true);
          await db.doc('data/' + names[i]).set({gz: pkg.files[names[i]], at: TS(), by: APP.profile.user, version: pkg.version || ''});
          bar.value = Math.round(((i + 1) / names.length) * 100);
        }
        // Stamps that tell each device its copy of a dataset is out of date.
        const stamp = (pkg.version || '') + '|' + (pkg.builtAt || '') + '|' + Date.now();
        await db.doc('config/manifest').set(Object.fromEntries(names.map((n) => [n, stamp])), {merge: true});
        if (full) {
          await db.doc('config/meta').set({version: pkg.version || '', builtAt: pkg.builtAt || '', uploadedAt: TS(), by: APP.profile.user});
          // A part without every dataset leaves some fields empty: Firestore refuses undefined, so they are dropped.
          await db.collection('changes').add({type: 'data', summary: JSON.parse(JSON.stringify(sum)), by: APP.profile.user, at: TS()});
          if (MGMT.reloadSummary) MGMT.reloadSummary();
        }
        const last = !(pkg.parts > 1) || pkg.part === pkg.parts;
        tell(m, 'Done' + part + ': ' + names.length + ' datasets uploaded.' + (last ? ' Reloading the dashboard…' : ' Now upload the next part.'), true);
        file.value = ''; bar.hidden = true;
        if (last && !noReload) setTimeout(() => location.reload(), 1500);
        return true;
      } catch (e) { tell(m, 'Upload stopped: ' + e.message + '. Upload the same file again to finish.'); return false; }
    };
    // หลังบ้านกลาง (Data Hub): ดึง DLS Data package เวอร์ชันปัจจุบันจากถัง Firebase แล้วนำเข้าทุก part ตามลำดับ
    const hubInfo = h('span', {class: 'mg-hint', text: 'Data Hub: checking the latest version…'});
    const hubBtn = h('button', {type: 'button', class: 'dx-act dx-primary', onclick: async () => {
      hubBtn.disabled = true;
      try {
        await loadHub();
        tell(m, 'Downloading the package from the Data Hub…', true);
        const got = await HUB.parts('v146', (p) => tell(m, 'Downloading from the Data Hub… ' + Math.round(p * 100) + '%', true));
        for (let i = 0; i < got.parts.length; i++) {
          let pkg; try { pkg = JSON.parse(got.parts[i].text); } catch (e) { throw new Error(got.parts[i].name + ' is not a data package'); }
          if (!(await apply(pkg, true))) { hubBtn.disabled = false; return; }
        }
        await HUB.ack('v146', 'v146', got.meta, (APP.profile && APP.profile.user) || '');
        tell(m, 'Done: Data Hub ' + got.meta.ver + ' (' + got.parts.length + ' part) is live. Reloading the dashboard…', true);
        setTimeout(() => location.reload(), 1500);
      } catch (e) { tell(m, 'Data Hub: ' + (window.HUB ? HUB.explain(e) : e.message)); hubBtn.disabled = false; }
    }}, '📥 ดึงจากหลังบ้านกลาง');
    const loadHub = () => window.HUB ? Promise.resolve() : new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'hub/hub-client.js?v=1.1'; sc.onload = res; sc.onerror = () => rej(new Error('Data Hub script did not load')); document.head.append(sc); });
    loadHub().then(() => HUB.current('v146')).then((cur) => {
      hubInfo.textContent = 'Data Hub ' + cur.ver + ' · ' + cur.name + (cur.pkgVersion ? ' · package ' + cur.pkgVersion : '') + ' · ' + HUB.when(cur.at) + ' by ' + cur.by + (cur.parts && cur.parts.length ? '' : ' · (no package yet)');
      if (!(cur.parts && cur.parts.length)) hubBtn.disabled = true;
    }).catch((e) => { hubInfo.textContent = 'Data Hub: ' + (window.HUB ? HUB.explain(e) : e.message); });
    c.body.append(h('div', {class: 'ap-row hub-row'}, hubBtn, hubInfo, h('a', {href: 'hub/', target: '_blank', rel: 'noopener', class: 'mg-hint', text: 'Open Data Hub ↗'})),
      h('div', {class: 'ap-row'}, file, h('button', {type: 'button', class: 'dx-act dx-primary', onclick: go}, 'Upload')), bar, m,
      h('p', {class: 'mg-foot', text: 'The package holds the sales, stock and campaign data. It goes only to this project\'s Firestore, which only signed-in users can read; it is never put on GitHub.'}));
    return c.d;
  }
})();
