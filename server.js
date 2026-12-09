#!/usr/bin/env node
/*
  클립보드 건네기 — 로컬 실행 서버 (Node 18+, 설치할 패키지 없음)

  node server.js               서버를 켜고 이 PC용 앱 창을 열어요 (http://127.0.0.1:4180)
  node server.js --no-open     창은 열지 않아요
  node server.js --background  로그인할 때 숨어서 켜는 용도 (앱 창은 작게 열어 둬요)

  · 같은 와이파이의 아이패드·폰은 PC 화면의 [아이패드·폰 연결] QR을 찍으면 붙어요 (처음 한 번)
  · 기록과 파일은 이 PC의 ~/.clip-handoff 에만 저장돼요. 인터넷으로 나가지 않아요
  · 윈도우에서는 PC 앱 기능(단축키, 받은 것 자동 복사, 파일 저장)을 PowerShell로 처리해요
*/
'use strict';
const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, exec, execFile } = require('child_process');

const ROOT = __dirname;
const argv = process.argv.slice(2);
const flag = n => argv.includes(n);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const PORT = +(opt('--port', process.env.CLIP_PORT || 4180));
const DATA = process.env.CLIP_HOME || path.join(os.homedir(), '.clip-handoff');
const IS_WIN = process.platform === 'win32';
const DESK = IS_WIN || !!process.env.CLIP_FORCE_DESK; // PC 앱 기능은 윈도우에서만 (테스트는 강제로 켤 수 있어요)
const TEST = !!process.env.CLIP_TEST;
const MAX_ASSET = 32 * 1024 * 1024, MAX_DOC = 256 * 1024;
const PAIR_TTL = 10 * 60e3;

fs.mkdirSync(path.join(DATA, 'blobs'), { recursive: true });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch { return d; } };
const secret = (() => { let t = readJson('secret.json', null); if (!t) { t = { desk: crypto.randomBytes(24).toString('hex') }; fs.writeFileSync(path.join(DATA, 'secret.json'), JSON.stringify(t), { mode: 0o600 }); } return t; })();
const devices = new Map(Object.entries(readJson('devices.json', {}))); // 기기 토큰 → { name, at }
const docs = new Map(Object.entries(readJson('docs.json', {})));
const assets = new Map(Object.entries(readJson('assets.json', {}))); // id → { type, size, at }
let saveTimer = 0, dirtySince = 0;
function saveNow() {
  clearTimeout(saveTimer); saveTimer = 0; dirtySince = 0;
  const w = (f, o) => { const tmp = path.join(DATA, f + '.tmp'); fs.writeFileSync(tmp, JSON.stringify(o)); fs.renameSync(tmp, path.join(DATA, f)); };
  try { w('docs.json', Object.fromEntries(docs)); w('assets.json', Object.fromEntries(assets)); w('devices.json', Object.fromEntries(devices)); } catch (e) { console.error('저장 실패:', e.message); }
}
// 잠깐 모았다가 저장해요. 쓰기가 계속 이어져도 2초 안에는 꼭 저장해요
function persist() {
  const now = Date.now(); if (!dirtySince) dirtySince = now;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, now - dirtySince > 2000 ? 0 : 400);
}
// 꺼질 때 남은 것을 저장해요 (Ctrl+C, 창 닫기, 로그아웃)
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) { try { process.on(sig, () => { if (dirtySince) saveNow(); process.exit(0); }); } catch {} }

