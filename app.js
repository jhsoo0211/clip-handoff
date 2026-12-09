/* 클립보드 건네기 — iPad ↔ Windows PC clipboard bridge */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MiB = 1024 * 1024;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const enc = new TextEncoder();
const u8len = s => enc.encode(s || '').length;

function sizeLabel(n) {
  if (!n && n !== 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < MiB) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1024 * MiB) return `${(n / MiB).toFixed(n < 10 * MiB ? 1 : 0)} MB`;
  return `${(n / 1024 / MiB).toFixed(1)} GB`;
}
function ago(t) {
  const d = Date.now() - t;
  if (d < 45e3) return '방금';
  if (d < 3600e3) return `${Math.max(1, Math.round(d / 60e3))}분 전`;
  const a = new Date(t), now = new Date();
  const hm = `${String(a.getHours()).padStart(2, '0')}:${String(a.getMinutes()).padStart(2, '0')}`;
  if (a.toDateString() === now.toDateString()) return hm;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (a.toDateString() === y.toDateString()) return `어제 ${hm}`;
  return `${a.getMonth() + 1}/${a.getDate()} ${hm}`;
}
function rid(n = 12) {
  const a = crypto.getRandomValues(new Uint8Array(n)); const c = 'abcdefghijkmnpqrstuvwxyz23456789';
  return Array.from(a, x => c[x % c.length]).join('');
}
function fnv(s) { let h = 0x811c9dc5; const n = Math.min(s.length, 200000); for (let i = 0; i < n; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36) + ':' + s.length; }
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

