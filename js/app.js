(function () {
  'use strict';
  var C = window.PORTAL_CONFIG;
  var LOGO = 'assets/n2soft-logo.png';
  var POC_VER = 'v4';
  var ROLE = { admin: '관리자', maker: '서비스 담당자', member: '일반 직원' };
  var DB_KEY = C.STORAGE_KEY + ':data';
  var SES_KEY = C.STORAGE_KEY + ':session';
  var $app = document.getElementById('app');

  var I = {
    search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    star: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
    ext: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>',
    lock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>'
  };

  /* ---------- 내장 아이콘 ---------- */
  var ICONS = {
    layers: ['시스템', '<path d="m12 3 9 4.5-9 4.5-9-4.5z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>'],
    news: ['뉴스', '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h10A1.5 1.5 0 0 1 17 5.5V18a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z"/><path d="M17 9h2.5a.5.5 0 0 1 .5.5V18a2 2 0 0 1-2 2"/><path d="M7.5 8h6M7.5 11.5h6M7.5 15h3.5"/>'],
    grid: ['앱', '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'],
    chart: ['차트', '<path d="M4 20h16"/><path d="M7 16v-5M12 16V7M17 16v-8"/>'],
    doc: ['문서', '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>'],
    check: ['결재', '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/>'],
    calendar: ['일정', '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'],
    clock: ['근태', '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'],
    users: ['사람', '<circle cx="9" cy="8.5" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.6"/><path d="M18 14.2A6 6 0 0 1 21 20"/>'],
    mail: ['메일', '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>'],
    chat: ['메신저', '<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4A8 8 0 1 1 20 12z"/>'],
    book: ['위키', '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19"/><path d="M9 7h6"/>'],
    code: ['개발', '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>'],
    server: ['서버', '<rect x="4" y="4" width="16" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/><path d="M8 7.5h.01M8 16.5h.01"/>'],
    wallet: ['재무', '<rect x="3.5" y="6" width="17" height="13" rx="2"/><path d="M3.5 10h17"/><path d="M15.5 14.5h2"/>'],
    cart: ['구매', '<path d="M3 4h2l2.2 10.5a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L20 8H6.2"/><circle cx="9.5" cy="19.5" r="1.2"/><circle cx="16.5" cy="19.5" r="1.2"/>'],
    folder: ['파일', '<path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4.5l2 2.5H19a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19.5H5A1.5 1.5 0 0 1 3.5 18z"/>'],
    shield: ['보안', '<path d="M12 3 5 6v5.5c0 4.3 3 7.9 7 9.5 4-1.6 7-5.2 7-9.5V6z"/><path d="m9 12 2 2 4-4"/>'],
    headset: ['지원', '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3.5" y="13.5" width="4" height="6" rx="1.5"/><rect x="16.5" y="13.5" width="4" height="6" rx="1.5"/><path d="M18.5 19.5a3 3 0 0 1-3 2.5H13"/>'],
    globe: ['웹', '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.3-3.5-8.5S9.6 5.9 12 3.5z"/>']
  };
  function svgIcon(k, size) { return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[k][1] + '</svg>'; }

  /* ---------- SHA-256 (비밀번호를 평문으로 저장하지 않기 위해) ---------- */
  var K = (function () {
    var k = [], n = 2;
    while (k.length < 64) {
      var p = true;
      for (var d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; }
      if (p) k.push((Math.cbrt(n) % 1) * 4294967296 | 0);
      n++;
    }
    return k;
  })();
  function sha256(str) {
    var bytes = new TextEncoder().encode(str);
    var len = bytes.length;
    var buf = new Uint8Array(((len + 9 + 63) >> 6) << 6);
    buf.set(bytes); buf[len] = 0x80;
    var dv = new DataView(buf.buffer);
    dv.setUint32(buf.length - 4, (len * 8) >>> 0);
    dv.setUint32(buf.length - 8, Math.floor(len / 0x20000000));
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var W = new Array(64);
    for (var i = 0; i < buf.length; i += 64) {
      for (var t = 0; t < 16; t++) W[t] = dv.getUint32(i + t * 4);
      for (t = 16; t < 64; t++) {
        var x = W[t - 15], y = W[t - 2];
        var s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        var s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d2 = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[t] + W[t]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var mj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d2 + t1) | 0; d2 = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d2) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (v) { return ('00000000' + (v >>> 0).toString(16)).slice(-8); }).join('');
  }
  function hashPw(id, pw) { return sha256('n2portal:' + String(id).toLowerCase() + ':' + pw); }
  function randomPw() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', out = '';
    var r = new Uint32Array(10);
    (window.crypto || window.msCrypto).getRandomValues(r);
    for (var i = 0; i < r.length; i++) out += abc[r[i] % abc.length];
    return out;
  }

  /* ---------- 저장소 ---------- */
  // 브라우저가 저장소를 막아 두었으면(보안 정책, 쿠키 차단 등) 메모리에 대신 보관합니다.
  function makeStore(name) {
    var st = null, mem = {};
    try { st = window[name]; st.setItem('__n2_probe', '1'); st.removeItem('__n2_probe'); } catch (e) { st = null; }
    return {
      ok: !!st,
      get: function (k) {
        if (Object.prototype.hasOwnProperty.call(mem, k)) return JSON.parse(mem[k]);
        try { return st ? JSON.parse(st.getItem(k)) : null; } catch (e) { return null; }
      },
      set: function (k, v) {
        var t = JSON.stringify(v);
        try { if (st) { st.setItem(k, t); delete mem[k]; return; } } catch (e) {}
        mem[k] = t;
      },
      del: function (k) { delete mem[k]; try { if (st) st.removeItem(k); } catch (e) {} }
    };
  }
  var LOCAL = makeStore('localStorage'), SESSION = makeStore('sessionStorage');
  function sdel(k) { LOCAL.del(k); SESSION.del(k); }

  /* ---------- 유틸 ---------- */
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(u) { try { var x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href.replace(/\/$/, '') : ''; } catch (e) { return ''; } }
  function okIcon(v) {
    v = String(v || '');
    if (!v) return '';
    if (/^i:[a-z]+$/.test(v)) return ICONS[v.slice(2)] ? v : '';
    if (/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+\/=]+$/.test(v) && v.length < 300000) return v;
    // 저장소 안의 이미지 (예: assets/icons/eos.png)
    if (/^[A-Za-z0-9_][A-Za-z0-9_\-\/.]*\.(png|jpe?g|gif|webp|svg|ico)$/i.test(v) && v.indexOf('..') < 0 && v.indexOf('//') < 0) return v;
    return safeUrl(v);
  }
  function hostOf(u) { try { return new URL(u).host.replace(/^www\./, ''); } catch (e) { return String(u); } }
  function originOf(u) { try { return new URL(u).origin; } catch (e) { return ''; } }
  function norm(u) { return String(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, ''); }
  function monoOf(n) { var t = String(n || '?').trim() || '?'; return t.charAt(0).toUpperCase(); }
  function pp(w) { var s = String(w), c = s.charCodeAt(s.length - 1); if (c >= 0xAC00 && c <= 0xD7A3) return (c - 0xAC00) % 28 ? '을' : '를'; return '을(를)'; }
  function fmtTime(ts) { try { return new Date(ts).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(p) { return p + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }

  // 주소 첫 단어 → [이름, 분류, 내장 아이콘]
  var WORDS = {
    eos: ['EOS', '업무', 'layers'], news: ['뉴스', '업무', 'news'], sign: ['전자결재', '업무', 'check'], approval: ['전자결재', '업무', 'check'], gw: ['그룹웨어', '업무', 'grid'],
    time: ['근태·휴가', '업무', 'clock'], wiki: ['사내 위키', '업무', 'book'], docs: ['문서함', '업무', 'doc'], drive: ['파일함', '업무', 'folder'], mail: ['메일', '업무', 'mail'],
    cal: ['일정', '업무', 'calendar'], calendar: ['일정', '업무', 'calendar'], meet: ['회의실 예약', '업무', 'users'], edu: ['사내 교육', '업무', 'book'], help: ['헬프데스크', '업무', 'headset'],
    chat: ['메신저', '업무', 'chat'], board: ['프로젝트 보드', '개발', 'grid'], issue: ['이슈 관리', '개발', 'check'], git: ['코드 저장소', '개발', 'code'], ci: ['빌드·배포', '개발', 'server'],
    deploy: ['배포', '개발', 'server'], monitor: ['모니터링', '개발', 'chart'], status: ['서비스 상태', '개발', 'chart'], api: ['API 문서', '개발', 'code'], dev: ['개발 서버', '개발', 'code'],
    crm: ['고객관리 CRM', '영업', 'users'], sales: ['영업 관리', '영업', 'chart'], quote: ['견적·계약', '영업', 'doc'], shop: ['구매 요청', '경영', 'cart'],
    hr: ['인사', '경영', 'users'], fin: ['재무·회계', '경영', 'wallet'], erp: ['ERP', '경영', 'layers'], asset: ['자산 관리', '경영', 'folder'], sec: ['보안', '경영', 'shield']
  };
  function parseUrl(raw) {
    var t = String(raw || '').trim();
    if (!t) return { err: 'URL을 입력하세요.' };
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = 'https://' + t;
    var u;
    try { u = new URL(t); } catch (e) { return { err: '주소 형식이 올바르지 않습니다. 예: https://eos.n2soft.co.kr' }; }
    if (!/^https?:$/.test(u.protocol)) return { err: 'http 또는 https 주소만 등록할 수 있습니다.' };
    var host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host.indexOf('.') < 0 && host !== 'localhost') return { err: '도메인을 확인하세요. 예: https://eos.n2soft.co.kr' };
    var sub = host.split('.')[0];
    var seg = (u.pathname.split('/').filter(Boolean)[0] || '').toLowerCase();
    var hit = WORDS[sub] || WORDS[seg];
    var name = hit ? hit[0] : (sub.length <= 4 ? sub.toUpperCase() : sub.charAt(0).toUpperCase() + sub.slice(1));
    var url = u.protocol + '//' + u.host + u.pathname.replace(/\/+$/, '') + u.search;
    return { url: url, host: host, name: name, cat: hit && C.CATS.indexOf(hit[1]) >= 0 ? hit[1] : C.CATS[0], icon: hit ? 'i:' + hit[2] : u.origin + '/favicon.ico' };
  }

  /* ---------- 데이터 ---------- */
  function fixSvc(s, i) {
    if (!s) return null;
    var url = safeUrl(s.url);
    if (!url) return null;
    return {
      id: String(s.id || ('s' + (i + 1))),
      name: String(s.name || hostOf(url)).slice(0, 60),
      desc: String(s.desc || '').slice(0, 200),
      url: url,
      icon: s.icon === undefined ? originOf(url) + '/favicon.ico' : okIcon(s.icon),
      cat: C.CATS.indexOf(s.cat) >= 0 ? s.cat : C.CATS[0],
      groups: Array.isArray(s.groups) ? s.groups.map(String) : ['all'],
      users: Array.isArray(s.users) ? s.users.map(String) : [],
      owner: String(s.owner || 'admin'),
      on: s.on !== false
    };
  }
  function okUser(u) { return u && typeof u.id === 'string' && u.id && typeof u.name === 'string' && ROLE[u.role] && /^[0-9a-f]{64}$/.test(String(u.pw)); }
  function valid(d) { return d && Array.isArray(d.users) && Array.isArray(d.services) && d.users.some(function (u) { return okUser(u) && u.role === 'admin'; }); }
  function fix(d) {
    return {
      users: d.users.filter(okUser).map(function (u) { return { id: u.id, name: u.name, dept: String(u.dept || C.GROUPS[0]), role: u.role, pw: u.pw }; }),
      services: d.services.map(fixSvc).filter(Boolean),
      favs: d.favs && typeof d.favs === 'object' ? d.favs : {},
      requests: Array.isArray(d.requests) ? d.requests.filter(function (q) { return q && q.id && q.uid && q.sid; }) : []
    };
  }
  function seed() {
    if (C.INITIAL_DATA && valid(C.INITIAL_DATA)) return fix(clone(C.INITIAL_DATA));
    return {
      users: C.USERS.map(function (u) { return { id: u.id, name: u.name, dept: u.dept, role: u.role, pw: u.pwHash || hashPw(u.id, String(u.password || '')) }; }),
      services: C.SERVICES.map(fixSvc).filter(Boolean),
      favs: {}, requests: []
    };
  }
  function load() {
    var d = LOCAL.get(DB_KEY);
    if (d && d.dataVersion === C.DATA_VERSION && valid(d)) return fix(d);
    var fresh = seed();
    db = fresh; save();
    return fresh;
  }
  var db = null;
  function save() { var o = clone(db); o.dataVersion = C.DATA_VERSION; LOCAL.set(DB_KEY, o); }
  db = load();

  function userById(id) { for (var i = 0; i < db.users.length; i++) if (db.users[i].id === id) return db.users[i]; return null; }
  function svcById(id) { for (var i = 0; i < db.services.length; i++) if (db.services[i].id === id) return db.services[i]; return null; }
  function ownerName(id) { var u = userById(id); return u ? u.name : id; }
  function sees(u, s) { return !!u && (u.role === 'admin' || s.groups.indexOf('all') >= 0 || s.groups.indexOf(u.dept) >= 0 || (s.users || []).indexOf(u.id) >= 0); }
  function can(u, s) { return !!s.on && sees(u, s); }
  function canEdit(u, s) { return !!u && !!s && (u.role === 'admin' || s.owner === u.id); }
  function isManager(u) { return !!u && (u.role === 'admin' || u.role === 'maker'); }
  function groupText(s) { var g = s.groups.indexOf('all') >= 0 ? '전체 직원' : (s.groups.length ? s.groups.join(', ') : ''); return g || (s.users && s.users.length ? '개별 허용만' : '지정 안 됨'); }
  function hasReq(uid2, sid) { return db.requests.some(function (q) { return q.uid === uid2 && q.sid === sid; }); }
  function relevantRequests(u) {
    if (!isManager(u)) return [];
    return db.requests.filter(function (q) {
      var s = svcById(q.sid), who = userById(q.uid);
      if (!s || !who || sees(who, s)) return false;
      return u.role === 'admin' || s.owner === u.id;
    });
  }
  function adminCount() { return db.users.filter(function (u) { return u.role === 'admin'; }).length; }

  /* ---------- 세션 ---------- */
  function getSession() { return SESSION.get(SES_KEY) || LOCAL.get(SES_KEY); }
  function setSession(id, keep) { sdel(SES_KEY); (keep ? LOCAL : SESSION).set(SES_KEY, { uid: id, at: Date.now() }); }
  function me() { var s = getSession(); return s ? userById(s.uid) : null; }

  /* ---------- 화면 상태 ---------- */
  function blankForm() { return { step: 'url', raw: '', err: '', url: '', host: '', icon: '', iconErr: '', name: '', desc: '', cat: C.CATS[0], groups: ['all'], users: [], editId: null }; }
  function readIcon(file) {
    var f = ui.form;
    if (!file) return;
    if (!/^image\//.test(file.type)) { f.iconErr = '이미지 파일만 올릴 수 있습니다.'; render(); return; }
    if (file.size > 5 * 1024 * 1024) { f.iconErr = '5MB 이하 이미지를 올려 주세요.'; render(); return; }
    var src = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var S = 128, c = document.createElement('canvas'); c.width = S; c.height = S;
      var w = img.naturalWidth || S, h = img.naturalHeight || S, k = Math.min(S / w, S / h);
      c.getContext('2d').drawImage(img, (S - w * k) / 2, (S - h * k) / 2, w * k, h * k);
      URL.revokeObjectURL(src);
      var data = ''; try { data = c.toDataURL('image/png'); } catch (e) {}
      if (okIcon(data)) { f.icon = data; f.iconErr = ''; } else f.iconErr = '이미지를 읽지 못했습니다. 다른 파일로 해 보세요.';
      render();
    };
    img.onerror = function () { URL.revokeObjectURL(src); f.iconErr = '이미지를 읽지 못했습니다. 다른 파일로 해 보세요.'; render(); };
    img.src = src;
  }
  function blankUser() { return { id: '', name: '', dept: C.GROUPS[0], role: 'member', pw: '', err: '' }; }
  function freshUi() { return { loginId: '', loginErr: '', keep: false, q: '', cat: '전체', flash: null, pendingDel: null, pendingUserDel: null, form: blankForm(), newUser: blankUser(), exportText: '', importText: '', importErr: '', confirmReset: false, pwErr: '', confirmWipe: false, loginNote: '' }; }
  var ui = freshUi();
  function flash(msg, code) { ui.flash = { msg: msg, code: code || '' }; }

  /* ---------- 라우팅 ---------- */
  var ROUTES = ['login', 'portal', 'password', 'admin', 'admin-requests', 'admin-users', 'admin-settings'];
  function currentRoute(u) {
    var r = (location.hash || '').replace(/^#/, '') || 'portal';
    if (ROUTES.indexOf(r) < 0) r = 'portal';
    if (!u) return 'login';
    if (r === 'login') return 'portal';
    if (r.indexOf('admin') === 0 && !isManager(u)) return 'portal';
    if ((r === 'admin-users' || r === 'admin-settings') && u.role !== 'admin') return 'admin';
    return r;
  }
  function go(r) { if (location.hash === '#' + r) render(); else location.hash = r; }
  function focusId(id) { var el = document.getElementById(id); if (el) el.focus(); }

  function render() {
    var u = me();
    var r = currentRoute(u);
    var body;
    if (r === 'login') { $app.innerHTML = viewLogin(); document.title = '로그인 · 엔투소프트 통합 포털'; return; }
    if (r === 'portal') body = viewPortal(u);
    else if (r === 'password') body = viewPassword(u);
    else body = viewAdmin(u, r);
    $app.innerHTML = shell(u, r, body);
    document.title = (r === 'portal' ? '서비스' : r === 'password' ? '비밀번호 변경' : '관리 콘솔') + ' · 엔투소프트 통합 포털';
  }

  /* ---------- 화면: 로그인 ---------- */
  function viewLogin() {
    return '<div class="login"><main class="login-main">' +
      '<img class="login-logo" src="' + LOGO + '" alt="N2SOFT">' +
      '<form class="login-card" data-submit="login" novalidate>' +
        '<div><h1>통합 포털</h1><p class="sub">엔투소프트 사내 계정으로 로그인하세요.</p></div>' +
        '<div class="field"><label for="lg-id">아이디</label><input class="in" id="lg-id" name="uid" autocomplete="username" autocapitalize="off" spellcheck="false" value="' + esc(ui.loginId) + '"></div>' +
        '<div class="field"><label for="lg-pw">비밀번호</label><input class="in" id="lg-pw" name="upw" type="password" autocomplete="current-password"></div>' +
        '<label class="check"><input type="checkbox" name="keep"' + (ui.keep ? ' checked' : '') + '><span>로그인 상태 유지</span></label>' +
        (ui.loginErr ? '<p class="err" role="alert">' + esc(ui.loginErr) + '</p>' : '') +
        (ui.loginNote ? '<p class="hint" role="status">' + esc(ui.loginNote) + '</p>' : '') +
        '<button class="btn btn-primary btn-lg" type="submit">로그인</button>' +
      '</form>' +
      (C.SHOW_TEST_ACCOUNTS ? '<div class="demo"><p class="hint">테스트 계정 (PoC 전용). 누르면 아이디와 비밀번호가 들어가고 바로 로그인됩니다.</p><div class="demo-list">' +
        C.USERS.map(function (u) {
          return '<button type="button" data-act="demo" data-id="' + esc(u.id) + '"><b>' + esc(u.name) + '</b><span>' + ROLE[u.role] + '</span></button>';
        }).join('') + '</div>' +
        (ui.confirmWipe
          ? '<div class="row-wrap" style="align-items:center"><span class="hint">이 브라우저에 저장된 PoC 데이터를 모두 지울까요?</span><button class="btn btn-danger btn-sm" type="button" data-act="wipeYes">지우기</button><button class="btn btn-text btn-sm" type="button" data-act="wipeNo">취소</button></div>'
          : '<div><button class="btn btn-text btn-sm" type="button" data-act="wipeAsk" style="padding:0;color:var(--mute)">PoC 데이터 초기화</button></div>') +
        '</div>' : '') +
      '</main>' +
      '<footer class="login-foot">' + (LOCAL.ok ? '' : '<div class="warn">이 브라우저는 저장 기능을 막고 있어 새로고침하거나 창을 닫으면 처음 상태로 돌아갑니다. 로그인과 테스트는 그대로 됩니다.</div>') + '<div>엔투소프트 임직원 전용 시스템입니다. 허가받지 않은 사용자의 접근을 금지합니다.</div><div>© N2SOFT · PoC ' + POC_VER + '</div></footer></div>';
  }

  /* ---------- 화면: 공통 틀 ---------- */
  function shell(u, r, body) {
    var pend = relevantRequests(u).length;
    var on = function (cond) { return cond ? ' class="on" aria-current="page"' : ''; };
    return '<header class="top"><div class="top-in">' +
      '<a class="brand" href="#portal"><img src="' + LOGO + '" alt="N2SOFT"><span class="brand-sep" aria-hidden="true"></span><span class="brand-name">통합 포털</span></a>' +
      '<nav class="nav" aria-label="주요 메뉴"><a href="#portal"' + on(r === 'portal') + '>서비스</a>' +
        (isManager(u) ? '<a href="#admin"' + on(r.indexOf('admin') === 0) + '>관리 콘솔' + (pend ? '<span class="badge">' + pend + '</span><span class="sr">건 대기</span>' : '') + '</a>' : '') +
      '</nav>' +
      '<div class="who"><span class="avatar" aria-hidden="true">' + esc(u.name.charAt(0)) + '</span>' +
        '<span class="who-t"><b>' + esc(u.name) + '</b><small>' + esc(u.dept) + '팀 · ' + ROLE[u.role] + '</small></span>' +
        '<a class="btn btn-text btn-sm" href="#password"' + (r === 'password' ? ' aria-current="page"' : '') + '>비밀번호 변경</a>' +
        '<button class="btn btn-outline btn-sm" type="button" data-act="logout">로그아웃</button></div>' +
      '</div></header><main class="wrap">' + body + '</main>' +
      '<footer class="foot">엔투소프트 통합 포털 PoC ' + POC_VER + '. ' + (LOCAL.ok ? '등록한 내용은 이 브라우저에만 저장됩니다.' : '이 브라우저는 저장 기능을 막고 있어 새로고침하면 처음 상태로 돌아갑니다.') + '</footer>';
  }
  function flashHtml() {
    if (!ui.flash) return '';
    return '<div class="flash" role="status">' + I.check + '<span>' + esc(ui.flash.msg) + '</span>' + (ui.flash.code ? '<code>' + esc(ui.flash.code) + '</code><span class="hint">이 화면을 벗어나면 다시 볼 수 없습니다.</span>' : '') + '</div>';
  }
  function iconHtml(s, sm) {
    var v = s.icon || '', cls = 'ico' + (sm ? ' sm' : '');
    if (v.indexOf('i:') === 0 && ICONS[v.slice(2)]) return '<span class="' + cls + '" aria-hidden="true">' + svgIcon(v.slice(2), sm ? 18 : 22) + '</span>';
    return '<span class="' + cls + '" aria-hidden="true">' + esc(monoOf(s.name)) +
      (v ? '<img src="' + esc(v) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + '</span>';
  }

  /* ---------- 화면: 포털 ---------- */
  function viewPortal(u) {
    var mine = db.services.filter(function (s) { return can(u, s); });
    var cats = ['전체'].concat(C.CATS.filter(function (c) { return mine.some(function (s) { return s.cat === c; }); }));
    if (cats.indexOf(ui.cat) < 0) ui.cat = '전체';
    var lead = (u.role === 'admin'
      ? '관리자 계정이라 공개된 서비스 ' + mine.length + '개를 모두 볼 수 있습니다.'
      : esc(u.dept) + '팀 ' + esc(u.name) + '님이 쓸 수 있는 서비스는 ' + mine.length + '개입니다.') +
      (mine.length > 1 ? ' 별표를 누르면 맨 앞에 고정됩니다.' : '');
    var chips = cats.length > 2 ? '<div class="chips" role="group" aria-label="분류">' + cats.map(function (c) {
      var n = c === '전체' ? mine.length : mine.filter(function (s) { return s.cat === c; }).length;
      return '<button type="button" class="chip" data-act="cat" data-v="' + esc(c) + '" aria-pressed="' + (c === ui.cat) + '">' + esc(c) + '<span class="n">' + n + '</span></button>';
    }).join('') + '</div>' : '';
    var locked = C.SHOW_LOCKED ? db.services.filter(function (s) { return s.on && !can(u, s); }) : [];
    var lockedHtml = locked.length ? '<section class="locked" aria-labelledby="lk-h"><div class="sec-head"><h2 id="lk-h">권한이 필요한 서비스 <span class="n">' + locked.length + '</span></h2><p class="hint">요청하면 서비스 담당자나 관리자가 승인합니다.</p></div><div class="lock-grid">' +
      locked.map(function (s) {
        return '<div class="lock"><span class="lock-i" aria-hidden="true">' + I.lock + '</span><div class="lock-t"><b>' + esc(s.name) + '</b><span>' + esc(groupText(s)) + ' 전용</span></div>' +
          (hasReq(u.id, s.id) ? '<span class="done">요청됨</span>' : '<button class="btn btn-outline btn-sm" type="button" data-act="request" data-id="' + esc(s.id) + '">권한 요청</button>') + '</div>';
      }).join('') + '</div></section>' : '';
    return '<div class="head"><div><h1>안녕하세요, ' + esc(u.name) + '님</h1><p class="lead">' + lead + '</p></div>' +
      (mine.length ? '<div class="search">' + I.search + '<label class="sr" for="svc-search">서비스 검색</label><input class="in" id="svc-search" type="search" value="' + esc(ui.q) + '" placeholder="서비스 이름이나 주소로 검색" autocomplete="off"></div>' : '') +
      '</div>' + chips + '<div id="cards" class="grid">' + cardsHtml(u) + '</div>' + lockedHtml;
  }
  function cardsHtml(u) {
    var favs = db.favs[u.id] || [];
    var q = ui.q.trim().toLowerCase();
    var list = db.services.filter(function (s) {
      return can(u, s) && (ui.cat === '전체' || s.cat === ui.cat) && (!q || (s.name + ' ' + s.desc + ' ' + s.url).toLowerCase().indexOf(q) >= 0);
    });
    list.sort(function (a, b) { return (favs.indexOf(b.id) >= 0 ? 1 : 0) - (favs.indexOf(a.id) >= 0 ? 1 : 0); });
    if (!list.length) return '<div class="empty">' + (q ? '‘' + esc(ui.q.trim()) + '’ 검색 결과가 없습니다.' : '아직 쓸 수 있는 서비스가 없습니다.' + (C.SHOW_LOCKED ? ' 필요한 서비스는 아래에서 권한을 요청하세요.' : ' 관리자에게 문의하세요.')) + '</div>';
    return list.map(function (s) {
      var fav = favs.indexOf(s.id) >= 0;
      return '<article class="card"><div class="card-top">' + iconHtml(s) +
        '<div class="card-t"><h3>' + esc(s.name) + '</h3><div class="mono">' + esc(hostOf(s.url)) + '</div></div>' +
        '<button class="star" type="button" data-act="fav" data-id="' + esc(s.id) + '" aria-pressed="' + fav + '" aria-label="' + esc(s.name) + (fav ? ' 즐겨찾기 해제' : ' 즐겨찾기에 추가') + '">' + I.star + '</button></div>' +
        (s.desc ? '<p class="desc">' + esc(s.desc) + '</p>' : '') +
        '<div class="card-foot"><span>' + esc(s.cat) + ' · 담당 ' + esc(ownerName(s.owner)) + '</span>' +
        '<a class="btn btn-dark btn-sm" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">열기' + I.ext + '<span class="sr"> (새 창)</span></a></div></article>';
    }).join('');
  }
  function renderCards() { var u = me(); var el = document.getElementById('cards'); if (u && el) el.innerHTML = cardsHtml(u); }

  /* ---------- 화면: 비밀번호 변경 ---------- */
  function viewPassword(u) {
    return '<div class="head"><div><h1>비밀번호 변경</h1><p class="lead">' + esc(u.name) + '님(' + esc(u.id) + ')의 비밀번호를 바꿉니다. 8자 이상으로 정하세요.</p></div></div>' + flashHtml() +
      '<form class="panel narrow" data-submit="changePw" novalidate>' +
      '<div class="field"><label for="pw-cur">현재 비밀번호</label><input class="in" id="pw-cur" name="cur" type="password" autocomplete="current-password"></div>' +
      '<div class="field"><label for="pw-new">새 비밀번호</label><input class="in" id="pw-new" name="nw" type="password" autocomplete="new-password"></div>' +
      '<div class="field"><label for="pw-new2">새 비밀번호 확인</label><input class="in" id="pw-new2" name="nw2" type="password" autocomplete="new-password"></div>' +
      (ui.pwErr ? '<p class="err" role="alert">' + esc(ui.pwErr) + '</p>' : '') +
      '<div class="row-wrap"><button class="btn btn-primary" type="submit">변경</button><a class="btn btn-outline" href="#portal">돌아가기</a></div></form>';
  }

  /* ---------- 화면: 관리 콘솔 ---------- */
  function viewAdmin(u, r) {
    var isA = u.role === 'admin';
    var rows = isA ? db.services : db.services.filter(function (s) { return s.owner === u.id; });
    var reqs = relevantRequests(u);
    var tabs = [['admin', '서비스', rows.length], ['admin-requests', '권한 요청', reqs.length]];
    if (isA) tabs.push(['admin-users', '사용자', db.users.length], ['admin-settings', '설정', null]);
    var head = '<div class="head"><div><h1>' + (isA ? '관리 콘솔' : '내 서비스 관리') + '</h1><p class="lead">' +
      (isA ? '서비스를 URL로 등록하고 부서별로 누가 볼 수 있는지 정합니다. 직원 계정과 권한도 여기서 관리합니다.'
           : '직접 만든 서비스를 URL로 등록하고 볼 수 있는 부서를 정합니다. 다른 사람이 등록한 서비스는 관리자만 고칠 수 있습니다.') +
      '</p></div></div><nav class="tabs" aria-label="관리 메뉴">' + tabs.map(function (t) {
        return '<a href="#' + t[0] + '"' + (r === t[0] ? ' class="on" aria-current="page"' : '') + '>' + t[1] + (t[2] !== null ? ' <span class="n">' + t[2] + '</span>' : '') + '</a>';
      }).join('') + '</nav>';
    var body = r === 'admin' ? tabSvc(u, rows) : r === 'admin-requests' ? tabReq(reqs) : r === 'admin-users' ? tabUsers(u) : tabSettings();
    return head + flashHtml() + body;
  }

  function tabSvc(u, rows) {
    var list = rows.length
      ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th scope="col">서비스</th><th scope="col">접근 권한</th><th scope="col">등록자</th><th scope="col">공개</th><th scope="col">관리</th></tr></thead><tbody>' + rows.map(rowHtml).join('') + '</tbody></table></div>'
      : '<div class="empty">아직 등록한 서비스가 없습니다. URL을 넣어 첫 서비스를 등록하세요.</div>';
    return '<div class="split">' + formPanel() + '<section class="list" aria-labelledby="ls-h"><div class="sec-head"><h2 id="ls-h">' +
      (u.role === 'admin' ? '등록된 서비스' : '내가 등록한 서비스') + '</h2><span class="hint">공개 ' +
      rows.filter(function (s) { return s.on; }).length + '개, 숨김 ' + rows.filter(function (s) { return !s.on; }).length + '개</span></div>' + list + '</section></div>';
  }
  function rowHtml(s) {
    var conf = ui.pendingDel === s.id;
    var viewers = db.users.filter(function (x) { return sees(x, s); }).length;
    var id = esc(s.id);
    return '<tr class="' + (s.on ? '' : 'off') + '"><td><div class="svc-cell">' + iconHtml(s, true) + '<div><b>' + esc(s.name) + '</b><a class="mono" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(hostOf(s.url)) + '</a></div></div></td>' +
      '<td><div>' + esc(groupText(s)) + '</div><div class="sub2">직원 ' + viewers + '명' + (s.users.length ? ', 개별 허용 ' + s.users.length + '명' : '') + '</div></td>' +
      '<td class="nowrap">' + esc(ownerName(s.owner)) + '</td>' +
      '<td><button class="switch" type="button" role="switch" aria-checked="' + s.on + '" aria-label="' + esc(s.name) + ' 포털에 공개" data-act="toggleOn" data-id="' + id + '"><span></span></button></td>' +
      '<td>' + (conf
        ? '<span class="acts"><span class="sub2">삭제할까요?</span><button class="btn btn-danger btn-sm" type="button" data-act="delYes" data-id="' + id + '">삭제</button><button class="btn btn-text btn-sm" type="button" data-act="delNo">취소</button></span>'
        : '<span class="acts"><button class="btn btn-text btn-sm" type="button" data-act="edit" data-id="' + id + '">편집</button><button class="btn btn-text btn-sm muted" type="button" data-act="delAsk" data-id="' + id + '">삭제</button></span>') +
      '</td></tr>';
  }
  function formPanel() {
    var f = ui.form, editing = !!f.editId;
    if (f.step !== 'detail') {
      return '<section class="panel" aria-labelledby="rg-h"><div><h2 id="rg-h">URL로 서비스 등록</h2><p class="hint">주소만 넣으면 이름과 아이콘을 채워 드립니다. 확인한 뒤 볼 수 있는 부서만 고르세요.</p></div>' +
        '<form class="stack-s" data-submit="fetch" novalidate><label class="lbl" for="rg-url">서비스 URL</label>' +
        '<div class="row"><input class="in mono-in" id="rg-url" data-model="form.raw" value="' + esc(f.raw) + '" placeholder="https://" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn btn-dark" type="submit">불러오기</button></div>' +
        (f.err ? '<p class="err" role="alert">' + esc(f.err) + '</p>' : '') +
        '<p class="hint">eos.n2soft.co.kr 처럼 https:// 없이 넣어도 됩니다.</p></form></section>';
    }
    var probe = { groups: f.groups, users: f.users };
    var vc = db.users.filter(function (x) { return sees(x, probe); }).length, total = db.users.length;
    var vText = !f.groups.length && !f.users.length ? '아직 고른 부서가 없습니다. 지금은 관리자만 볼 수 있습니다.'
      : vc === total ? '직원 ' + total + '명 모두의 포털에 보입니다.'
      : '직원 ' + total + '명 중 ' + vc + '명의 포털에 보입니다. 관리자는 항상 볼 수 있습니다.';
    var chip = function (act, v, label, on) { return '<button type="button" class="chip" data-act="' + act + '" data-v="' + esc(v) + '" aria-pressed="' + on + '">' + esc(label) + '</button>'; };
    return '<section class="panel" aria-labelledby="rg-h"><div><h2 id="rg-h">' + (editing ? '서비스 편집' : 'URL로 서비스 등록') + '</h2><p class="hint">' +
      (editing ? '이름, 설명, 아이콘, 분류, 접근 권한을 바꿀 수 있습니다.' : '자동으로 채운 내용을 확인하고 볼 수 있는 부서를 고르면 끝입니다.') + '</p></div>' +
      '<form class="stack" data-submit="save" novalidate>' +
      '<div class="stack-s"><div class="preview">' + iconHtml({ name: f.name || f.host, icon: f.icon }) + '<div><b id="pv-name">' + esc(f.name.trim() || '이름 없음') + '</b><div class="mono">' + esc(f.url) + '</div></div>' +
        (editing ? '' : '<button class="btn btn-text btn-sm" type="button" data-act="formReset">주소 변경</button>') + '</div>' +
        '<p class="hint">' + (editing ? '주소를 바꾸려면 삭제한 뒤 다시 등록하세요.' : '이름과 아이콘은 주소를 보고 골랐으니 아래에서 확인하세요. 다른 사이트의 페이지 제목은 브라우저 보안 정책 때문에 읽어 올 수 없습니다.') + '</p></div>' +
      '<div class="field"><label for="rg-name">서비스 이름</label><input class="in" id="rg-name" data-model="form.name" value="' + esc(f.name) + '" maxlength="60"></div>' +
      '<div class="field"><label for="rg-desc">한 줄 설명 <span class="muted">(선택)</span></label><input class="in" id="rg-desc" data-model="form.desc" value="' + esc(f.desc) + '" maxlength="200" placeholder="예: 사내 소식과 공지"></div>' +
      '<fieldset><legend>아이콘</legend><div class="icon-pick">' + Object.keys(ICONS).map(function (k) {
          return '<button type="button" class="ipk" data-act="pickIcon" data-v="i:' + k + '" aria-pressed="' + (f.icon === 'i:' + k) + '" aria-label="' + ICONS[k][0] + ' 아이콘" title="' + ICONS[k][0] + '">' + svgIcon(k, 20) + '</button>';
        }).join('') + '</div>' +
        '<div class="chips" style="margin-top:10px">' +
          '<button type="button" class="chip" data-act="pickIcon" data-v="site" aria-pressed="' + /^https?:/.test(f.icon) + '">사이트 favicon</button>' +
          '<button type="button" class="chip" data-act="pickIcon" data-v="letter" aria-pressed="' + (f.icon === '') + '">이름 첫 글자</button>' +
          '<label class="chip upload' + (f.icon.indexOf('data:') === 0 ? ' on' : '') + '">이미지 올리기<input class="sr" type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml" data-upload="icon"></label>' +
        '</div>' +
        (f.iconErr ? '<p class="err" role="alert" style="margin-top:8px">' + esc(f.iconErr) + '</p>' : '<p class="hint" style="margin-top:8px">올린 이미지는 정사각형 128px로 줄여 저장합니다. favicon은 사이트에 없으면 이름 첫 글자로 보입니다.</p>') +
      '</fieldset>' +
      '<fieldset><legend>분류</legend><div class="chips">' + C.CATS.map(function (c) { return chip('formCat', c, c, f.cat === c); }).join('') + '</div></fieldset>' +
      '<fieldset><legend>접근 권한</legend><div class="chips">' + chip('formGroup', 'all', '전체 직원', f.groups.indexOf('all') >= 0) +
        C.GROUPS.map(function (g) { return chip('formGroup', g, g, f.groups.indexOf(g) >= 0); }).join('') + '</div>' +
        (f.users.length ? '<p class="hint" style="margin:12px 0 8px">개별로 허용한 직원 (누르면 해제)</p><div class="chips">' + f.users.map(function (id) {
          return '<button type="button" class="chip" data-act="formUserRm" data-v="' + esc(id) + '" aria-label="' + esc(ownerName(id)) + ' 개별 허용 해제">' + esc(ownerName(id)) + '<span class="chip-x" aria-hidden="true">×</span></button>';
        }).join('') + '</div>' : '') +
        '<p class="hint" style="margin-top:8px;color:var(--body)">' + vText + '</p></fieldset>' +
      (f.err ? '<p class="err" role="alert">' + esc(f.err) + '</p>' : '') +
      '<div class="row-wrap"><button class="btn btn-primary" type="submit">' + (editing ? '저장' : '등록하기') + '</button><button class="btn btn-outline" type="button" data-act="formReset">취소</button></div>' +
      '</form></section>';
  }

  function tabReq(reqs) {
    if (!reqs.length) return '<div class="empty">대기 중인 권한 요청이 없습니다. 직원이 포털에서 권한을 요청하면 여기에 나타납니다.</div>';
    return '<div class="tbl-wrap"><table class="tbl sm"><thead><tr><th scope="col">직원</th><th scope="col">요청한 서비스</th><th scope="col">요청 시각</th><th scope="col">처리</th></tr></thead><tbody>' +
      reqs.map(function (q) {
        var who = userById(q.uid), s = svcById(q.sid);
        return '<tr><td><b>' + esc(who.name) + '</b><div class="sub2">' + esc(who.dept) + '팀</div></td><td>' + esc(s.name) + '</td><td class="nowrap">' + esc(fmtTime(q.at)) + '</td>' +
          '<td><span class="acts"><button class="btn btn-dark btn-sm" type="button" data-act="reqOk" data-id="' + esc(q.id) + '">승인</button><button class="btn btn-text btn-sm" type="button" data-act="reqNo" data-id="' + esc(q.id) + '">거절</button></span></td></tr>';
      }).join('') + '</tbody></table></div><p class="note">승인하면 그 직원에게만 개별로 열립니다. 부서 전체에 열려면 서비스 편집에서 접근 권한을 바꾸세요.</p>';
  }

  function tabUsers(u) {
    var n = ui.newUser;
    var opts = function (list, cur) { return list.map(function (v) { var val = Array.isArray(v) ? v[0] : v, lab = Array.isArray(v) ? v[1] : v; return '<option value="' + esc(val) + '"' + (val === cur ? ' selected' : '') + '>' + esc(lab) + '</option>'; }).join(''); };
    var roleOpts = [['admin', ROLE.admin], ['maker', ROLE.maker], ['member', ROLE.member]];
    var deptList = function (cur) { return C.GROUPS.indexOf(cur) >= 0 ? C.GROUPS : C.GROUPS.concat([cur]); };
    var rows = db.users.map(function (x) {
      var self = x.id === u.id, conf = ui.pendingUserDel === x.id, id = esc(x.id);
      var access = db.services.filter(function (s) { return can(x, s); }).length;
      return '<tr><td><b>' + esc(x.name) + '</b><div class="mono">' + id + '</div></td>' +
        '<td><select class="in" aria-label="' + esc(x.name) + ' 부서" data-change="userDept" data-id="' + id + '">' + opts(deptList(x.dept), x.dept) + '</select></td>' +
        '<td><select class="in" aria-label="' + esc(x.name) + ' 역할" data-change="userRole" data-id="' + id + '"' + (self ? ' disabled' : '') + '>' + opts(roleOpts, x.role) + '</select></td>' +
        '<td class="nowrap">' + access + '개</td>' +
        '<td>' + (conf
          ? '<span class="acts"><span class="sub2">삭제할까요?</span><button class="btn btn-danger btn-sm" type="button" data-act="userDelYes" data-id="' + id + '">삭제</button><button class="btn btn-text btn-sm" type="button" data-act="userDelNo">취소</button></span>'
          : '<span class="acts"><button class="btn btn-text btn-sm" type="button" data-act="pwReset" data-id="' + id + '">비밀번호 초기화</button>' + (self ? '' : '<button class="btn btn-text btn-sm muted" type="button" data-act="userDelAsk" data-id="' + id + '">삭제</button>') + '</span>') +
        '</td></tr>';
    }).join('');
    return '<div class="roles"><div><b>관리자</b><span>모든 서비스와 직원 계정을 관리합니다. 공개된 서비스는 모두 보입니다.</span></div>' +
      '<div><b>서비스 담당자</b><span>직접 만든 서비스를 URL로 등록하고 볼 수 있는 부서를 정합니다.</span></div>' +
      '<div><b>일반 직원</b><span>소속 부서에 열린 서비스와 전체 공개 서비스만 씁니다.</span></div></div>' +
      '<div class="split"><section class="panel" aria-labelledby="nu-h"><div><h2 id="nu-h">직원 추가</h2><p class="hint">처음 비밀번호를 알려 주고, 로그인한 뒤 바꾸도록 안내하세요.</p></div>' +
      '<form class="stack" data-submit="addUser" novalidate>' +
        '<div class="field"><label for="nu-id">아이디</label><input class="in mono-in" id="nu-id" data-model="newUser.id" value="' + esc(n.id) + '" autocomplete="off" autocapitalize="off" spellcheck="false"><span class="hint">영문, 숫자, . _ - 로 3~30자</span></div>' +
        '<div class="field"><label for="nu-name">이름</label><input class="in" id="nu-name" data-model="newUser.name" value="' + esc(n.name) + '" maxlength="30"></div>' +
        '<div class="two"><div class="field"><label for="nu-dept">부서</label><select class="in" id="nu-dept" data-model="newUser.dept" style="width:100%">' + opts(C.GROUPS, n.dept) + '</select></div>' +
        '<div class="field"><label for="nu-role">역할</label><select class="in" id="nu-role" data-model="newUser.role" style="width:100%">' + opts(roleOpts, n.role) + '</select></div></div>' +
        '<div class="field"><label for="nu-pw">처음 비밀번호</label><input class="in mono-in" id="nu-pw" data-model="newUser.pw" value="' + esc(n.pw) + '" autocomplete="new-password" spellcheck="false"><span class="hint">8자 이상</span></div>' +
        (n.err ? '<p class="err" role="alert">' + esc(n.err) + '</p>' : '') +
        '<div class="row-wrap"><button class="btn btn-primary" type="submit">추가</button></div></form></section>' +
      '<section class="list" aria-labelledby="ul-h"><div class="sec-head"><h2 id="ul-h">직원 목록</h2><span class="hint">본인 역할은 바꿀 수 없습니다.</span></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th scope="col">직원</th><th scope="col">부서</th><th scope="col">역할</th><th scope="col">쓸 수 있는 서비스</th><th scope="col">관리</th></tr></thead><tbody>' + rows + '</tbody></table></div></section></div>';
  }

  function tabSettings() {
    return '<div class="blocks">' +
      '<section class="block"><div><h2>데이터 내보내기</h2><p class="hint">등록한 서비스, 직원, 권한을 JSON으로 꺼냅니다. 비밀번호는 해시로만 들어갑니다.</p></div>' +
        '<div class="row-wrap"><button class="btn btn-dark" type="button" data-act="exportJson">JSON 만들기</button>' + (ui.exportText ? '<button class="btn btn-outline" type="button" data-act="copyJson">복사</button>' : '') + '</div>' +
        (ui.exportText ? '<label class="sr" for="ex-t">내보낸 JSON</label><textarea class="in" id="ex-t" readonly>' + esc(ui.exportText) + '</textarea>' : '') + '</section>' +
      '<section class="block"><div><h2>모든 직원에게 같은 목록 배포하기</h2><p class="hint">이 PoC는 브라우저마다 따로 저장됩니다. 직원 모두가 같은 서비스와 권한을 보게 하려면 다음 순서로 다시 배포하세요.</p></div>' +
        '<ol class="steps"><li>왼쪽에서 JSON을 만들어 복사합니다.</li><li>HTML 파일 위쪽 <code>PORTAL_CONFIG</code>의 <code>INITIAL_DATA: null</code> 자리에 붙여 넣습니다.</li><li><code>DATA_VERSION</code> 숫자를 1 올리고 파일을 다시 올립니다.</li><li>직원 브라우저는 다음 접속 때 새 데이터로 바뀝니다. 즐겨찾기와 대기 중인 요청은 함께 바뀝니다.</li></ol></section>' +
      '<section class="block"><div><h2>가져오기</h2><p class="hint">다른 브라우저에서 내보낸 JSON을 붙여 넣으면 이 브라우저의 데이터를 그대로 바꿉니다.</p></div>' +
        '<label class="sr" for="im-t">가져올 JSON</label><textarea class="in" id="im-t" data-model="importText" spellcheck="false">' + esc(ui.importText) + '</textarea>' +
        (ui.importErr ? '<p class="err" role="alert">' + esc(ui.importErr) + '</p>' : '') +
        '<div class="row-wrap"><button class="btn btn-dark" type="button" data-act="importJson">가져오기</button></div></section>' +
      '<section class="block"><div><h2>처음 상태로 되돌리기</h2><p class="hint">이 브라우저에 저장된 서비스, 직원, 요청을 모두 지우고 파일에 적힌 처음 데이터로 돌아갑니다.</p></div>' +
        '<div class="row-wrap">' + (ui.confirmReset
          ? '<span class="sub2" style="align-self:center">정말 되돌릴까요?</span><button class="btn btn-danger" type="button" data-act="resetYes">되돌리기</button><button class="btn btn-text" type="button" data-act="resetNo">취소</button>'
          : '<button class="btn btn-danger" type="button" data-act="resetAsk">초기화</button>') + '</div></section>' +
      '</div>';
  }

  /* ---------- 동작 ---------- */
  function needAdmin() { var u = me(); return u && u.role === 'admin' ? u : null; }
  var ACT = {
    demo: function (el) {
      var id = el.dataset.id, f = $app.querySelector('form[data-submit=login]');
      var cfg = C.USERS.filter(function (x) { return x.id === id; })[0];
      if (f && cfg) { f.elements.uid.value = cfg.id; f.elements.upw.value = String(cfg.password || ''); }
      var u = userById(id);
      if (!u) { ui.loginId = id; ui.loginErr = '‘' + id + '’ 계정이 이 브라우저의 PoC 데이터에 없습니다. 아래 PoC 데이터 초기화를 눌러 주세요.'; render(); return; }
      setSession(u.id, !!(f && f.elements.keep.checked));
      ui = freshUi();
      go('portal');
    },
    wipeAsk: function () { ui.confirmWipe = true; render(); },
    wipeNo: function () { ui.confirmWipe = false; render(); },
    wipeYes: function () {
      LOCAL.del(DB_KEY); sdel(SES_KEY);
      db = load(); ui = freshUi();
      ui.loginNote = 'PoC 데이터를 처음 상태로 되돌렸습니다. 테스트 계정으로 다시 들어가 보세요.';
      go('login');
    },
    logout: function () { sdel(SES_KEY); ui = freshUi(); go('login'); },
    cat: function (el) { ui.cat = el.dataset.v; render(); },
    fav: function (el) {
      var u = me(), id = el.dataset.id, f = db.favs[u.id] || [];
      db.favs[u.id] = f.indexOf(id) >= 0 ? f.filter(function (x) { return x !== id; }) : f.concat([id]);
      save(); renderCards();
      var b = $app.querySelector('.star[data-id="' + id.replace(/["\\]/g, '\\$&') + '"]'); if (b) b.focus();
    },
    request: function (el) {
      var u = me(), id = el.dataset.id;
      if (!hasReq(u.id, id)) { db.requests.push({ id: uid('r'), uid: u.id, sid: id, at: Date.now() }); save(); }
      render();
    },
    formReset: function () { ui.form = blankForm(); render(); focusId('rg-url'); },
    formCat: function (el) { ui.form.cat = el.dataset.v; render(); },
    formGroup: function (el) {
      var v = el.dataset.v, gs = ui.form.groups.slice();
      if (v === 'all') gs = gs.indexOf('all') >= 0 ? [] : ['all'];
      else { gs = gs.filter(function (x) { return x !== 'all'; }); gs = gs.indexOf(v) >= 0 ? gs.filter(function (x) { return x !== v; }) : gs.concat([v]); }
      ui.form.groups = gs; ui.form.err = ''; render();
    },
    pickIcon: function (el) {
      var v = el.dataset.v, f = ui.form;
      f.icon = v === 'site' ? originOf(f.url) + '/favicon.ico' : v === 'letter' ? '' : v;
      f.iconErr = ''; render();
    },
    formUserRm: function (el) { ui.form.users = ui.form.users.filter(function (x) { return x !== el.dataset.v; }); render(); },
    toggleOn: function (el) {
      var s = svcById(el.dataset.id); if (!canEdit(me(), s)) return;
      s.on = !s.on; save();
      flash('‘' + s.name + '’' + pp(s.name) + (s.on ? ' 포털에 공개했습니다.' : ' 포털에서 숨겼습니다.')); ui.pendingDel = null; render();
    },
    edit: function (el) {
      var s = svcById(el.dataset.id); if (!canEdit(me(), s)) return;
      ui.form = { step: 'detail', raw: '', err: '', url: s.url, host: hostOf(s.url), icon: s.icon, name: s.name, desc: s.desc, cat: s.cat, groups: s.groups.slice(), users: s.users.slice(), editId: s.id };
      ui.flash = null; ui.pendingDel = null; render(); focusId('rg-name');
    },
    delAsk: function (el) { ui.pendingDel = el.dataset.id; ui.flash = null; render(); },
    delNo: function () { ui.pendingDel = null; render(); },
    delYes: function (el) {
      var s = svcById(el.dataset.id); if (!canEdit(me(), s)) return;
      db.services = db.services.filter(function (x) { return x.id !== s.id; });
      db.requests = db.requests.filter(function (q) { return q.sid !== s.id; });
      Object.keys(db.favs).forEach(function (k) { db.favs[k] = db.favs[k].filter(function (x) { return x !== s.id; }); });
      if (ui.form.editId === s.id) ui.form = blankForm();
      save(); ui.pendingDel = null; flash('‘' + s.name + '’' + pp(s.name) + ' 삭제했습니다.'); render();
    },
    reqOk: function (el) {
      var q = db.requests.filter(function (x) { return x.id === el.dataset.id; })[0]; if (!q) return;
      var s = svcById(q.sid), who = userById(q.uid); if (!canEdit(me(), s)) return;
      if (s.users.indexOf(q.uid) < 0) s.users.push(q.uid);
      db.requests = db.requests.filter(function (x) { return x.id !== q.id; });
      save(); flash('‘' + who.name + '’님에게 ‘' + s.name + '’ 권한을 열었습니다.'); render();
    },
    reqNo: function (el) {
      var q = db.requests.filter(function (x) { return x.id === el.dataset.id; })[0]; if (!q || !canEdit(me(), svcById(q.sid))) return;
      db.requests = db.requests.filter(function (x) { return x.id !== q.id; });
      save(); flash('요청을 거절했습니다.'); render();
    },
    pwReset: function (el) {
      if (!needAdmin()) return;
      var x = userById(el.dataset.id), temp = randomPw();
      x.pw = hashPw(x.id, temp); save();
      flash('‘' + x.name + '’님의 임시 비밀번호입니다.', temp); render();
    },
    userDelAsk: function (el) { ui.pendingUserDel = el.dataset.id; ui.flash = null; render(); },
    userDelNo: function () { ui.pendingUserDel = null; render(); },
    userDelYes: function (el) {
      var a = needAdmin(); if (!a) return;
      var x = userById(el.dataset.id); if (!x || x.id === a.id) return;
      if (x.role === 'admin' && adminCount() <= 1) { flash('관리자가 한 명뿐이라 삭제할 수 없습니다.'); render(); return; }
      db.users = db.users.filter(function (v) { return v.id !== x.id; });
      db.services.forEach(function (s) { s.users = s.users.filter(function (v) { return v !== x.id; }); if (s.owner === x.id) s.owner = a.id; });
      db.requests = db.requests.filter(function (q) { return q.uid !== x.id; });
      delete db.favs[x.id];
      save(); ui.pendingUserDel = null; flash('‘' + x.name + '’님 계정을 삭제했습니다. 이 직원이 등록한 서비스는 내 이름으로 옮겼습니다.'); render();
    },
    exportJson: function () {
      if (!needAdmin()) return;
      ui.exportText = JSON.stringify({ format: 'n2soft-portal', exportedAt: new Date().toISOString(), users: db.users, services: db.services, favs: db.favs, requests: db.requests }, null, 2);
      render();
    },
    copyJson: function () {
      var t = document.getElementById('ex-t'); if (!t) return;
      var done = function () { flash('JSON을 복사했습니다.'); render(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ui.exportText).then(done, function () { t.select(); try { document.execCommand('copy'); done(); } catch (e) {} });
      else { t.select(); try { document.execCommand('copy'); done(); } catch (e) {} }
    },
    importJson: function () {
      if (!needAdmin()) return;
      var d;
      try { d = JSON.parse(ui.importText); } catch (e) { ui.importErr = 'JSON 형식이 아닙니다. 내보내기로 만든 내용을 그대로 붙여 넣으세요.'; render(); return; }
      if (!valid(d)) { ui.importErr = '직원과 서비스 목록이 없거나 관리자 계정이 없습니다.'; render(); return; }
      db = fix(d); save(); ui.importText = ''; ui.importErr = '';
      flash('가져왔습니다. 서비스 ' + db.services.length + '개, 직원 ' + db.users.length + '명입니다.');
      if (!me()) { sdel(SES_KEY); go('login'); } else render();
    },
    resetAsk: function () { ui.confirmReset = true; render(); },
    resetNo: function () { ui.confirmReset = false; render(); },
    resetYes: function () {
      if (!needAdmin()) return;
      db = seed(); save(); ui.confirmReset = false; ui.form = blankForm();
      flash('처음 상태로 되돌렸습니다.');
      if (!me()) { sdel(SES_KEY); ui = freshUi(); go('login'); } else render();
    }
  };

  var SUBMIT = {
    login: function (form) {
      var id = form.elements.uid.value.trim(), pw = form.elements.upw.value, keep = form.elements.keep.checked;
      ui.loginId = id; ui.keep = keep;
      if (!id) { ui.loginErr = '아이디를 입력하세요.'; render(); focusId('lg-id'); return; }
      if (!pw) { ui.loginErr = '비밀번호를 입력하세요.'; render(); focusId('lg-pw'); return; }
      var u = null;
      db.users.forEach(function (x) { if (x.id.toLowerCase() === id.toLowerCase()) u = x; });
      if (!u || u.pw !== hashPw(u.id, pw)) { ui.loginErr = '아이디 또는 비밀번호가 올바르지 않습니다.'; render(); focusId('lg-pw'); return; }
      setSession(u.id, keep);
      ui = freshUi();
      go('portal');
    },
    fetch: function () {
      var f = ui.form, r = parseUrl(f.raw);
      if (r.err) { f.err = r.err; render(); focusId('rg-url'); return; }
      var dup = db.services.filter(function (s) { return norm(s.url) === norm(r.url); })[0];
      if (dup) { f.err = '이미 등록된 주소입니다: ' + dup.name; render(); focusId('rg-url'); return; }
      ui.form = { step: 'detail', raw: f.raw, err: '', url: r.url, host: r.host, icon: r.icon, name: r.name, desc: '', cat: r.cat, groups: ['all'], users: [], editId: null };
      ui.flash = null; render(); focusId('rg-name');
    },
    save: function () {
      var u = me(), f = ui.form, name = f.name.trim();
      if (!name) { f.err = '서비스 이름을 입력하세요.'; render(); focusId('rg-name'); return; }
      if (!f.groups.length && !f.users.length) { f.err = '접근 권한을 하나 이상 고르세요.'; render(); return; }
      var icon = okIcon(f.icon);
      if (f.editId) {
        var s = svcById(f.editId); if (!canEdit(u, s)) return;
        s.name = name; s.desc = f.desc.trim(); s.icon = icon; s.cat = f.cat; s.groups = f.groups.slice(); s.users = f.users.slice();
        flash('‘' + name + '’ 정보를 저장했습니다.');
      } else {
        if (db.services.some(function (x) { return norm(x.url) === norm(f.url); })) { f.err = '이미 등록된 주소입니다.'; render(); return; }
        db.services.push({ id: uid('s'), name: name, desc: f.desc.trim(), url: f.url, icon: icon, cat: f.cat, groups: f.groups.slice(), users: f.users.slice(), owner: u.id, on: true });
        flash('‘' + name + '’' + pp(name) + ' 등록했습니다. 권한이 있는 직원의 포털에 바로 나타납니다.');
      }
      save(); ui.form = blankForm(); render();
    },
    addUser: function () {
      if (!needAdmin()) return;
      var n = ui.newUser, id = n.id.trim(), name = n.name.trim();
      if (!/^[A-Za-z0-9._-]{3,30}$/.test(id)) { n.err = '아이디는 영문, 숫자, . _ - 로 3~30자입니다.'; render(); focusId('nu-id'); return; }
      if (db.users.some(function (x) { return x.id.toLowerCase() === id.toLowerCase(); })) { n.err = '이미 있는 아이디입니다.'; render(); focusId('nu-id'); return; }
      if (!name) { n.err = '이름을 입력하세요.'; render(); focusId('nu-name'); return; }
      if (n.pw.length < 8) { n.err = '처음 비밀번호는 8자 이상이어야 합니다.'; render(); focusId('nu-pw'); return; }
      db.users.push({ id: id, name: name, dept: n.dept, role: n.role, pw: hashPw(id, n.pw) });
      save(); ui.newUser = blankUser(); flash('‘' + name + '’님(' + id + ') 계정을 만들었습니다.'); render();
    },
    changePw: function (form) {
      var u = me(), cur = form.elements.cur.value, nw = form.elements.nw.value, nw2 = form.elements.nw2.value;
      ui.flash = null;
      if (u.pw !== hashPw(u.id, cur)) { ui.pwErr = '현재 비밀번호가 맞지 않습니다.'; render(); focusId('pw-cur'); return; }
      if (nw.length < 8) { ui.pwErr = '새 비밀번호는 8자 이상이어야 합니다.'; render(); focusId('pw-new'); return; }
      if (nw !== nw2) { ui.pwErr = '새 비밀번호 확인이 일치하지 않습니다.'; render(); focusId('pw-new2'); return; }
      u.pw = hashPw(u.id, nw); save(); ui.pwErr = ''; flash('비밀번호를 바꿨습니다.'); render();
    }
  };

  var CHANGE = {
    userDept: function (el) { if (!needAdmin()) return; var x = userById(el.dataset.id); x.dept = el.value; save(); flash('‘' + x.name + '’님의 부서를 ' + el.value + '(으)로 바꿨습니다.'); render(); },
    userRole: function (el) {
      var a = needAdmin(); if (!a) return;
      var x = userById(el.dataset.id); if (x.id === a.id) return;
      x.role = el.value; save(); flash('‘' + x.name + '’님의 역할을 ' + ROLE[x.role] + '(으)로 바꿨습니다.'); render();
    }
  };

  $app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (el && ACT[el.dataset.act]) { e.preventDefault(); ACT[el.dataset.act](el); }
  });
  $app.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-submit]');
    if (!f) return;
    e.preventDefault();
    if (SUBMIT[f.dataset.submit]) SUBMIT[f.dataset.submit](f);
  });
  $app.addEventListener('input', function (e) {
    var el = e.target;
    if (el.id === 'svc-search') { ui.q = el.value; renderCards(); return; }
    var m = el.dataset.model; if (!m) return;
    var p = m.split('.');
    if (p.length === 2) ui[p[0]][p[1]] = el.value; else ui[p[0]] = el.value;
    if (m === 'form.name') { var pv = document.getElementById('pv-name'); if (pv) pv.textContent = el.value.trim() || '이름 없음'; }
  });
  $app.addEventListener('change', function (e) {
    var el = e.target;
    if (el.dataset.model) { var p = el.dataset.model.split('.'); if (p.length === 2) ui[p[0]][p[1]] = el.value; else ui[p[0]] = el.value; }
    if (el.hasAttribute('data-rerender')) render();
    if (el.dataset.upload === 'icon') readIcon(el.files && el.files[0]);
    if (el.dataset.change && CHANGE[el.dataset.change]) CHANGE[el.dataset.change](el);
  });
  window.addEventListener('hashchange', function () {
    ui.flash = null; ui.pendingDel = null; ui.pendingUserDel = null; ui.confirmReset = false; ui.pwErr = ''; ui.exportText = '';
    render(); window.scrollTo(0, 0);
  });
  window.addEventListener('storage', function (e) {
    if (e.key === DB_KEY || e.key === SES_KEY) { db = load(); render(); }
  });

  render();
  if (!me()) focusId('lg-id');
})();