/* ---------------- 문서 저장소 (앱이 쓰는 db 흉내) ---------------- */
const clone = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
function merge(a, b) { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge(a[k], v) : v; return o; }
const segs = p => p.split('/').length;
function okPath(p, even) { return typeof p === 'string' && /^[\w\-./]+$/.test(p) && !p.includes('..') && !p.startsWith('/') && segs(p) % 2 === (even ? 0 : 1); }
function colDocs(p) { const n = segs(p); const out = []; for (const [k, data] of docs) if (k.startsWith(p + '/') && segs(k) === n + 1) out.push({ id: k.split('/').pop(), exists: true, data: clone(data) }); return out; }
function runQuery(p, q = {}) {
  let list = colDocs(p);
  for (const [f, op, v] of q.where || []) list = list.filter(d => { const x = d.data[f]; return op === '==' ? x === v : op === '!=' ? x !== v : op === '<' ? x < v : op === '<=' ? x <= v : op === '>' ? x > v : op === '>=' ? x >= v : true; });
  if (q.orderBy) { const [f, dir] = q.orderBy; list.sort((a, b) => { const x = a.data[f], y = b.data[f]; const c = x === y ? 0 : x === undefined ? 1 : y === undefined ? -1 : x < y ? -1 : 1; return dir === 'desc' ? -c : c; }); }
  else list.sort((a, b) => (a.id < b.id ? -1 : 1));
  if (q.limit) list = list.slice(0, q.limit);
  return list;
}
const docRes = p => { const d = docs.get(p); return { id: p.split('/').pop(), exists: !!d, data: d ? clone(d) : undefined }; };

/* ---------------- 실시간 (SSE) ---------------- */
const clients = new Map(); // cid → { res, subs: Map(id → {kind,path,q,last}), owner, seen }
function push(c, msg) { if (c.res) try { c.res.write(`data: ${JSON.stringify(msg)}\n\n`); } catch {} }
function deliver(c, id, s) {
  const r = s.kind === 'doc' ? docRes(s.path) : runQuery(s.path, s.q);
  const h = crypto.createHash('sha1').update(JSON.stringify(r)).digest('hex');
  if (h === s.last) return; s.last = h;
  push(c, { t: 'snap', id, r });
}
let notifyT = 0;
function notifyAll() { if (notifyT) return; notifyT = setTimeout(() => { notifyT = 0; for (const c of clients.values()) for (const [id, s] of c.subs) deliver(c, id, s); }, 15); }
setInterval(() => { const now = Date.now(); for (const [cid, c] of clients) if (!c.res && now - c.seen > 120e3) { killProcs(cid); clients.delete(cid); } }, 30e3).unref();