/* ---------- icons (lucide, 1.5 stroke) ---------- */
const IC = {
  clip: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
  send: '<path d="M14.5 21.5 22 2 2.5 9.5l8 3.5Z"/><path d="M22 2 10.5 13"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
  files: '<path d="M20 7h-3a2 2 0 0 1-2-2V2"/><path d="M9 18a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h7l4 4v10a2 2 0 0 1-2 2Z"/><path d="M3 7.6v12.8A1.6 1.6 0 0 0 4.6 22h9.8"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  text: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  save: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.1-1.8l-1.8-.9A2 2 0 0 1 15 10.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  settings: '<path d="M21 4h-7"/><path d="M10 4H3"/><path d="M21 12h-9"/><path d="M8 12H3"/><path d="M21 20h-5"/><path d="M12 20H3"/><path d="M14 2v4"/><path d="M8 10v4"/><path d="M16 18v4"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
  tablet: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M12 18h.01"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  expand: '<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>',
  book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
};
const icon = (n, cls = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${cls ? ` class="${cls}"` : ''}>${IC[n]}</svg>`;

/* ---------- platform ---------- */
function detectPlat() {
  const ua = navigator.userAgent || '';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 0)) return 'ipad';
  if (/iPhone|iPod/.test(ua)) return 'iphone';
  if (/Android/.test(ua)) return 'android';
  // 안드로이드 크롬의 '데스크톱 사이트'는 Linux로 나와요: 손가락만 있는 화면이면 폰으로
  if (/Linux/.test(ua) && navigator.maxTouchPoints > 1 && matchMedia('(hover: none)').matches) return 'android';
  if (/Windows/.test(ua)) return 'windows';
  if (/Macintosh/.test(ua)) return 'mac';
  return 'other';
}
const isPad = () => MOBILE(S.plat);
const PLAT_NAME = { ipad: 'iPad', iphone: 'iPhone', android: 'Android', windows: 'Windows PC', mac: 'Mac', other: '브라우저' };
// 아이패드·아이폰·안드로이드: PC 기능(단축키·QR 띄우기) 없이 링크로 쓰는 기기
const MOBILE = p => p === 'ipad' || p === 'iphone' || p === 'android';
// 이 연결에서 클립보드를 바로 읽을 수 있는지 (http 로컬 판은 못 읽어요)
const canReadClip = () => !!(navigator.clipboard && navigator.clipboard.read && window.isSecureContext);
const PLAT_ICON = { ipad: 'tablet', iphone: 'phone', android: 'phone', windows: 'monitor', mac: 'monitor', other: 'monitor' };

/* ---------- settings ---------- */
const DEF = { keepN: 30, keepDays: 7, imgMax: 0, maxMB: 500, purgeBig: true, quietDefault: false };
const LDEF = { name: '', shortcut: 'Alt+Shift+C', autoClip: true, notify: true, saveDir: '~/Downloads/건네받은 파일', autoSend: false, to: '', theme: 'system' };
function sanitizeSettings(o) {
  const s = { ...DEF, ...(o || {}) };
  s.keepN = [10, 30, 100].includes(+s.keepN) ? +s.keepN : DEF.keepN;
  s.keepDays = [1, 7, 30].includes(+s.keepDays) ? +s.keepDays : DEF.keepDays;
  s.imgMax = [0, 2560, 1600].includes(+s.imgMax) ? +s.imgMax : 0;
  s.maxMB = [100, 500, 1000, 2000].includes(+s.maxMB) ? +s.maxMB : DEF.maxMB;
  s.purgeBig = s.purgeBig !== false; s.quietDefault = !!s.quietDefault;
  return s;
}
const SHORTCUTS = ['Alt+Shift+C', 'Alt+Shift+V', 'Ctrl+Shift+C', 'Ctrl+Shift+X', 'Alt+Shift+Space'];

/* ---------- state ---------- */
const S = {
  db: null, user: null, uid: null, assets: null, downloads: null, room: null, desktop: null,
  app: false, win: null,
  plat: detectPlat(),
  dev: { id: '', name: '' },
  settings: { ...DEF },
  local: { ...LDEF, ...LS.get('geonnegi.local', {}) },
  items: new Map(), order: [], devices: new Map(),
  seen: new Set(LS.get('geonnegi.seen', [])),
  dismissed: new Set(LS.get('geonnegi.dismissed', [])),
  conn: 'wait', loaded: false, filter: '', current: null,
  sending: null, recv: new Map(), cache: new Map(), urls: new Map(),
  appStart: Date.now(), lastKey: '', usage: null, installState: 'unavailable',
};
S.dev.id = LS.get('geonnegi.dev', '') || (() => { const id = 'd' + rid(10); LS.set('geonnegi.dev', id); return id; })();
S.dev.name = S.local.name || PLAT_NAME[S.plat];
function saveLocal() { LS.set('geonnegi.local', S.local); }
function markSeen(id) { S.seen.add(id); LS.set('geonnegi.seen', [...S.seen].slice(-300)); }
function dismiss(id) { S.dismissed.add(id); LS.set('geonnegi.dismissed', [...S.dismissed].slice(-300)); }

/* ---------- toast ---------- */
let toastTimer = 0;
function toast(msg, action, ms = 3200) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="btn" type="button">${esc(action.label)}</button>` : ''}`;
  t.classList.toggle('act', !!action);
  if (action) t.querySelector('button').onclick = () => { t.classList.remove('on'); action.run(); };
  t.classList.add('on'); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), action ? Math.max(ms, 6000) : ms);
}
function errMsg(e) {
  const c = e?.code || '';
  if (c === 'too_large') return '파일이 너무 커요';
  if (c === 'quota_or_state' || c === 'quota_exceeded') return '저장 공간이 모자라요. 기록을 조금 지워 주세요';
  if (c === 'rate_limited' || c === 'resource_exhausted') return '잠시 뒤에 다시 해 주세요';
  if (c === 'declined') return '저장을 취소했어요';
  if (c === 'NotAllowedError' || e?.name === 'NotAllowedError') return '이 화면에서는 클립보드를 쓸 수 없어요';
  return e?.message ? String(e.message).slice(0, 120) : '문제가 생겼어요';
}

/* ---------- base64 ---------- */
function blobToB64(blob) {
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => { const s = String(fr.result); res(s.slice(s.indexOf(',') + 1)); }; fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
}
function b64ToBytes(s) {
  if (typeof Uint8Array.fromBase64 === 'function') { try { return Uint8Array.fromBase64(s); } catch {} }
  const bin = atob(s); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* ---------- capabilities ---------- */
const use = n => (window.claude && typeof window.claude.use === 'function') ? Promise.resolve(window.claude.use(n)).catch(() => null) : Promise.resolve(null);
const refs = {
  base: () => S.db.doc(`data/users/${S.uid}/box`),
  clips: () => refs.base().collection('clips'),
  devs: () => refs.base().collection('devices'),
  settings: () => S.db.doc(`data/users/${S.uid}/settings`),
};
async function retry(fn, n = 2) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      const c = e?.code;
      if (i >= n || !['unavailable', 'store_unavailable', 'rate_limited', 'resource_exhausted', 'upstream_error'].includes(c)) throw e;
      await sleep(800 * (i + 1) + Math.random() * 400);
    }
  }
}

/* ---------- payload helpers ---------- */
const NATIVE = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'application/pdf'];
const EXT_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', pdf: 'application/pdf', heic: 'image/heic', bmp: 'image/bmp', svg: 'image/svg+xml' };
const DL_EXT = new Set('gif png jpg jpeg webp mp4 webm mov txt json md docx pptx epub csv ttf html svg pdf xlsx zip fig'.split(' '));
const extOf = n => { const m = /\.([^./\\]+)$/.exec(n || ''); return m ? m[1].toLowerCase() : ''; };
const isImgType = t => /^image\/(png|jpeg|gif|webp|bmp)$/.test(t || '');
function mimeOf(f) { return (f.type || EXT_MIME[extOf(f.name)] || 'application/octet-stream').split(';')[0].trim().toLowerCase(); }
function normFile(f, name) { return { blob: f, name: name || f.name || 'file', type: mimeOf({ type: f.type, name: name || f.name }), size: f.size }; }
function fragmentOf(cf) {
  if (!cf) return '';
  const a = cf.indexOf('<!--StartFragment-->'), b = cf.indexOf('<!--EndFragment-->');
  if (a >= 0 && b > a) return cf.slice(a + 20, b);
  const i = cf.indexOf('<'); return i >= 0 ? cf.slice(i) : '';
}
function bodyOf(html) {
  if (!/<(html|body|head|meta)\b/i.test(html)) return html;
  try { const d = new DOMParser().parseFromString(html, 'text/html'); return d.body ? d.body.innerHTML : html; } catch { return html; }
}
function cfHtml(fragment) {
  const pre = '<html><body>\r\n<!--StartFragment-->', post = '<!--EndFragment-->\r\n</body></html>';
  const hdr = n => `Version:0.9\r\nStartHTML:${n[0]}\r\nEndHTML:${n[1]}\r\nStartFragment:${n[2]}\r\nEndFragment:${n[3]}\r\n`;
  const pad = v => String(v).padStart(10, '0');
  const h = u8len(hdr(['0000000000', '0000000000', '0000000000', '0000000000']));
  const sf = h + u8len(pre), ef = sf + u8len(fragment), eh = ef + u8len(post);
  return hdr([pad(h), pad(eh), pad(sf), pad(ef)]) + pre + fragment + post;
}
async function decodeImage(blob) {
  if ('createImageBitmap' in window) { try { return await createImageBitmap(blob); } catch {} }
  const url = URL.createObjectURL(blob);
  try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
function canvasBlob(c, type, q) { return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('그림을 만들지 못했어요')), type, q)); }
async function imageTo(blob, { max = 0, type = 'image/png', q = .9 } = {}) {
  const img = await decodeImage(blob);
  const w0 = img.width, h0 = img.height; const k = max && Math.max(w0, h0) > max ? max / Math.max(w0, h0) : 1;
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
  const g = c.getContext('2d');
  if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close?.();
  return { blob: await canvasBlob(c, type, q), w: w0, h: h0 };
}
async function thumbOf(blob) {
  try { const r = await imageTo(blob, { max: 200, type: 'image/jpeg', q: .72 }); return { thumb: await blobToB64(r.blob), w: r.w, h: r.h }; } catch { return {}; }
}
async function toPng(blob) {
  if ((blob.type || '') === 'image/png') return blob;
  return (await imageTo(blob, { type: 'image/png' })).blob;
}

/* ---------- send ---------- */
const INLINE_TEXT = 180000, INLINE_FILES = 120 * 1024, CHUNK = 14 * MiB;

async function uploadFile(f, onChunk, sending) {
  const t = f.type;
  if (NATIVE.includes(t) && f.size <= 20 * MiB - 4096) {
    const r = await retry(() => S.assets.upload(f.blob, { type: t }));
    onChunk(f.size); return { enc: 'raw', parts: [r.id] };
  }
  const parts = [];
  for (let off = 0; off < f.size || off === 0; off += CHUNK) {
    if (sending.cancel) throw Object.assign(new Error('취소했어요'), { cancelled: true, parts });
    const b64 = await blobToB64(f.blob.slice(off, off + CHUNK));
    const r = await retry(() => S.assets.upload(new Blob([b64], { type: 'text/plain' }), { type: 'text/plain' }));
    parts.push(r.id); onChunk(Math.min(off + CHUNK, f.size), parts);
    if (f.size === 0) break;
  }
  return { enc: 'b64', parts };
}

function otherDevices() { return [...S.devices.values()].filter(d => d.id !== S.dev.id); }
function devName(id) { if (id === S.dev.id) return '이 기기'; return S.devices.get(id)?.name || '다른 기기'; }

async function send(payload, opts = {}) {
  if (!S.db || !S.uid) { toast('로그인한 상태에서만 보낼 수 있어요'); return; }
  if (S.sending) { toast('보내는 중이에요. 끝나면 다시 해 주세요'); return; }
  let files = (payload.files || []).filter(f => f && f.size >= 0);
  let text = payload.text || '';
  let html = payload.html ? bodyOf(payload.html) : '';
  if (!files.length && !text.trim()) { toast('보낼 내용이 없어요'); return; }
  const quiet = opts.quiet ?? $('#quiet').checked;
  const to = S.local.to && S.devices.has(S.local.to) ? S.local.to : null;

  // image resize
  if (files.length === 1 && isImgType(files[0].type) && S.settings.imgMax && files[0].type !== 'image/gif') {
    try {
      const r = await imageTo(files[0].blob, { max: S.settings.imgMax, type: 'image/jpeg', q: .9 });
      if (r.blob.size < files[0].size) files = [normFile(r.blob, files[0].name.replace(/\.[^.]+$/, '') + '.jpg')];
    } catch {}
  }
  const total = files.reduce((a, f) => a + f.size, 0) + u8len(text) + u8len(html);
  if (total > S.settings.maxMB * MiB) { toast(`한 번에 ${S.settings.maxMB >= 1000 ? S.settings.maxMB / 1000 + ' GB' : S.settings.maxMB + ' MB'}까지 보낼 수 있어요 (설정에서 바꿀 수 있어요)`); return; }

  const kind = files.length ? (files.length === 1 && isImgType(files[0].type) ? 'image' : 'files') : 'text';
  const ref = refs.clips().doc('c' + Date.now().toString(36) + rid(6));
  const doc = { v: 1, t: Date.now(), from: S.dev.id, fromName: S.dev.name, fromPlat: S.plat, to, kind, status: 'sending', quiet, pin: false, got: {}, purged: false, size: total };
  const sending = S.sending = { id: ref.id, done: 0, total: Math.max(1, total), label: '', cancel: false, uploaded: [] };
  renderProgress();
  try {
    if (kind === 'text') {
      doc.preview = text.replace(/\s+/g, ' ').trim().slice(0, 240);
      doc.chars = text.length;
      if (u8len(text) + u8len(html) <= INLINE_TEXT) { doc.text = text; if (html && html.trim()) doc.html = html; }
      else if (u8len(text) <= INLINE_TEXT) {
        doc.text = text;
        if (html) { const r = await retry(() => S.assets.upload(new Blob([html], { type: 'text/plain' }), { type: 'text/plain' })); sending.uploaded.push(r.id); doc.htmlAsset = r.id; }
      } else {
        if (!S.assets) throw new Error('긴 글을 보낼 권한이 없어요');
        const r = await retry(() => S.assets.upload(new Blob([text], { type: 'text/plain' }), { type: 'text/plain' })); sending.uploaded.push(r.id); doc.textAsset = r.id;
        if (html && u8len(html) < 15 * MiB) { const r2 = await retry(() => S.assets.upload(new Blob([html], { type: 'text/plain' }), { type: 'text/plain' })); sending.uploaded.push(r2.id); doc.htmlAsset = r2.id; }
      }
      doc.status = 'ready';
      await retry(() => ref.set(doc));
    } else {
      const meta = [];
      for (const f of files) {
        const m = { name: f.name, type: f.type, size: f.size, parts: [], enc: '' };
        if (isImgType(f.type) && f.size < 60 * MiB) Object.assign(m, await thumbOf(f.blob));
        meta.push(m);
      }
      doc.files = meta;
      doc.preview = files.length === 1 ? files[0].name : `${files[0].name} 외 ${files.length - 1}개`;
      const small = files.reduce((a, f) => a + f.size, 0) <= INLINE_FILES;
      if (small) {
        for (let i = 0; i < files.length; i++) { meta[i].inline = await blobToB64(files[i].blob); meta[i].enc = 'inline'; }
        doc.status = 'ready';
        await retry(() => ref.set(doc));
      } else {
        if (!S.assets) throw new Error('큰 파일을 보낼 권한이 없어요. 이 페이지를 편집할 수 있는 계정이어야 해요');
        await checkQuota(files.reduce((a, f) => a + (NATIVE.includes(f.type) && f.size <= 20 * MiB ? f.size : Math.ceil(f.size * 4 / 3)), 0));
        await retry(() => ref.set(doc));
        let base = 0;
        for (let i = 0; i < files.length; i++) {
          sending.label = files[i].name;
          const r = await uploadFile(files[i], (done, parts) => {
            sending.done = base + done; renderProgress();
            if (parts) sending.uploaded = [...new Set([...sending.uploaded, ...parts])];
          }, sending);
          meta[i].enc = r.enc; meta[i].parts = r.parts; sending.uploaded = [...new Set([...sending.uploaded, ...r.parts])];
          base += files[i].size;
          await retry(() => ref.update({ files: meta.map(m => ({ ...m })) }));
        }
        await retry(() => ref.update({ status: 'ready', t: Date.now() }));
      }
    }
    S.lastKey = kind === 'text' ? 't:' + fnv(text) : 'f:' + files.map(f => f.name + f.size).join('|');
    S.room?.emit?.('clip', { id: ref.id })?.catch?.(() => {});
    S.sending = null; renderProgress();
    const what = kind === 'text' ? `글 ${text.length.toLocaleString()}자` : kind === 'image' ? '사진' : files.length > 1 ? `파일 ${files.length}개` : '파일';
    const dest = to ? devName(to) : (otherDevices().length === 1 ? otherDevices()[0].name : '다른 기기');
    if (opts.source === 'shortcut' || opts.source === 'auto') winNotify(`${dest}로 ${what}을 보냈어요`);
    toast(`${dest}로 ${what}을 보냈어요`, opts.source === 'auto' ? null : { label: '되돌리기', run: () => undoSend(ref.id) });
    if (opts.clearCompose) $('#compose').value = '';
    renderSend();
  } catch (e) {
    const parts = [...(sending.uploaded || []), ...(e?.parts || [])];
    S.sending = null; renderProgress();
    for (const id of new Set(parts)) S.assets?.delete(id).catch(() => {});
    ref.delete().catch(() => {});
    toast(e?.cancelled ? '보내기를 멈췄어요' : errMsg(e));
    if (opts.source === 'shortcut') winNotify('보내지 못했어요: ' + errMsg(e));
  }
}
async function checkQuota(need) {
  try {
    const r = await S.assets.list(); S.usage = r.usage;
    const u = r.usage; if (!u || !u.maxBytes) return;
    if (u.bytes + need > u.maxBytes) throw Object.assign(new Error(`저장 공간이 모자라요 (남은 공간 ${sizeLabel(Math.max(0, u.maxBytes - u.bytes))}). 설정에서 기록을 정리해 주세요`), { code: 'quota_local' });
    if (u.maxFiles && u.files + Math.ceil(need / CHUNK) + 1 > u.maxFiles) throw Object.assign(new Error('저장할 수 있는 파일 수를 넘었어요. 기록을 정리해 주세요'), { code: 'quota_local' });
  } catch (e) { if (e?.code === 'quota_local') throw e; }
}
async function undoSend(id) {
  const it = S.items.get(id);
  if (it) await removeItem(it); else { try { await refs.clips().doc(id).delete(); } catch {} }
  toast('보낸 것을 거뒀어요');
}

/* ---------- reading the device clipboard (web) ---------- */
async function readWebClipboard() {
  if (!navigator.clipboard?.read) throw new Error('nope');
  const items = await navigator.clipboard.read();
  const out = { files: [], text: '', html: '' };
  for (const it of items) {
    const img = it.types.find(t => /^image\//.test(t));
    if (img) { const b = await it.getType(img); out.files.push(normFile(b, `image.${img.split('/')[1].replace('jpeg', 'jpg')}`)); }
    if (it.types.includes('text/plain')) out.text = await (await it.getType('text/plain')).text();
    if (it.types.includes('text/html')) out.html = await (await it.getType('text/html')).text();
  }
  if (out.text.trim() && !isBareUrl(out.text)) out.files = [];
  if (out.files.length) { out.text = ''; out.html = ''; }
  return out;
}
const isBareUrl = t => /^\s*\S+:\/\/\S+\s*$/.test(t || '');
function fromDataTransfer(dt) {
  const out = { files: [], text: '', html: '' };
  if (!dt) return out;
  out.text = dt.getData('text/plain') || '';
  out.html = dt.getData('text/html') || '';
  const files = [...(dt.files || [])];
  if (files.length) out.files = files.map(f => normFile(f, f.name && f.name !== 'image.png' ? f.name : (f.name || `image.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`)));
  if (out.text.trim() && out.files.length && out.files.every(f => isImgType(f.type)) && !isBareUrl(out.text)) out.files = [];
  if (out.files.length) { out.text = ''; out.html = ''; }
  if (!out.text && !out.files.length) { const u = dt.getData('text/uri-list'); if (u) out.text = u.split(/\r?\n/).filter(l => l && !l.startsWith('#')).join('\n'); }
  return out;
}

/* ---------- receiving ---------- */
async function getBlob(id) {
  const r = await fetch('/_blob/' + id, { credentials: 'same-origin' });
  if (!r.ok) throw Object.assign(new Error(r.status === 404 ? '서버에서 지워진 파일이에요' : '파일을 받지 못했어요'), { code: 'fetch_' + r.status });
  return r;
}
async function eachChunk(f, cb, onProg) {
  if (f.inline != null) { const b = b64ToBytes(f.inline); await cb(b); onProg?.(b.length); return; }
  if (!f.parts?.length) throw new Error(f.size ? '서버에서 지워진 파일이에요' : '빈 파일이에요');
  if (f.enc === 'raw') { const r = await getBlob(f.parts[0]); const b = new Uint8Array(await r.arrayBuffer()); await cb(b); onProg?.(b.length); return; }
  let done = 0;
  for (const id of f.parts) { const r = await getBlob(id); const b = b64ToBytes((await r.text()).trim()); await cb(b); done += b.length; onProg?.(done); }
}
async function fileBlob(f, onProg) {
  const chunks = []; await eachChunk(f, b => { chunks.push(b); }, onProg);
  return new Blob(chunks, { type: f.type || 'application/octet-stream' });
}
async function itemText(it) {
  let text = it.text ?? '', html = it.html ?? '';
  if (it.textAsset) text = await (await getBlob(it.textAsset)).text();
  if (it.htmlAsset) html = await (await getBlob(it.htmlAsset)).text();
  return { text, html };
}
function payloadOf(it) {
  const key = it.id + ':' + (it.files || []).map(f => f.parts?.length || 0).join(',');
  let p = S.cache.get(key);
  if (!p) {
    p = (async () => {
      if (it.kind === 'text') return itemText(it);
      const blobs = [];
      for (let i = 0; i < it.files.length; i++) blobs.push(await fileBlob(it.files[i], n => setRecv(it.id, n, it.size)));
      setRecv(it.id, null);
      return { blobs };
    })();
    p.catch(() => S.cache.delete(key));
    S.cache.set(key, p);
    if (S.cache.size > 6) S.cache.delete(S.cache.keys().next().value);
  }
  return p;
}
function setRecv(id, n, total) {
  const had = S.recv.has(id);
  if (n == null) { S.recv.delete(id); if (had && $('#slip').dataset.id === id) renderSlip(); return; }
  S.recv.set(id, { done: n, total });
  const bar = document.querySelector(`[data-recv="${id}"] i`);
  if (bar) bar.style.width = `${Math.min(100, n / Math.max(1, total) * 100)}%`;
  else if (!had && $('#slip').dataset.id === id) renderSlip();
}

async function clipWrite(types, textFallback) {
  let err;
  if (window.ClipboardItem && navigator.clipboard?.write) {
    try { await navigator.clipboard.write([new ClipboardItem(types)]); return; } catch (e) { err = e; }
  }
  if (textFallback) {
    const t = await textFallback();
    try { await navigator.clipboard.writeText(t); return; } catch (e) { err = e; }
    if (legacyCopy(t)) return;
  }
  throw err || new Error('복사하지 못했어요');
}
function legacyCopy(t) {
  const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch {}
  ta.remove(); return ok;
}
/* must be called straight from a click */
function copyItem(it) {
  if (S.win?.ready) return winApply(it, { manual: true }).then(() => afterReceived(it, 'copy'));
  const data = payloadOf(it);
  let p;
  if (it.kind === 'text' && !navigator.clipboard && it.text != null && !it.textAsset) {
    if (legacyCopy(it.text)) { toast('복사했어요. 붙여넣기 하면 돼요'); afterReceived(it, 'copy'); return Promise.resolve(); }
  }
  if (it.kind === 'text') {
    const types = { 'text/plain': data.then(d => new Blob([d.text], { type: 'text/plain' })) };
    if (it.html || it.htmlAsset) types['text/html'] = data.then(d => new Blob([d.html || esc(d.text)], { type: 'text/html' }));
    p = clipWrite(types, () => data.then(d => d.text));
  } else if (it.kind === 'image') {
    if (!window.isSecureContext && !navigator.clipboard) { toast('이 연결에서는 사진을 바로 복사할 수 없어요. 사진을 길게 눌러 복사하거나 저장을 누르세요', null, 6000); return Promise.resolve(); }
    p = clipWrite({ 'image/png': data.then(d => toPng(d.blobs[0])) });
  } else return saveItem(it);
  return p.then(() => {
    S.lastKey = it.kind === 'text' ? '' : S.lastKey;
    toast(it.kind === 'image' ? '사진을 복사했어요. 붙여넣기 하면 돼요' : '복사했어요. 붙여넣기 하면 돼요');
    afterReceived(it, 'copy');
  }, e => toast(errMsg(e)));
}
async function zipBlobs(list) {
  await loadZip();
  const z = new window.JSZip(); const used = new Set();
  for (const { name, blob } of list) { let n = name, k = 2; while (used.has(n)) n = name.replace(/(\.[^.]+)?$/, ` (${k++})$1`); used.add(n); z.file(n, blob); }
  return z.generateAsync({ type: 'blob', compression: 'STORE' });
}
let zipLoad;
function loadZip() {
  return zipLoad ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/jszip.min.js'; s.onload = res; s.onerror = () => rej(new Error('압축 도구를 불러오지 못했어요')); document.head.appendChild(s); });
}
async function saveItem(it, index = -1) {
  try {
    if (S.win?.ready && it.kind !== 'text') {
      const paths = await winSaveFiles(it, index);
      await desktop().shell.showItemInFolder(paths[0]).catch(() => {});
      toast(`${paths.length > 1 ? `파일 ${paths.length}개를` : '파일을'} 저장했어요`); afterReceived(it, 'save'); return;
    }
    if (!S.downloads) { toast('이 화면에서는 저장할 수 없어요'); return; }
    let name, data;
    if (it.kind === 'text') {
      const d = await payloadOf(it); name = `건네기-${new Date(it.t).toISOString().slice(0, 10)}.txt`; data = d.text;
    } else {
      const d = await payloadOf(it);
      const list = it.files.map((f, i) => ({ name: f.name, blob: d.blobs[i] })).filter((_, i) => index < 0 || i === index);
      if (list.length === 1 && DL_EXT.has(extOf(list[0].name))) { name = list[0].name; data = list[0].blob; }
      else if (list.length === 1) { name = list[0].name + '.zip'; data = await zipBlobs(list); }
      else { name = `건네기-파일-${list.length}개.zip`; data = await zipBlobs(list); }
    }
    await S.downloads.save({ filename: name, data });
    toast('저장했어요'); afterReceived(it, 'save');
  } catch (e) { toast(errMsg(e)); }
}
/* after a device actually took the item: quiet items vanish, big uploads leave the server */
async function afterReceived(it, how) {
  if (it.from === S.dev.id) return;
  const cur = S.items.get(it.id) || it;
  try {
    if (cur.quiet) { await removeItem(cur, { silent: true }); return; }
    const big = (cur.files || []).some(f => f.parts?.length && (f.size > 20 * MiB));
    if (big && S.settings.purgeBig && (how === 'save' || how === 'auto') && !cur.purged) {
      const ids = (cur.files || []).flatMap(f => f.parts || []);
      const files = cur.files.map(f => ({ ...f, parts: [] }));
      await retry(() => refs.clips().doc(cur.id).update({ purged: true, files, got: { [S.dev.id]: Date.now() } }));
      for (const id of ids) await S.assets?.delete(id).catch(() => {});
    }
  } catch {}
}
async function removeItem(it, { silent = false } = {}) {
  const ids = [it.textAsset, it.htmlAsset, ...(it.files || []).flatMap(f => f.parts || [])].filter(Boolean);
  try {
    await retry(() => refs.clips().doc(it.id).delete());
    for (const id of ids) await S.assets?.delete(id).catch(() => {});
    S.items.delete(it.id); S.order = S.order.filter(x => x !== it.id);
    renderAll();
  } catch (e) { if (!silent) toast(errMsg(e)); }
}

/* ---------- db wiring ---------- */
let clipsUnsub = null, firstTimer = 0, quietTouched = false;
function ingest(docs, fromCache) {
  const next = new Map();
  for (const d of docs) { if (!d.exists) continue; const v = d.data(); if (!v || typeof v !== 'object') continue; next.set(d.id, { ...v, id: d.id }); }
  S.items = next;
  S.order = [...next.values()].sort((a, b) => (b.t || 0) - (a.t || 0)).map(x => x.id);
  if (!fromCache) { S.loaded = true; setConn('live'); clearTimeout(firstTimer); }
  processIncoming();
  renderAll();
}
function forMe(it) { return it.from !== S.dev.id && (!it.to || it.to === S.dev.id); }
function processIncoming() {
  for (const id of S.order) {
    const it = S.items.get(id);
    if (!it || it.status !== 'ready' || !forMe(it) || S.seen.has(id)) continue;
    markSeen(id);
    const fresh = (it.t || 0) >= S.appStart - 90e3;
    if (fresh) S.current = null;
    if (fresh && S.win?.ready && S.local.autoClip) {
      winApply(it, { manual: false }).then(() => afterReceived(it, 'auto')).catch(e => winNotify('받은 것을 넣지 못했어요: ' + errMsg(e)));
    } else if (fresh && it.kind !== 'text' && (it.size || 0) <= 30 * MiB) {
      payloadOf(it).catch(() => {});
    }
  }
}
function startDb() {
  firstTimer = setTimeout(() => { if (!S.loaded) setConn('slow'); }, 10000);
  clipsUnsub = refs.clips().orderBy('t', 'desc').limit(150).onSnapshot(snap => ingest(snap.docs, snap.metadata?.fromCache), e => { setConn(e?.code === 'revoked' ? 'off' : 'bad'); });
  refs.devs().onSnapshot(snap => {
    S.devices = new Map(snap.docs.filter(d => d.exists).map(d => [d.id, { ...d.data(), id: d.id }])); if (pairWatch) pairWatch();
    renderAll();
  }, () => {});
  refs.settings().onSnapshot(d => {
    if (d.exists) { S.settings = sanitizeSettings(d.data()); if (!quietTouched) $('#quiet').checked = S.settings.quietDefault; renderAll(); if ($('#sheet').classList.contains('on')) renderSettings(); }
  }, () => {});
  registerDevice();
  setTimeout(cleanup, 25000); setInterval(cleanup, 3 * 3600e3);
  S.room?.on?.('clip', () => refreshNow());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshNow(); });
  window.addEventListener('focus', () => refreshNow());
}
let lastRefresh = 0;
async function refreshNow() {
  if (!S.db || Date.now() - lastRefresh < 1500) return; lastRefresh = Date.now();
  try { const snap = await refs.clips().orderBy('t', 'desc').limit(150).get(); ingest(snap.docs, false); } catch {}
}
async function registerDevice() {
  try { await refs.devs().doc(S.dev.id).set({ name: S.dev.name, plat: S.plat, app: S.app, seen: Date.now(), v: 1 }); } catch {}
}
let setTimer = 0;
function saveSettings() {
  clearTimeout(setTimer);
  setTimer = setTimeout(() => { if (S.db) refs.settings().set({ ...S.settings }).catch(e => toast(errMsg(e))); }, 500);
}
let cleaning = false;
async function cleanup() {
  if (!S.db || cleaning || !S.loaded) return; cleaning = true;
  try {
    const now = Date.now(); const keep = S.settings;
    const list = S.order.map(id => S.items.get(id)).filter(Boolean);
    const unpinned = list.filter(i => !i.pin && i.status !== 'sending');
    const drop = new Set();
    unpinned.forEach((it, i) => { if (i >= keep.keepN || now - (it.t || 0) > keep.keepDays * 864e5) drop.add(it); });
    list.forEach(it => { if (it.status === 'sending' && now - (it.t || 0) > 12 * 3600e3) drop.add(it); if (it.quiet && now - (it.t || 0) > 864e5) drop.add(it); });
    let n = 0;
    for (const it of drop) { if (n++ >= 12) break; await removeItem(it, { silent: true }); await sleep(250); }
  } finally { cleaning = false; }
}
function setConn(s) {
  S.conn = s;
  const el = $('#status'); const map = { wait: ['wait', '연결하는 중'], live: ['live', S.dev.name], slow: ['bad', '연결이 늦어요'], bad: ['bad', '연결이 끊겼어요'], off: ['bad', '연결할 수 없어요'], signedout: ['bad', '로그인이 필요해요'] };
  const [k, label] = map[s] || map.wait;
  el.dataset.s = k; $('#statusText').textContent = label;
  el.title = s === 'live' ? `이 기기: ${S.dev.name}` : label;
}

/* ---------- Windows desktop app ---------- */
const desktop = () => S.desktop;
const PS_CLIP = String.raw`param([string]$Op = 'get')
$ErrorActionPreference = 'Stop'
$dir = $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Write-Result($o) { [IO.File]::WriteAllText((Join-Path $dir 'out.json'), (ConvertTo-Json -InputObject $o -Compress -Depth 4), $utf8) }
# 'HTML Format'은 UTF-8 바이트 그대로 다뤄요 (WinForms는 .NET 4.0 대상 앱에서 ANSI로 바꿔 한글이 깨져요)
$nativeSrc = @'
using System;
using System.Runtime.InteropServices;
public static class GeonnegiClipNative1 {
  [DllImport("user32.dll", SetLastError = true)] static extern bool OpenClipboard(IntPtr h);
  [DllImport("user32.dll")] static extern bool CloseClipboard();
  [DllImport("user32.dll")] static extern IntPtr GetClipboardData(uint f);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern uint RegisterClipboardFormat(string s);
  [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr h);
  [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr h);
  [DllImport("kernel32.dll")] static extern UIntPtr GlobalSize(IntPtr h);
  public static byte[] GetBytes(string format) {
    uint f = RegisterClipboardFormat(format);
    bool open = false;
    for (int i = 0; i < 12 && !open; i++) { open = OpenClipboard(IntPtr.Zero); if (!open) System.Threading.Thread.Sleep(120); }
    if (!open) return null;
    try {
      IntPtr h = GetClipboardData(f); if (h == IntPtr.Zero) return null;
      IntPtr p = GlobalLock(h); if (p == IntPtr.Zero) return null;
      try { int n = (int)GlobalSize(h).ToUInt64(); byte[] b = new byte[n]; Marshal.Copy(p, b, 0, n); return b; }
      finally { GlobalUnlock(h); }
    } finally { CloseClipboard(); }
  }
}
'@
function Get-HtmlUtf8 {
  if (-not ('GeonnegiClipNative1' -as [type])) {
    $dll = Join-Path $dir 'clipnative1.dll'
    if (-not (Test-Path -LiteralPath $dll)) { Add-Type -TypeDefinition $nativeSrc -OutputAssembly $dll -OutputType Library }
    if (-not ('GeonnegiClipNative1' -as [type])) { Add-Type -Path $dll }
  }
  $b = [GeonnegiClipNative1]::GetBytes('HTML Format')
  if ($b -eq $null) { return $null }
  $n = [Array]::IndexOf($b, [byte]0); if ($n -lt 0) { $n = $b.Length }
  return $utf8.GetString($b, 0, $n)
}
function Use-Clipboard([scriptblock]$b) {
  for ($i = 0; $i -lt 12; $i++) { try { return (& $b) } catch { Start-Sleep -Milliseconds 120 } }
  return (& $b)
}
try {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  if ($Op -eq 'get') {
    $r = @{ ok = $true }
    $d = Use-Clipboard { [System.Windows.Forms.Clipboard]::GetDataObject() }
    if ($d -ne $null) {
      if ($d.GetDataPresent('ExcludeClipboardContentFromMonitorProcessing') -or $d.GetDataPresent('Clipboard Viewer Ignore')) { $r.private = $true }
      if ($d.GetDataPresent('FileDrop')) { $r.files = @($d.GetData('FileDrop')) }
      $png = $null
      if ($d.GetDataPresent('PNG')) {
        $s = $d.GetData('PNG')
        if ($s -is [System.IO.Stream]) { $ms = New-Object System.IO.MemoryStream; $s.CopyTo($ms); $png = $ms.ToArray() }
      }
      if ($png -ne $null -and $png.Length -gt 0) { [IO.File]::WriteAllBytes((Join-Path $dir 'out.png'), $png); $r.image = 'out.png' }
      elseif ($d.GetDataPresent('Bitmap')) {
        $img = $d.GetData('Bitmap')
        if ($img -ne $null) { $img.Save((Join-Path $dir 'out.png'), [System.Drawing.Imaging.ImageFormat]::Png); $r.image = 'out.png' }
      }
      if ($d.GetDataPresent('UnicodeText')) {
        $t = [string]$d.GetData('UnicodeText')
        if ($t.Length -gt 0) { [IO.File]::WriteAllText((Join-Path $dir 'out.txt'), $t, $utf8); $r.text = 'out.txt' }
      }
      if ($d.GetDataPresent('HTML Format')) {
        $h = $null
        try { $h = Get-HtmlUtf8 } catch { $h = $null }
        if (-not $h) { $h = Use-Clipboard { [System.Windows.Forms.Clipboard]::GetText([System.Windows.Forms.TextDataFormat]::Html) } }
        if ($h) { [IO.File]::WriteAllText((Join-Path $dir 'out.html'), $h, $utf8); $r.html = 'out.html' }
      }
    }
    Write-Result $r
  } elseif ($Op -eq 'text') {
    $o = New-Object System.Windows.Forms.DataObject
    $o.SetText([IO.File]::ReadAllText((Join-Path $dir 'in.txt'), $utf8), [System.Windows.Forms.TextDataFormat]::UnicodeText)
    $hp = Join-Path $dir 'in.html'
    if (Test-Path -LiteralPath $hp) {
      $hb = [IO.File]::ReadAllBytes($hp)
      $z = New-Object byte[] ($hb.Length + 1); [Array]::Copy($hb, $z, $hb.Length)
      $o.SetData('HTML Format', $false, (New-Object System.IO.MemoryStream (,$z)))
    }
    Use-Clipboard { [System.Windows.Forms.Clipboard]::SetDataObject($o, $true) } | Out-Null
    Write-Result @{ ok = $true }
  } elseif ($Op -eq 'image') {
    $bytes = [IO.File]::ReadAllBytes((Join-Path $dir 'in.png'))
    $img = [System.Drawing.Image]::FromStream([System.IO.MemoryStream]::new($bytes))
    $o = New-Object System.Windows.Forms.DataObject
    $o.SetImage($img)
    if ($bytes.Length -gt 8 -and $bytes[0] -eq 0x89 -and $bytes[1] -eq 0x50) { $o.SetData('PNG', $false, [System.IO.MemoryStream]::new($bytes)) }
    Use-Clipboard { [System.Windows.Forms.Clipboard]::SetDataObject($o, $true) } | Out-Null
    Write-Result @{ ok = $true }
  } elseif ($Op -eq 'files') {
    $c = New-Object System.Collections.Specialized.StringCollection
    foreach ($p in [IO.File]::ReadAllLines((Join-Path $dir 'in.lst'), $utf8)) { if ($p) { [void]$c.Add($p) } }
    $o = New-Object System.Windows.Forms.DataObject
    $o.SetFileDropList($c)
    Use-Clipboard { [System.Windows.Forms.Clipboard]::SetDataObject($o, $true) } | Out-Null
    Write-Result @{ ok = $true }
  } else { Write-Result @{ ok = $false; error = 'unknown op' } }
} catch { Write-Result @{ ok = $false; error = $_.Exception.Message } }
`;
const PS_WATCH = String.raw`$ErrorActionPreference = 'Stop'
Add-Type -Namespace Geonnegi -Name Native -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();'
$last = [Geonnegi.Native]::GetClipboardSequenceNumber()
[Console]::Out.WriteLine("R " + $last); [Console]::Out.Flush()
while ($true) {
  Start-Sleep -Milliseconds 400
  $n = [Geonnegi.Native]::GetClipboardSequenceNumber()
  if ($n -ne $last) { $last = $n; [Console]::Out.WriteLine("C " + $n); [Console]::Out.Flush() }
}
`;
const PERMS = ['full-access', 'shortcuts', 'notifications', 'menu-bar'];
function winPath(...p) { return p.join('\\').replace(/\\{2,}/g, '\\'); }
async function winPrepare() {
  const D = desktop();
  S.win = { ready: false, plat: await D.os.platform().catch(() => ''), perm: {}, ignoreUntil: 0, queue: Promise.resolve(), watcher: null, shortcut: '' };
  drawAppIcon();
  if (S.win.plat !== 'win32') { renderAll(); return; }
  try { S.win.perm = await D.permissions.state(); } catch { S.win.perm = {}; }
  if (S.win.perm['full-access'] === 'granted') await winStart(false);
  renderAll();
}
async function winStart(fromClick) {
  const D = desktop();
  try {
    if (fromClick) S.win.perm = await D.permissions.request(PERMS);
    else S.win.perm = await D.permissions.state();
  } catch (e) { toast(errMsg(e)); }
  if (S.win.perm['full-access'] !== 'granted') {
    if (fromClick) toast(S.win.perm['full-access'] === 'denied' ? '권한을 거절했어요. 설정에서 다시 켤 수 있어요' : '이 앱에서는 PC 권한을 쓸 수 없어요');
    renderAll(); return;
  }
  try {
    const tmp = (await D.os.tmpdir()).replace(/[\\/]+$/, '');
    S.win.dir = winPath(tmp, 'geonnegi');
    await D.fs.mkdir(S.win.dir, { recursive: true });
    await D.fs.writeFile(winPath(S.win.dir, 'clip.ps1'), '﻿' + PS_CLIP, 'utf8');
    await D.fs.writeFile(winPath(S.win.dir, 'watch.ps1'), '﻿' + PS_WATCH, 'utf8');
    S.win.ready = true;
  } catch (e) { toast('PC 연결을 켜지 못했어요: ' + errMsg(e)); renderAll(); return; }
  await winShortcut(fromClick);
  winTray(fromClick);
  winWatch();
  registerDevice();
  renderAll();
}
async function winShortcut(fromClick = true) {
  const D = desktop(); if (!S.win?.ready) return;
  if (S.win.shortcut) { await D.globalShortcut.unregister(S.win.shortcut).catch(() => {}); S.win.shortcut = ''; }
  const st = S.win.perm.shortcuts;
  if (!(st === 'granted' || (fromClick && st === 'prompt'))) return;
  try {
    const ok = await D.globalShortcut.register(S.local.shortcut, () => sendFromSystem('shortcut'));
    if (ok) S.win.shortcut = S.local.shortcut; else toast(`${S.local.shortcut}를 다른 프로그램이 쓰고 있어요. 설정에서 바꿔 주세요`);
  } catch (e) { toast('단축키를 켜지 못했어요: ' + errMsg(e)); }
}
function trayIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  g.fillStyle = '#1b1b1a'; g.strokeStyle = '#1b1b1a'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(4, 3, 16, 21, 3); g.stroke();
  g.beginPath(); g.roundRect(11, 8, 17, 22, 3); g.fill();
  return c.toDataURL('image/png');
}
function winTray(fromClick = true) {
  const D = desktop(); if (!S.win?.ready) return;
  const st = S.win.perm['menu-bar'];
  if (!(st === 'granted' || (fromClick && st === 'prompt'))) return;
  D.tray.set({
    icon: trayIcon(), iconIsTemplate: false, toolTip: `${S.local.shortcut}로 지금 클립보드 보내기`,
    menu: [
      { label: '지금 클립보드 보내기', click: () => sendFromSystem('shortcut') },
      { label: '창 열기', click: () => D.window.show().catch(() => {}) },
      { type: 'separator' },
      { label: '복사하면 자동으로 보내기', type: 'checkbox', checked: !!S.local.autoSend, click: () => { S.local.autoSend = !S.local.autoSend; saveLocal(); winWatch(); winTray(); renderAll(); } },
    ],
  }).catch(() => {});
}
function winWatch() {
  const D = desktop(); if (!S.win?.ready) return;
  if (!S.local.autoSend) { if (S.win.watcher) { S.win.watcher.kill().catch(() => {}); S.win.watcher = null; } return; }
  if (S.win.watcher) return;
  const cp = D.childProcess.spawn('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', 'watch.ps1'], { cwd: S.win.dir });
  S.win.watcher = cp;
  let t = 0, buf = '';
  cp.stdout.on('data', chunk => {
    buf += chunk; const lines = buf.split(/\r?\n/); buf = lines.pop();
    if (lines.some(l => l.startsWith('C '))) { clearTimeout(t); t = setTimeout(() => { if (Date.now() > S.win.ignoreUntil) sendFromSystem('auto'); }, 650); }
  });
  cp.on('exit', () => { if (S.win.watcher === cp) { S.win.watcher = null; if (S.local.autoSend) setTimeout(winWatch, 3000); } });
  cp.on('error', () => { if (S.win.watcher === cp) S.win.watcher = null; });
}
function ps(op) {
  const D = desktop();
  const run = async () => {
    await D.fs.rm(winPath(S.win.dir, 'out.json'), { force: true }).catch(() => {});
    const r = await D.childProcess.exec(`powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -STA -File clip.ps1 -Op ${op}`, { cwd: S.win.dir, timeout: 30000 });
    let out;
    try { out = JSON.parse((await D.fs.readFile(winPath(S.win.dir, 'out.json'), 'utf8')).replace(/^﻿/, '')); }
    catch { throw new Error((r.stderr || '클립보드를 읽지 못했어요').trim().slice(0, 200)); }
    if (!out.ok) throw new Error(out.error || '클립보드 작업이 실패했어요');
    return out;
  };
  const p = S.win.queue.then(run, run); S.win.queue = p.catch(() => {}); return p;
}
async function winSet(op, files) {
  const D = desktop();
  for (const n of ['in.txt', 'in.html', 'in.png', 'in.lst']) await D.fs.rm(winPath(S.win.dir, n), { force: true }).catch(() => {});
  for (const [n, data, e] of files) await D.fs.writeFile(winPath(S.win.dir, n), data, e);
  S.win.ignoreUntil = Date.now() + 2500;
  await ps(op);
  S.win.ignoreUntil = Date.now() + 2000;
}
async function uniquePath(dir, name) {
  const D = desktop(); const safe = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '') || 'file';
  let p = winPath(dir, safe), k = 2;
  while (await D.fs.exists(p)) { p = winPath(dir, safe.replace(/(\.[^.]+)?$/, ` (${k++})$1`)); }
  return p;
}
async function winSaveFiles(it, index = -1) {
  const D = desktop();
  const dir = S.local.saveDir || LDEF.saveDir;
  await D.fs.mkdir(dir, { recursive: true });
  const out = [];
  for (let i = 0; i < it.files.length; i++) {
    if (index >= 0 && i !== index) continue;
    const f = it.files[i];
    const p = await uniquePath(dir, f.name);
    let first = true;
    await eachChunk(f, async b => { if (first) { await D.fs.writeFile(p, b); first = false; } else await D.fs.appendFile(p, b); }, n => setRecv(it.id, n, it.size));
    if (first) await D.fs.writeFile(p, new Uint8Array(0));
    out.push(await D.fs.realpath(p).catch(() => p));
  }
  setRecv(it.id, null);
  return out;
}
async function winApply(it, { manual }) {
  const D = desktop();
  if (it.kind === 'text') {
    const d = await payloadOf(it);
    const files = [['in.txt', d.text, 'utf8']];
    if (d.html) files.push(['in.html', cfHtml(d.html), 'utf8']);
    await winSet('text', files);
    S.lastKey = 't:' + fnv(d.text);
    const note = `${it.fromName || '다른 기기'}에서 받은 글을 클립보드에 넣었어요`;
    if (!manual) winNotify(`${note} · ${d.text.slice(0, 80)}`); else toast('클립보드에 넣었어요. Ctrl+V로 붙여넣기 하면 돼요');
  } else if (it.kind === 'image') {
    const d = await payloadOf(it);
    const png = await toPng(d.blobs[0]);
    await winSet('image', [['in.png', new Uint8Array(await png.arrayBuffer())]]);
    if (!manual) winNotify(`${it.fromName || '다른 기기'}에서 받은 사진을 클립보드에 넣었어요`); else toast('사진을 클립보드에 넣었어요. Ctrl+V로 붙여넣기 하면 돼요');
  } else {
    const paths = await winSaveFiles(it);
    await winSet('files', [['in.lst', paths.join('\r\n'), 'utf8']]);
    S.lastKey = 'f:' + it.files.map(f => f.name + f.size).join('|');
    const msg = `${it.fromName || '다른 기기'}에서 파일 ${paths.length}개를 받았어요 · 탐색기에서 Ctrl+V로 붙여넣을 수 있어요`;
    if (!manual) winNotify(msg); else toast('파일을 저장하고 클립보드에 넣었어요');
  }
  S.win.lastApplied = it.id; renderSlip();
}
function winNotify(body) {
  if (!S.win?.ready || !S.local.notify || S.win.perm.notifications !== 'granted') return;
  desktop().notification.show({ body: String(body).slice(0, 290) }).catch(() => {});
}
async function readPaths(paths) {
  const D = desktop(); const out = [];
  for (const p of paths) {
    const name = p.split(/[\\/]/).filter(Boolean).pop() || 'file';
    const st = await D.fs.stat(p);
    if (st.isDirectory) {
      await loadZip(); const z = new window.JSZip(); let total = 0;
      const walk = async (dir, rel) => {
        for (const e of await D.fs.readdir(dir)) {
          const full = winPath(dir, e.name);
          if (e.isDirectory) await walk(full, rel + e.name + '/');
          else if (e.isFile) { const b = await D.fs.readFile(full); total += b.length; if (total > S.settings.maxMB * MiB) throw new Error('폴더가 너무 커요'); z.file(rel + e.name, b); }
        }
      };
      await walk(p, '');
      const blob = await z.generateAsync({ type: 'blob', compression: 'STORE' });
      out.push(normFile(blob, name + '.zip'));
    } else {
      if (st.size > S.settings.maxMB * MiB) throw new Error(`${name}: 너무 큰 파일이에요`);
      let b;
      try { b = await D.fs.readFile(p); } catch (e) { if (String(e.message).startsWith('EFBIG')) throw new Error(`${name}: 앱이 한 번에 읽기엔 너무 커요. 창에 끌어다 놓아 보내 주세요`); throw e; }
      out.push(normFile(new Blob([b], { type: EXT_MIME[extOf(name)] || '' }), name));
    }
  }
  return out;
}
let sysBusy = false;
async function sendFromSystem(source) {
  if (!S.win?.ready || sysBusy) return; sysBusy = true;
  const D = desktop();
  try {
    const r = await ps('get');
    if (source === 'auto' && r.private) return;
    if (r.files?.length) {
      const key = 'f:' + r.files.join('|');
      if (source === 'auto' && key === S.win.lastFilesKey) return;
      const files = await readPaths(r.files); S.win.lastFilesKey = key;
      if (source === 'auto' && S.lastKey === 'f:' + files.map(f => f.name + f.size).join('|')) return;
      await send({ files }, { source }); return;
    }
    const text = r.text ? (await D.fs.readFile(winPath(S.win.dir, 'out.txt'), 'utf8')).replace(/^﻿/, '') : '';
    if (text.trim()) {
      if (source === 'auto' && S.lastKey === 't:' + fnv(text)) return;
      const html = r.html ? fragmentOf((await D.fs.readFile(winPath(S.win.dir, 'out.html'), 'utf8'))) : '';
      await send({ text, html }, { source }); return;
    }
    if (r.image) {
      const b = await D.fs.readFile(winPath(S.win.dir, 'out.png'));
      const key = 'i:' + b.length;
      if (source === 'auto' && S.lastKey === key) return;
      S.lastKey = key;
      await send({ files: [normFile(new Blob([b], { type: 'image/png' }), `캡처 ${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.png`)] }, { source }); return;
    }
    if (source !== 'auto') { toast('클립보드가 비어 있어요'); winNotify('클립보드가 비어 있어요'); }
  } catch (e) {
    if (source !== 'auto') { toast(errMsg(e)); winNotify('보내지 못했어요: ' + errMsg(e)); }
  } finally { sysBusy = false; }
}
function drawAppIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#1b1b1a'; g.beginPath(); g.roundRect(0, 0, 256, 256, 56); g.fill();
  g.strokeStyle = '#ececea'; g.lineWidth = 12; g.lineJoin = 'round';
  g.beginPath(); g.roundRect(52, 44, 104, 132, 16); g.stroke();
  g.fillStyle = '#ececea'; g.beginPath(); g.roundRect(100, 84, 104, 132, 16); g.fill();
  g.fillStyle = '#8ea6ff'; g.fillRect(120, 120, 64, 8); g.fillRect(120, 144, 64, 8); g.fillRect(120, 168, 40, 8);
  desktop()?.app?.dock?.setIcon(c.toDataURL('image/png')).catch(() => {});
}

/* ---------- render ---------- */
function kindIcon(it) { return it.kind === 'text' ? 'text' : it.kind === 'image' ? 'image' : (it.files?.length > 1 ? 'files' : 'file'); }
function thumbUrl(it) {
  const f = it.files?.[0]; if (!f?.thumb) return '';
  let u = S.urls.get(it.id);
  if (!u) { try { u = URL.createObjectURL(new Blob([b64ToBytes(f.thumb)], { type: 'image/jpeg' })); S.urls.set(it.id, u); } catch { return ''; } }
  return u;
}
function routeHtml(it) {
  const from = it.from === S.dev.id ? '이 기기' : (it.fromName || '다른 기기');
  const to = it.to ? devName(it.to) : (it.from === S.dev.id ? '모든 기기' : '이 기기');
  return `<b>${esc(from)}</b> <i>→</i> ${esc(to)}`;
}
function metaLine(it) {
  const bits = [ago(it.t || 0)];
  if (it.kind === 'text') bits.push(`${(it.chars ?? it.preview?.length ?? 0).toLocaleString()}자`);
  else bits.push(sizeLabel(it.size));
  return bits.join(' · ');
}
function slipItem() {
  const cands = S.order.map(id => S.items.get(id)).filter(it => it && forMe(it) && !S.dismissed.has(it.id) && (it.status === 'ready' || it.status === 'sending'));
  return cands[0] || null;
}
function renderSlip() {
  const el = $('#slip');
  let slipText = null;
  const it = (S.current && S.items.get(S.current)) || slipItem();
  if (!it) {
    el.className = 'slip'; delete el.dataset.id;
    el.innerHTML = `<div class="slip-head"><span class="route">받은 것</span></div><div class="perf"></div><div class="slip-empty">
      <svg class="sheets" viewBox="0 0 72 56" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="2" y="2" width="40" height="50" rx="4"/><rect x="26" y="6" width="40" height="48" rx="4" fill="var(--surface)"/><path d="M34 20h24M34 28h24M34 36h14" stroke-linecap="round"/></svg>
      <p>${S.loaded ? '다른 기기에서 보낸 것이 여기에 크게 떠요' : '불러오는 중'}</p></div>`;
    return;
  }
  const fresh = !S.dismissed.has(it.id) && Date.now() - (it.t || 0) < 10 * 60e3;
  el.className = 'slip' + (fresh && it.from !== S.dev.id ? ' fresh' : '');
  const head = `<div class="slip-head"><span class="route">${routeHtml(it)} · ${esc(metaLine(it))}</span>
    <button class="btn icon${it.pin ? ' on' : ''}" data-a="pin" aria-pressed="${!!it.pin}" aria-label="${it.pin ? '고정 풀기' : '고정'}" title="${it.pin ? '고정 풀기' : '고정 (자동으로 지우지 않아요)'}">${icon('pin')}</button>
    <button class="btn icon" data-a="del" aria-label="지우기" title="지우기">${icon('trash')}</button>
    <button class="btn icon" data-a="dismiss" aria-label="닫기" title="닫기">${icon('x')}</button></div><div class="perf"></div>`;
  let body = '', foot = '';
  const recv = S.recv.get(it.id);
  if (it.status === 'sending') {
    body = `<div class="slip-body"><div class="slip-note">${esc(it.preview || '')} · 보내는 중</div></div>`;
  } else if (it.kind === 'text') {
    const full = it.text != null && !it.textAsset;
    const t = full ? it.text : (it.preview || '');
    const long = t.split('\n').length > 12 || t.length > 900;
    body = `<div class="slip-body"><p class="slip-text${long ? ' clip' : ''}" id="slipText"></p>${long || !full ? `<button class="btn line slip-more" data-a="more">${full ? '전체 보기' : '전체 불러오기'}</button>` : ''}</div>`;
    const url = /^https:\/\/\S+$/.test((it.text || '').trim()) ? it.text.trim() : '';
    foot = `<button class="btn primary big" data-a="copy">${icon('copy')}복사</button>${url ? `<a class="btn line big" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${icon('link')}열기</a>` : ''}<button class="btn line big" data-a="save">${icon('save')}텍스트 파일로</button>`;
    slipText = t;
  } else if (it.kind === 'image') {
    const f = it.files[0];
    const src = f.enc === 'raw' && f.parts?.[0] ? '/_blob/' + f.parts[0] : thumbUrl(it);
    body = `<div class="slip-body"><div class="slip-img">${src ? `<img alt="${esc(f.name)}" src="${esc(src)}" id="slipImg">` : icon('image')}</div></div>`;
    foot = it.purged ? `<span class="slip-note">${icon('check')}받은 기기에 저장했고 서버에서는 지웠어요</span>` :
      `<button class="btn primary big" data-a="copy">${icon('copy')}복사</button><button class="btn line big" data-a="save">${icon('save')}저장</button>`;
    // 작은 미리보기 대신 원래 사진으로 (복사도 빨라져요). 아주 큰 사진은 누를 때 받아요
    if (src && f.enc !== 'raw' && !it.purged && (f.size || 0) <= 15 * 1048576) payloadOf(it).then(d => { const im = $('#slipImg'); if (im && $('#slip').dataset.id === it.id) { const u = URL.createObjectURL(d.blobs[0]); im.src = u; setTimeout(() => URL.revokeObjectURL(u), 60000); } }).catch(() => {});
  } else {
    body = `<div class="slip-body"><ul class="files">${it.files.map((f, i) => `<li>${icon('file')}<span class="fname" title="${esc(f.name)}">${esc(f.name)}</span><span class="fsize">${sizeLabel(f.size)}</span>${it.purged ? '<span></span>' : `<button class="btn icon" data-a="savei" data-i="${i}" aria-label="${esc(f.name)} 저장" title="저장">${icon('save')}</button>`}</li>`).join('')}</ul></div>`;
    foot = it.purged ? `<span class="slip-note">${icon('check')}받은 기기에 저장했고 서버에서는 지웠어요</span>` :
      `<button class="btn primary big" data-a="save">${icon('save')}${it.files.length > 1 ? (S.win?.ready ? '모두 저장' : 'zip으로 모두 저장') : '저장'}</button>`;
  }
  const note = S.win?.lastApplied === it.id ? `<span class="slip-note">${icon('check')}클립보드에 넣었어요 · Ctrl+V</span>` : '';
  const bar = recv ? `<div class="slip-body" style="padding-top:0"><div class="bar" data-recv="${esc(it.id)}"><i style="width:${Math.min(100, recv.done / Math.max(1, recv.total) * 100)}%"></i></div></div>` : '';
  el.innerHTML = head + body + bar + `<div class="slip-foot">${foot}${note}</div>`;
  el.dataset.id = it.id;
  if (slipText != null) $('#slipText').textContent = slipText;
}
function renderSend() {
  const ready = !!(S.db && S.uid);
  const others = otherDevices();
  $('#sendClip').innerHTML = `${icon('clip')}${S.win?.ready ? 'PC 클립보드 보내기' : '클립보드 보내기'}`;
  $('#pickFiles').innerHTML = `${icon('files')}${isPad() ? '사진·파일' : '파일 고르기'}`;
  $('#sendText').innerHTML = `${icon('send')}보내기`;
  $('#sendText').hidden = !$('#compose').value.trim();
  for (const b of ['#sendClip', '#pickFiles', '#sendText']) $(b).disabled = !ready || !!S.sending;
  const to = S.local.to && S.devices.has(S.local.to) ? S.local.to : '';
  $('#sendRoute').innerHTML = `<b>이 기기</b> <i>→</i> ${esc(to ? devName(to) : (others.length === 1 ? others[0].name : others.length ? '모든 기기' : '아직 다른 기기 없음'))}`;
  $('#toWrap').hidden = others.length < 2;
  if (others.length >= 2) $('#toSel').innerHTML = `<option value="">모든 기기</option>${others.map(d => `<option value="${esc(d.id)}"${d.id === to ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}`;
  const sc = S.local.shortcut.split('+').map(k => `<span class="kbd">${esc(k)}</span>`).join('');
  let hint = '';
  if (S.win?.ready) hint = `${sc} 누르면 지금 복사한 것을 바로 보내요${S.local.autoSend ? ' · 복사하면 자동으로 보내는 중' : ''}`;
  else if (isPad()) hint = !canReadClip() ? '복사한 뒤 위 칸을 <b style="font-weight:500">길게 눌러 붙여넣기</b> 하면 바로 보내져요'
    : S.plat === 'android' ? '복사한 뒤 <b style="font-weight:500">클립보드 보내기</b>를 누르면 바로 보내져요. 처음 한 번은 <b style="font-weight:500">허용</b>을 눌러요'
    : '복사한 뒤 <b style="font-weight:500">클립보드 보내기</b>를 누르고 뜨는 <b style="font-weight:500">붙여넣기</b>를 누르면 돼요';
  else if (S.installState === 'available') hint = 'PC 앱으로 설치하면 단축키로 바로 보내고, 받은 것은 자동으로 클립보드에 들어가요 · <button class="btn line" data-a="install" style="height:28px">PC 앱으로 설치</button>';
  else hint = `<span class="kbd">${S.plat === 'mac' ? '⌘' : 'Ctrl'}</span><span class="kbd">V</span> 이 화면에서 붙여넣으면 바로 보내져요 · 파일은 끌어다 놓아도 돼요`;
  $('#sendHint').innerHTML = hint;
  $('#winSetup').hidden = !(S.app && S.win && S.win.plat === 'win32' && !S.win.ready);
}
function renderProgress() {
  const el = $('#progress'); const s = S.sending;
  if (!s) { el.hidden = true; el.innerHTML = ''; renderSendButtons(); return; }
  el.hidden = false;
  const pct = Math.min(100, s.done / s.total * 100);
  el.innerHTML = `<div class="progress-row"><span class="grow" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.label || '보내는 중')}</span><span class="mono">${sizeLabel(s.done)} / ${sizeLabel(s.total)}</span><button class="btn icon" id="cancelSend" aria-label="보내기 멈추기" title="멈추기">${icon('stop')}</button></div><div class="bar"><i style="width:${pct}%"></i></div>`;
  $('#cancelSend').onclick = () => { s.cancel = true; };
  renderSendButtons();
}
function renderSendButtons() { for (const b of ['#sendClip', '#pickFiles', '#sendText']) $(b).disabled = !(S.db && S.uid) || !!S.sending; }
function visibleItems() {
  const q = S.filter.trim().toLowerCase();
  return S.order.map(id => S.items.get(id)).filter(it => it && !(it.quiet && it.from !== S.dev.id) && (!q || (it.preview || '').toLowerCase().includes(q) || (it.text || '').toLowerCase().includes(q) || (it.files || []).some(f => f.name.toLowerCase().includes(q))));
}
function renderHistory() {
  const list = visibleItems();
  const curId = $('#slip').dataset.id;
  $('#rows').innerHTML = list.length ? list.map(it => {
    const th = it.kind === 'image' ? thumbUrl(it) : '';
    const canCopy = it.status === 'ready' && !it.purged && it.kind !== 'files';
    const canSave = it.status === 'ready' && !it.purged;
    const pv = it.status === 'sending' ? `${it.preview || ''} · 보내는 중` : (it.preview || (it.kind === 'image' ? '사진' : ''));
    return `<li class="row" data-id="${esc(it.id)}"${it.id === curId ? ' aria-current="true"' : ''}>
      <span class="kind">${th ? `<img alt="" src="${esc(th)}">` : icon(kindIcon(it))}</span>
      <span class="txt"><span class="pv">${esc(pv)}</span><span class="meta">${it.pin ? `<span class="pin">고정 · </span>` : ''}${routeHtml(it).replace(/<\/?(b|i)>/g, '')} · ${esc(metaLine(it))}${it.quiet ? ' · 기록 없이' : ''}${it.purged ? ' · 서버에서 지움' : ''}</span></span>
      <span class="acts">
        ${canCopy ? `<button class="btn" data-a="copy" aria-label="복사" title="복사">${icon('copy')}</button>` : ''}
        ${canSave ? `<button class="btn${canCopy ? ' sec' : ''}" data-a="save" aria-label="저장" title="저장">${icon('save')}</button>` : ''}
        <button class="btn sec${it.pin ? ' on' : ''}" data-a="pin" aria-label="${it.pin ? '고정 풀기' : '고정'}" title="${it.pin ? '고정 풀기' : '고정 (자동으로 지우지 않아요)'}" aria-pressed="${!!it.pin}">${icon('pin')}</button>
        <button class="btn sec" data-a="del" aria-label="지우기" title="지우기">${icon('trash')}</button>
      </span></li>`;
  }).join('') : `<li class="empty-rows">${S.filter ? '찾는 기록이 없어요' : S.loaded ? '아직 주고받은 것이 없어요' : '불러오는 중'}</li>`;
  const total = S.order.length;
  $('#histFoot').textContent = total ? `${total}개 · 고정하지 않은 것은 ${S.settings.keepN}개, ${S.settings.keepDays}일까지 남아요` : '';
  $('#clearAll').innerHTML = `${icon('trash')}모두 지우기`;
  $('#clearAll').hidden = !total;
}
function renderAll() {
  const gate = !S.db || !S.uid;
  $('#gate').hidden = !(gate && S.conn === 'signedout');
  $('#main').hidden = gate && S.conn === 'signedout';
  renderSlip(); renderSend(); renderHistory();
}

/* ---------- settings sheet ---------- */
function openSettings() { renderSettings(); $('#sheet').classList.add('on'); $('#scrim').classList.add('on'); $('#sheet').setAttribute('aria-hidden', 'false'); $('#closeSettings').focus(); refreshUsage(); }
function closeSettings() { $('#sheet').classList.remove('on'); $('#scrim').classList.remove('on'); $('#sheet').setAttribute('aria-hidden', 'true'); $('#openSettings').focus(); }
async function refreshUsage() { if (!S.assets) return; try { S.usage = (await S.assets.list()).usage; renderSettings(); } catch {} }
function segHtml(key, opts, cur, scope = 's') { return `<div class="seg full" data-k="${key}" data-scope="${scope}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`; }
function togHtml(key, label, sub, on, scope = 'l') { return `<label class="tog"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><span class="sw"><input type="checkbox" data-k="${key}" data-scope="${scope}"${on ? ' checked' : ''}><span></span></span></label>`; }
function renderSettings() {
  const s = S.settings, l = S.local; const win = S.win?.ready;
  const devs = [...S.devices.values()].sort((a, b) => (b.seen || 0) - (a.seen || 0));
  const u = S.usage;
  $('#settingsBody').innerHTML = `
  <div class="grp"><h3>이 기기</h3>
    <label class="fld"><span>이름</span><input class="txt" id="devName" value="${esc(S.dev.name)}" maxlength="24"><small>다른 기기에서 이 이름으로 보여요</small></label>
    ${S.installState === 'available' ? `<button class="btn line" data-a="install">${icon('monitor')}PC 앱으로 설치</button><small style="color:var(--ink3);font-size:12px">설치하면 단축키로 보내고, 받은 것이 자동으로 클립보드에 들어가요</small>` : ''}
  </div>
  ${S.app && S.win?.plat === 'win32' ? `<div class="grp"><h3>Windows</h3>
    ${win ? `<label class="fld"><span>보내기 단축키</span><select class="txt" id="shortcutSel">${SHORTCUTS.map(k => `<option${k === l.shortcut ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
    ${togHtml('autoClip', '받은 것을 바로 클립보드에 넣기', '끄면 쪽지만 뜨고 복사는 직접 눌러요', l.autoClip)}
    ${togHtml('notify', '알림', '보내고 받을 때 Windows 알림을 띄워요', l.notify)}
    ${togHtml('autoSend', '복사하면 자동으로 보내기', '비밀번호 관리자가 숨긴 내용은 보내지 않아요', l.autoSend)}
    <label class="fld"><span>받은 파일 저장 폴더</span><input class="txt" id="saveDir" value="${esc(l.saveDir)}"><small>~ 는 사용자 폴더예요</small></label>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn line" data-a="openDir">${icon('folder')}폴더 열기</button><button class="btn line" data-a="perms">권한 관리</button></div>`
    : `<button class="btn primary" data-a="winStart">권한 허용하고 PC 연결 켜기</button>`}
  </div>` : ''}
  <div class="grp"><h3>보내기</h3>
    <div class="fld"><span>사진 크기</span>${segHtml('imgMax', [[0, '원본'], [2560, '2560px'], [1600, '1600px']], s.imgMax)}<small>줄이면 JPEG로 바꿔서 빨리 보내요</small></div>
    <div class="fld"><span>한 번에 보낼 수 있는 크기</span>${segHtml('maxMB', [[100, '100 MB'], [500, '500 MB'], [1000, '1 GB'], [2000, '2 GB']], s.maxMB)}</div>
    ${togHtml('quietDefault', '기본으로 기록 없이 보내기', '받은 기기가 꺼내면 바로 지워져요', s.quietDefault, 's')}
  </div>
  <div class="grp"><h3>기록</h3>
    <div class="fld"><span>남겨 둘 개수</span>${segHtml('keepN', [[10, '10개'], [30, '30개'], [100, '100개']], s.keepN)}</div>
    <div class="fld"><span>남겨 둘 기간</span>${segHtml('keepDays', [[1, '1일'], [7, '7일'], [30, '30일']], s.keepDays)}<small>고정한 것은 지우지 않아요</small></div>
    ${togHtml('purgeBig', '큰 파일은 받은 뒤 서버에서 지우기', '20 MB가 넘는 파일을 다른 기기가 저장하면 지워요', s.purgeBig, 's')}
    ${u ? `<div class="meter"><span>서버 저장 공간 ${sizeLabel(u.bytes)}${u.maxBytes ? ` / ${sizeLabel(u.maxBytes)}` : ''}</span>${u.maxBytes ? `<div class="bar"><i style="width:${Math.min(100, u.bytes / u.maxBytes * 100)}%"></i></div>` : ''}</div>` : ''}
    <button class="btn line danger" data-a="clearAll">${icon('trash')}모든 기록 지우기</button>
  </div>
  <div class="grp"><h3>연결된 기기</h3>
    <ul class="devs">${devs.length ? devs.map(d => `<li>${icon(PLAT_ICON[d.plat] || 'monitor')}<span>${esc(d.name)}${d.id === S.dev.id ? ' · 이 기기' : ''}<small>${d.app ? '앱 · ' : ''}마지막 접속 ${esc(ago(d.seen || 0))}</small></span>${d.id === S.dev.id ? '<span></span>' : `<button class="btn icon" data-a="forget" data-id="${esc(d.id)}" aria-label="${esc(d.name)} 목록에서 빼기" title="목록에서 빼기">${icon('x')}</button>`}</li>`).join('') : '<li><span></span><span>아직 없어요</span><span></span></li>'}</ul>
    <small style="color:var(--ink3);font-size:12px">같은 계정으로 이 페이지를 연 기기끼리 주고받아요</small>
  </div>
  <div class="grp"><h3>화면</h3>${segHtml('theme', [['system', '시스템'], ['light', '밝게'], ['dark', '어둡게']], l.theme, 'l')}</div>`;
}
function applyTheme() {
  let t = S.local.theme; if (t === 'system') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-mode', t);
}

/* ---------- events ---------- */
function wire() {
  $('#openSettings').innerHTML = icon('settings');
  $('#closeSettings').innerHTML = icon('x');
  $('#searchIcon').outerHTML = icon('search');
  $('#openSettings').onclick = openSettings;
  $('#closeSettings').onclick = closeSettings;
  $('#scrim').onclick = closeSettings;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#sheet').classList.contains('on')) closeSettings(); });
  $('#quiet').checked = S.settings.quietDefault;

  $('#sendClip').onclick = async () => {
    if (S.win?.ready) return sendFromSystem('button');
    try {
      const d = await readWebClipboard();
      if (!d.files.length && !d.text.trim()) { toast('클립보드가 비어 있어요'); return; }
      await send(d, { source: 'button' });
    } catch {
      const c = $('#compose'); c.focus();
      toast(isPad() ? '칸을 길게 누르고 붙여넣기를 누르면 바로 보내져요' : `이 칸에서 ${S.plat === 'mac' ? '⌘' : 'Ctrl'}+V 하면 바로 보내져요`);
    }
  };
  $('#pickFiles').onclick = () => $('#fileInput').click();
  $('#fileInput').onchange = e => { const fs = [...e.target.files].map(f => normFile(f)); e.target.value = ''; if (fs.length) send({ files: fs }, { source: 'pick' }); };
  const compose = $('#compose');
  compose.addEventListener('input', () => { $('#sendText').hidden = !compose.value.trim(); });
  compose.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $('#sendText').click(); } });
  $('#sendText').onclick = () => { const t = compose.value; if (t.trim()) send({ text: t }, { source: 'compose', clearCompose: true }); };
  document.addEventListener('paste', e => {
    const tg = e.target;
    if ($('#sheet').contains(tg) || tg === $('#search')) return;
    if (tg === compose && compose.value.trim()) return;
    const d = fromDataTransfer(e.clipboardData);
    if (!d.files.length && !d.text.trim()) return;
    e.preventDefault();
    send(d, { source: 'paste' });
    compose.blur();
  });
  // drag and drop
  let dragN = 0;
  const hasFiles = e => [...(e.dataTransfer?.types || [])].some(t => t === 'Files' || t === 'text/plain' || t === 'text/uri-list');
  window.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); dragN++; $('#drop').classList.add('on'); });
  window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('dragleave', () => { dragN = Math.max(0, dragN - 1); if (!dragN) $('#drop').classList.remove('on'); });
  window.addEventListener('drop', e => {
    dragN = 0; $('#drop').classList.remove('on');
    if (!hasFiles(e)) return; e.preventDefault();
    const d = fromDataTransfer(e.dataTransfer); if (d.files.length || d.text.trim()) send(d, { source: 'drop' });
  });
  $('#quiet').addEventListener('change', () => { quietTouched = true; });
  $('#toSel').onchange = e => { S.local.to = e.target.value; saveLocal(); renderSend(); };
  $('#search').addEventListener('input', e => { S.filter = e.target.value; renderHistory(); });
  $('#winStartBtn').onclick = () => winStart(true);

  // slip + rows actions
  $('#slip').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const it = S.items.get($('#slip').dataset.id); if (!it && b.dataset.a !== 'install') return;
    const a = b.dataset.a;
    if (a === 'copy') copyItem(it);
    else if (a === 'save') saveItem(it);
    else if (a === 'savei') saveItem(it, +b.dataset.i);
    else if (a === 'dismiss') { dismiss(it.id); if (S.current === it.id) S.current = null; renderAll(); }
    else if (a === 'pin') refs.clips().doc(it.id).update({ pin: !it.pin }).catch(err => toast(errMsg(err)));
    else if (a === 'del') { if (S.current === it.id) S.current = null; removeItem(it).then(() => toast('지웠어요')); }
    else if (a === 'more') {
      const p = $('#slipText');
      if (it.textAsset || it.text == null) { b.disabled = true; itemText(it).then(d => { p.textContent = d.text; p.classList.remove('clip'); p.classList.add('open'); b.remove(); }).catch(err => { b.disabled = false; toast(errMsg(err)); }); }
      else { const open = p.classList.toggle('open'); p.classList.toggle('clip', !open); b.textContent = open ? '접기' : '전체 보기'; }
    }
  });
  $('#rows').addEventListener('click', e => {
    const row = e.target.closest('.row'); if (!row) return;
    const it = S.items.get(row.dataset.id); if (!it) return;
    const b = e.target.closest('[data-a]');
    if (!b) { S.current = it.id; S.dismissed.delete(it.id); renderAll(); if (matchMedia('(max-width:920px)').matches) $('#slip').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const a = b.dataset.a;
    if (a === 'copy') copyItem(it);
    else if (a === 'save') saveItem(it);
    else if (a === 'pin') refs.clips().doc(it.id).update({ pin: !it.pin }).catch(err => toast(errMsg(err)));
    else if (a === 'del') removeItem(it).then(() => toast('지웠어요'));
  });
  $('#clearAll').onclick = clearAllAsk;
  document.addEventListener('click', e => { const b = e.target.closest('[data-a=install]'); if (b) installApp(); });

  // settings
  $('#settingsBody').addEventListener('click', e => {
    const sb = e.target.closest('.seg button');
    if (sb) {
      const seg = sb.parentElement; const k = seg.dataset.k; const v = isNaN(+sb.dataset.v) ? sb.dataset.v : +sb.dataset.v;
      if (seg.dataset.scope === 'l') { S.local[k] = v; saveLocal(); if (k === 'theme') applyTheme(); }
      else { S.settings = sanitizeSettings({ ...S.settings, [k]: v }); saveSettings(); }
      renderSettings(); renderAll(); return;
    }
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'clearAll') clearAllAsk();
    else if (a === 'forget') refs.devs().doc(b.dataset.id).delete().catch(err => toast(errMsg(err)));
    else if (a === 'openDir') { const D = desktop(); D.fs.mkdir(S.local.saveDir, { recursive: true }).then(() => D.shell.openPath(S.local.saveDir)).catch(err => toast(errMsg(err))); }
    else if (a === 'perms') desktop().permissions.manage().then(() => winStart(false)).catch(err => toast(errMsg(err)));
    else if (a === 'winStart') winStart(true).then(renderSettings);
  });
  $('#settingsBody').addEventListener('change', e => {
    const t = e.target;
    if (t.matches('input[type=checkbox][data-k]')) {
      const k = t.dataset.k;
      if (t.dataset.scope === 'l') { S.local[k] = t.checked; saveLocal(); if (k === 'autoSend') { winWatch(); winTray(); } }
      else { S.settings = sanitizeSettings({ ...S.settings, [k]: t.checked }); saveSettings(); if (k === 'quietDefault') $('#quiet').checked = t.checked; }
      renderAll();
    } else if (t.id === 'devName') {
      const v = t.value.trim().slice(0, 24) || PLAT_NAME[S.plat];
      S.local.name = v; S.dev.name = v; saveLocal(); registerDevice(); setConn(S.conn); renderAll();
    } else if (t.id === 'shortcutSel') { S.local.shortcut = t.value; saveLocal(); winShortcut().then(() => { winTray(); renderAll(); }); }
    else if (t.id === 'saveDir') { S.local.saveDir = t.value.trim() || LDEF.saveDir; saveLocal(); }
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
  setInterval(() => { if (document.visibilityState === 'visible') { renderSlip(); renderHistory(); } }, 60e3);
}
let clearArmed = 0;
function clearAllAsk() {
  if (Date.now() - clearArmed > 4000) { clearArmed = Date.now(); toast('한 번 더 누르면 고정한 것까지 모든 기록을 지워요', { label: '모두 지우기', run: clearAllNow }); return; }
  clearAllNow();
}
async function clearAllNow() {
  clearArmed = 0;
  const all = S.order.map(id => S.items.get(id)).filter(Boolean);
  for (const it of all) await removeItem(it, { silent: true });
  S.current = null; renderAll(); toast(`${all.length}개를 지웠어요`);
}
async function installApp() {
  try { const r = await S.desktop.install.request(); if (r === 'installed') toast('설치를 시작했어요'); else if (r === 'failed') toast('설치하지 못했어요'); } catch (e) { toast(errMsg(e)); }
}

/* ---------- start ---------- */
async function main() {
  wire(); applyTheme(); renderAll();
  const [db, user, assets, downloads, room, desk] = await Promise.all(['db', 'user', 'assets', 'downloads', 'room', 'desktop'].map(use));
  Object.assign(S, { db, user, assets, downloads, room, desktop: desk });
  S.app = !!desk?.fs;
  try { S.uid = (await user?.id?.()) || null; } catch { S.uid = null; }
  if (!S.app) { try { S.installState = (await desk?.install?.state?.()) || 'unavailable'; } catch {} }
  if (S.app) { S.plat = (await desk.os.platform().catch(() => '')) === 'win32' ? 'windows' : S.plat; if (!S.local.name) S.dev.name = PLAT_NAME[S.plat]; }
  if (!db || !S.uid) {
    setConn('signedout');
    $('#gate').innerHTML = `<h2 style="font-size:17px">로그인이 필요해요</h2><p>claude.ai에 로그인한 상태에서 이 페이지를 열면, 같은 계정으로 연 iPad와 PC끼리 바로 주고받을 수 있어요.</p>`;
    renderAll(); return;
  }
  setConn('wait');
  $('#quiet').checked = S.settings.quietDefault;
  startDb();
  if (S.app) await winPrepare();
  renderAll();
}
window.__geonnegi = { S, send, ingest, cfHtml, fragmentOf, fromDataTransfer, sendFromSystem, copyItem, saveItem, removeItem, cleanup, winApply, refreshNow };
/* ================= QR 코드 (바이트 모드 · 오류 정정 M) ================= */
const QR = (() => {
  const ECC = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
  const BLK = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];
  const rawModules = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };
  const dataCw = v => Math.floor(rawModules(v) / 8) - ECC[v] * BLK[v];
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; };
  const rsDiv = deg => { const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1; for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { r[j] = mul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; } root = mul(root, 2); } return r; };
  const rsRem = (data, div) => { const r = div.map(() => 0); for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); } return r; };
  const bit = (x, i) => ((x >>> i) & 1) !== 0;
  function encode(text) {
    const bytes = [...new TextEncoder().encode(text)];
    let v = 1;
    for (; v <= 40; v++) if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= dataCw(v) * 8) break;
    if (v > 40) throw new Error('QR에 담기에 너무 길어요');
    const bits = []; const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    const cap = dataCw(v) * 8;
    put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) put(p, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) { let b = 0; for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k]; data.push(b); }
    // 오류 정정 + 끼워 넣기
    const nb = BLK[v], ecl = ECC[v], raw = Math.floor(rawModules(v) / 8), nShort = nb - raw % nb, shortLen = Math.floor(raw / nb);
    const div = rsDiv(ecl), blocks = []; let k = 0;
    for (let i = 0; i < nb; i++) { const d = data.slice(k, k + shortLen - ecl + (i < nShort ? 0 : 1)); k += d.length; const e = rsRem(d, div); if (i < nShort) d.push(0); blocks.push(d.concat(e)); }
    const cw = []; for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - ecl || j >= nShort) cw.push(b[i]); });
    // 모듈 그리기
    const size = v * 4 + 17, M = [...Array(size)].map(() => Array(size).fill(false)), F = [...Array(size)].map(() => Array(size).fill(false));
    const fn = (x, y, d) => { M[y][x] = d; F[y][x] = true; };
    for (let i = 0; i < size; i++) { fn(6, i, i % 2 === 0); fn(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy, dd = Math.max(Math.abs(dx), Math.abs(dy)); if (x >= 0 && x < size && y >= 0 && y < size) fn(x, y, dd !== 2 && dd !== 4); }
    const al = []; if (v > 1) { const n = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2; al.push(6); for (let p = size - 7; al.length < n; p -= step) al.splice(1, 0, p); }
    al.forEach((ax, i) => al.forEach((ay, j) => { if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) fn(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
    const fmt = mask => { const d = (0 << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = ((d << 10) | r) ^ 0x5412;
      for (let i = 0; i <= 5; i++) fn(8, i, bit(b, i)); fn(8, 7, bit(b, 6)); fn(8, 8, bit(b, 7)); fn(7, 8, bit(b, 8)); for (let i = 9; i < 15; i++) fn(14 - i, 8, bit(b, i));
      for (let i = 0; i < 8; i++) fn(size - 1 - i, 8, bit(b, i)); for (let i = 8; i < 15; i++) fn(8, size - 15 + i, bit(b, i)); fn(8, size - 8, true); };
    fmt(0);
    if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const c = bit(b, i), a = size - 11 + i % 3, bb = Math.floor(i / 3); fn(a, bb, c); fn(bb, a, c); } }
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!F[y][x] && i < cw.length * 8) { M[y][x] = bit(cw[i >>> 3], 7 - (i & 7)); i++; }
      }
    }
    const MASK = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
    const apply = m => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!F[y][x] && MASK[m](x, y)) M[y][x] = !M[y][x]; };
    const penalty = () => {
      let p = 0, dark = 0;
      for (let y = 0; y < size; y++) for (const horiz of [true, false]) { let run = 0, last = null; for (let x = 0; x < size; x++) { const c = horiz ? M[y][x] : M[x][y]; if (c === last) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { run = 1; last = c; } } }
      for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3; }
      for (const row of M) for (const c of row) if (c) dark++;
      const total = size * size; p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
      return p;
    };
    let best = 0, bp = Infinity;
    for (let m = 0; m < 8; m++) { apply(m); fmt(m); const pp = penalty(); if (pp < bp) { bp = pp; best = m; } apply(m); }
    apply(best); fmt(best);
    return { size, modules: M };
  }
  function svg(text, { quiet = 4, dark = '#1b1b1a', light = '#ffffff' } = {}) {
    const { size, modules } = encode(text), n = size + quiet * 2;
    let d = ''; modules.forEach((row, y) => row.forEach((c, x) => { if (c) d += `M${x + quiet},${y + quiet}h1v1h-1z`; }));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR 코드"><rect width="${n}" height="${n}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
  }
  return { encode, svg };
})();

