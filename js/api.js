/* =====================================================================
   Buyback portal · data adapters (same engine as SIMS)
   - local:          the whole database kept in this browser (testing / demo)
   - powerautomate:  snapshot read + change-set commit to HTTP-triggered
                     Power Automate flows backed by SharePoint (site "buyback").
                     Failed commits are queued on this device and retried.
   Every save() of the portal is turned into one change set: the records that
   changed since the last save (upsert / del), stock quantities as deltas
   (two users taking from the same row never overwrite each other) and the
   number series. Other users' change sets are replayed onto this copy.
   ===================================================================== */
(function () {
  'use strict';
  var BB = window.BB = window.BB || {}, C = window.BB_CONFIG;
  var KEY = 'prostarm.trce.v3';                 // local mode: same key as the single-file build, so test data carries over
  var QKEY = 'bb.v2.paQueue', CACHE = 'bb.v2.paCache', TOKKEY = 'bb.tok', DIRKEY = 'bb.dir', SESSKEY = 'bb.session', CRED = 'bb.cred.v1';
  var PAC = C.powerAutomate || {};

  /* ---------------- events ---------------- */
  var listeners = {};
  BB.on = function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); };
  BB.emit = function (ev, data) { (listeners[ev] || []).forEach(function (f) { try { f(data); } catch (e) { console.error(e); } }); };

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { BB.emit('storage-error', e); return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { } }
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { } }
  function ssDel(k) { try { sessionStorage.removeItem(k); } catch (e) { } }
  BB.ls = { get: lsGet, set: lsSet, del: lsDel };
  BB.online = function () { return C.backend === 'powerautomate'; };
  BB.configured = function () { return !!(PAC.snapshotUrl && PAC.commitUrl && PAC.authUrl); };

  /* ---------------- session code from flow BB-04 (after a correct password), this tab only ---------------- */
  var sessTok = null;
  try { sessTok = JSON.parse(ssGet(TOKKEY) || 'null'); } catch (e) { }
  function setToken(userId, t, exp) {
    sessTok = t ? { userId: userId, t: t, exp: exp || '' } : null;
    if (sessTok) ssSet(TOKKEY, JSON.stringify(sessTok)); else ssDel(TOKKEY);
  }
  BB.tokenValid = function () { return !!(sessTok && sessTok.t && (!sessTok.exp || new Date(sessTok.exp) > new Date())); };

  /* Every call to a flow costs Power Automate actions and counts against the daily limit of the flow owner – when
     it is used up, Microsoft slows the flows down. So: few calls, never from hidden tabs or idle screens, back off. */
  var POLL_MS = (PAC.pollSeconds || 120) * 1000, NAV_MS = (PAC.navPullSeconds || 60) * 1000;
  var IDLE_MS = (PAC.idleStopMinutes || 10) * 60000, MAX_BACKOFF = (PAC.maxBackoffSeconds || 600) * 1000;
  var lastUse = Date.now();
  if (typeof document !== 'undefined') ['click', 'keydown', 'touchstart', 'wheel'].forEach(function (ev) {
    document.addEventListener(ev, function () { var was = lastUse; lastUse = Date.now(); if (lastUse - was > IDLE_MS && BB.adapter && BB.adapter.wake) BB.adapter.wake(); }, { capture: true, passive: true });
  });
  function visible() { return typeof document === 'undefined' || document.visibilityState !== 'hidden'; }
  function idle() { return Date.now() - lastUse > IDLE_MS; }
  function backoff(base, n, e) { return Math.max(e && e.retryAfter || 0, Math.min(MAX_BACKOFF, base * Math.pow(2, Math.max(0, n - 1)))); }
  function netError(e, ms) {
    if (e && e.name === 'AbortError') { var x = new Error('The portal server (Power Automate) did not answer within ' + Math.round(ms / 1000) + ' s – it is busy or slowed down. The portal retries automatically.'); x.timeout = true; return x; }
    if (e && e.name === 'TypeError') { var y = new Error('No connection to the portal server – check the internet connection. The portal retries automatically.'); y.network = true; return y; }
    return e;
  }
  function postJson(url, body, timeoutMs) {
    var ms = timeoutMs || PAC.timeoutMs || 30000;
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl && setTimeout(function () { ctl.abort(); }, ms);
    var headers = { 'Content-Type': 'application/json' };
    if (PAC.sharedKey) headers['x-bb-key'] = PAC.sharedKey;
    if (sessTok && url !== PAC.authUrl) { headers['x-bb-user'] = sessTok.userId; headers['x-bb-token'] = sessTok.t; }
    return fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(body), signal: ctl && ctl.signal })
      .catch(function (e) { clearTimeout(timer); throw netError(e, ms); })
      .then(function (r) {
        clearTimeout(timer);
        if (r.status === 429 || r.status === 502 || r.status === 503 || r.status === 504) return r.text().then(function () {
          var ra = parseInt(r.headers.get('Retry-After'), 10);
          var e = new Error(r.status === 429 ? 'Power Automate is throttling the portal flows (too many requests) – the portal waits and retries.' : 'The portal server (Power Automate) is busy (HTTP ' + r.status + ') – the portal retries automatically.');
          e.status = r.status; e.busy = true; if (ra > 0) e.retryAfter = ra * 1000; throw e;
        });
        if (r.status === 401 && url !== PAC.authUrl) return r.text().then(function (t) {
          var e = new Error('Your session has expired – sign in again.'); e.status = 401; e.session = /session/i.test(t);
          if (e.session && BB.user()) setTimeout(function () { BB.emit('session-expired', e); }, 0);
          throw e;
        });
        if (!r.ok) return r.text().then(function (t) {
          var b = null; try { b = JSON.parse(t); } catch (x) { }
          // 409 + rejected = the server refused the change (role) – it will never be accepted, so it is not retried
          var e = new Error(b && b.message ? b.message : 'Server replied ' + r.status + ': ' + t.slice(0, 200)); e.status = r.status; e.body = b; e.rejected = r.status === 409 && !!(b && b.rejected);
          throw e;
        });
        return r.json().catch(function () { return {}; });
      });
  }
  BB.postJson = postJson;

  /* ---------------- IndexedDB key-value store (device copy; no 5 MB limit like localStorage) ---------------- */
  var idb = (function () {
    var dbp = null;
    function open() {
      if (dbp) return dbp;
      dbp = new Promise(function (res, rej) {
        if (typeof indexedDB === 'undefined') return rej(new Error('no indexedDB'));
        var rq = indexedDB.open('prostarm-buyback', 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore('kv'); };
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = function () { rej(rq.error); };
      });
      return dbp;
    }
    function op(mode, fn) {
      return open().then(function (db) {
        return new Promise(function (res, rej) {
          var t = db.transaction('kv', mode), out = fn(t.objectStore('kv'));
          t.oncomplete = function () { res(out && out.result); };
          t.onerror = t.onabort = function () { rej(t.error); };
        });
      });
    }
    return {
      get: function (k) { return op('readonly', function (s) { return s.get(k); }); },
      set: function (k, v) { return op('readwrite', function (s) { s.put(v, k); }); },
      del: function (k) { return op('readwrite', function (s) { s.delete(k); }); }
    };
  })();
  BB.idb = idb;

  /* =====================================================================
     Change tracking: the database is compared with what was last saved
     ===================================================================== */
  // collection → key field. 'users' is kept only in local mode (on SharePoint the list is users.json).
  BB.COLLS = { provisions: 'id', additional: 'id', stock: 'id', transfers: 'id', repairs: 'id', issues: 'id', audits: 'id',
    scraps: 'id', handovers: 'id', openings: 'id', notif: 'id', log: 'id', files: 'id', branches: 'name', users: 'id' };
  // 2.0.2: branches are keyed by NAME. A code is not unique (the user-sheet import gave KN-Mysuru the code KN of KN-Bangalore),
  // and two records with one key made every save look like a branch change – refused by BB-02 for everyone but the admin.
  function colls() { return Object.keys(BB.COLLS).filter(function (c) { return !(c === 'users' && BB.online()); }); }
  // masters travel only with the administrator's saves (BB-02 refuses them from anyone else)
  function diffColls() { var u = BB.user(); return colls().filter(function (c) { return c !== 'branches' || !u || u.role === 'Admin'; }); }
  var shadow = {}, shadowSeq = {};
  function J(r) { return JSON.stringify(r); }
  function clone(r) { return r === undefined ? r : JSON.parse(J(r)); }
  function keyOf(coll, r) { var k = r && r[BB.COLLS[coll] || 'id']; return k === undefined || k === null || k === '' ? null : String(k); }
  BB.snap = function (db) {
    shadow = {}; shadowSeq = Object.assign({}, (db && db.seq) || {});
    colls().forEach(function (c) { var m = shadow[c] = {}; ((db && db[c]) || []).forEach(function (r) { var k = keyOf(c, r); if (k !== null && !(k in m)) m[k] = J(r); }); });
  };
  function onlyQty(oldJson, r) { var o = JSON.parse(oldJson); o.qty = r.qty; return J(o) === J(r); }
  BB.diff = function (db) {
    var ch = [];
    diffColls().forEach(function (c) {
      var arr = db[c] || [], old = shadow[c] || {}, seen = {}, n = arr.length;
      arr.forEach(function (r, i) {
        var k = keyOf(c, r); if (k === null || seen[k]) return; seen[k] = 1;
        var j = J(r);
        if (old[k] === undefined) ch.push({ op: 'upsert', coll: c, id: k, rec: JSON.parse(j), at: i < n / 2 ? 0 : -1 });
        else if (old[k] !== j) {
          if (c === 'stock' && onlyQty(old[k], r)) ch.push({ op: 'qty', coll: c, id: k, d: (+r.qty || 0) - (+JSON.parse(old[k]).qty || 0), rec: JSON.parse(j) });
          else ch.push({ op: 'upsert', coll: c, id: k, rec: JSON.parse(j) });
        }
      });
      Object.keys(old).forEach(function (k) {
        if (seen[k]) return;
        if (c === 'stock') { var o = JSON.parse(old[k]); ch.push({ op: 'qty', coll: c, id: k, d: -(+o.qty || 0), rec: o, rm: true }); }
        else ch.push({ op: 'del', coll: c, id: k });
      });
    });
    var seq = db.seq || {};
    Object.keys(seq).forEach(function (k) { if (seq[k] !== shadowSeq[k]) ch.push({ op: 'seq', key: k, value: seq[k] }); });
    return ch;
  };
  // after a change set is taken (mine) or replayed (others'), the shadow follows the live copy for those keys only
  function follow(db, changes) {
    changes.forEach(function (c) {
      if (c.op === 'seq') { shadowSeq[c.key] = (db.seq || {})[c.key]; return; }
      if (!BB.COLLS[c.coll] || (c.coll === 'users' && BB.online())) return;
      var id = (c.rec && keyOf(c.coll, c.rec)) || String(c.id);
      var m = shadow[c.coll] = shadow[c.coll] || {}, arr = db[c.coll] || [], hit = null;
      for (var i = 0; i < arr.length; i++) if (keyOf(c.coll, arr[i]) === id) { hit = arr[i]; break; }
      if (hit) m[id] = J(hit); else delete m[id];
    });
  }
  /* replay a change set onto a database */
  BB.applyChanges = function (db, changes) {
    var conflicts = [];
    (changes || []).forEach(function (c) {
      if (c.op === 'seq') { db.seq = db.seq || {}; db.seq[c.key] = Math.max(+db.seq[c.key] || 0, +c.value || 0); return; }
      if (!BB.COLLS[c.coll]) return;
      var key = BB.COLLS[c.coll], arr = db[c.coll] = db[c.coll] || [], i = -1;
      var cid = c.rec && c.rec[key] !== undefined && c.rec[key] !== null && c.rec[key] !== '' ? c.rec[key] : c.id;
      for (var k = 0; k < arr.length; k++) if (arr[k] && String(arr[k][key]) === String(cid)) { i = k; break; }
      if (c.op === 'upsert') {
        if (i >= 0) {   // in place: screens and forms that hold this record keep a live object
          var o = arr[i], n = clone(c.rec);
          Object.keys(o).forEach(function (k) { if (!(k in n)) delete o[k]; });
          Object.assign(o, n);
        } else if (c.at === 0) arr.unshift(clone(c.rec)); else arr.push(clone(c.rec));
      }
      else if (c.op === 'del') { if (i >= 0) arr.splice(i, 1); }
      else if (c.op === 'qty') {
        if (i >= 0) {
          var q = (+arr[i].qty || 0) + (+c.d || 0);
          if (q < 0) conflicts.push({ id: c.id, qty: q, rec: arr[i] });
          if (q <= 0) arr.splice(i, 1); else arr[i].qty = q;
        } else if (c.d > 0 && !c.rm) { var r = clone(c.rec); r.qty = c.d; arr.push(r); }
      }
    });
    return conflicts;
  };

  /* ---------------- local adapter ---------------- */
  var local = {
    name: 'local',
    label: 'This browser',
    load: function () {
      var raw = lsGet(KEY);
      if (raw) { try { return Promise.resolve(JSON.parse(raw)); } catch (e) { } }
      return idb.get(KEY).then(function (v) { return v ? JSON.parse(v) : null; }).catch(function () { return null; });
    },
    persist: function () {
      var json = J(BB.getDB());
      if (!lsSet(KEY, json)) idb.set(KEY, json).then(function () { BB.emit('toast', ['Saved in this browser (large data store)', 'Browser storage was full; the data now lives in IndexedDB.']); }).catch(function (e) { BB.emit('storage-error', e); });
    },
    reset: function () { lsDel(KEY); return idb.del(KEY).catch(function () { }); },
    status: function () { return { online: true, pending: 0, label: 'Saved in this browser' }; }
  };

  /* ---------------- Power Automate adapter ----------------
     BB-01 snapshotUrl  {action:'snapshot', full:true}  → {base, baseSeq, baseTs, changeSets after baseSeq, more}
                        {action:'snapshot', sinceSeq:n} → {baseSeq, baseTs, changeSets with seq > n, more}
     BB-02 commitUrl    {action:'commit', changeSet}   → {seq}
                        {action:'compact', baseSeq, state} → {baseSeq, baseTs}
     The flows only store and return JSON; the browser replays change sets onto the base snapshot. */
  var queue = [], qUser = null;
  function qKey(uid) { return QKEY + '.' + String(uid || '').toUpperCase(); }
  function saveQueue() { if (qUser) { if (queue.length) lsSet(qKey(qUser), J(queue)); else lsDel(qKey(qUser)); } }
  function useQueue(uid) {
    uid = String(uid || '').toUpperCase();
    if (!uid || uid === qUser) return;
    qUser = uid; queue = [];
    try { queue = JSON.parse(lsGet(qKey(uid)) || '[]'); } catch (e) { queue = []; }
    queue.forEach(function (q) { applied[q.id] = true; });
  }
  var cacheTimer = null;
  function saveCache(now) {
    clearTimeout(cacheTimer);
    var go = function () { var st = BB.getDB(); if (!st) return; idb.set(CACHE + '.' + qUser, J({ state: st, lastSeq: lastSeq, baseSeq: baseSeq })).catch(function () { }); };
    if (now) go(); else cacheTimer = setTimeout(go, 4000);
  }
  function readCache() { return idb.get(CACHE + '.' + qUser).catch(function () { return null; }); }
  var syncing = false, lastError = '', lastErrKind = '', lastSeq = 0, baseSeq = 0, baseTs = '', sinceBase = 0, applied = {}, pollTimer = null, lastCsId = null, waiters = {};
  var pullFails = 0, syncFails = 0, syncTimer = null, lastOk = 0, lastErrAt = 0, fresh = false, retryTimer = null, lastPull = 0;
  var LOAD_TIMEOUT = 110000, OVERLAP = 10;
  function fail(e) { lastError = e.message; lastErrKind = e.network ? 'network' : e.busy || e.timeout ? 'busy' : 'server'; lastErrAt = Date.now(); BB.emit('sync', pa.status()); }
  function settle(id, err) { var w = waiters[id]; delete waiters[id]; (w || []).forEach(function (f) { try { f(err); } catch (x) { console.error(x); } }); }
  function takeFresh(st) {
    if (!st || !BB.user()) return;
    BB.setDB(BB.migrate(st)); BB.snap(BB.getDB()); saveCache();
    BB.emit('change', { action: 'remote', count: 1, refreshed: true });
  }
  // the server refused a change set: drop it, tell the user, and reload from SharePoint
  function rejected(batch, e) {
    queue.shift(); saveQueue(); lastError = '';
    var err = new Error((e.body && e.body.message) || e.message); err.rejected = true;
    BB.emit('commit-rejected', { changeSet: batch, act: batch.act, message: err.message, waiting: !!waiters[batch.id] });
    settle(batch.id, err);
    fresh = false; clearTimeout(retryTimer); retryTimer = null;
    return pa.loadFresh().then(function (st) { takeFresh(st); BB.emit('sync', pa.status()); return queue.length ? pa.sync() : null; })
      .catch(function (x) { fail(x); retryFull(1); });
  }
  function applyRemote(st, cs) {
    lastSeq = Math.max(lastSeq, cs.seq || 0);
    if (applied[cs.id]) return false;          // my own change set coming back
    applied[cs.id] = true;
    var conf = BB.applyChanges(st, cs.changes);
    if (st === BB.getDB()) follow(st, cs.changes || []);
    conf.forEach(function (c) { BB.emit('stock-conflict', { id: c.id, qty: c.qty, rec: c.rec, user: cs.user, changeSet: cs.id }); });
    return true;
  }
  var pa = {
    name: 'powerautomate',
    label: 'Power Automate · SharePoint',
    loadFresh: function () {
      var keep = { lastSeq: lastSeq, baseSeq: baseSeq, baseTs: baseTs, sinceBase: sinceBase, applied: Object.assign({}, applied) };
      if (!fresh) { applied = {}; queue.forEach(function (q) { applied[q.id] = true; }); }
      return postJson(PAC.snapshotUrl, { action: 'snapshot', full: true, sinceSeq: 0 }, LOAD_TIMEOUT)
        .then(function (res) {
          var st = res.base ? BB.migrate(typeof res.base === 'string' ? JSON.parse(res.base) : res.base) : null;
          var sets = (res.changeSets || []).slice().sort(function (a, b) { return a.seq - b.seq; });
          if (!st && sets.length) st = BB.emptyDB();
          baseSeq = res.baseSeq || 0; baseTs = res.baseTs || ''; lastSeq = baseSeq; sinceBase = sets.length;
          sets.forEach(function (cs) { applyRemote(st, cs); });
          return res.more ? readMore(st).then(function () { return st; }) : st;
        })
        .then(function (st) {
          if (st) queue.forEach(function (q) { BB.applyChanges(st, q.changes); });   // my own unsent work
          lastError = ''; fresh = true; lastPull = lastOk = Date.now(); pullFails = 0;
          return st;
        })
        .catch(function (e) { lastSeq = keep.lastSeq; baseSeq = keep.baseSeq; baseTs = keep.baseTs; sinceBase = keep.sinceBase; applied = keep.applied; throw e; });
    },
    load: function () {
      if (!BB.configured()) return Promise.reject(new Error('The Power Automate flow URLs are not set in js/config.js (snapshotUrl, commitUrl, authUrl).'));
      clearTimeout(retryTimer); retryTimer = null; fresh = false; pullFails = 0; syncFails = 0;
      if (BB.user()) useQueue(BB.user().id);
      return pa.loadFresh()
        .then(function (st) { pa.startPolling(); if (st) setTimeout(function () { saveCache(true); }, 0); if (queue.length) pa.sync(); return st; })
        .catch(function (e) {
          if (e.status === 401) throw e;
          return readCache().then(function (cached) {
            if (!cached) throw e;
            // SharePoint did not answer in time: show the device copy and keep trying the full load in the background
            var c = JSON.parse(cached); lastSeq = c.lastSeq; baseSeq = c.baseSeq; fail(e);
            pa.startPolling(); retryFull(1);
            return c.state;
          });
        });
    },
    pull: function () {
      if (!BB.getDB() || !BB.user()) return Promise.resolve(0);
      lastPull = Date.now();
      var since = fresh ? Math.max(baseSeq, lastSeq - OVERLAP) : lastSeq;
      return postJson(PAC.snapshotUrl, { action: 'snapshot', sinceSeq: since }).then(function (res) {
        var n = 0;
        if (!BB.getDB() || !BB.user()) return 0;          // signed out while the request was on its way
        (res.changeSets || []).sort(function (a, b) { return a.seq - b.seq; }).forEach(function (cs) {
          if (fresh ? !applied[cs.id] : cs.seq > lastSeq) { if (applyRemote(BB.getDB(), cs)) { n++; sinceBase++; } } else lastSeq = Math.max(lastSeq, cs.seq || 0);
        });
        if (res.baseSeq && res.baseSeq > baseSeq) { baseSeq = res.baseSeq; baseTs = res.baseTs || baseTs; }
        if (n) { BB.emit('change', { action: 'remote', count: n }); saveCache(); }
        lastError = ''; lastOk = Date.now(); pullFails = 0; BB.emit('sync', pa.status());
        return res.more && (res.changeSets || []).length ? pa.pull().then(function (m) { return n + m; }) : n;
      }).catch(function (e) { pullFails++; fail(e); return 0; });
    },
    pullIfStale: function (ms) {
      if (!BB.user() || !BB.getDB() || syncing || queue.length) return Promise.resolve(0);
      if (!fresh) { if (!retryTimer) retryFull(1); return Promise.resolve(0); }
      if (Date.now() - lastPull < (ms === undefined ? NAV_MS : ms)) return Promise.resolve(0);
      return pa.pull();
    },
    startPolling: function () {
      clearTimeout(pollTimer);
      var delay = pullFails ? backoff(POLL_MS, pullFails, null) : POLL_MS;
      pollTimer = setTimeout(function () {
        if (!BB.user()) return;
        if (!visible() || idle() || syncing || queue.length || !fresh) return pa.startPolling();
        if (Date.now() - lastPull < POLL_MS / 2) return pa.startPolling();
        pa.pull().then(function () { pa.startPolling(); });
      }, delay);
    },
    wake: function () { if (BB.adapter === pa && BB.user()) pa.pullIfStale(POLL_MS / 2); },
    retryNow: function () {
      pullFails = 0; syncFails = 0; clearTimeout(syncTimer);
      if (queue.length) return pa.sync();
      if (!fresh) { clearTimeout(retryTimer); retryTimer = null; return pa.loadFresh().then(function (st) { takeFresh(st); BB.emit('sync', pa.status()); }).catch(function (e) { fail(e); retryFull(1); }); }
      return pa.pull();
    },
    persist: function (changes, meta) {
      if (!changes || !changes.length) return;
      var cs = { id: 'CS-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36), user: BB.user() ? BB.user().id : 'SYSTEM',
        clientTs: new Date().toISOString(), act: (meta && meta.act) || 'save', colls: uniq(changes.map(function (c) { return c.coll || 'seq'; })), changes: changes };
      if (BB.user()) useQueue(BB.user().id);
      lastCsId = cs.id; applied[cs.id] = true;
      queue.push(cs); saveQueue();
      syncFails = 0; clearTimeout(syncTimer);
      saveCache();
      pa.sync();
    },
    sync: function () {
      if (syncing || !queue.length || !BB.user()) { BB.emit('sync', pa.status()); return Promise.resolve(); }
      clearTimeout(syncTimer);
      syncing = true; BB.emit('sync', pa.status());
      var batch = queue[0];
      // the commit flow runs one at a time – a commit may wait behind another user's, so allow 60 s
      return postJson(PAC.commitUrl, { action: 'commit', changeSet: batch }, PAC.commitTimeoutMs || 60000)
        .then(function () {
          if (queue[0] === batch) queue.shift();
          saveQueue(); lastError = ''; sinceBase++; syncFails = 0; lastOk = Date.now();
          syncing = false; BB.emit('sync', pa.status());
          settle(batch.id, null); saveCache();
          return queue.length ? pa.sync() : pa.pull();
        })
        .catch(function (e) {
          syncing = false;
          if (e.rejected && queue[0] === batch) return rejected(batch, e);
          syncFails++; fail(e);
          if (e.status === 401) return;                     // signed out – sent after the next sign-in
          clearTimeout(syncTimer);
          syncTimer = setTimeout(pa.sync, e.status === 409 ? 5000 : backoff(20000, syncFails, e));
        });
    },
    whenSaved: function (maxMs) {
      var id = lastCsId;
      if (!id || !queue.some(function (q) { return q.id === id; })) return Promise.resolve({ saved: true });
      return new Promise(function (res, rej) {
        var done = false, timer = setTimeout(function () { if (!done) { done = true; res({ queued: true }); } }, maxMs || 25000);
        (waiters[id] = waiters[id] || []).push(function (err) { if (done) return; done = true; clearTimeout(timer); if (err) rej(err); else res({ saved: true }); });
        if (!syncing) pa.sync();
      });
    },
    // write the full database as the new base snapshot; change sets up to baseSeq are then no longer read
    compact: function () {
      if (queue.length) return Promise.reject(new Error('Wait until all changes are saved to SharePoint, then try again.'));
      var upto = lastSeq, st = Object.assign({}, BB.getDB()); delete st.users;
      return postJson(PAC.commitUrl, { action: 'compact', baseSeq: upto, state: st }, LOAD_TIMEOUT)
        .then(function (res) { baseSeq = res.baseSeq || upto; baseTs = res.baseTs || new Date().toISOString(); sinceBase = 0; return res; });
    },
    needsCompaction: function () { return sinceBase > 300 || !baseTs || (Date.now() - new Date(baseTs)) > 12 * 3600000; },
    reset: function () { if (qUser) { idb.del(CACHE + '.' + qUser).catch(function () { }); lsDel(qKey(qUser)); } queue = []; },
    queueInfo: function () { return queue.map(function (q) { return { act: q.act || 'save', n: (q.changes || []).length, at: q.clientTs, colls: q.colls || [] }; }); },
    status: function () {
      return { online: !lastError, pending: queue.length, error: lastError, errorAt: lastErrAt, lastOk: lastOk, fresh: fresh, kind: lastError ? lastErrKind : '',
        baseTs: baseTs, sinceBase: sinceBase, lastSeq: lastSeq,
        label: lastError ? (lastErrKind === 'network' ? 'Offline – ' : lastErrKind === 'busy' ? 'SharePoint busy – ' : 'Not saved yet – ') + queue.length + ' change(s) queued'
          : syncing ? 'Saving to SharePoint…' : queue.length ? queue.length + ' change(s) to save' : 'Synced with SharePoint' };
    }
  };
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function retryFull(n) {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(function () {
      retryTimer = null;
      if (!BB.user() || fresh) return;
      if (queue.length || syncing || !visible()) return retryFull(n);
      pa.loadFresh().then(function (st) { takeFresh(st); lastError = ''; BB.emit('sync', pa.status()); BB.emit('toast', ['Up to date', 'Updated with the latest data from SharePoint.']); })
        .catch(function (e) { fail(e); if (e.status !== 401) retryFull(n + 1); });
    }, backoff(30000, n, null));
  }
  function readMore(st) {
    return postJson(PAC.snapshotUrl, { action: 'snapshot', sinceSeq: lastSeq }, LOAD_TIMEOUT).then(function (res) {
      var sets = (res.changeSets || []).slice().sort(function (a, b) { return a.seq - b.seq; });
      if (!sets.length) return;
      sets.forEach(function (cs) { applyRemote(st, cs); sinceBase++; });
      return res.more ? readMore(st) : null;
    });
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && BB.adapter === pa && BB.user() && BB.getDB()) pa.pullIfStale();
  });
  window.addEventListener('online', function () { if (BB.adapter === pa && BB.user()) { syncFails = 0; pullFails = 0; if (queue.length) pa.sync(); else pa.pullIfStale(0); } });

  BB.adapter = BB.online() ? pa : local;
  BB.whenSaved = function (ms) { return BB.adapter.whenSaved ? BB.adapter.whenSaved(ms) : Promise.resolve({ saved: true }); };

  /* the one save of the portal: local – whole database; SharePoint – the change set since the last save */
  BB.save = function (act) {
    var db = BB.getDB(); if (!db) return;
    if (BB.adapter === local) { local.persist(); return; }
    var changes = BB.diff(db);
    if (!changes.length) return;
    follow(db, changes);
    pa.persist(changes, { act: act || callerName() });
  };
  // the portal function that saved (shown in the connection panel and the change-set log)
  function callerName() {
    try { var s = String(new Error().stack || '').split('\n'); for (var i = 3; i < s.length; i++) { var m = /at ([A-Za-z_$][\w$]*)/.exec(s[i]) || /^([A-Za-z_$][\w$]*)@/.exec(s[i]); if (m && !/^(save|Object|HTMLButtonElement|HTML\w+|eval)$/.test(m[1])) return m[1]; } } catch (e) { }
    return 'save';
  }

  /* =====================================================================
     Photos: resized in the browser; on SharePoint uploaded by flow BB-03 to "BB Files/Photos/<yyyy-MM>/"
     The record keeps the file name; DB.files maps the name to its SharePoint address.
     ===================================================================== */
  var pend = {}, named = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  BB.photoName = function (file) {
    if (!file) return '';
    if (named && named.has(file)) return named.get(file);   // the same chosen file is named and uploaded once
    var base = String(file.name || 'photo.jpg').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-60);
    var name = (BB.user() ? BB.user().id : 'U') + '-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1296).toString(36).toUpperCase() + '-' + base.replace(/\.[^.]+$/, '') + '.jpg';
    if (named) named.set(file, name);
    if (BB.online() && PAC.uploadUrl) { pend[name] = 1; upload(file, name); }
    return name;
  };
  function upload(file, name) {
    resize(file).then(function (dataUrl) { return postJson(PAC.uploadUrl, { fileName: name, contentBase64: dataUrl.split(',')[1] }, 120000); })
      .then(function (r) {
        delete pend[name];
        var db = BB.getDB(); if (!db) return;
        db.files = db.files || [];
        if (r && r.url && !db.files.some(function (f) { return f.id === name; })) { db.files.push({ id: name, url: r.url, at: new Date().toISOString(), by: BB.user() ? BB.user().id : '' }); BB.save('photoUpload'); }
      })
      .catch(function (e) { delete pend[name]; BB.emit('toast', ['Photo not uploaded', name + ' – ' + e.message]); });
  }
  function resize(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onerror = function () { rej(new Error('The photo could not be read.')); };
      fr.onload = function () {
        var img = new Image();
        img.onerror = function () { rej(new Error('This file is not an image.')); };
        img.onload = function () {
          var mx = C.maxPhotoPx || 1400, s = Math.min(1, mx / Math.max(img.width, img.height));
          var cv = document.createElement('canvas'); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          res(cv.toDataURL('image/jpeg', 0.82));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  BB.photoUrl = function (name) { var db = BB.getDB(); var f = db && (db.files || []).filter(function (x) { return x.id === name; })[0]; return f ? f.url : ''; };
  BB.photoPending = function (name) { return !!pend[name]; };

  /* =====================================================================
     Users: users.json (SharePoint "BB Files/Data", via flow BB-04) or the demo accounts (local)
     users.json rows: { userId, name, role, branch, region, email, reportsTo, active }
     ===================================================================== */
  BB.usersFromSharePoint = function () { return BB.online() && C.usersFrom !== 'file'; };
  BB.normDirectory = function (list) {
    return (list || []).filter(function (u) { return u && (u.userId || u.id); }).map(function (u) {
      var role = BB.roleKey ? BB.roleKey(u.role) || u.role : u.role;
      return { id: String(u.userId || u.id).trim(), name: u.name || u.fullName || u.userId, role: role, branch: u.branch || 'Head Office',
        region: u.region || '', email: u.email || '', reportsTo: u.reportsTo || '', active: !(u.active === false || /^(no|false|n|0|inactive)$/i.test(String(u.active))) };
    });
  };
  BB.setDirectory = function (list) { var d = BB.normDirectory(list); ssSet(DIRKEY, J(d)); BB.emit('directory', d); return d; };
  BB.directory = function () { try { return JSON.parse(ssGet(DIRKEY) || 'null'); } catch (e) { return null; } };
  BB.clearDirectory = function () { ssDel(DIRKEY); };
  BB.loadUsersFile = function () {
    return fetch('users.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('users.json ' + r.status); return r.json(); }).then(BB.setDirectory);
  };
  // users.json content as it is published (role keys, no passwords)
  BB.publicUsers = function (users) {
    return (users || []).map(function (u) { return { userId: u.id, name: u.name, role: u.role, roleLabel: (window.ROLE_LABEL_OF ? window.ROLE_LABEL_OF(u.role) : u.role), branch: u.branch, region: u.region || '', email: u.email || '', reportsTo: u.reportsTo || '', active: u.active !== false }; });
  };

  /* =====================================================================
     Sign-in. The browser only ever sends SHA-256 hashes, never the password:
       hash       = SHA-256(lower(userId) + '|' + password)   personal password, salted with the user ID
       commonHash = SHA-256('BB-COMMON|' + password)          checked by flow BB-04 (environment variable)
     ===================================================================== */
  var POL = C.passwordPolicy || { minLength: 8, maxFailed: 5, lockMinutes: 15 };
  BB.hashPassword = function (userId, pwd) { return BB.sha256(String(userId).toLowerCase() + '|' + pwd); };
  BB.commonHash = function (pwd) { return BB.sha256('BB-COMMON|' + pwd); };
  BB.passwordProblem = function (userId, pwd, oldPwd) {
    pwd = String(pwd || '');
    if (pwd.length < POL.minLength) return 'Use at least ' + POL.minLength + ' characters.';
    if (!/[A-Za-z]/.test(pwd) || !/\d/.test(pwd)) return 'Use letters and at least one number.';
    if (!BB.online() && pwd === C.demoPassword) return 'Do not reuse the common password.';
    if (userId && pwd.toLowerCase().indexOf(String(userId).toLowerCase()) >= 0) return 'The password must not contain your user ID.';
    if (oldPwd && pwd === oldPwd) return 'The new password must be different from the current one.';
    return '';
  };
  BB.passwordRules = function () { return ['At least ' + POL.minLength + ' characters', 'Letters and at least one number', 'Not the common password', 'Must not contain your user ID']; };
  function authErr(msg, code) { var e = new Error(msg); e.code = code; return e; }
  function credAll() { try { return JSON.parse(lsGet(CRED) || '{}'); } catch (e) { return {}; } }
  function credSave(all) { lsSet(CRED, J(all)); }
  var lastAuth = null;
  BB.auth = {
    forget: function () { lastAuth = null; setToken(null); },
    // → Promise<{ user, mustChange }>   findLocal(userId) returns the local demo user (local mode)
    login: function (userId, pwd, findLocal) {
      var id = String(userId || '').trim();
      if (!id) return Promise.reject(authErr('Enter your employee ID.', 'BAD'));
      if (BB.online()) {
        if (!PAC.authUrl) return Promise.reject(authErr('The sign-in service (flow BB-04) is not set in js/config.js – authUrl.', 'CONFIG'));
        var uid = id.toUpperCase(), h = BB.hashPassword(uid, pwd || ''), ch = BB.commonHash(pwd || '');
        return postJson(PAC.authUrl, { action: 'login', userId: uid, hash: h, commonHash: ch }).then(function (r) {
          if (r.locked) throw authErr('Too many wrong passwords. Try again after ' + (r.lockedUntil ? new Date(r.lockedUntil).toLocaleTimeString('en-IN') : POL.lockMinutes + ' minutes') + ' or ask the administrator to reset your password.', 'LOCKED');
          if (!r.ok) throw authErr(r.unknownUser ? 'Employee ID or password is not correct. Check with the administrator that your account is active.' : 'Employee ID or password is not correct.' + (r.remaining !== undefined ? ' ' + r.remaining + ' attempt(s) left.' : ''), 'BAD');
          var dir = Array.isArray(r.users) ? BB.setDirectory(r.users) : null;
          if (!dir) throw authErr('The sign-in service did not return the user list – check users.json in SharePoint "BB Files/Data".', 'CONFIG');
          var u = dir.filter(function (x) { return x.id.toUpperCase() === uid; })[0];
          if (!u || u.active === false) { BB.clearDirectory(); throw authErr('Employee ID or password is not correct. Check with the administrator that your account is active.', 'BAD'); }
          lastAuth = r.mustChange ? null : { userId: u.id, hash: h };
          setToken(u.id, r.mustChange ? null : r.token, r.tokenExp);
          return { user: u, mustChange: !!r.mustChange };
        });
      }
      var u = findLocal(id);
      if (!u || u.active === false) return Promise.reject(authErr('No such employee ID.', 'BAD'));
      var all = credAll(), c = all[u.id] || {}, now = Date.now();
      if (c.lockedUntil && c.lockedUntil > now) return Promise.reject(authErr('Too many wrong passwords. Try again after ' + new Date(c.lockedUntil).toLocaleTimeString('en-IN') + '.', 'LOCKED'));
      var ok = c.hash ? BB.hashPassword(u.id, pwd || '') === c.hash : pwd === C.demoPassword;
      if (!ok) {
        c.failed = (c.failed || 0) + 1;
        if (c.failed >= POL.maxFailed) { c.lockedUntil = now + POL.lockMinutes * 60000; c.failed = 0; }
        all[u.id] = c; credSave(all);
        return Promise.reject(authErr(c.lockedUntil > now ? 'Too many wrong passwords – locked for ' + POL.lockMinutes + ' minutes.' : c.hash ? 'Password is not correct. ' + (POL.maxFailed - c.failed) + ' attempt(s) left.' : 'Password is ' + C.demoPassword + ' for every demo account.', 'BAD'));
      }
      if (c.failed || c.lockedUntil) { c.failed = 0; delete c.lockedUntil; all[u.id] = c; credSave(all); }
      return Promise.resolve({ user: u, mustChange: !c.hash && !!C.localForceChange });
    },
    // current password (common or personal) → new personal password
    change: function (userId, oldPwd, newPwd) {
      var p = BB.passwordProblem(userId, newPwd, oldPwd); if (p) return Promise.reject(authErr(p, 'POLICY'));
      var uid = BB.online() ? String(userId).toUpperCase() : userId;
      var hOld = BB.hashPassword(uid, oldPwd || ''), chOld = BB.commonHash(oldPwd || ''), hNew = BB.hashPassword(uid, newPwd);
      if (BB.online()) {
        return postJson(PAC.authUrl, { action: 'change', userId: uid, hash: hOld, commonHash: chOld, newHash: hNew, newCommonHash: BB.commonHash(newPwd) }).then(function (r) {
          if (!r.ok) throw authErr(r.message || 'Current password is not correct.', 'BAD');
          lastAuth = { userId: userId, hash: hNew };
          setToken(userId, r.token, r.tokenExp);
          return { changedAt: r.changedAt || new Date().toISOString() };
        });
      }
      var all = credAll(), c = all[userId] || {};
      var ok = c.hash ? hOld === c.hash : oldPwd === C.demoPassword;
      if (!ok) return Promise.reject(authErr('Current password is not correct.', 'BAD'));
      all[userId] = { hash: hNew, changedAt: new Date().toISOString(), failed: 0 }; credSave(all);
      return Promise.resolve({ changedAt: all[userId].changedAt });
    },
    // Administrator: back to the common password; the user must set a new one at next sign-in.
    // byPwd = the admin's own password: flow BB-04 only resets for an admin ID listed in its settings whose password matches
    reset: function (userId, by, byPwd) {
      var bh = BB.hashPassword(BB.online() ? String(by).toUpperCase() : by, byPwd || '');
      if (BB.online()) return postJson(PAC.authUrl, { action: 'reset', userId: String(userId).toUpperCase(), by: String(by).toUpperCase(), byHash: bh }).then(function (r) { if (r.ok === false) throw authErr(r.message || 'Reset failed.', 'BAD'); return r; });
      var all = credAll(), ac = all[by] || {};
      if (!(ac.hash ? ac.hash === bh : byPwd === C.demoPassword)) return Promise.reject(authErr('Your password is not correct.', 'BAD'));
      delete all[userId]; credSave(all); return Promise.resolve({ ok: true });
    },
    resetAll: function (by, byPwd) {
      var bh = BB.hashPassword(BB.online() ? String(by).toUpperCase() : by, byPwd || '');
      if (BB.online()) return postJson(PAC.authUrl, { action: 'resetAll', userId: String(by).toUpperCase(), by: String(by).toUpperCase(), byHash: bh }).then(function (r) { if (!r || r.ok !== true) throw authErr((r && r.message) || 'Reset failed.', 'BAD'); return r; });
      var all = credAll(), ac = all[by] || {};
      if (!(ac.hash ? ac.hash === bh : byPwd === C.demoPassword)) return Promise.reject(authErr('Your password is not correct.', 'BAD'));
      var n = 0; Object.keys(all).forEach(function (k) { if (k !== by) { delete all[k]; n++; } }); credSave(all);
      return Promise.resolve({ ok: true, count: n });
    },
    // first setup: the administrator may load BB Files/Data/BB_Masters.json (branch master) – only while SharePoint is empty
    masters: function () {
      if (!BB.online()) return Promise.reject(authErr('Local mode.', 'CONFIG'));
      if (!lastAuth) return Promise.reject(authErr('Sign in again to load the master data.', 'NOAUTH'));
      return postJson(PAC.authUrl, { action: 'masters', userId: String(lastAuth.userId).toUpperCase(), hash: lastAuth.hash }).then(function (r) {
        if (!r.ok || !r.masters) throw authErr(r.message || 'Master data not received.', r.missing ? 'MISSING' : 'BAD');
        return r.masters;
      });
    },
    status: function (userId) {
      if (BB.online()) return null;
      var c = credAll()[userId];
      if (c && c.lockedUntil && c.lockedUntil > Date.now()) return { label: 'Locked', tone: 'red' };
      return c && c.hash ? { label: 'Personal · ' + new Date(c.changedAt).toLocaleDateString('en-IN'), tone: 'teal' } : { label: 'Demo password', tone: 'amber' };
    }
  };
  // signed-in session in this tab (survives a reload, not a closed tab)
  BB.session = {
    save: function (u) { ssSet(SESSKEY, J({ id: u.id, at: Date.now() })); },
    read: function () { try { return JSON.parse(ssGet(SESSKEY) || 'null'); } catch (e) { return null; } },
    clear: function () { ssDel(SESSKEY); }
  };

  /* =====================================================================
     Boot: load the database for the signed-in user
     ===================================================================== */
  BB.loadData = function () {
    if (BB.adapter === local) {
      return local.load().then(function (d) { var db = d ? BB.migrate(d) : BB.emptyDB(); BB.setDB(db); BB.snap(db); return d ? 'loaded' : 'empty'; });
    }
    return pa.load().then(function (data) {
      if (data && (data.provisions || data.seq)) { var db = BB.migrate(data); BB.setDB(db); BB.snap(db); return 'loaded'; }
      // first start on SharePoint: the administrator initialises it, everyone else waits
      var u = BB.user();
      if (!u || u.role !== 'Admin') throw new Error('The portal has not been set up on SharePoint yet. The administrator needs to sign in once to initialise it.');
      var db = BB.emptyDB();
      return BB.auth.masters().then(function (m) {
        if (m && Array.isArray(m.branches) && m.branches.length) db.branches = m.branches;
      }).catch(function () { /* no BB_Masters.json: the branch master shipped with the portal is used */ })
        .then(function () {
          db = BB.migrate(db); BB.setDB(db); BB.snap(db);
          return pa.compact().then(function () { return 'initialised'; });
        });
    });
  };
  BB.resetLocal = function () { return BB.adapter.reset(); };
  // replace everything on SharePoint with this database (backup restore by the administrator)
  BB.publishAll = function (db) {
    if (BB.adapter !== pa) { BB.setDB(db); BB.snap(db); local.persist(); return Promise.resolve({ ok: true }); }
    BB.setDB(db); BB.snap(db);
    return pa.compact();
  };
})();