/* ---------------- PC 앱 기능 (이 PC에서 연 창만) ---------------- */
const procs = new Map(); // h → { cp, cid }
const hotkeys = new Map(); // accel → { cp, cid }
const expand = p => { p = String(p || ''); if (/^~(?=$|[\\/])/.test(p)) p = os.homedir() + p.slice(1); return path.resolve(p); };
function killProcs(cid) { for (const [h, p] of procs) if (p.cid === cid) { try { p.cp.kill(); } catch {} procs.delete(h); } for (const [a, k] of hotkeys) if (k.cid === cid) { try { k.cp.kill(); } catch {} hotkeys.delete(a); } }
async function deskFs(b) {
  const p = expand(b.p);
  switch (b.op) {
    case 'mkdir': await fsp.mkdir(p, { recursive: true }); return {};
    case 'writeFile': case 'appendFile': {
      const buf = b.enc === 'base64' || b.b64 ? Buffer.from(b.data || '', 'base64') : Buffer.from(String(b.data ?? ''), 'utf8');
      await fsp.mkdir(path.dirname(p), { recursive: true });
      await (b.op === 'writeFile' ? fsp.writeFile(p, buf) : fsp.appendFile(p, buf)); return {};
    }
    case 'readFile': return { b64: (await fsp.readFile(p)).toString('base64') };
    case 'rm': await fsp.rm(p, { force: !!(b.opts && b.opts.force), recursive: !!(b.opts && b.opts.recursive) }); return {};
    case 'exists': return { v: fs.existsSync(p) };
    case 'stat': { const s = await fsp.stat(p); return { v: { size: s.size, isFile: s.isFile(), isDirectory: s.isDirectory(), mtimeMs: s.mtimeMs } }; }
    case 'readdir': return { v: (await fsp.readdir(p, { withFileTypes: true })).map(d => ({ name: d.name, isFile: d.isFile(), isDirectory: d.isDirectory() })) };
    case 'realpath': return { v: await fsp.realpath(p) };
  }
  throw new Error('fs op ' + b.op);
}
function deskExec(b) {
  return new Promise(res => exec(String(b.cmd), { cwd: b.opts && b.opts.cwd ? expand(b.opts.cwd) : undefined, timeout: Math.min(+(b.opts && b.opts.timeout) || 60000, 300000), windowsHide: true, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' }, (err, stdout, stderr) => {
    res({ stdout: stdout || '', stderr: stderr || '', code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, signal: err && err.signal || null, truncated: false });
  }));
}
function deskSpawn(b, cid) {
  const h = crypto.randomBytes(8).toString('hex');
  const cp = spawn(String(b.cmd), Array.isArray(b.args) ? b.args.map(String) : [], { cwd: b.opts && b.opts.cwd ? expand(b.opts.cwd) : undefined, windowsHide: true });
  procs.set(h, { cp, cid });
  const c = () => clients.get(cid);
  cp.stdout.setEncoding('utf8'); cp.stderr.setEncoding('utf8');
  cp.stdout.on('data', d => push(c(), { t: 'proc', h, ev: 'stdout', data: d }));
  cp.stderr.on('data', d => push(c(), { t: 'proc', h, ev: 'stderr', data: d }));
  cp.on('exit', (code, signal) => { procs.delete(h); push(c(), { t: 'proc', h, ev: 'exit', data: { code, signal } }); });
  cp.on('error', e => { procs.delete(h); push(c(), { t: 'proc', h, ev: 'error', data: e.message }); });
  return { h, pid: cp.pid };
}
function deskHotkey(b, cid) {
  const accel = String(b.accel || '');
  if (b.off) { const k = hotkeys.get(accel); if (k) { try { k.cp.kill(); } catch {} hotkeys.delete(accel); } return Promise.resolve({ ok: true }); }
  const old = hotkeys.get(accel); if (old) { try { old.cp.kill(); } catch {} hotkeys.delete(accel); }
  if (!IS_WIN) return Promise.resolve({ ok: TEST });
  return new Promise(res => {
    const cp = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', path.join(ROOT, 'windows', 'hotkey.ps1'), '-Hotkey', accel, '-ParentPid', String(process.pid)], { windowsHide: true });
    let done = false, buf = '';
    const finish = ok => { if (!done) { done = true; res({ ok }); } };
    cp.stdout.setEncoding('utf8');
    cp.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line.startsWith('READY')) finish(true); else if (line === 'HOTKEY') push(clients.get(cid), { t: 'hotkey', accel }); } });
    cp.on('exit', () => { finish(false); if (hotkeys.get(accel)?.cp === cp) hotkeys.delete(accel); });
    cp.on('error', () => finish(false));
    hotkeys.set(accel, { cp, cid });
    setTimeout(() => finish(false), 8000);
  });
}
function deskShell(b) {
  const p = expand(b.p);
  if (IS_WIN) { if (b.op === 'reveal') spawn('explorer.exe', [`/select,${p}`], { detached: true, stdio: 'ignore' }).unref(); else spawn('cmd', ['/c', 'start', '', p], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); }
  else if (process.platform === 'darwin') spawn('open', b.op === 'reveal' ? ['-R', p] : [p], { detached: true, stdio: 'ignore' }).unref();
  else spawn('xdg-open', [b.op === 'reveal' ? path.dirname(p) : p], { detached: true, stdio: 'ignore' }).unref();
  return {};
}

/* ---------------- 연결 (QR) ---------------- */
const pairs = new Map(); // code → exp
function lanIps() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (/vEthernet|VirtualBox|VMware|Hyper-V|WSL|docker|br-|veth|utun|Loopback|Tailscale|ZeroTier/i.test(name)) continue;
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) out.push(a.address);
  }
  const rank = ip => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  return [...new Set(out)].sort((a, b) => rank(a) - rank(b));
}
function newDevice(ua) { const t = crypto.randomBytes(24).toString('hex'); devices.set(t, { ua: String(ua || '').slice(0, 160), at: Date.now() }); saveNow(); return t; }