/* ================= 아이패드·폰 연결 (QR) ================= */
const ARTIFACT_URL = 'https://claude.ai/artifact/5sZYxCGHREVEjoXF3vXyWC';
const LOCAL = window.__CLIP_LOCAL || null;
IC.qr = '<rect x="3.5" y="3.5" width="6" height="6" rx="1"/><rect x="14.5" y="3.5" width="6" height="6" rx="1"/><rect x="3.5" y="14.5" width="6" height="6" rx="1"/><path d="M14.5 14.5h2.5v2.5M20.5 14.5v.01M14.5 20.5h.01M17.5 18v2.5h3"/>';
function pairCss() {
  if ($('#pairCss')) return;
  const s = document.createElement('style'); s.id = 'pairCss';
  s.textContent = `
.pair-scrim{position:fixed;inset:0;z-index:880;background:rgba(0,0,0,.32);display:grid;place-items:center;padding:16px;animation:pairIn .16s ease}
@keyframes pairIn{from{opacity:0}to{opacity:1}}
.pair{width:min(440px,100%);max-height:calc(100vh - 32px);overflow:auto;background:var(--surface);color:var(--ink);border-radius:16px;box-shadow:var(--pop-shadow, 0 12px 32px rgba(0,0,0,.2));padding:20px 20px 16px}
.pair h2{margin:0 0 4px;font-size:18px;font-weight:600}
.pair p{margin:0 0 12px;color:var(--ink2);font-size:14px;line-height:1.55}
.pair .code{display:grid;place-items:center;margin:8px auto 12px;width:min(260px,70vw);aspect-ratio:1;border-radius:12px;overflow:hidden;box-shadow:0 0 0 1px var(--line)}
.pair .code svg{width:100%;height:100%;display:block}
.pair ol{margin:0 0 12px;padding-left:20px;color:var(--ink2);font-size:13.5px;line-height:1.6}
.pair .url{display:flex;gap:8px;align-items:center;margin:0 0 12px}
.pair .url input{flex:1;min-width:0;height:36px;padding:0 10px;border:1px solid var(--line);border-radius:8px;background:var(--raised, transparent);color:var(--ink);font:13px var(--mono, monospace)}
.pair .row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
.pair .ips{display:flex;gap:6px;flex-wrap:wrap;margin:-4px 0 12px}
.pair .ips button{height:30px;padding:0 10px;border-radius:8px;border:1px solid var(--line);background:transparent;color:var(--ink2);font:12.5px var(--mono, monospace);cursor:pointer}
.pair .ips button[aria-pressed=true]{background:var(--ink);color:var(--surface);border-color:var(--ink)}
.pair .ok{display:flex;gap:8px;align-items:center;margin:0 0 12px;padding:10px 12px;border-radius:10px;background:var(--raised, rgba(0,0,0,.04));font-size:14px}
.pair .tm{font:12px var(--mono, monospace);color:var(--ink3)}
`;
  document.head.appendChild(s);
}
let pairTimer = 0;
async function openPair() {
  pairCss();
  closePair();
  const sc = document.createElement('div'); sc.className = 'pair-scrim'; sc.id = 'pairScrim';
  sc.innerHTML = `<div class="pair" role="dialog" aria-modal="true" aria-labelledby="pairT"><h2 id="pairT">아이패드·폰 연결</h2><div id="pairBody"><p>QR을 만드는 중…</p></div><div class="row"><button class="btn" type="button" data-p="close">닫기</button></div></div>`;
  document.body.appendChild(sc);
  sc.addEventListener('pointerdown', e => { if (e.target === sc) closePair(); });
  sc.addEventListener('click', async e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    if (b.dataset.p === 'close') closePair();
    if (b.dataset.p === 'copy') { const u = $('#pairUrl').value; try { await navigator.clipboard.writeText(u); toast('링크를 복사했어요'); } catch { if (legacyCopy(u)) toast('링크를 복사했어요'); } }
    if (b.dataset.p === 'renew') renderPair(true);
    if (b.dataset.ip) { pairIp = b.dataset.ip; renderPair(false); }
  });
  document.addEventListener('keydown', pairKey, true);
  const known = new Set(otherDevices().map(d => d.id));
  pairWatch = () => { const nw = otherDevices().find(d => !known.has(d.id)); if (nw && $('#pairScrim')) { toast(`연결됐어요 · ${nw.name || '새 기기'}`); closePair(); } };
  await renderPair(false);
  $('.pair .btn', sc)?.focus();
}
let pairIp = null, pairData = null, pairWatch = null;
function pairKey(e) { if (e.key === 'Escape' && $('#pairScrim')) { e.stopPropagation(); closePair(); } }
function closePair() { const sc = $('#pairScrim'); if (sc) sc.remove(); clearInterval(pairTimer); document.removeEventListener('keydown', pairKey, true); pairWatch = null; }
async function renderPair(renew) {
  const body = $('#pairBody'); if (!body) return;
  if (!LOCAL) {
    body.innerHTML = `<p>아이패드나 폰 카메라로 아래 QR을 찍으면 이 앱이 열려요. <b>같은 claude.ai 계정</b>으로 로그인돼 있으면 바로 연결돼요.</p><div class="code">${QR.svg(ARTIFACT_URL)}</div><ol><li>카메라 앱을 열고 QR에 비춰요 (안드로이드는 카메라나 구글 렌즈)</li><li>뜨는 링크를 눌러 열어요. 아이패드·아이폰은 사파리, 안드로이드는 크롬</li><li><b>홈 화면에 추가</b>를 해 두면 다음부터 앱처럼 열려요 (사파리는 공유 버튼, 크롬은 ⋮ 메뉴)</li></ol><div class="url"><input id="pairUrl" readonly value="${esc(ARTIFACT_URL)}" aria-label="앱 링크"><button class="btn" type="button" data-p="copy">복사</button></div>`;
    return;
  }
  try {
    if (renew || !pairData || pairData.exp < Date.now() + 5000) pairData = await (await fetch(`/api/pair${renew ? '?renew=1' : ''}`, { method: 'POST', headers: { 'X-Clip-Token': LOCAL.token } })).json();
    const ips = pairData.ips || [];
    if (!pairIp || !ips.includes(pairIp)) pairIp = ips[0];
    if (!pairIp) { body.innerHTML = '<p>이 PC가 와이파이·랜에 연결돼 있지 않아요. 아이패드·폰과 같은 와이파이에 연결한 뒤 다시 눌러 주세요.</p>'; return; }
    const url = `http://${pairIp}:${pairData.port}/?pair=${pairData.code}`;
    body.innerHTML = `<p>아이패드나 폰을 <b>이 PC와 같은 와이파이</b>에 연결하고, 카메라로 아래 QR을 찍으세요. 열리면 바로 연결돼요 (아이패드·아이폰은 사파리, 안드로이드는 크롬).</p>${ips.length > 1 ? `<div class="ips" aria-label="이 PC 주소">${ips.map(ip => `<button type="button" data-ip="${esc(ip)}" aria-pressed="${ip === pairIp}">${esc(ip)}</button>`).join('')}</div>` : ''}<div class="code">${QR.svg(url)}</div><ol><li>카메라 앱을 열고 QR에 비춰요 (안드로이드는 카메라나 구글 렌즈)</li><li>뜨는 링크를 눌러 열어요 (처음 한 번만)</li><li><b>홈 화면에 추가</b>를 해 두면 다음부터 앱처럼 열려요 (사파리는 공유 버튼, 크롬은 ⋮ 메뉴)</li></ol><div class="url"><input id="pairUrl" readonly value="${esc(url)}" aria-label="연결 주소"><button class="btn" type="button" data-p="copy">복사</button></div><div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px"><span class="tm" id="pairTm"></span><button class="btn" type="button" data-p="renew">새 QR</button></div>`;
    clearInterval(pairTimer);
    const tick = () => { const s = Math.max(0, Math.round((pairData.exp - Date.now()) / 1000)); const el = $('#pairTm'); if (el) el.textContent = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} 동안 쓸 수 있어요` : '시간이 지났어요. 새 QR을 누르세요'; };
    tick(); pairTimer = setInterval(tick, 1000);
  } catch (e) { body.innerHTML = `<p>연결 정보를 만들지 못했어요 (${esc(e.message || e)}). 로컬 서버가 켜져 있는지 확인하세요.</p>`; }
}
function wirePair() {
  const b = document.createElement('button'); b.className = 'btn'; b.id = 'pairBtn'; b.type = 'button';
  b.setAttribute('aria-label', '아이패드·폰 연결'); b.title = '아이패드·폰 연결 (QR)';
  b.innerHTML = `${icon('qr')}<span class="lbl">아이패드·폰 연결</span>`;
  $('#guideBtn').before(b);
  b.addEventListener('click', openPair);
  const show = () => { b.hidden = isPad() || !!(LOCAL && !LOCAL.token); };
  show();
  return show;
}

const GUIDE_DIMS = /*DIMS*/{"c01_ipad.jpg":[1180,820],"c02_install.jpg":[546,418],"c03_setup.jpg":[546,473],"c04_ready.jpg":[1100,760],"c05_receive_text.jpg":[590,321],"c06_receive_img.jpg":[590,525],"c07_pc_got.jpg":[550,285],"c08_sending.jpg":[586,470],"c09_files.jpg":[590,373],"c10_history.jpg":[590,523],"c11_settings.jpg":[380,1090],"c12_settings_pc.jpg":[380,760],"c13_pairbtn.jpg":[1100,56],"c14_pair_local.jpg":[440,690]}/*END*/;
/* ================= 사용법: 설명서 + 화면에서 따라 해보기 ================= */
function GuideKit(cfg) {
  const A = cfg.accent || '#c23a2e';
  const css = `
.gd-scrim{position:fixed;inset:0;z-index:900;background:rgba(0,0,0,.32);opacity:0;pointer-events:none;transition:opacity .2s}
.gd-scrim.on{opacity:1;pointer-events:auto}
.gd-sheet{position:fixed;z-index:901;top:0;right:0;bottom:0;width:min(820px,100vw);display:grid;grid-template-rows:auto minmax(0,1fr);background:var(--surface);color:var(--ink);box-shadow:var(--pop-shadow);transform:translateX(104%);transition:transform .24s cubic-bezier(.2,.7,.2,1)}
.gd-sheet.on{transform:none}
.gd-head{display:flex;align-items:center;gap:8px;min-height:56px;padding:8px 8px 8px 20px;border-bottom:1px solid var(--line)}
.gd-head h2{flex:1;margin:0;font-size:16px;font-weight:500}
.gd-x{display:grid;place-items:center;width:40px;height:40px;border:0;border-radius:8px;background:transparent;color:var(--ink);cursor:pointer}
.gd-x:hover{background:var(--hover)}
.gd-x svg{width:18px;height:18px}
.gd-main{display:grid;grid-template-columns:200px minmax(0,1fr);min-height:0}
.gd-nav{display:flex;flex-direction:column;gap:2px;padding:12px 8px;border-right:1px solid var(--line);overflow:auto}
.gd-nav button{display:flex;align-items:center;gap:8px;min-height:36px;padding:6px 10px;border:0;border-radius:8px;background:transparent;color:var(--ink2);font:14px/1.3 var(--sans);text-align:left;cursor:pointer}
.gd-nav button .n{flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--line);color:var(--ink2);font:500 11px/1 var(--mono)}
.gd-nav button:hover{background:var(--hover)}
.gd-nav button[aria-current=true]{background:var(--hover);color:var(--ink);font-weight:500}
.gd-nav button[aria-current=true] .n{background:${A};color:#fff}
.gd-nav .grp{margin:12px 10px 4px;font-size:12px;color:var(--ink3)}
.gd-nav .grp:first-child{margin-top:0}
.gd-body{overflow:auto;padding:24px 28px 48px;overscroll-behavior:contain}
.gd-sec h3{margin:0 0 6px;font-size:20px;font-weight:500;line-height:1.35}
.gd-lead{margin:0 0 16px;color:var(--ink2);font-size:15px;line-height:1.6}
.gd-try{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 16px;border:0;border-radius:10px;background:var(--primary-bg);color:var(--primary-fg);font:500 14px var(--sans);cursor:pointer;margin:0 8px 20px 0}
.gd-try svg{width:18px;height:18px}
.gd-try.sub{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1px var(--line-strong)}
.gd-h4{margin:24px 0 8px;font-size:15px;font-weight:500}
.gd-steps{margin:0 0 8px;padding:0;list-style:none;counter-reset:s;display:grid;gap:10px}
.gd-steps>li{position:relative;padding-left:36px;font-size:15px;line-height:1.6;counter-increment:s}
.gd-steps>li::before{content:counter(s);position:absolute;left:0;top:1px;display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--ink);color:var(--surface);font:500 12px/1 var(--mono)}
.gd-steps b{font-weight:500}
.gd-kbd{display:inline-block;min-width:20px;padding:1px 6px;margin:0 1px;border:1px solid var(--line-strong);border-bottom-width:2px;border-radius:5px;background:var(--raised);font:12px/1.4 var(--mono);text-align:center;vertical-align:1px}
.gd-fig{margin:16px 0 8px;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--raised)}
.gd-fig img{display:block;width:100%;height:auto;cursor:zoom-in}
.gd-fig figcaption{padding:12px 14px;border-top:1px solid var(--line);font-size:13px;color:var(--ink2)}
.gd-legend{margin:0;padding:0;list-style:none;display:grid;gap:6px}
.gd-legend li{display:grid;grid-template-columns:22px minmax(0,1fr);gap:8px;align-items:start;line-height:1.5}
.gd-legend li .b{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:${A};color:#fff;font:500 11px/1 var(--mono)}
.gd-tip{margin:12px 0;padding:12px 14px;border-radius:10px;background:var(--raised);border:1px solid var(--line);font-size:14px;line-height:1.6;color:var(--ink2)}
.gd-tip b{color:var(--ink);font-weight:500}
.gd-next{display:flex;justify-content:space-between;gap:8px;margin-top:32px;padding-top:16px;border-top:1px solid var(--line)}
.gd-next button{height:40px;padding:0 14px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface);color:var(--ink);font:14px var(--sans);cursor:pointer}
.gd-vid{margin:12px 0 10px;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#111}
.gd-vid>button{position:relative;display:block;width:100%;padding:0;border:0;background:#111;cursor:pointer}
.gd-vid img,.gd-vid video{display:block;width:100%;height:auto}
.gd-vid .pl{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:8px;padding:10px 18px;border-radius:99px;background:rgba(0,0,0,.74);color:#fff;font:500 14px/1 var(--sans);white-space:nowrap}
.gd-vid .pl svg{width:16px;height:16px}
.gd-vid>button:hover .pl{background:${A}}
.gd-vid figcaption{padding:10px 14px;background:var(--raised);border-top:1px solid var(--line);font-size:13px;color:var(--ink2)}
.gd-vgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px;margin:12px 0}
.gd-vcard{display:grid;gap:8px;padding:0 0 10px;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--surface);color:var(--ink);font:500 14px/1.35 var(--sans);text-align:left;cursor:pointer}
.gd-vcard:hover{border-color:${A}}
.gd-vcard img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;background:#111}
.gd-vcard span{padding:0 12px}
.gd-vcard small{display:block;margin-top:2px;color:var(--ink3);font:400 12px var(--sans)}
.gd-vmodal{position:fixed;inset:0;z-index:960;display:grid;place-items:center;align-content:center;gap:10px;padding:16px;background:rgba(0,0,0,.84)}
.gd-vmodal video{display:block;max-width:min(1280px,100%);max-height:calc(100vh - 96px);border-radius:10px;background:#000}
.gd-vmodal .t{color:#fff;font:500 15px var(--sans);text-align:center}
.gd-vmodal .t small{display:block;opacity:.7;font-size:13px;margin-top:2px}
.gd-vmodal .gd-vx{position:absolute;top:12px;right:12px;display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;cursor:pointer}
.gd-vmodal .gd-vx:hover,.gd-vmodal .gd-vx:focus-visible{background:rgba(255,255,255,.26);outline:none}
.gd-vmodal .gd-vx svg{width:20px;height:20px}
.gd-vmodal .gd-vgo{padding:0;border:0;background:none;color:#fff;font:inherit;text-decoration:underline;text-underline-offset:2px;cursor:pointer}
.gd-vcard{position:relative}
.gd-vcard .pi{position:absolute;top:10px;left:10px;display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:rgba(0,0,0,.62);color:#fff;pointer-events:none}
.gd-vcard .pi svg{width:14px;height:14px;margin-left:2px}
.gd-zoom{position:fixed;inset:0;z-index:950;display:grid;place-items:center;padding:16px;background:rgba(0,0,0,.8);cursor:zoom-out}
.gd-zoom img{max-width:100%;max-height:100%;border-radius:8px;box-shadow:0 12px 40px rgba(0,0,0,.5)}
.gd-hole{position:fixed;z-index:1000;border-radius:10px;box-shadow:0 0 0 9999px rgba(12,12,12,.55);outline:2px solid ${A};outline-offset:2px;pointer-events:none;transition:left .2s,top .2s,width .2s,height .2s}
.gd-dim{position:fixed;inset:0;z-index:1000;background:rgba(12,12,12,.55);pointer-events:none}
.gd-card{position:fixed;z-index:1001;width:min(360px,calc(100vw - 24px));padding:16px;border-radius:14px;background:var(--surface);color:var(--ink);box-shadow:0 16px 40px rgba(0,0,0,.3);font:14px/1.6 var(--sans)}
.gd-card .top{display:flex;align-items:center;gap:8px;margin-bottom:6px}
.gd-card .cnt{flex:1;font:12px var(--mono);color:var(--ink3)}
.gd-card h4{margin:0 0 4px;font-size:16px;font-weight:500}
.gd-card p{margin:0;color:var(--ink2)}
.gd-card .wait{margin-top:10px;padding:8px 10px;border-radius:8px;background:var(--raised);font-size:13px;color:var(--ink)}
.gd-card .wait::before{content:"";display:inline-block;width:8px;height:8px;margin-right:8px;border-radius:50%;background:${A};vertical-align:1px}
.gd-card .acts{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:14px}
.gd-card .acts button{height:36px;padding:0 12px;border:1px solid var(--line-strong);border-radius:8px;background:var(--surface);color:var(--ink);font:14px var(--sans);cursor:pointer}
.gd-card .acts .pri{border-color:var(--primary-bg);background:var(--primary-bg);color:var(--primary-fg);font-weight:500}
.gd-card .acts .do{border-color:${A};color:${A}}
.gd-card .acts button:disabled{opacity:.4;cursor:default}
@media (pointer:coarse){.gd-card .acts button{height:44px}.gd-nav button{min-height:44px}}
@media (max-width:760px){
  .gd-main{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
  .gd-nav{flex-direction:row;overflow-x:auto;border-right:0;border-bottom:1px solid var(--line);padding:8px}
  .gd-nav .grp{display:none}
  .gd-nav button{flex:none;white-space:nowrap}
  .gd-body{padding:20px 16px 40px}
}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  const PLAY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 15 21 21M10 4l1.5 4L15 9.5 11.5 11 10 15 8.5 11 5 9.5 8.5 8z"/></svg>';
  const VID = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5A.8.8 0 0 0 8 5.2z"/></svg>';
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const scrim = document.createElement('div'); scrim.className = 'gd-scrim';
  const sheet = document.createElement('aside'); sheet.className = 'gd-sheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', cfg.title || '사용법'); sheet.setAttribute('aria-hidden', 'true');
  sheet.innerHTML = `<header class="gd-head"><h2>${e(cfg.title || '사용법')}</h2><button class="gd-x" data-gd="close" aria-label="닫기">${X}</button></header><div class="gd-main"><nav class="gd-nav" aria-label="목차"></nav><div class="gd-body"></div></div>`;
  document.body.append(scrim, sheet);
  const nav = sheet.querySelector('.gd-nav'), body = sheet.querySelector('.gd-body');
  let cur = null, prevFocus = null;
  const secs = () => cfg.sections().filter(s => !s.hidden);
  function renderNav() {
    let g = null, h = '';
    secs().forEach((s, i) => { if (s.group && s.group !== g) { g = s.group; h += `<p class="grp">${e(g)}</p>`; } h += `<button type="button" data-sec="${e(s.id)}" aria-current="${s.id === cur}"><span class="n">${i + 1}</span><span>${e(s.title)}</span></button>`; });
    nav.innerHTML = h;
  }
  function renderSec() {
    const list = secs(), i = Math.max(0, list.findIndex(s => s.id === cur)), s = list[i];
    if (!s) return;
    let h = `<section class="gd-sec"><h3>${e(s.title)}</h3>${s.lead ? `<p class="gd-lead">${s.lead}</p>` : ''}`;
    if (s.tours && s.tours.length) h += s.tours.map((t, k) => `<button type="button" class="gd-try${k ? ' sub' : ''}" data-tour="${e(t.id)}">${PLAY}${e(t.label || '화면에서 따라 해보기')}</button>`).join('');
    if (s.html) h += s.html;
    for (const b of s.blocks || []) {
      if (b.h) h += `<h4 class="gd-h4">${e(b.h)}</h4>`;
      if (b.steps) h += `<ol class="gd-steps">${b.steps.map(x => `<li>${x}</li>`).join('')}</ol>`;
      if (b.img) { const dm = (cfg.dims || {})[b.img] || [b.w || 1280, b.hgt || 800]; h += `<figure class="gd-fig"${dm[1] > dm[0] ? ` style="max-width:${Math.min(420, Math.max(320, dm[0]))}px"` : dm[0] < 700 ? ` style="max-width:${Math.max(320, dm[0])}px"` : ''}><img src="${e(cfg.base + b.img)}" alt="${e(b.alt || b.h || s.title)}" loading="lazy" width="${dm[0]}" height="${dm[1]}">${b.legend || b.cap ? `<figcaption>${b.cap ? `<p style="margin:0 0 ${b.legend ? 8 : 0}px">${b.cap}</p>` : ''}${b.legend ? `<ol class="gd-legend">${b.legend.map((x, n) => `<li><span class="b">${n + 1}</span><span>${x}</span></li>`).join('')}</ol>` : ''}</figcaption>` : ''}</figure>`; }
      if (b.video) { const v = (cfg.videos || {})[b.video] || {}; h += `<figure class="gd-vid"><button type="button" data-vplay="${e(b.video)}" aria-label="${e((v.label || '') + ' 동작 영상 보기')}"><img src="${e(cfg.base + 'v_' + b.video + '.jpg')}" alt="" loading="lazy"><span class="pl">${VID}동작 영상 보기${v.dur ? ` · ${v.dur}초` : ''}</span></button>${b.cap || v.cap ? `<figcaption>${b.cap || v.cap}</figcaption>` : ''}</figure>`; }
      if (b.vgrid) h += `<div class="gd-vgrid">${b.vgrid.map(id => { const v = (cfg.videos || {})[id] || {}; return `<button type="button" class="gd-vcard" data-vmodal="${e(id)}"><img src="${e(cfg.base + 'v_' + id + '.jpg')}" alt="" loading="lazy"><i class="pi">${VID}</i><span>${e(v.label || id)}<small>${e(v.sub || '')}${v.dur ? ` · ${v.dur}초` : ''}</small></span></button>`; }).join('')}</div>`;
      if (b.tip) h += `<p class="gd-tip">${b.tip}</p>`;
      if (b.raw) h += b.raw;
    }
    const prev = list[i - 1], next = list[i + 1];
    h += `<div class="gd-next">${prev ? `<button type="button" data-sec="${e(prev.id)}">← ${e(prev.title)}</button>` : '<span></span>'}${next ? `<button type="button" data-sec="${e(next.id)}">${e(next.title)} →</button>` : ''}</div></section>`;
    body.innerHTML = h; body.scrollTop = 0;
  }
  function open(id) {
    const list = secs(); cur = id && list.some(s => s.id === id) ? id : (cur && list.some(s => s.id === cur) ? cur : list[0].id);
    renderNav(); renderSec();
    prevFocus = document.activeElement;
    scrim.classList.add('on'); sheet.classList.add('on'); sheet.setAttribute('aria-hidden', 'false');
    sheet.querySelector('.gd-x').focus();
    cfg.onOpen && cfg.onOpen();
  }
  function close() { scrim.classList.remove('on'); sheet.classList.remove('on'); sheet.setAttribute('aria-hidden', 'true'); try { prevFocus && prevFocus.focus && prevFocus.focus(); } catch {} }
  scrim.addEventListener('click', close);
  sheet.addEventListener('click', ev => {
    const t = ev.target;
    if (t.closest('[data-gd=close]')) return close();
    const sb = t.closest('[data-sec]'); if (sb) { cur = sb.dataset.sec; renderNav(); renderSec(); return; }
    const tb = t.closest('[data-tour]'); if (tb) { close(); setTimeout(() => startTour(tb.dataset.tour), 260); return; }
    const vp = t.closest('[data-vplay]'); if (vp) { const id = vp.dataset.vplay, img = vp.querySelector('img'); const vd = document.createElement('video'); vd.src = cfg.base + 'v_' + id + '.mp4'; vd.poster = img ? img.src : ''; vd.autoplay = true; vd.muted = true; vd.loop = true; vd.controls = true; vd.playsInline = true; vd.setAttribute('playsinline', ''); vp.replaceWith(vd); vd.play().catch(() => {}); return; }
    const vm = t.closest('[data-vmodal]'); if (vm) { vmodal(vm.dataset.vmodal, vm); return; }
    const im = t.closest('.gd-fig img'); if (im) { const z = document.createElement('div'); z.className = 'gd-zoom'; z.innerHTML = `<img src="${e(im.getAttribute('src'))}" alt="">`; z.onclick = () => z.remove(); document.body.appendChild(z); return; }
    const act = t.closest('[data-gd-act]'); if (act && cfg.actions && cfg.actions[act.dataset.gdAct]) cfg.actions[act.dataset.gdAct](act);
  });
  // 동작 영상 크게 보기: 닫기 단추(포커스), 바깥·Esc로 닫기, 설명 장으로 바로 가기
  function vmodal(id, from) {
    const v = (cfg.videos || {})[id] || {};
    const z = document.createElement('div'); z.className = 'gd-vmodal';
    z.setAttribute('role', 'dialog'); z.setAttribute('aria-modal', 'true'); z.setAttribute('aria-label', (v.label || '') + ' 동작 영상');
    z.innerHTML = `<button type="button" class="gd-vx" aria-label="닫기">${X}</button><video src="${e(cfg.base + 'v_' + id + '.mp4')}" poster="${e(cfg.base + 'v_' + id + '.jpg')}" autoplay muted loop controls playsinline></video><div class="t">${e(v.label || '')}<small>${v.sec ? `<button type="button" class="gd-vgo">‘${e(v.secTitle || '')}’ 설명 보기</button> · ` : ''}바깥을 누르면 닫혀요</small></div>`;
    const shut = () => { z.remove(); if (from && from.isConnected) from.focus(); };
    z._shut = shut;
    z.addEventListener('click', ev => {
      if (ev.target === z || ev.target.closest('.gd-vx')) return shut();
      if (ev.target.closest('.gd-vgo')) { z.remove(); cur = v.sec; renderNav(); renderSec(); }
    });
    document.body.appendChild(z);
    z.querySelector('.gd-vx').focus();
    z.querySelector('video').play().catch(() => {});
  }
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape') return;
    const vz = document.querySelector('.gd-vmodal'); if (vz) { (vz._shut || (() => vz.remove()))(); ev.stopImmediatePropagation(); return; }
    const z = document.querySelector('.gd-zoom'); if (z) { z.remove(); ev.stopImmediatePropagation(); return; }
    if (T) { ev.stopImmediatePropagation(); endTour(); return; }
    if (sheet.classList.contains('on')) { ev.stopImmediatePropagation(); close(); }
  }, true);

  /* ---- tour ---- */
  let T = null;
  const hole = document.createElement('div'); hole.className = 'gd-hole'; hole.hidden = true;
  const dim = document.createElement('div'); dim.className = 'gd-dim'; dim.hidden = true;
  const card = document.createElement('div'); card.className = 'gd-card'; card.hidden = true; card.setAttribute('role', 'dialog'); card.setAttribute('aria-live', 'polite');
  document.body.append(dim, hole, card);
  const resolve = sel => { try { const el = typeof sel === 'function' ? sel() : sel ? document.querySelector(sel) : null; if (!el || typeof el === 'string') return typeof el === 'string' ? document.querySelector(el) : null; return el; } catch { return null; } };
  const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  function steps() { return (T.list || []).filter(s => !s.skip || !s.skip()); }
  async function startTour(id) {
    const list = cfg.tours[id]; if (!list) return;
    T = { id, list: typeof list === 'function' ? list() : list, i: 0, token: 0 };
    card.hidden = false;
    await show(0);
    loop();
  }
  function endTour(done) {
    if (!T) return;
    const fin = T.list.onEnd; T = null;
    hole.hidden = true; dim.hidden = true; card.hidden = true;
    clearInterval(waitTimer);
    if (fin) fin(done);
  }
  let waitTimer = 0;
  async function show(i) {
    const list = steps(); if (!T) return;
    if (i >= list.length) { endTour(true); return; }
    T.i = Math.max(0, i); const s = list[T.i], my = ++T.token;
    clearInterval(waitTimer);
    card.hidden = true;
    try { if (s.before) await s.before(); } catch (err) { console.warn(err); }
    await new Promise(r => setTimeout(r, s.delay ?? 140));
    if (!T || my !== T.token) return;
    const el = resolve(s.sel);
    if (el && visible(el)) { try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch {} }
    T.el = el && visible(el) ? el : null;
    const n = list.length;
    const waiting = s.wait && !s.wait();
    card.innerHTML = `<div class="top"><span class="cnt">${T.i + 1} / ${n}</span><button class="gd-x" data-t="end" aria-label="따라하기 그만하기" style="width:32px;height:32px">${X}</button></div><h4>${e(s.title)}</h4><p>${s.body}</p>${s.wait ? `<div class="wait" ${waiting ? '' : 'hidden'}>${e(s.waitText || '화면에서 직접 해 보세요. 끝나면 저절로 넘어가요')}</div>` : ''}<div class="acts">${T.i ? '<button data-t="prev">이전</button>' : ''}${s.doIt && waiting ? `<button class="do" data-t="do">${e(s.doText || '대신 해주기')}</button>` : ''}<button class="pri" data-t="next">${T.i === n - 1 ? '끝내기' : '다음'}</button></div>`;
    card.hidden = false;
    place();
    card.querySelector('[data-t=next]').focus({ preventScroll: true });
    if (s.wait && waiting) waitTimer = setInterval(() => { if (!T || my !== T.token) { clearInterval(waitTimer); return; } if (s.wait()) { clearInterval(waitTimer); setTimeout(() => { if (T && my === T.token) show(T.i + 1); }, s.afterWait ?? 500); } }, 250);
  }
  function place() {
    if (!T) return;
    const el = T.el && document.contains(T.el) && visible(T.el) ? T.el : null;
    const vw = innerWidth, vh = innerHeight, cw = card.offsetWidth, ch = card.offsetHeight, m = 12;
    if (!el) { hole.hidden = true; dim.hidden = false; card.style.left = Math.max(m, (vw - cw) / 2) + 'px'; card.style.top = Math.max(m, (vh - ch) / 2) + 'px'; return; }
    dim.hidden = true; hole.hidden = false;
    const r = el.getBoundingClientRect(), pad = 4;
    const x = Math.max(2, r.left - pad), y = Math.max(2, r.top - pad), w = Math.min(vw - 4, r.right + pad) - x, h = Math.min(vh - 4, r.bottom + pad) - y;
    Object.assign(hole.style, { left: x + 'px', top: y + 'px', width: Math.max(0, w) + 'px', height: Math.max(0, h) + 'px' });
    let left, top;
    if (y + h + m + ch < vh) { top = y + h + m; left = x + w / 2 - cw / 2; }
    else if (y - m - ch > 0) { top = y - m - ch; left = x + w / 2 - cw / 2; }
    else if (x + w + m + cw < vw) { left = x + w + m; top = y + h / 2 - ch / 2; }
    else if (x - m - cw > 0) { left = x - m - cw; top = y + h / 2 - ch / 2; }
    else { left = (vw - cw) / 2; top = vh - ch - m; }
    card.style.left = Math.min(vw - cw - m, Math.max(m, left)) + 'px';
    card.style.top = Math.min(vh - ch - m, Math.max(m, top)) + 'px';
  }
  function loop() { if (!T) return; place(); requestAnimationFrame(loop); }
  card.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-t]'); if (!b || !T) return;
    const t = b.dataset.t, s = steps()[T.i];
    if (t === 'end') endTour(false);
    else if (t === 'prev') show(T.i - 1);
    else if (t === 'next') show(T.i + 1);
    else if (t === 'do') { b.disabled = true; try { await s.doIt(); } catch (err) { console.warn(err); } }
  });
  return { open, close, startTour, endTour, get touring() { return !!T; } };
}

