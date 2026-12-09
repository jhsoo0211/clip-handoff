/*
  클립보드 건네기 — 로컬 실행용 연결 층
  claude.ai 아티팩트에서 쓰는 window.claude.use('db' | 'assets' | 'user' | 'downloads' | 'room' | 'desktop')를
  이 PC의 server.js 로 바꿔 줘요. 앱 코드(app.js)는 claude.ai 판과 똑같아요.
*/
(() => {
  'use strict';
  const L = window.__CLIP_LOCAL || {};
  const CID = (crypto.getRandomValues(new Uint32Array(4)).join('').slice(0, 24)) + Date.now().toString(36);
  const H = L.token ? { 'X-Clip-Token': L.token } : {};
  async function post(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...H }, body: JSON.stringify({ c: CID, ...body }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || (j && j.__err)) { const e = new Error((j && j.message) || `요청 실패 (${r.status})`); e.code = (j && j.__err) || (r.status === 401 ? 'revoked' : 'unavailable'); throw e; }
    return j;
  }

  /* ---- 실시간 (SSE): 구독·방·단축키·프로세스 출력 ---- */
  const subs = new Map(), roomFns = {}, procFns = new Map(), hotFns = new Map(), procEarly = new Map();
  let es = null, wasDown = false;
  function connect() {
    es = new EventSource(`/api/events?c=${CID}`);
    es.onopen = () => { if (wasDown) { wasDown = false; for (const [id, s] of subs) post('/api/db', { op: 'sub', id, ...s.req }).catch(() => {}); } };
    // PC 서버가 꺼지면 구독마다 알려서 화면에 '연결이 끊겼어요'가 뜨게 해요. 다시 붙으면 새 스냅숏이 와서 저절로 돌아와요
    es.onerror = () => { if (!wasDown) for (const s of subs.values()) if (s.err) try { s.err(Object.assign(new Error('PC와 연결이 끊겼어요'), { code: 'unavailable' })); } catch {} wasDown = true; };
    es.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'snap') { const s = subs.get(m.id); if (s) s.fn(m.r); }
      else if (m.t === 'room') (roomFns[m.topic] || []).forEach(f => { try { f(m.data); } catch (e) { console.error(e); } });
      else if (m.t === 'hotkey') { const f = hotFns.get(m.accel); if (f) try { f(); } catch (e) { console.error(e); } }
      // 프로그램 출력이 '시작했어요' 답보다 먼저 올 수 있어서, 아직 모르는 번호의 출력은 잠깐 모아 둬요
      else if (m.t === 'proc') { const f = procFns.get(m.h); if (f) f(m.ev, m.data); else { const q = procEarly.get(m.h) || []; q.push([m.ev, m.data]); procEarly.set(m.h, q); setTimeout(() => procEarly.delete(m.h), 10000); } }
    };
  }
  connect();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && es && es.readyState === 2) { wasDown = true; connect(); } });

  /* ---- db ---- */
  const segs = p => p.split('/').length;
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  const snapOf = r => Object.freeze({ id: r.id, exists: !!r.exists, data: () => r.data, metadata: { fromCache: false, hasPendingWrites: false } });
  function listen(req, fn, err) {
    const id = rid() + rid();
    subs.set(id, { req, fn, err });
    post('/api/db', { op: 'sub', id, ...req }).catch(() => {});
    return () => { subs.delete(id); post('/api/db', { op: 'unsub', id }).catch(() => {}); };
  }
  function docRef(path) {
    if (segs(path) % 2) throw new TypeError('doc path needs even segments: ' + path);
    return {
      id: path.split('/').pop(), path,
      get: async () => snapOf(await post('/api/db', { op: 'get', path })),
      set: d => post('/api/db', { op: 'set', path, data: d }).then(() => {}),
      update: d => post('/api/db', { op: 'update', path, data: d }).then(() => {}),
      delete: () => post('/api/db', { op: 'delete', path }).then(() => {}),
      onSnapshot(next, err) { return listen({ kind: 'doc', path }, r => next(snapOf(r)), err); },
      collection: p => colRef(path + '/' + p),
    };
  }
  function qsnap(list, prev) {
    const docs = list.map(snapOf), prevIds = new Set(prev.map(d => d.id));
    return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false }, docChanges: () => docs.map((d, i) => ({ type: prevIds.has(d.id) ? 'modified' : 'added', doc: d, oldIndex: -1, newIndex: i })) };
  }
  function query(path, q) {
    return {
      where: (f, op, v) => query(path, { ...q, where: [...(q.where || []), [f, op, v]] }),
      orderBy: (f, d = 'asc') => query(path, { ...q, orderBy: [f, d] }),
      limit: n => query(path, { ...q, limit: n }),
      get: async () => qsnap(await post('/api/db', { op: 'query', path, q }), []),
      onSnapshot(next, err) { let prev = []; return listen({ kind: 'query', path, q }, list => { const s = qsnap(list, prev); prev = list; next(s); }, err); },
    };
  }
  function colRef(path) {
    if (segs(path) % 2 === 0) throw new TypeError('collection path needs odd segments: ' + path);
    return Object.assign(query(path, {}), { path, doc: id => docRef(path + '/' + (id || rid() + rid())), add: async d => { const r = docRef(path + '/' + rid() + rid()); await r.set(d); return r; } });
  }
  const db = Object.freeze({ doc: docRef, collection: colRef });

  /* ---- 파일 조각 ---- */
  const assets = Object.freeze({
    async upload(blob, o = {}) {
      const type = o.type || blob.type || 'application/octet-stream';
      if (!blob.size) throw Object.assign(new Error('empty'), { code: 'invalid_request' });
      const r = await fetch(`/api/assets?type=${encodeURIComponent(type)}`, { method: 'POST', body: blob });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(j.message || 'upload failed'), { code: r.status === 413 ? 'too_large' : j.__err || 'unavailable' });
      return j;
    },
    list: async () => (await fetch('/api/assets')).json(),
    delete: async id => (await fetch(`/api/assets/${id}`, { method: 'DELETE' })).json(),
  });
  const user = Object.freeze({ id: async () => 'local', isOwner: async () => true, canEdit: async () => true });
  const downloads = Object.freeze({
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename || 'download';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      return { status: 'saved' };
    },
  });
  const room = Object.freeze({ emit: (topic, data) => post('/api/room', { topic, data }), on: (topic, fn) => { (roomFns[topic] ||= []).push(fn); return () => { roomFns[topic] = (roomFns[topic] || []).filter(f => f !== fn); }; } });

  /* ---- 이 PC 창에서만: PC 앱 기능 ---- */
  let desktop = null;
  if (L.desk && L.token) {
    const enc = new TextEncoder(), dec = new TextDecoder();
    const toB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
    const fromB64 = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
    const toU8 = d => d instanceof Uint8Array ? d : d instanceof ArrayBuffer ? new Uint8Array(d) : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : enc.encode(String(d));
    const F = async (op, p, extra = {}) => { const r = await post('/api/desk/fs', { op, p, ...extra }); if (r.__err) throw Object.assign(new Error(r.message), { code: r.__err }); return r; };
    const writeArgs = (d, e) => typeof d === 'string' ? (e === 'base64' ? { data: d, enc: 'base64' } : { data: d }) : { data: toB64(toU8(d)), b64: true };
    const fs = {
      mkdir: (p, o) => F('mkdir', p, { opts: o }).then(() => {}),
      writeFile: (p, d, e) => F('writeFile', p, writeArgs(d, e)).then(() => {}),
      appendFile: (p, d, e) => F('appendFile', p, writeArgs(d, e)).then(() => {}),
      async readFile(p, e) { const r = await F('readFile', p); const u = fromB64(r.b64); return e === 'utf8' || e === 'utf-8' ? dec.decode(u) : e === 'base64' ? r.b64 : u; },
      rm: (p, o) => F('rm', p, { opts: o || {} }).then(() => {}),
      exists: async p => (await F('exists', p)).v,
      stat: async p => (await F('stat', p)).v,
      readdir: async p => (await F('readdir', p)).v,
      realpath: async p => (await F('realpath', p)).v,
    };
    const childProcess = {
      exec: (cmd, opts = {}) => post('/api/desk/exec', { cmd, opts }),
      spawn(cmd, args = [], opts = {}) {
        const ls = { stdout: [], stderr: [], exit: [], error: [] };
        let h = null; const early = [];
        const cp = {
          killed: false,
          pid: null,
          stdout: { on: (e, f) => { if (e === 'data') ls.stdout.push(f); } },
          stderr: { on: (e, f) => { if (e === 'data') ls.stderr.push(f); } },
          stdin: { write: async d => { await ready; return post('/api/desk/stdin', { h, data: String(d) }); }, end: async () => { await ready; return post('/api/desk/stdin', { h, end: true }); } },
          on: (e, f) => { (ls[e] ||= []).push(f); },
          kill: async () => { cp.killed = true; await ready; return post('/api/desk/kill', { h }); },
        };
        const ready = post('/api/desk/spawn', { cmd, args, opts }).then(r => { h = r.h; const fn = (ev, data) => { if (ev === 'exit') { procFns.delete(h); ls.exit.forEach(f => f(data.code, data.signal)); } else if (ev === 'error') { procFns.delete(h); ls.error.forEach(f => f(new Error(data))); } else (ls[ev] || []).forEach(f => f(data)); }; procFns.set(h, fn); const early = procEarly.get(h); if (early) { procEarly.delete(h); for (const [ev, data] of early) fn(ev, data); } return r.pid; }, e => { ls.error.forEach(f => f(e)); });
        cp.pid = ready;
        return cp;
      },
    };
    const notifyPerm = () => (window.Notification ? (Notification.permission === 'granted' ? 'granted' : Notification.permission === 'denied' ? 'denied' : 'prompt') : 'unavailable');
    const permState = () => ({ 'full-access': 'granted', shortcuts: 'granted', notifications: notifyPerm(), 'menu-bar': 'unavailable', overlay: 'unavailable' });
    desktop = Object.freeze({
      install: { state: async () => 'installed', request: async () => 'installed' },
      permissions: {
        state: async n => (n ? permState()[n] : permState()),
        request: async () => { if (window.Notification && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch {} } return permState(); },
        manage: async () => { if (window.Notification && Notification.permission === 'default') try { await Notification.requestPermission(); } catch {} },
      },
      window: { show: async () => { try { window.focus(); } catch {} }, hide: async () => {}, setOptions: async () => ({ applied: 'never' }) },
      Menu: {}, app: { dock: { setIcon: async () => ({ written: false }) } },
      fs, childProcess,
      os: { platform: async () => L.os.platform, arch: async () => L.os.arch, tmpdir: async () => L.os.tmpdir, homedir: async () => L.os.homedir },
      shell: { showItemInFolder: p => post('/api/desk/shell', { op: 'reveal', p }).then(() => {}), openPath: p => post('/api/desk/shell', { op: 'open', p }).then(() => ''), trashItem: async () => {} },
      globalShortcut: {
        register: async (accel, cb) => { const r = await post('/api/desk/hotkey', { accel }); if (r.ok) hotFns.set(accel, cb); return !!r.ok; },
        unregister: async accel => { hotFns.delete(accel); await post('/api/desk/hotkey', { accel, off: true }); },
        unregisterAll: async () => { for (const a of [...hotFns.keys()]) { hotFns.delete(a); await post('/api/desk/hotkey', { accel: a, off: true }); } },
      },
      notification: { show: async ({ title, body } = {}) => { if (window.Notification && Notification.permission === 'granted') { const n = new Notification(title || '클립보드 건네기', { body: body || '', silent: false }); n.onclick = () => { try { window.focus(); } catch {} n.close(); }; } } },
      tray: { set: async () => false, remove: async () => {} },
    });
  }
  const caps = { db, assets, user, downloads, room, desktop };
  window.claude = Object.freeze({ use: async n => caps[n] ?? null });
})();