/* ---------------- HTTP ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json' };
const send = (res, code, body, type = 'application/json; charset=utf-8', extra = {}) => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const readBody = (req, max) => new Promise((res, rej) => { const ch = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { rej(Object.assign(new Error('too_large'), { code: 'too_large' })); req.destroy(); } else ch.push(c); }); req.on('end', () => res(Buffer.concat(ch))); req.on('error', rej); });
const cookieOf = (req, k) => { const m = new RegExp('(?:^|;\\s*)' + k + '=([0-9a-f]{48})').exec(req.headers.cookie || ''); return m ? m[1] : null; };
const isLoop = req => { const a = req.socket.remoteAddress || ''; return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1'; };
const page = (title, msg) => `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.6 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;background:#f5f5f3;color:#1b1b1a;padding:24px;box-sizing:border-box}main{max-width:420px;text-align:center}h1{font-size:20px;font-weight:600;margin:0 0 8px}p{color:#5a5a57;margin:0}</style></head><body><main><h1>${title}</h1><p>${msg}</p></main></body></html>`;

function indexHtml(owner) {
  let h = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const cfg = { local: true, port: PORT, desk: owner && DESK, token: owner ? secret.desk : null, os: owner && DESK ? { platform: IS_WIN ? 'win32' : process.platform, arch: process.arch, tmpdir: os.tmpdir(), homedir: os.homedir() } : null };
  const inj = `<script>window.__CLIP_LOCAL=${JSON.stringify(cfg).replace(/</g, '\\u003c')};</script><script src="/local/claude-local.js"></script>\n`;
  return h.replace('<script type="module"', inj + '<script type="module"');
}

const server = http.createServer(async (req, res) => {
  try {
    const host = (req.headers.host || '').toLowerCase();
    const u = new URL(req.url, `http://${host || '127.0.0.1'}`);
    let p; try { p = decodeURIComponent(u.pathname); } catch { return send(res, 400, { error: 'bad path' }); }
    const loop = isLoop(req);
    const hostOk = loop ? (host === `127.0.0.1:${PORT}` || host === `localhost:${PORT}`) : /^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(host);
    if (!hostOk) return send(res, 403, page('접근할 수 없어요', 'IP 주소로 열어 주세요.'), 'text/html; charset=utf-8');
    // 다른 사이트가 이 PC(또는 아이패드·폰)의 브라우저를 통해 몰래 글을 넣거나 지우지 못하게 (CSRF)
    const sfs = req.headers['sec-fetch-site'], origin = req.headers.origin;
    if ((p.startsWith('/api/') || p.startsWith('/_blob/')) && p !== '/api/ping' && ((sfs && sfs !== 'same-origin' && sfs !== 'none') || (origin && origin !== `http://${host}`))) return send(res, 403, { error: 'cross-site' });
    // 누구인지: 이 PC 창 / 연결한 기기 / 모르는 기기
    let dev = loop ? 'owner' : cookieOf(req, 'ch');
    const viaUrl = /^[0-9a-f]{48}$/.test(u.searchParams.get('d') || '') ? u.searchParams.get('d') : null;
    if (!loop && viaUrl && devices.has(viaUrl)) dev = viaUrl; // 홈 화면 앱은 쿠키가 따로라서 주소로도 받아요
    const setCookie = !loop && dev && devices.has(dev) ? { 'Set-Cookie': `ch=${dev}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly` } : {};
    if (!loop && u.searchParams.get('pair')) {
      const code = u.searchParams.get('pair'), exp = pairs.get(code);
      if (!exp || exp < Date.now()) return send(res, 410, page('QR 시간이 지났어요', 'PC 화면의 [아이패드·폰 연결]에서 <b>새 QR</b>을 눌러 다시 찍어 주세요.'), 'text/html; charset=utf-8');
      const t = newDevice(req.headers['user-agent']);
      res.writeHead(302, { Location: `/?d=${t}`, 'Set-Cookie': `ch=${t}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly`, 'Cache-Control': 'no-store' }); return res.end();
    }
    const known = loop || (dev && devices.has(dev));
    if (p === '/api/ping') return send(res, 200, { app: 'clip-handoff', known: !!known });
    if (!known) return p.startsWith('/api/') || p.startsWith('/_blob/') ? send(res, 401, { error: 'pair' }) : send(res, 401, page('PC와 먼저 연결해 주세요', 'PC에서 클립보드 건네기를 열고 <b>아이패드·폰 연결</b>을 눌러 나온 QR을 이 기기 카메라로 찍으세요.'), 'text/html; charset=utf-8');
    if (devices.has(dev)) { const d = devices.get(dev); if (Date.now() - (d.seen || 0) > 60e3) { d.seen = Date.now(); persist(); } }

    // ---- 앱 화면
    if (p === '/' || p === '/index.html') return send(res, 200, indexHtml(loop), 'text/html; charset=utf-8', setCookie);
    if (/^\/(app\.js|local\/claude-local\.js|lib\/[\w.\-]+|guide\/[\w.\-]+|favicon\.ico)$/.test(p)) {
      const fp = path.join(ROOT, p);
      return fs.stat(fp, (e, st) => {
        if (e || !st.isFile()) return send(res, 404, 'not found', 'text/plain');
        const type = MIME[path.extname(fp)] || 'application/octet-stream';
        const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        if (rg && (rg[1] || rg[2])) {
          // 설명서 동영상: 사파리는 범위 요청이 되어야 재생해요
          let a = rg[1] ? +rg[1] : st.size - +rg[2], b = rg[1] && rg[2] ? +rg[2] : st.size - 1;
          if (a < 0) a = 0; if (b >= st.size) b = st.size - 1;
          if (a > b) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
          res.writeHead(206, { 'Content-Type': type, 'Content-Length': b - a + 1, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
          return fs.createReadStream(fp, { start: a, end: b }).pipe(res);
        }
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
        fs.createReadStream(fp).pipe(res);
      });
    }
    // ---- 실시간
    if (p === '/api/events') {
      const cid = String(u.searchParams.get('c') || '').slice(0, 40); if (!cid) return send(res, 400, {});
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write(': hi\n\n');
      let c = clients.get(cid); if (!c) { c = { subs: new Map(), owner: loop }; clients.set(cid, c); }
      c.res = res; c.seen = Date.now();
      for (const [id, s] of c.subs) { s.last = null; deliver(c, id, s); }
      const ka = setInterval(() => { try { res.write(': ka\n\n'); } catch {} }, 20e3);
      req.on('close', () => { clearInterval(ka); if (c.res === res) { c.res = null; c.seen = Date.now(); } });
      return;
    }
    if (p === '/api/db' && req.method === 'POST') {
      const b = JSON.parse((await readBody(req, 4 * MAX_DOC)).toString() || '{}');
      const c = clients.get(String(b.c || ''));
      switch (b.op) {
        case 'get': if (!okPath(b.path, true)) break; return send(res, 200, docRes(b.path));
        case 'set': { if (!okPath(b.path, true)) break; if (JSON.stringify(b.data).length > MAX_DOC) return send(res, 400, { __err: 'invalid_argument', message: 'doc too big' }); docs.set(b.path, clone(b.data)); persist(); notifyAll(); return send(res, 200, {}); }
        case 'update': { if (!okPath(b.path, true)) break; const cur = docs.get(b.path); if (!cur) return send(res, 400, { __err: 'not_found', message: 'update missing' }); const n = merge(cur, b.data || {}); if (JSON.stringify(n).length > MAX_DOC) return send(res, 400, { __err: 'invalid_argument', message: 'doc too big' }); docs.set(b.path, n); persist(); notifyAll(); return send(res, 200, {}); }
        case 'delete': if (!okPath(b.path, true)) break; docs.delete(b.path); persist(); notifyAll(); return send(res, 200, {});
        case 'query': if (!okPath(b.path, false)) break; return send(res, 200, runQuery(b.path, b.q));
        case 'sub': { if (!c || !okPath(b.path, b.kind === 'doc')) break; const s = { kind: b.kind, path: b.path, q: b.q || {}, last: null }; c.subs.set(String(b.id), s); deliver(c, String(b.id), s); return send(res, 200, {}); }
        case 'unsub': if (c) c.subs.delete(String(b.id)); return send(res, 200, {});
      }
      return send(res, 400, { __err: 'invalid_argument', message: 'bad request' });
    }
    // ---- 파일 조각
    if (p === '/api/assets' && req.method === 'POST') {
      const type = String(u.searchParams.get('type') || req.headers['content-type'] || 'application/octet-stream').slice(0, 100);
      const buf = await readBody(req, MAX_ASSET).catch(e => { throw Object.assign(e, { http: 413 }); });
      if (!buf.length) return send(res, 400, { __err: 'invalid_request', message: 'empty' });
      const id = crypto.randomBytes(16).toString('hex');
      await fsp.writeFile(path.join(DATA, 'blobs', id), buf);
      assets.set(id, { type, size: buf.length, at: Date.now() }); persist();
      return send(res, 200, { id, url: '/_blob/' + id, sizeBytes: buf.length, contentType: type });
    }
    if (p === '/api/assets' && req.method === 'GET') {
      let bytes = 0; for (const a of assets.values()) bytes += a.size;
      return send(res, 200, { assets: [...assets].map(([id, a]) => ({ id, url: '/_blob/' + id, contentType: a.type, sizeBytes: a.size, createdAt: new Date(a.at).toISOString() })), usage: { files: assets.size, bytes, maxFiles: 5000, maxBytes: 20 * 1024 ** 3 } });
    }
    let m;
    if ((m = /^\/api\/assets\/([0-9a-f]{32})$/.exec(p)) && req.method === 'DELETE') { const had = assets.delete(m[1]); persist(); fsp.rm(path.join(DATA, 'blobs', m[1]), { force: true }).catch(() => {}); return send(res, 200, { deleted: had }); }
    if ((m = /^\/_blob\/([0-9a-f]{32})$/.exec(p))) { const a = assets.get(m[1]); if (!a) return send(res, 404, 'gone', 'text/plain'); res.writeHead(200, { 'Content-Type': a.type, 'Content-Length': a.size, 'Cache-Control': 'private, max-age=86400' }); return fs.createReadStream(path.join(DATA, 'blobs', m[1])).pipe(res); }
    if (p === '/api/room' && req.method === 'POST') { const b = JSON.parse((await readBody(req, 64 * 1024)).toString() || '{}'); for (const [cid, c] of clients) if (cid !== b.c) push(c, { t: 'room', topic: b.topic, data: b.data }); return send(res, 200, {}); }

    // ---- 이 PC 창만: QR 연결 · PC 앱 기능
    if (p.startsWith('/api/pair') || p.startsWith('/api/desk/') || p.startsWith('/api/test/')) {
      if (!loop || req.headers['x-clip-token'] !== secret.desk) return send(res, 403, { error: 'owner only' });
      if (p === '/api/pair' && req.method === 'POST') {
        let code = [...pairs].find(([, e]) => e > Date.now() + 60e3)?.[0];
        if (!code || u.searchParams.get('renew')) { code = crypto.randomBytes(12).toString('hex'); pairs.set(code, Date.now() + PAIR_TTL); }
        for (const [k, e] of pairs) if (e < Date.now()) pairs.delete(k);
        return send(res, 200, { code, exp: pairs.get(code), ips: lanIps(), port: PORT });
      }
      if (!DESK && p.startsWith('/api/desk/')) return send(res, 404, { error: 'no desk' });
      const b = JSON.parse((await readBody(req, 64 * 1024 * 1024)).toString() || '{}');
      if (p === '/api/desk/fs') { try { return send(res, 200, await deskFs(b)); } catch (e) { return send(res, 200, { __err: e.code || 'error', message: e.message }); } }
      if (p === '/api/desk/exec') return send(res, 200, await deskExec(b));
      if (p === '/api/desk/spawn') return send(res, 200, deskSpawn(b, String(b.c)));
      if (p === '/api/desk/stdin') { const pr = procs.get(b.h); if (pr) { if (b.end) pr.cp.stdin.end(); else pr.cp.stdin.write(b.data || ''); } return send(res, 200, {}); }
      if (p === '/api/desk/kill') { const pr = procs.get(b.h); if (pr) { try { pr.cp.kill(); } catch {} } return send(res, 200, {}); }
      if (p === '/api/desk/hotkey') return send(res, 200, await deskHotkey(b, String(b.c)));
      if (p === '/api/desk/shell') return send(res, 200, deskShell(b));
      if (TEST && p === '/api/test/hotkey') { for (const c of clients.values()) if (c.owner) push(c, { t: 'hotkey', accel: b.accel }); return send(res, 200, {}); }
      return send(res, 404, {});
    }
    return send(res, 404, { error: 'not found' });
  } catch (e) { console.error(e); if (!res.headersSent) send(res, e.http || 500, { __err: e.code || 'internal', message: e.message }); }
});

/* ---------------- 시작 ---------------- */
function browserPath() {
  const cands = IS_WIN ? [path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft\\Edge\\Application\\msedge.exe'), path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft\\Edge\\Application\\msedge.exe'), path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'), path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe')]
    : process.platform === 'darwin' ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'] : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return cands.find(f => { try { return fs.statSync(f).isFile(); } catch { return false; } });
}
function openWindow(minimized) {
  const url = `http://127.0.0.1:${PORT}/`;
  const exe = browserPath();
  if (!exe) { const [cmd, args] = IS_WIN ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]; try { spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch {} return; }
  // 전용 프로필로 앱 창을 띄워요. 뒤에 숨어 있어도 받은 것을 바로 처리하게 백그라운드 지연을 꺼요
  const args = [`--app=${url}`, `--user-data-dir=${path.join(DATA, 'window')}`, '--window-size=1100,760', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
  if (minimized) args.push('--start-minimized');
  spawn(exe, args, { detached: true, stdio: 'ignore' }).unref();
}
function ping() { return new Promise(r => { const q = http.get({ host: '127.0.0.1', port: PORT, path: '/api/ping', timeout: 800 }, s => { let d = ''; s.on('data', c => (d += c)); s.on('end', () => { try { r(JSON.parse(d).app === 'clip-handoff'); } catch { r(false); } }); }); q.on('error', () => r(false)); q.on('timeout', () => { q.destroy(); r(false); }); }); }
(async () => {
  if (await ping()) { console.log(`이미 켜져 있어요: http://127.0.0.1:${PORT}/`); if (!flag('--no-open')) openWindow(false); return; }
  server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `${PORT}번 포트를 다른 프로그램이 쓰고 있어요. --port 4190 처럼 바꿔 보세요` : e.message); process.exit(1); });
  server.listen(PORT, '0.0.0.0', () => {
    const ips = lanIps();
    console.log(`클립보드 건네기: http://127.0.0.1:${PORT}/  (이 PC)`);
    if (ips.length) console.log(`같은 와이파이 기기: http://${ips[0]}:${PORT}/  ← PC 화면의 [아이패드·폰 연결] QR로 붙이세요`);
    console.log('끄려면 Ctrl+C');
    if (!flag('--no-open')) openWindow(flag('--background'));
  });
})();