/* ---- 클립보드 건네기 사용법 ---- */
const GK = s => s.split('+').map(x => `<span class="gd-kbd">${x}</span>`).join('');
const CLIP_SECTIONS = () => [
  { id: 'what', group: '시작', title: '어떤 앱인가요', lead: '아이패드·폰과 윈도우 PC 사이에서 복사한 글·사진·파일을 바로 건네줘요. 카톡으로 나에게 보내던 일을 대신해요.',
    blocks: [
      { h: '준비물', steps: ['두 기기 모두 <b>같은 claude.ai 계정</b>으로 로그인해요', 'PC에는 <b>Claude 데스크톱 앱</b>을 설치해요 (단축키와 자동 클립보드를 쓰려면 필요해요)', '아이패드·아이폰은 사파리, 안드로이드 폰은 크롬에서 링크를 열어요'] },
      { h: '한눈에 보기', img: 'c01_ipad.jpg', legend: ['<b>연결 상태</b>와 이 기기 이름. 파란 점이면 연결된 거예요', '<b>받은 것</b>: 다른 기기에서 보낸 것이 크게 떠요', '<b>붙여넣기 칸</b>: 여기에 붙여넣으면 바로 보내져요. 직접 써서 보낼 수도 있어요', '<b>클립보드 보내기</b>', '<b>사진·파일</b> 고르기', '<b>기록 없이 보내기</b>: 받은 기기가 꺼내면 바로 지워져요', '<b>기록</b>: 주고받은 것 목록', '<b>설정</b>'] },
      { tip: '연결된 기기끼리만 주고받아요. 링크를 다른 사람에게 보내도 내 기록은 보이지 않아요.' },
    ] },
  { id: 'videos', group: '시작', title: '동작 영상 모음', lead: '보고 싶은 기능을 누르면 영상이 떠요. 각 장 맨 위에도 같은 영상이 있어요.', blocks: [{ vgrid: ['pc-to-ipad', 'ipad-to-pc', 'files', 'qr-pair'] }] },
  { id: 'pc', group: '시작', title: 'PC 준비 (윈도우)', lead: 'PC 앱으로 설치하면 단축키 한 번으로 보내고, 받은 것은 저절로 클립보드에 들어가요.',
    tours: [{ id: 'pc', label: '화면에서 따라 해보기' }],
    html: S.installState === 'available' ? '<button type="button" class="gd-try" data-gd-act="install">PC 앱으로 설치</button>' : S.app ? '<p class="gd-tip"><b>지금 PC 앱으로 열려 있어요.</b> 아래 3번부터 보세요.</p>' : '',
    blocks: [
      { steps: ['PC에 <b>Claude 데스크톱 앱</b>을 설치하고 로그인해요 (claude.ai/download)', '데스크톱 앱 안에서 클립보드 건네기 링크를 열고 <b>PC 앱으로 설치</b>를 눌러요. 아티팩트 메뉴의 <b>앱으로 설치(Install as app)</b>를 눌러도 돼요', '시작 메뉴에 생긴 <b>클립보드 건네기</b>를 열어요', '<b>권한 허용하고 켜기</b>를 누르고, 뜨는 창에서 허용을 눌러요 (파일·명령, 단축키, 알림, 알림 영역 아이콘)', '보내기 칸 아래에 단축키가 보이면 준비 끝이에요'] },
      { img: 'c02_install.jpg', legend: ['브라우저나 데스크톱 앱 창에서 보이는 <b>PC 앱으로 설치</b> 버튼'] },
      { img: 'c03_setup.jpg', legend: ['설치한 앱을 처음 열면 <b>권한 허용하고 켜기</b>가 보여요'] },
      { img: 'c04_ready.jpg', legend: ['<b>단축키</b> 안내. 이 키를 누르면 지금 복사한 것이 바로 가요', '<b>PC 클립보드 보내기</b>: 단축키 대신 눌러도 돼요', '<b>연결 상태</b>'] },
      { tip: '창을 닫아도 알림 영역(시계 옆)의 아이콘이 남아 있으면 계속 받아요. 아이콘을 누르면 <b>지금 클립보드 보내기</b>와 <b>복사하면 자동으로 보내기</b>를 고를 수 있어요.' },
    ] },
  { id: 'qr', group: '시작', title: 'QR로 아이패드·폰 연결', lead: 'PC 화면의 [아이패드·폰 연결]을 누르고, 카메라로 QR을 찍으면 끝이에요.',
    tours: [{ id: 'pair', label: '화면에서 따라 해보기' }],
    blocks: [
      { video: 'qr-pair' },
      { img: 'c13_pairbtn.jpg', legend: ['PC 화면 위쪽의 <b>아이패드·폰 연결</b> (아이패드·폰에서는 안 보여요)'] },
      { steps: ['PC에서 <b>아이패드·폰 연결</b>을 눌러요', '아이패드나 폰의 <b>카메라</b> 앱을 열고 QR에 비춰요 (안드로이드는 카메라나 구글 렌즈)', '뜨는 링크를 눌러 열어요. 아이패드·아이폰은 사파리, 안드로이드는 크롬으로 열려요', '<b>홈 화면에 추가</b>를 해 두면 다음부터 앱처럼 열려요 (사파리는 공유 버튼, 크롬은 ⋮ 메뉴)', '기기마다 한 번씩 찍으면 돼요. 아이패드와 폰을 같이 붙여 둘 수 있어요'] },
      { img: 'c14_pair_local.jpg', legend: ['아이패드·폰 카메라로 찍을 <b>QR</b>', 'QR을 못 찍을 때 직접 칠 <b>주소</b>', '로컬 설치판은 QR을 <b>10분</b> 동안 쓸 수 있어요', '<b>새 QR</b>'], cap: '로컬 설치판의 연결 화면이에요. claude.ai 링크판은 앱 링크가 QR에 담겨 있고, 같은 계정으로 로그인돼 있으면 바로 붙어요.' },
      { tip: '기기가 붙으면 PC의 연결 창이 저절로 닫히고 “연결됐어요 · iPhone”처럼 떠요. 붙은 기기는 설정의 <b>연결된 기기</b>에서 볼 수 있어요.' },
    ] },
  { id: 'local', group: '시작', title: 'PC에 직접 설치 (로컬)', lead: 'claude.ai 없이 이 PC와 같은 와이파이 기기끼리만 주고받아요. 기록과 파일은 PC 안에만 있어요.',
    blocks: [
      { steps: ['PC에 <b>Node.js</b>(18 이상)를 설치해요 (nodejs.org)', '<b>github.com/jhsoo0211/clip-handoff</b> 에서 Code → Download ZIP 으로 받아 풀어요', '<b>windows-setup.bat</b>을 두 번 눌러요. 로그인할 때 저절로 켜지고 PC 창이 열려요', '처음 켤 때 <b>Windows 보안 경고</b>가 뜨면 <b>개인 네트워크</b>에 체크하고 허용해요', 'PC 창의 <b>아이패드·폰 연결</b> QR을 아이패드나 폰 카메라로 찍어요'] },
      { tip: '로컬 설치판은 주소가 http라서 아이패드·폰에서는 <b>클립보드 보내기</b> 버튼 대신 붙여넣기 칸을 길게 눌러 붙여넣어요. 받은 사진은 길게 눌러 복사하거나 저장해요. 글은 복사 버튼이 그대로 돼요.' },
      { tip: '단축키·받은 것 자동 복사·파일 저장은 claude.ai 판과 똑같이 PC 창이 해요. 창은 작게 줄여 둬도 돼요. 지우려면 windows\\uninstall.ps1 을 실행해요.' },
    ] },
  { id: 'ipad', group: '시작', title: '아이패드 준비', lead: '사파리에서 링크를 열고 홈 화면에 추가해 두면 앱처럼 써요. PC 화면의 QR을 찍으면 더 빨라요.',
    tours: [{ id: 'basics', label: '화면 둘러보기' }],
    blocks: [
      { steps: ['사파리에서 <b>claude.ai</b>에 PC와 같은 계정으로 로그인해요', '클립보드 건네기 링크를 열어요', '주소창 옆 <b>공유</b> 버튼 → <b>홈 화면에 추가</b>를 눌러요', '홈 화면 아이콘으로 열어요. 처음 한 번은 그 안에서 로그인을 다시 해야 할 수 있어요', '오른쪽 위 <b>설정</b>에서 기기 이름을 정해 두면 헷갈리지 않아요'] },
      { tip: '아이패드는 설치형 앱이 없어서 이렇게 링크로 써요. 기록과 설정은 계정에 저장돼서 언제 열어도 이어져요.' },
    ] },
  { id: 'phone', group: '시작', title: '폰에서 쓰기 (아이폰·안드로이드)', lead: '폰도 아이패드처럼 링크로 써요. PC와도, 아이패드와도 주고받아요.',
    blocks: [
      { steps: ['PC 화면의 <b>아이패드·폰 연결</b> QR을 폰 카메라로 찍어요. 아이폰은 사파리, 안드로이드는 크롬으로 열려요', '복사한 뒤 <b>클립보드 보내기</b>를 눌러요. 아이폰은 뜨는 <b>붙여넣기</b>를, 안드로이드는 처음 한 번 <b>허용</b>을 눌러요', '단추가 안 되면 붙여넣기 칸을 <b>길게 눌러</b> 붙여넣어요. 로컬 설치판(http)은 이 방법만 돼요', '받은 것은 <b>복사</b>를 눌러 폰 클립보드에 넣어요. 사진은 <b>저장</b>을 눌러요', '보내기 칸 아래 <b>받는 기기</b>에서 PC·아이패드·다른 폰 중 하나만 고를 수 있어요'] },
      { tip: '설정에서 기기 이름을 “내 아이폰”처럼 바꿔 두면 받는 기기를 고를 때 헷갈리지 않아요.' },
    ] },
  { id: 'p2i', group: '쓰는 법', title: 'PC → 아이패드', lead: 'PC에서 복사하고 단축키를 누르면 아이패드에 떠요.',
    tours: [{ id: 'receive', label: '받는 화면 따라 해보기' }],
    blocks: [
      { video: 'pc-to-ipad' },
      { steps: [`PC에서 글·그림·파일을 ${GK('Ctrl+C')}로 복사해요`, `${GK('Alt+Shift+C')}를 눌러요. ‘아이패드로 보냈어요’ 알림이 떠요`, '아이패드 화면 맨 위 <b>받은 것</b>에 크게 떠요', '<b>복사</b>를 한 번 누르면 아이패드 클립보드에 들어가요. 원하는 앱에서 붙여넣기 해요'] },
      { img: 'c05_receive_text.jpg', legend: ['<b>보낸 기기 → 받는 기기</b>, 시간, 글자 수', '<b>복사</b>', '<b>텍스트 파일로</b> 저장'] },
      { img: 'c06_receive_img.jpg', legend: ['그림 <b>복사</b>: 메모·카톡 등에 붙여넣기 해요', '<b>저장</b>: 사진이나 파일 앱에 저장해요'] },
      { tip: `iOS는 웹페이지가 허락 없이 클립보드에 쓰는 것을 막아서 <b>복사를 한 번 눌러야</b> 해요. PC 설정에서 <b>복사하면 자동으로 보내기</b>를 켜면 단축키 없이 ${GK('Ctrl+C')}만 해도 가요.` },
    ] },
  { id: 'i2p', group: '쓰는 법', title: '아이패드 → PC', lead: '아이패드에서 복사하고 보내면 PC 클립보드에 저절로 들어가요.',
    tours: [{ id: 'send', label: '보내기 따라 해보기' }],
    blocks: [
      { video: 'ipad-to-pc' },
      { steps: ['아이패드에서 글이나 사진을 복사해요', '클립보드 건네기에서 <b>클립보드 보내기</b>를 눌러요', 'iOS가 띄우는 <b>붙여넣기</b> 단추를 눌러요. 바로 보내져요', `PC에는 ‘받은 글을 클립보드에 넣었어요’ 알림이 떠요. ${GK('Ctrl+V')}로 붙여넣으면 끝이에요`] },
      { h: '다른 방법', steps: ['붙여넣기 칸을 <b>길게 눌러</b> 붙여넣기를 눌러도 바로 보내져요', '키보드가 있으면 칸을 누르고 ⌘V', '칸에 직접 써서 <b>보내기</b>를 눌러도 돼요'] },
      { img: 'c07_pc_got.jpg', legend: ['PC에서 받은 것: <b>클립보드에 넣었어요 · Ctrl+V</b>가 보이면 바로 붙여넣으면 돼요'] },
      { tip: '보낸 직후 아래에 뜨는 <b>되돌리기</b>로 거둘 수 있어요.' },
    ] },
  { id: 'files', group: '쓰는 법', title: '사진·파일 보내기', lead: '사진, 문서, 폴더까지 보낼 수 있어요. 기본 500MB까지, 설정에서 2GB까지 늘릴 수 있어요.',
    blocks: [
      { video: 'files' },
      { steps: ['아이패드: <b>사진·파일</b>을 눌러 사진 보관함이나 파일 앱에서 골라요', `PC: 탐색기에서 파일·폴더를 ${GK('Ctrl+C')}로 복사하고 ${GK('Alt+Shift+C')}. 폴더는 zip으로 묶어서 가요`, 'PC 화면에 파일을 끌어다 놓아도 돼요', '큰 파일은 나눠서 올라가고, 진행 막대가 보여요. 멈추기를 누르면 취소돼요'] },
      { img: 'c08_sending.jpg', legend: ['<b>보내는 중</b>: 파일 이름과 진행', '<b>멈추기</b>'] },
      { img: 'c09_files.jpg', legend: ['파일마다 <b>저장</b>', '여러 개를 <b>zip으로 모두 저장</b>'] },
      { tip: 'PC 앱은 받은 파일을 <b>다운로드\\건네받은 파일</b> 폴더에 저장하고 클립보드에도 넣어서, 탐색기에서 Ctrl+V로 붙여넣을 수 있어요. 아이패드에서 바로 저장할 수 없는 형식(.hwp 등)은 zip으로 묶어 저장해요.' },
    ] },
  { id: 'history', group: '쓰는 법', title: '기록 다루기', lead: '최근 주고받은 것을 다시 복사하거나 저장해요.',
    blocks: [
      { img: 'c10_history.jpg', legend: ['<b>찾기</b>', '<b>복사</b>', '<b>저장</b>', '<b>고정</b>: 자동으로 지우지 않아요', '<b>지우기</b>', '<b>모두 지우기</b>'] },
      { steps: ['줄을 누르면 위쪽 받은 것 자리에 크게 떠요', '고정하지 않은 것은 설정한 개수(기본 30개)와 기간(기본 7일)이 지나면 지워져요', '<b>기록 없이 보내기</b>를 켜고 보내면 받은 기기가 꺼낸 뒤 바로 지워져요. 비밀번호 같은 내용에 써요', '20MB가 넘는 파일은 받은 기기가 저장하면 서버에서 지워요'] },
    ] },
  { id: 'settings', group: '설정·도움', title: '설정', lead: '오른쪽 위 조절 버튼으로 열어요.',
    blocks: [
      { img: 'c11_settings.jpg', legend: ['<b>이 기기 이름</b>', '<b>사진 크기</b>: 줄이면 빨리 가요', '<b>한 번에 보낼 크기</b>: 100MB~2GB', '<b>기록</b> 개수·기간', '<b>연결된 기기</b>: 안 쓰는 기기는 목록에서 빼요'] },
      { h: 'PC 앱 설정', img: 'c12_settings_pc.jpg', legend: ['<b>보내기 단축키</b>: 다른 프로그램과 겹치면 바꿔요', '<b>받은 것을 바로 클립보드에 넣기</b>', '<b>알림</b>', '<b>복사하면 자동으로 보내기</b>: 비밀번호 관리자가 숨긴 내용은 보내지 않아요', '<b>받은 파일 저장 폴더</b>'] },
    ] },
  { id: 'trouble', group: '설정·도움', title: '안 될 때', blocks: [
    { h: '안 넘어와요', tip: '두 기기가 <b>같은 계정</b>인지, 위쪽 점이 <b>파란색</b>인지 보세요. 회색·빨간색이면 새로고침해요. 아이패드는 앱을 다시 열면 바로 새로 받아요.' },
    { h: '아이패드·폰에서 클립보드 보내기를 눌러도 아무 일이 없어요', tip: '아이패드·아이폰은 뜨는 <b>붙여넣기</b> 단추를, 안드로이드는 <b>허용</b>을 눌러야 해요. 단추가 안 뜨면 붙여넣기 칸을 길게 눌러 붙여넣기를 누르세요.' },
    { h: '폰이 연결되지 않아요', tip: '폰과 PC가 <b>같은 와이파이</b>인지 보세요(로컬 설치판). 회사·학교 와이파이는 기기끼리 막혀 있을 수 있어요. QR이 오래됐으면 PC 연결 창의 <b>새 QR</b>을 눌러 다시 찍어요.' },
    { h: 'PC 단축키가 안 먹어요', tip: '다른 프로그램이 같은 단축키를 쓰고 있을 수 있어요. 설정에서 단축키를 바꾸세요. 권한을 거절했다면 설정 → <b>권한 관리</b>에서 다시 켜요.' },
    { h: '받은 것이 PC 클립보드에 안 들어가요', tip: '설정에서 <b>받은 것을 바로 클립보드에 넣기</b>가 켜져 있는지 보세요. 쪽지의 <b>복사</b>를 눌러도 돼요.' },
    { h: '저장 공간이 모자라요', tip: '설정의 <b>모든 기록 지우기</b>나 기록에서 큰 파일을 지우세요. 고정한 것은 자동으로 지워지지 않아요.' },
  ] },
];
const CLIP_TOURS = {
  pair: () => isPad() || (LOCAL && !LOCAL.token) ? [{ title: 'PC에서 해 보세요', body: '<b>아이패드·폰 연결</b> 버튼은 PC 화면에 있어요. PC에서 이 따라하기를 다시 눌러 보세요' }] : [
    { sel: '#pairBtn', title: '아이패드·폰 연결', body: '눌러서 QR을 띄워요', wait: () => !!$('#pairScrim'), doIt: () => openPair(), doText: '눌러 주기' },
    { sel: () => $('.pair .code'), title: '카메라로 찍기', body: '아이패드나 폰의 카메라 앱을 QR에 비추고 뜨는 링크를 눌러요. 기기가 붙으면 이 창은 저절로 닫혀요' },
    { sel: () => $('#pairUrl'), title: '직접 열 때', body: 'QR을 못 찍으면 이 주소를 아이패드·폰 브라우저에 쳐도 돼요', before: () => {} },
  ],
  basics: () => [
    { sel: '#status', title: '연결 상태', body: '파란 점이면 연결된 거예요. 글자는 이 기기 이름이에요' },
    { sel: '#pairBtn', skip: () => isPad() || !!(LOCAL && !LOCAL.token), title: '아이패드·폰 연결', body: '누르면 QR이 떠요. 아이패드나 폰 카메라로 찍으면 바로 붙어요' },
    { sel: '#slip', title: '받은 것', body: '다른 기기에서 보낸 것이 여기에 크게 떠요. <b>복사</b>를 한 번 누르면 이 기기 클립보드에 들어가요' },
    { sel: '#compose', title: '붙여넣기 칸', body: isPad() ? '칸을 길게 눌러 <b>붙여넣기</b>를 누르면 바로 보내져요. 직접 써서 보낼 수도 있어요' : '여기에 붙여넣으면 바로 보내져요. 직접 써서 보낼 수도 있어요' },
    { sel: '#sendClip', title: '클립보드 보내기', body: isPad() ? (!canReadClip() ? '이 연결(http)에서는 누르면 붙여넣기 칸으로 가요. 칸을 길게 눌러 붙여넣으면 보내져요' : S.plat === 'android' ? '복사한 뒤 누르면 바로 보내져요. 처음 한 번은 <b>허용</b>을 눌러요' : '복사한 뒤 누르면 iOS가 <b>붙여넣기</b> 단추를 띄워요. 그걸 누르면 보내져요') : S.win?.ready ? '단축키 대신 눌러도 지금 PC 클립보드를 보내요' : '지금 클립보드를 읽어서 보내요' },
    { sel: '#pickFiles', title: '사진·파일', body: '사진 보관함이나 파일 앱에서 골라서 보내요' },
    { sel: () => $('#quiet').closest('label'), title: '기록 없이 보내기', body: '켜고 보내면 받은 기기가 꺼낸 뒤 바로 지워져요' },
    { sel: '.hist', title: '기록', body: '줄을 누르면 위쪽에 크게 뜨고, 복사·저장·고정·지우기를 할 수 있어요' },
    { sel: '#openSettings', title: '설정', body: '기기 이름, 사진 크기, 기록 기간 등을 바꿔요' },
  ],
  pc: () => {
    if (S.app && S.win && S.win.plat === 'win32') return [
      ...(S.win.ready ? [] : [{ sel: '#winStartBtn', title: '권한 허용하고 켜기', body: '눌러서 뜨는 창에서 허용을 눌러요', wait: () => S.win.ready, doIt: () => winStart(true), doText: '눌러 주기' }]),
      { sel: '#sendHint', title: '단축키', body: '이 키를 누르면 지금 복사한 것이 바로 가요' },
      { sel: '#sendClip', title: 'PC 클립보드 보내기', body: '단축키 대신 눌러도 돼요' },
      { sel: '#openSettings', title: '설정', body: '단축키 바꾸기, 받은 것 자동 넣기, 복사하면 자동으로 보내기를 여기서 정해요' },
    ];
    if (S.installState === 'available') return [
      { sel: '[data-a=install]', title: 'PC 앱으로 설치', body: '눌러서 설치하고, 시작 메뉴에 생긴 클립보드 건네기를 열어요. 그다음 이 따라하기를 한 번 더 해 보세요' },
    ];
    return [{ title: 'PC에서 따라 해보기', body: '윈도우 PC의 <b>Claude 데스크톱 앱</b>에서 이 링크를 열면 설치 버튼이 보여요. 설치한 앱에서 이 따라하기를 다시 눌러 보세요' }];
  },
  receive: () => [
    { sel: '#slip', title: '받은 것', body: '다른 기기에서 보내면 여기에 떠요. 기록의 줄을 눌러도 여기에 떠요', wait: () => !!$('#slip [data-a=copy], #slip [data-a=save]'), waitText: '다른 기기에서 하나 보내 보세요. 오면 저절로 넘어가요' },
    { sel: () => $('#slip [data-a=copy]') || $('#slip [data-a=save]'), title: '복사', body: '한 번 누르면 이 기기 클립보드에 들어가요. 원하는 앱에서 붙여넣기 하세요' },
    { sel: () => $('#slip [data-a=dismiss]'), title: '닫기', body: '다 쓴 것은 닫아요. 기록에는 남아요' },
  ],
  send: () => [
    { sel: '#compose', title: '보낼 내용', body: '연습으로 여기에 짧은 글을 써 보세요', wait: () => !!$('#compose').value.trim(), doIt: () => { const c = $('#compose'); c.value = '따라 하기로 보낸 글'; c.dispatchEvent(new Event('input')); }, doText: '대신 써 주기' },
    { sel: '#sendText', title: '보내기', body: '누르면 연결된 다른 기기로 가요', wait: () => !$('#compose').value.trim(), doIt: () => $('#sendText').click(), doText: '보내 주기' },
    { sel: '.hist', title: '기록에 남아요', body: '보낸 것은 기록에도 남아요. 잘못 보냈으면 아래에 뜨는 <b>되돌리기</b>를 눌러요' },
    { sel: '#sendClip', title: '복사한 것 보내기', body: isPad() ? '다음에는 다른 앱에서 복사한 뒤 이걸 누르고 <b>붙여넣기</b>를 누르세요' : '다음에는 복사한 뒤 이걸 누르거나 단축키를 쓰세요' },
  ],
};
const GUIDE = GuideKit({
  title: '클립보드 건네기 사용법', accent: '#2d4fc4', base: 'guide/', videos: {"pc-to-ipad": {"label": "PC → 아이패드", "sub": "복사하고 단축키 한 번", "dur": 11, "sec": "p2i", "secTitle": "PC → 아이패드"}, "ipad-to-pc": {"label": "아이패드 → PC", "sub": "붙여넣으면 PC 클립보드에", "dur": 10, "sec": "i2p", "secTitle": "아이패드 → PC"}, "files": {"label": "큰 파일 보내기", "sub": "조각 전송·여러 파일", "dur": 22, "sec": "files", "secTitle": "사진·파일 보내기"}, "qr-pair": {"label": "QR로 연결", "sub": "카메라로 찍으면 끝", "dur": 10, "sec": "qr", "secTitle": "QR로 아이패드·폰 연결"}}, dims: GUIDE_DIMS,
  sections: CLIP_SECTIONS, tours: CLIP_TOURS,
  actions: { install: () => installApp() },
});
$('#guideBtn').innerHTML = `${icon('book')}<span class="lbl">사용법</span>`;
$('#guideBtn').addEventListener('click', () => GUIDE.open());
window.__geonnegi.GUIDE = GUIDE;
const pairShow = wirePair();
window.__geonnegi.QR = QR; window.__geonnegi.openPair = openPair;

main().then(() => pairShow());
