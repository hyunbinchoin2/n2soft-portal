/* 엔투소프트 통합 포털 (v6)
   - 로그인: 회사 메일로 받은 인증번호 (Supabase Auth, Email OTP)
   - 계정: 관리자가 발급 (public.members)
   - 서비스·권한·권한 요청·즐겨찾기: Supabase DB, 행 단위 보안(RLS)으로 보호 */
(function () {
  'use strict';
  var C = window.PORTAL_CONFIG || {};
  var LOGO = 'assets/n2soft-logo.png';
  var ROLE = { admin: '관리자', maker: '서비스 담당자', member: '일반 직원' };
  // 부서 목록은 DB(departments)에서 불러옵니다. DB에 아직 없을 때만 config.js의 부서 목록을 씁니다.
  var FALLBACK_GROUPS = C.GROUPS || ['경영지원', '개발', '영업', '기획'];
  function groups() { return data.departments.length ? data.departments.map(function (d) { return d.name; }) : FALLBACK_GROUPS; }
  var CATS = C.CATS || ['업무', '개발', '영업', '경영'];
  var DOMAINS = (C.EMAIL_DOMAINS || []).map(function (d) { return String(d).toLowerCase().replace(/^@/, ''); });
  var RESEND = Number(C.RESEND_SECONDS) || 60;
  var CODE_MIN = Number(C.CODE_VALID_MINUTES) || 10;
  var $app = document.getElementById('app');

  var I = {
    search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    star: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
    ext: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>',
    lock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
    alert: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/></svg>'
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

  /* ---------- 저장소 (막혀 있으면 메모리로 대신) ---------- */
  function makeStore(name) {
    var st = null, mem = {};
    try { st = window[name]; st.setItem('__n2_probe', '1'); st.removeItem('__n2_probe'); } catch (e) { st = null; }
    return {
      ok: !!st,
      get: function (k) {
        if (Object.prototype.hasOwnProperty.call(mem, k)) return mem[k];
        try { return st ? st.getItem(k) : null; } catch (e) { return null; }
      },
      set: function (k, v) {
        try { if (st) { st.setItem(k, v); delete mem[k]; return; } } catch (e) {}
        mem[k] = v;
      },
      del: function (k) { delete mem[k]; try { if (st) st.removeItem(k); } catch (e) {} }
    };
  }
  var LOCAL = makeStore('localStorage'), SESSION = makeStore('sessionStorage');
  var KEEP_KEY = 'n2portal:keep';
  function keepLogin() { return LOCAL.get(KEEP_KEY) === '1'; }
  // '로그인 상태 유지'를 고르면 브라우저를 닫아도 유지, 아니면 창을 닫을 때까지만 유지합니다.
  var authStorage = {
    getItem: function (k) { var v = SESSION.get(k); return v !== null && v !== undefined ? v : LOCAL.get(k); },
    setItem: function (k, v) { if (keepLogin()) { LOCAL.set(k, v); SESSION.del(k); } else { SESSION.set(k, v); LOCAL.del(k); } },
    removeItem: function (k) { LOCAL.del(k); SESSION.del(k); }
  };

  /* ---------- 유틸 ---------- */
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(u) { try { var x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href.replace(/\/$/, '') : ''; } catch (e) { return ''; } }
  function okIcon(v) {
    v = String(v || '');
    if (!v) return '';
    if (/^i:[a-z]+$/.test(v)) return ICONS[v.slice(2)] ? v : '';
    if (/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+\/=]+$/.test(v) && v.length < 300000) return v;
    if (/^[A-Za-z0-9_][A-Za-z0-9_\-\/.]*\.(png|jpe?g|gif|webp|svg|ico)$/i.test(v) && v.indexOf('..') < 0 && v.indexOf('//') < 0) return v;
    return safeUrl(v);
  }
  function hostOf(u) { try { return new URL(u).host.replace(/^www\./, ''); } catch (e) { return String(u); } }
  function originOf(u) { try { return new URL(u).origin; } catch (e) { return ''; } }
  function norm(u) { return String(u).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, ''); }
  function monoOf(n) { var t = String(n || '?').trim() || '?'; return t.charAt(0).toUpperCase(); }
  function pp(w) { var s = String(w), c = s.charCodeAt(s.length - 1); if (c >= 0xAC00 && c <= 0xD7A3) return (c - 0xAC00) % 28 ? '을' : '를'; return '을(를)'; }
  function fmtTime(ts) { try { return new Date(ts).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function okEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e); }
  function okDomain(e) { if (!DOMAINS.length) return true; var d = e.split('@')[1] || ''; return DOMAINS.indexOf(d) >= 0; }
  function domainText() { return DOMAINS.map(function (d) { return '@' + d; }).join(', '); }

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
    return { url: url, host: host, name: name, cat: hit && CATS.indexOf(hit[1]) >= 0 ? hit[1] : CATS[0], icon: hit ? 'i:' + hit[2] : u.origin + '/favicon.ico' };
  }

  /* ---------- 상태 ---------- */
  var sb = null, session = null, me = null;
  var phase = 'loading';          // loading | setup | fatal | ready
  var fatalMsg = '';
  var data = { members: [], services: [], requests: [], favs: [], locked: [], departments: [], deptMissing: false, v7: true };
  var favServer = {};               // 즐겨찾기의 서버 저장 상태 (화면은 먼저 바꾸고 뒤에서 맞춥니다)
  var favChain = Promise.resolve();
  function blankForm() { return { step: 'url', raw: '', err: '', url: '', host: '', icon: '', iconErr: '', name: '', desc: '', cat: CATS[0], groups: ['all'], users: [], editId: null, loginType: 'own', ssoAud: '' }; }
  function blankIssue() { return { email: '', name: '', dept: groups()[0], role: 'member', err: '' }; }
  function freshUi() {
    return { step: 'email', email: '', loginErr: '', loginNote: '', resendAt: 0, busy: false,
      q: '', cat: '전체', flash: null, pendingDel: null, pendingUserDel: null, form: blankForm(), issue: blankIssue(),
      deptNew: '', deptErr: '', deptEdit: null, deptEditName: '', deptDel: null };
  }
  var ui = freshUi();
  function flash(msg, isErr) { ui.flash = { msg: msg, err: !!isErr }; }

  /* ---------- 데이터 도우미 ---------- */
  function memberBy(email) { for (var i = 0; i < data.members.length; i++) if (data.members[i].email === email) return data.members[i]; return null; }
  function svcById(id) { for (var i = 0; i < data.services.length; i++) if (data.services[i].id === id) return data.services[i]; return null; }
  function ownerName(email) { var m = memberBy(email); return m ? m.name : email; }
  function canView(m, s) {
    var g = s.groups || [], a = s.allowed_emails || [];
    return !!m && m.active !== false && (m.role === 'admin' || g.indexOf('all') >= 0 || g.indexOf(m.dept) >= 0 || a.indexOf(m.email) >= 0);
  }
  var LOGIN_LABEL = { sso: 'N2 패스', none: 'N2 채널' };
  function loginType(s) { return s && (s.login_type === 'sso' || s.login_type === 'none') ? s.login_type : 'own'; }
  function guessAud(host) { var h = String(host || '').toLowerCase().split('.')[0].replace(/[^a-z0-9_-]/g, ''); return h.slice(0, 30); }
  function loginTag(s) { var t = loginType(s); return LOGIN_LABEL[t] ? '<span class="tag' + (t === 'sso' ? ' tag-sso' : '') + '">' + LOGIN_LABEL[t] + '</span>' : ''; }
  function isManager(m) { return !!m && (m.role === 'admin' || m.role === 'maker'); }
  function groupText(g, allowed) { g = g || []; var t = g.indexOf('all') >= 0 ? '전체 직원' : g.join(', '); return t || ((allowed && allowed.length) ? '개별 허용만' : '지정 안 됨'); }
  function myRows() { return me.role === 'admin' ? data.services : data.services.filter(function (s) { return s.owner_email === me.email; }); }
  function relevantRequests() {
    if (!isManager(me)) return [];
    return data.requests.filter(function (q) {
      var s = svcById(q.service_id), who = memberBy(q.email);
      if (!s || !who || canView(who, s)) return false;
      return me.role === 'admin' || s.owner_email === me.email;
    });
  }
  function hasMyRequest(sid) { return data.requests.some(function (q) { return q.service_id === sid && q.email === me.email; }); }

  /* ---------- 라우팅 ---------- */
  var ROUTES = ['login', 'portal', 'admin', 'admin-requests', 'admin-users', 'admin-depts'];
  function route() {
    var r = (location.hash || '').replace(/^#/, '') || 'portal';
    if (ROUTES.indexOf(r) < 0) r = 'portal';
    if (!me) return 'login';
    if (r === 'login') return 'portal';
    if (r.indexOf('admin') === 0 && !isManager(me)) return 'portal';
    if ((r === 'admin-users' || r === 'admin-depts') && me.role !== 'admin') return 'admin';
    return r;
  }
  function go(r) { if (location.hash === '#' + r) render(); else location.hash = r; }
  function focusId(id) { var el = document.getElementById(id); if (el) el.focus(); }
  function dis() { return ui.busy ? ' disabled' : ''; }

  var lastView = '';
  function render() {
    if (phase === 'loading') { $app.innerHTML = viewLoading(); lastView = 'loading'; return; }
    if (phase === 'setup') { $app.innerHTML = viewSetup(); afterRender('setup'); return; }
    if (phase === 'fatal') { $app.innerHTML = viewFatal(); afterRender('fatal'); return; }
    var r = route();
    if (r === 'login') { $app.innerHTML = viewLogin(); document.title = '로그인 · 엔투소프트 통합 포털'; tick(); afterRender('login:' + ui.step); return; }
    $app.innerHTML = shell(r, r === 'portal' ? viewPortal() : viewAdmin(r));
    document.title = (r === 'portal' ? '서비스' : '관리 콘솔') + ' · 엔투소프트 통합 포털';
    afterRender(r);
  }

  /* ---------- 움직임 ---------- */
  function reduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  var enterTimer = null, shownFlash = null;
  // 렌더할 때마다 하는 뒷정리: 처음 들어온 화면이면 등장 움직임, 표 제목 붙이기, 칩 표시 위치, 상단바 그림자
  function afterRender(viewKey) {
    var fresh = viewKey !== lastView; lastView = viewKey;
    if (fresh && !reduced()) {
      clearTimeout(enterTimer); $app.classList.add('enter');
      enterTimer = setTimeout(function () { $app.classList.remove('enter'); }, 1100);
    } else if (!fresh) { $app.classList.remove('enter'); }
    shownFlash = ui.flash;
    labelTables(); placeChipInd(false); onScroll();
  }
  // 좁은 화면에서 표를 카드처럼 쌓을 때 쓰는 칸 제목
  function labelTables() {
    $app.querySelectorAll('table.tbl').forEach(function (t) {
      var heads = [].map.call(t.querySelectorAll('thead th'), function (th) { return th.textContent.trim(); });
      t.querySelectorAll('tbody tr').forEach(function (tr) {
        [].forEach.call(tr.children, function (td, i) { if (heads[i]) td.setAttribute('data-label', heads[i]); });
      });
    });
  }
  // 분류 칩: 선택 표시가 고른 칩으로 미끄러져 갑니다.
  function placeChipInd(animate) {
    var box = $app.querySelector('.chips[data-ind]'); if (!box) return;
    var ind = box.querySelector('.chip-ind'), on = box.querySelector('.chip[aria-pressed=true]');
    if (!ind || !on) return;
    if (!animate || reduced()) ind.classList.add('no-anim');
    ind.style.width = on.offsetWidth + 'px'; ind.style.height = on.offsetHeight + 'px';
    ind.style.transform = 'translate(' + on.offsetLeft + 'px,' + on.offsetTop + 'px)';
    box.classList.add('ind-on');
    if (!animate || reduced()) { void ind.offsetWidth; ind.classList.remove('no-anim'); }
  }
  // 목록이 바뀔 때 카드가 순간이동하지 않고 새 자리로 옮겨 가게 합니다 (FLIP).
  function flip(root, mutate) {
    if (!root || reduced() || !root.animate) { mutate(); return; }
    var before = {};
    root.querySelectorAll('[data-flip]').forEach(function (el) { before[el.getAttribute('data-flip')] = el.getBoundingClientRect(); });
    mutate();
    var n = 0;
    root.querySelectorAll('[data-flip]').forEach(function (el) {
      var b = before[el.getAttribute('data-flip')], a = el.getBoundingClientRect();
      if (b) {
        var dx = b.left - a.left, dy = b.top - a.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) el.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,.8,.24,1)' });
      } else {
        el.animate([{ opacity: 0, transform: 'translateY(8px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: Math.min(n++, 8) * 30, easing: 'cubic-bezier(.22,.8,.24,1)', fill: 'backwards' });
      }
    });
    var empty = root.querySelector('.empty');
    if (empty) empty.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
  }
  function onScroll() { var t = $app.querySelector('.top'); if (t) t.classList.toggle('scrolled', (window.scrollY || 0) > 4); }
  window.addEventListener('scroll', onScroll, { passive: true });
  var resizeRaf = 0;
  window.addEventListener('resize', function () { cancelAnimationFrame(resizeRaf); resizeRaf = requestAnimationFrame(function () { placeChipInd(false); }); });
  // 카드 위에서 마우스를 따라오는 옅은 빛
  var glowRaf = 0;
  $app.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    var c = e.target.closest && e.target.closest('.card'); if (!c) return;
    cancelAnimationFrame(glowRaf);
    glowRaf = requestAnimationFrame(function () {
      var r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });
  // 프로필 메뉴: 바깥을 누르거나 Esc를 누르면 닫힘
  function closeMenu(focusBack) {
    var m = document.getElementById('pmenu'), b = $app.querySelector('.avatar-btn');
    if (!m || m.hidden) return;
    m.hidden = true; if (b) { b.setAttribute('aria-expanded', 'false'); if (focusBack) b.focus(); }
  }
  document.addEventListener('click', function (e) { if (!e.target.closest || !e.target.closest('.who')) closeMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(true); });

  /* ---------- 화면: 시작 전 ---------- */
  function centerBox(inner) {
    return '<div class="login"><main class="login-main"><img class="login-logo" src="' + LOGO + '" alt="N2SOFT">' + inner + '</main>' +
      '<footer class="login-foot"><div>엔투소프트 임직원 전용 시스템입니다. 허가받지 않은 사용자의 접근을 금지합니다.</div><div>© N2SOFT</div></footer></div>';
  }
  // 불러오는 중: 로그인해 둔 상태면 포털 모양의 뼈대를, 아니면 로그인 카드 모양의 뼈대를 먼저 보여 줍니다.
  function hasSavedSession() {
    try {
      var stores = [window.localStorage, window.sessionStorage];
      for (var i = 0; i < stores.length; i++) for (var k = 0; k < stores[i].length; k++) if (/auth-token/.test(stores[i].key(k) || '')) return true;
    } catch (e) {}
    return false;
  }
  function viewLoading() {
    var status = '<p class="sr" role="status">불러오는 중입니다…</p>';
    if (!hasSavedSession()) {
      return centerBox('<div class="login-card" aria-hidden="true"><span class="sk" style="height:30px;width:55%"></span><span class="sk" style="height:16px;width:80%"></span>' +
        '<span class="sk" style="height:46px;margin-top:8px"></span><span class="sk" style="height:48px"></span></div>' + status);
    }
    var card = '<div class="sk-card"><div class="sk-row"><span class="sk" style="width:44px;height:44px;border-radius:10px"></span><div style="flex:1;display:flex;flex-direction:column;gap:8px"><span class="sk" style="height:16px;width:50%"></span><span class="sk" style="height:12px;width:70%"></span></div></div>' +
      '<span class="sk" style="height:12px;width:85%"></span><span class="sk" style="height:12px;width:40%;margin-top:auto"></span></div>';
    return '<div aria-hidden="true"><div class="sk-top"><div><img src="' + LOGO + '" alt="" style="height:30px;opacity:.5"><span class="sk" style="height:20px;width:120px;margin-left:auto"></span></div></div>' +
      '<div class="wrap"><div class="sk-head"><span class="sk" style="height:34px;width:min(360px,80%)"></span><span class="sk" style="height:16px;width:min(520px,90%)"></span></div>' +
      '<div class="grid">' + card + card + card + card + card + card + '</div></div></div>' + status;
  }
  function viewSetup() {
    return centerBox('<div class="login-card"><div><h1>설정이 필요합니다</h1><p class="sub">포털을 쓰려면 Supabase 연결 정보를 넣어야 합니다.</p></div>' +
      '<ol class="steps"><li>Supabase에서 프로젝트를 만듭니다.</li><li>SQL Editor에서 <code>supabase/schema.sql</code>을 실행합니다.</li><li><code>config.js</code>의 <code>SUPABASE_URL</code>과 <code>SUPABASE_KEY</code>를 채웁니다.</li></ol>' +
      '<p class="hint">자세한 순서는 저장소의 README.md에 있습니다.</p></div>');
  }
  function viewFatal() {
    return centerBox('<div class="login-card"><div><h1>포털을 열 수 없습니다</h1><p class="sub">' + esc(fatalMsg) + '</p></div>' +
      '<button class="btn btn-dark" type="button" data-act="reload">다시 시도</button></div>');
  }

  /* ---------- 화면: 로그인 ---------- */
  function viewLogin() {
    var body;
    if (ui.step === 'code') {
      body = '<form class="login-card" data-submit="verifyCode" novalidate>' +
        '<div><h1>인증번호 입력</h1><p class="sub"><b class="addr">' + esc(ui.email) + '</b>로 보낸 인증번호를 <b class="nowrap">' + CODE_MIN + '분 안에</b> 입력하세요.</p></div>' +
        '<div class="field' + (ui.loginErr ? ' shake' : '') + '"><label for="lg-code">인증번호</label><input class="in otp" id="lg-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" spellcheck="false"' + errAttr() + '>' + errHtml() + '</div>' +
        (ui.loginErr ? '' : ui.loginNote ? '<p class="hint" role="status">' + esc(ui.loginNote) + '</p>'
          : '<p class="hint">발급된 계정일 때만 메일이 갑니다. 몇 분 안에 오지 않으면 스팸함을 확인하고, 그래도 없으면 관리자에게 계정 발급 여부를 물어보세요.</p>') +
        '<button class="btn btn-primary btn-lg" type="submit"' + dis() + '>' + (ui.busy ? '<span class="spin" aria-hidden="true"></span>확인 중…' : '로그인') + '</button>' +
        '<div class="row-between"><button class="btn btn-text btn-sm" type="button" data-act="changeEmail">메일 주소 바꾸기</button>' +
        // 다시 받기는 처음 1분 동안 숨겨 두고, 1분이 지나면 저절로 나타납니다.
        '<button class="btn btn-text btn-sm" type="button" id="resend" data-act="resend"' + (Date.now() < ui.resendAt ? ' hidden' : '') + dis() + '>인증번호 다시 받기</button></div></form>';
    } else {
      body = '<form class="login-card" data-submit="sendCode" novalidate>' +
        '<div><h1>통합 포털</h1><p class="sub">회사 메일로 받은 인증번호로 로그인합니다.</p></div>' +
        '<div class="field' + (ui.loginErr ? ' shake' : '') + '"><label for="lg-email">회사 메일</label><input class="in" id="lg-email" name="email" type="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="' + esc(DOMAINS.length ? '이름@' + DOMAINS[0] : '') + '" value="' + esc(ui.email) + '"' + errAttr() + '>' + errHtml() + '</div>' +
        '<label class="check"><input type="checkbox" name="keep"' + (keepLogin() ? ' checked' : '') + '><span>로그인 상태 유지</span></label>' +
        (ui.loginNote ? '<p class="hint" role="status">' + esc(ui.loginNote) + '</p>' : '') +
        '<button class="btn btn-primary btn-lg" type="submit"' + dis() + '>' + (ui.busy ? '<span class="spin" aria-hidden="true"></span>보내는 중…' : '인증번호 받기') + '</button>' +
        '<p class="hint">계정은 관리자가 발급합니다. 처음이라면 관리자에게 발급을 요청하세요.</p></form>';
    }
    return centerBox(body);
  }
  function errAttr() { return ui.loginErr ? ' aria-invalid="true" aria-describedby="lg-err"' : ''; }
  function errHtml() { return ui.loginErr ? '<p class="err field-err" id="lg-err" role="alert">' + esc(ui.loginErr) + '</p>' : ''; }
  function tick() {
    var b = document.getElementById('resend');
    if (!b) return;
    var wait = Date.now() < ui.resendAt;
    if (b.hidden !== wait) b.hidden = wait;
  }
  setInterval(tick, 250);

  /* ---------- 화면: 공통 틀 ---------- */
  function shell(r, body) {
    var pend = relevantRequests().length;
    var on = function (cond) { return cond ? ' class="on" aria-current="page"' : ''; };
    return '<header class="top"><div class="top-in">' +
      '<a class="brand" href="#portal"><img src="' + LOGO + '" alt="N2SOFT"><span class="brand-sep" aria-hidden="true"></span><span class="brand-name">통합 포털</span></a>' +
      '<nav class="nav" aria-label="주요 메뉴"><a href="#portal"' + on(r === 'portal') + '>서비스</a>' +
        (isManager(me) ? '<a href="#admin"' + on(r.indexOf('admin') === 0) + '>관리 콘솔' + (pend ? '<span class="badge">' + pend + '</span><span class="sr">건 대기</span>' : '') + '</a>' : '') +
      '</nav>' +
      '<div class="who"><span class="avatar" aria-hidden="true">' + esc(me.name.charAt(0)) + '</span>' +
        '<span class="who-t"><b>' + esc(me.name) + '</b><small>' + esc(me.dept) + ' · ' + ROLE[me.role] + '</small></span>' +
        '<button class="btn btn-outline btn-sm who-out" type="button" data-act="logout">로그아웃</button>' +
        '<button class="avatar-btn" type="button" data-act="profile" aria-expanded="false" aria-controls="pmenu" aria-label="내 계정: ' + esc(me.name) + '"><span aria-hidden="true">' + esc(me.name.charAt(0)) + '</span></button>' +
        '<div class="pmenu" id="pmenu" hidden><div><b>' + esc(me.name) + '</b><small>' + esc(me.email) + '</small><small>' + esc(me.dept) + ' · ' + ROLE[me.role] + '</small></div>' +
        '<button class="btn btn-outline btn-sm" type="button" data-act="logout">로그아웃</button></div></div>' +
      '</div></header><main class="wrap">' + body + '</main>' +
      '<footer class="foot">© N2SOFT</footer>';
  }
  function flashHtml() {
    if (!ui.flash) return '';
    return '<div class="flash' + (ui.flash.err ? ' bad' : '') + (ui.flash !== shownFlash ? ' flash-new' : '') + '" role="' + (ui.flash.err ? 'alert' : 'status') + '">' + (ui.flash.err ? I.alert : I.check) + '<span>' + esc(ui.flash.msg) + '</span></div>';
  }
  function iconHtml(name, icon, sm) {
    var v = icon || '', cls = 'ico' + (sm ? ' sm' : '');
    if (v.indexOf('i:') === 0 && ICONS[v.slice(2)]) return '<span class="' + cls + '" aria-hidden="true">' + svgIcon(v.slice(2), sm ? 18 : 22) + '</span>';
    return '<span class="' + cls + '" aria-hidden="true">' + esc(monoOf(name)) +
      (v ? '<img src="' + esc(v) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + '</span>';
  }

  /* ---------- 화면: 포털 ---------- */
  function mine() { return data.services.filter(function (s) { return s.is_public && canView(me, s); }); }
  function viewPortal() {
    var list = mine();
    var cats = ['전체'].concat(CATS.filter(function (c) { return list.some(function (s) { return s.category === c; }); }));
    if (cats.indexOf(ui.cat) < 0) ui.cat = '전체';
    var lead = (me.role === 'admin'
      ? '관리자 계정이라 공개된 서비스 ' + list.length + '개를 모두 볼 수 있습니다.'
      : esc(me.name) + '님(' + esc(me.dept) + ')이 쓸 수 있는 서비스는 ' + list.length + '개입니다.') +
      (list.length > 1 ? (loginKinds(list) > 1 ? ' 별표를 누르면 같은 묶음 맨 앞에 고정됩니다.' : ' 별표를 누르면 맨 앞에 고정됩니다.') : '');
    var chips = cats.length > 2 ? '<div class="chips" role="group" aria-label="분류" data-ind><span class="chip-ind" aria-hidden="true"></span>' + cats.map(function (c) {
      var n = c === '전체' ? list.length : list.filter(function (s) { return s.category === c; }).length;
      return '<button type="button" class="chip" data-act="cat" data-v="' + esc(c) + '" aria-pressed="' + (c === ui.cat) + '">' + esc(c) + '<span class="n">' + n + '</span></button>';
    }).join('') + '</div>' : '';
    var locked = C.SHOW_LOCKED === false ? [] : data.locked;
    var lockedHtml = locked.length ? '<section class="locked" aria-labelledby="lk-h"><div class="sec-head"><h2 id="lk-h">권한이 필요한 서비스 <span class="n">' + locked.length + '</span></h2><p class="hint">요청하면 서비스 담당자나 관리자가 승인합니다.</p></div><div class="lock-grid">' +
      locked.map(function (s) {
        return '<div class="lock"><span class="lock-i" aria-hidden="true">' + I.lock + '</span><div class="lock-t"><b>' + esc(s.name) + '</b><span>' + esc(groupText(s.groups)) + ' 전용 · 담당 ' + esc(s.owner_name) + '</span></div>' +
          (hasMyRequest(s.id) ? '<span class="done">요청됨</span>' : '<button class="btn btn-outline btn-sm" type="button" data-act="request" data-id="' + esc(s.id) + '"' + dis() + '>권한 요청</button>') + '</div>';
      }).join('') + '</div></section>' : '';
    return flashHtml() + '<div class="head"><div><h1>안녕하세요, ' + esc(me.name) + '님</h1><p class="lead">' + lead + '</p></div>' +
      (list.length ? '<div class="search">' + I.search + '<label class="sr" for="svc-search">서비스 검색</label><input class="in" id="svc-search" type="search" value="' + esc(ui.q) + '" placeholder="서비스 이름이나 주소로 검색" autocomplete="off"></div>' : '') +
      '</div>' + chips + '<div id="cards">' + cardsHtml() + '</div>' + lockedHtml;
  }
  // 로그인 방식별 묶음. 이 순서대로 보여 줍니다.
  var LOGIN_GROUPS = [
    { type: 'sso', title: 'N2 패스', hint: '포털 계정 하나로 이어지는 서비스입니다.' },
    { type: 'own', title: '개별 계정', hint: '각 서비스의 계정으로 이용합니다.' },
    { type: 'none', title: 'N2 채널', hint: '홈페이지, 뉴스처럼 누구나 볼 수 있는 회사 채널입니다.' }
  ];
  function loginKinds(list) { var seen = {}; list.forEach(function (s) { seen[loginType(s)] = 1; }); return Object.keys(seen).length; }
  var cardIdx = 0;
  function cardsHtml() {
    var favs = data.favs, q = ui.q.trim().toLowerCase();
    cardIdx = 0;
    var list = mine().filter(function (s) {
      return (ui.cat === '전체' || s.category === ui.cat) && (!q || (s.name + ' ' + s.description + ' ' + s.url).toLowerCase().indexOf(q) >= 0);
    });
    list.sort(function (a, b) { return (favs.indexOf(b.id) >= 0 ? 1 : 0) - (favs.indexOf(a.id) >= 0 ? 1 : 0); });
    if (!list.length) return '<div class="grid"><div class="empty">' + (q ? '‘' + esc(ui.q.trim()) + '’ 검색 결과가 없습니다.' : '아직 쓸 수 있는 서비스가 없습니다.' + (data.locked.length ? ' 필요한 서비스는 아래에서 권한을 요청하세요.' : ' 관리자에게 문의하세요.')) + '</div></div>';
    var groups = LOGIN_GROUPS.map(function (g) {
      return { g: g, items: list.filter(function (s) { return loginType(s) === g.type; }) };
    }).filter(function (x) { return x.items.length; });
    // 한 가지 방식뿐이면 묶음 제목 없이 그대로 보여 줍니다.
    if (groups.length < 2) return '<div class="grid">' + list.map(cardHtml).join('') + '</div>';
    return groups.map(function (x) {
      var id = 'sg-' + x.g.type;
      return '<section class="svc-group svc-group-' + x.g.type + '" aria-labelledby="' + id + '"><div class="sec-head" data-flip="g-' + x.g.type + '" style="--i:' + Math.min(cardIdx, 10) + '"><h2 id="' + id + '">' + x.g.title + ' <span class="n">' + x.items.length + '</span></h2>' +
        '<span class="hint">' + x.g.hint + '</span></div><div class="grid">' + x.items.map(cardHtml).join('') + '</div></section>';
    }).join('');
  }
  // 카드에 마우스를 올리면 보이는 이동 문구 (로그인 방식별)
  var GO_LABEL = { sso: '바로 입장', own: '바로가기', none: '둘러보기' };
  function cardHtml(s) {
    var fav = data.favs.indexOf(s.id) >= 0, t = loginType(s), label = GO_LABEL[t];
    var inner = '<span class="go-in"><span class="go-label">' + label + '</span>' + I.ext + '</span>';
    var aria = ' aria-label="' + esc(s.name) + ' ' + label + ' (새 창)"';
    // 카드 전체가 눌리도록 이동 버튼이 카드를 덮습니다(.card-go::after). 별표는 그 위에 있습니다.
    var go = t === 'sso'
      ? '<button class="card-go" type="button" data-act="openSso" data-id="' + esc(s.id) + '"' + aria + '>' + inner + '</button>'
      : '<a class="card-go" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer"' + aria + '>' + inner + '</a>';
    return '<article class="card card-' + t + '" data-flip="' + esc(s.id) + '" style="--i:' + Math.min(cardIdx++, 10) + '"><div class="card-top">' + iconHtml(s.name, s.icon) +
      '<div class="card-t"><h3>' + esc(s.name) + loginTag(s) + '</h3><div class="mono">' + esc(hostOf(s.url)) + '</div></div>' +
      '<button class="star" type="button" data-act="fav" data-id="' + esc(s.id) + '" aria-pressed="' + fav + '" aria-label="' + esc(s.name) + (fav ? ' 즐겨찾기 해제' : ' 즐겨찾기에 추가') + '">' + I.star + '</button></div>' +
      (s.description ? '<p class="desc">' + esc(s.description) + '</p>' : '') +
      '<div class="card-foot"><span class="meta">담당 ' + esc(ownerName(s.owner_email)) + '</span>' +
      go + '</div></article>';
  }
  function renderCards(animate) {
    var el = document.getElementById('cards'); if (!me || !el) return;
    if (animate) flip(el, function () { el.innerHTML = cardsHtml(); });
    else el.innerHTML = cardsHtml();
  }

  /* ---------- 화면: 관리 콘솔 ---------- */
  function viewAdmin(r) {
    var isA = me.role === 'admin', rows = myRows(), reqs = relevantRequests();
    var tabs = [['admin', '서비스', rows.length], ['admin-requests', '권한 요청', reqs.length]];
    if (isA) tabs.push(['admin-users', '계정', data.members.length], ['admin-depts', '부서', groups().length]);
    var head = '<div class="head"><div><h1>' + (isA ? '관리 콘솔' : '내 서비스 관리') + '</h1><p class="lead">' +
      (isA ? '서비스 등록과 접근 권한, 직원 계정, 부서를 관리합니다.'
           : '직접 만든 서비스를 URL로 등록하고 볼 수 있는 부서를 정합니다. 다른 사람이 등록한 서비스는 관리자만 고칠 수 있습니다.') +
      '</p></div></div><nav class="tabs" aria-label="관리 메뉴">' + tabs.map(function (t) {
        return '<a href="#' + t[0] + '"' + (r === t[0] ? ' class="on" aria-current="page"' : '') + '>' + t[1] + ' <span class="n">' + t[2] + '</span></a>';
      }).join('') + '</nav>';
    var body = r === 'admin' ? tabSvc(rows) : r === 'admin-requests' ? tabReq(reqs) : r === 'admin-depts' ? tabDepts() : tabUsers();
    return head + flashHtml() + body;
  }

  function tabSvc(rows) {
    var list = rows.length
      ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th scope="col">서비스</th><th scope="col">접근 권한</th><th scope="col">담당</th><th scope="col">공개</th><th scope="col">관리</th></tr></thead><tbody>' + rows.map(rowHtml).join('') + '</tbody></table></div>'
      : '<div class="empty">아직 등록한 서비스가 없습니다. URL을 넣어 첫 서비스를 등록하세요.</div>';
    return '<div class="split">' + formPanel() + '<section class="list" aria-labelledby="ls-h"><div class="sec-head"><h2 id="ls-h">' +
      (me.role === 'admin' ? '등록된 서비스' : '내가 등록한 서비스') + '</h2><span class="hint">공개 ' +
      rows.filter(function (s) { return s.is_public; }).length + '개, 숨김 ' + rows.filter(function (s) { return !s.is_public; }).length + '개</span></div>' + list + '</section></div>';
  }
  function rowHtml(s) {
    var conf = ui.pendingDel === s.id, id = esc(s.id);
    var viewers = data.members.filter(function (m) { return m.active && canView(m, s); }).length;
    var allowed = s.allowed_emails || [];
    return '<tr class="' + (s.is_public ? '' : 'off') + '"><td><div class="svc-cell">' + iconHtml(s.name, s.icon, true) + '<div><b>' + esc(s.name) + loginTag(s) + '</b><a class="mono" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(hostOf(s.url)) + '</a></div></div></td>' +
      '<td><div>' + esc(groupText(s.groups, allowed)) + '</div><div class="sub2">직원 ' + viewers + '명' + (allowed.length ? ', 개별 허용 ' + allowed.length + '명' : '') + '</div></td>' +
      '<td class="nowrap">' + esc(ownerName(s.owner_email)) + '</td>' +
      '<td><button class="switch" type="button" role="switch" aria-checked="' + !!s.is_public + '" aria-label="' + esc(s.name) + ' 포털에 공개" data-act="togglePublic" data-id="' + id + '"' + dis() + '><span></span></button></td>' +
      '<td>' + (conf
        ? '<span class="acts"><span class="sub2">삭제할까요?</span><button class="btn btn-danger btn-sm" type="button" data-act="delYes" data-id="' + id + '"' + dis() + '>삭제</button><button class="btn btn-text btn-sm" type="button" data-act="delNo">취소</button></span>'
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
    var probe = { groups: f.groups, allowed_emails: f.users };
    var active = data.members.filter(function (m) { return m.active; });
    var vc = active.filter(function (m) { return canView(m, probe); }).length, total = active.length;
    var vText = !f.groups.length && !f.users.length ? '아직 고른 부서가 없습니다. 지금은 관리자만 볼 수 있습니다.'
      : vc === total ? '직원 ' + total + '명 모두의 포털에 보입니다.'
      : '직원 ' + total + '명 중 ' + vc + '명의 포털에 보입니다. 관리자는 항상 볼 수 있습니다.';
    var chip = function (act, v, label, on) { return '<button type="button" class="chip" data-act="' + act + '" data-v="' + esc(v) + '" aria-pressed="' + on + '">' + esc(label) + '</button>'; };
    return '<section class="panel" aria-labelledby="rg-h"><div><h2 id="rg-h">' + (editing ? '서비스 편집' : 'URL로 서비스 등록') + '</h2><p class="hint">' +
      (editing ? '이름, 설명, 아이콘, 분류, 접근 권한을 바꿀 수 있습니다.' : '자동으로 채운 내용을 확인하고 볼 수 있는 부서를 고르면 끝입니다.') + '</p></div>' +
      '<form class="stack" data-submit="save" novalidate>' +
      '<div class="stack-s"><div class="preview">' + iconHtml(f.name || f.host, f.icon) + '<div><b id="pv-name">' + esc(f.name.trim() || '이름 없음') + '</b><div class="mono">' + esc(f.url) + '</div></div>' +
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
        (f.iconErr ? '<p class="err" role="alert" style="margin-top:8px">' + esc(f.iconErr) + '</p>' : '<p class="hint" style="margin-top:8px">올린 이미지는 정사각형 128px로 줄여 저장합니다.</p>') +
      '</fieldset>' +
      '<fieldset><legend>분류</legend><div class="chips">' + CATS.map(function (c) { return chip('formCat', c, c, f.cat === c); }).join('') + '</div></fieldset>' +
      '<fieldset><legend>접근 권한</legend><div class="chips">' + chip('formGroup', 'all', '전체 직원', f.groups.indexOf('all') >= 0) +
        groups().map(function (g) { return chip('formGroup', g, g, f.groups.indexOf(g) >= 0); }).join('') + '</div>' +
        (f.users.length ? '<p class="hint" style="margin:12px 0 8px">개별로 허용한 직원 (누르면 해제)</p><div class="chips">' + f.users.map(function (em) {
          return '<button type="button" class="chip" data-act="formUserRm" data-v="' + esc(em) + '" aria-label="' + esc(ownerName(em)) + ' 개별 허용 해제">' + esc(ownerName(em)) + '<span class="chip-x" aria-hidden="true">×</span></button>';
        }).join('') + '</div>' : '') +
        '<p class="hint" style="margin-top:8px;color:var(--body)">' + vText + '</p></fieldset>' +
      (data.v7
        ? '<fieldset><legend>로그인 방식</legend><div class="chips">' +
            chip('formLogin', 'own', '서비스에서 따로 로그인 (개별 계정)', f.loginType === 'own') +
            chip('formLogin', 'sso', '포털 계정으로 자동 로그인 (N2 패스)', f.loginType === 'sso') +
            chip('formLogin', 'none', '누구나 보는 공개 페이지 (N2 채널)', f.loginType === 'none') + '</div>' +
            (f.loginType === 'sso'
              ? '<div class="field" style="margin-top:12px"><label for="rg-aud">SSO 대상 이름</label>' +
                '<input class="in mono-in" id="rg-aud" data-model="form.ssoAud" value="' + esc(f.ssoAud) + '" maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="예: eos">' +
                '<span class="hint">영문 소문자와 숫자로 씁니다. Supabase 서버 함수의 비밀 값(서버가 있는 서비스는 SSO_SECRET_대상이름, Firebase 서비스는 SSO_FIREBASE_대상이름, 대문자)과 서비스 쪽 연동 코드가 함께 있어야 열립니다. 예: eos, sales</span></div>'
              : '<p class="hint" style="margin-top:8px">' + (f.loginType === 'none' ? '회사 홈페이지, 뉴스처럼 로그인 없이 누구나 보는 페이지입니다. 카드에 “N2 채널”이 표시됩니다.' : '열면 그 서비스의 로그인 화면이 나옵니다.') + '</p>') +
          '</fieldset>'
        : '<p class="hint">N2 패스(자동 로그인)를 쓰려면 Supabase SQL Editor에서 <code>supabase/upgrade-v7.sql</code>을 한 번 실행하세요.</p>') +
      (f.err ? '<p class="err" role="alert">' + esc(f.err) + '</p>' : '') +
      '<div class="row-wrap"><button class="btn btn-primary" type="submit"' + dis() + '>' + (ui.busy ? '저장 중…' : (editing ? '저장' : '등록하기')) + '</button><button class="btn btn-outline" type="button" data-act="formReset">취소</button></div>' +
      '</form></section>';
  }

  function tabReq(reqs) {
    if (!reqs.length) return '<div class="empty">대기 중인 권한 요청이 없습니다. 직원이 포털에서 권한을 요청하면 여기에 나타납니다.</div>';
    return '<div class="tbl-wrap"><table class="tbl sm"><thead><tr><th scope="col">직원</th><th scope="col">요청한 서비스</th><th scope="col">요청 시각</th><th scope="col">처리</th></tr></thead><tbody>' +
      reqs.map(function (q) {
        var who = memberBy(q.email), s = svcById(q.service_id);
        return '<tr><td><b>' + esc(who.name) + '</b><div class="sub2">' + esc(who.dept) + ' · ' + esc(who.email) + '</div></td><td>' + esc(s.name) + '</td><td class="nowrap">' + esc(fmtTime(q.created_at)) + '</td>' +
          '<td><span class="acts"><button class="btn btn-dark btn-sm" type="button" data-act="reqOk" data-id="' + esc(q.id) + '"' + dis() + '>승인</button><button class="btn btn-text btn-sm" type="button" data-act="reqNo" data-id="' + esc(q.id) + '"' + dis() + '>거절</button></span></td></tr>';
      }).join('') + '</tbody></table></div><p class="note">승인하면 그 직원에게만 개별로 열립니다. 부서 전체에 열려면 서비스 편집에서 접근 권한을 바꾸세요.</p>';
  }

  function tabUsers() {
    var n = ui.issue;
    var opts = function (list, cur) { return list.map(function (v) { var val = Array.isArray(v) ? v[0] : v, lab = Array.isArray(v) ? v[1] : v; return '<option value="' + esc(val) + '"' + (val === cur ? ' selected' : '') + '>' + esc(lab) + '</option>'; }).join(''); };
    var roleOpts = [['admin', ROLE.admin], ['maker', ROLE.maker], ['member', ROLE.member]];
    var G = groups();
    if (G.indexOf(n.dept) < 0) n.dept = G[0];
    var deptList = function (cur) { return G.indexOf(cur) >= 0 ? G : G.concat([cur]); };
    var rows = data.members.map(function (m) {
      var self = m.email === me.email, conf = ui.pendingUserDel === m.email, em = esc(m.email);
      var access = data.services.filter(function (s) { return s.is_public && canView(m, s); }).length;
      return '<tr class="' + (m.active ? '' : 'off') + '"><td><b>' + esc(m.name) + '</b><div class="mono">' + em + '</div></td>' +
        '<td><select class="in" aria-label="' + esc(m.name) + ' 부서" data-change="memberDept" data-id="' + em + '"' + dis() + '>' + opts(deptList(m.dept), m.dept) + '</select></td>' +
        '<td><select class="in" aria-label="' + esc(m.name) + ' 역할" data-change="memberRole" data-id="' + em + '"' + (self || ui.busy ? ' disabled' : '') + '>' + opts(roleOpts, m.role) + '</select></td>' +
        '<td><button class="switch" type="button" role="switch" aria-checked="' + !!m.active + '" aria-label="' + esc(m.name) + ' 계정 사용" data-act="memberActive" data-id="' + em + '"' + (self || ui.busy ? ' disabled' : '') + '><span></span></button></td>' +
        '<td class="nowrap">' + (m.active ? access + '개' : '-') + '</td>' +
        '<td>' + (self ? '<span class="sub2">본인</span>' : conf
          ? '<span class="acts"><span class="sub2">삭제할까요?</span><button class="btn btn-danger btn-sm" type="button" data-act="userDelYes" data-id="' + em + '"' + dis() + '>삭제</button><button class="btn btn-text btn-sm" type="button" data-act="userDelNo">취소</button></span>'
          : '<button class="btn btn-text btn-sm muted" type="button" data-act="userDelAsk" data-id="' + em + '">삭제</button>') +
        '</td></tr>';
    }).join('');
    return '<div class="roles"><div><b>관리자</b><span>모든 서비스와 직원 계정을 관리합니다. 공개된 서비스는 모두 보입니다.</span></div>' +
      '<div><b>서비스 담당자</b><span>직접 만든 서비스를 URL로 등록하고 볼 수 있는 부서를 정합니다.</span></div>' +
      '<div><b>일반 직원</b><span>소속 부서에 열린 서비스와 전체 공개 서비스만 씁니다.</span></div></div>' +
      '<div class="split"><section class="panel" aria-labelledby="nu-h"><div><h2 id="nu-h">계정 발급</h2><p class="hint">발급한 메일 주소로만 로그인할 수 있습니다. 발급한 뒤 직원에게 포털 주소를 알려 주면, 직원이 그 메일로 인증번호를 받아 들어옵니다.</p></div>' +
      '<form class="stack" data-submit="issue" novalidate>' +
        '<div class="field"><label for="iu-email">회사 메일</label><input class="in mono-in" id="iu-email" type="email" data-model="issue.email" value="' + esc(n.email) + '" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + esc(DOMAINS.length ? '이름@' + DOMAINS[0] : '') + '"></div>' +
        '<div class="field"><label for="iu-name">이름</label><input class="in" id="iu-name" data-model="issue.name" value="' + esc(n.name) + '" maxlength="30"></div>' +
        '<div class="two"><div class="field"><label for="iu-dept">부서</label><select class="in" id="iu-dept" data-model="issue.dept" style="width:100%">' + opts(G, n.dept) + '</select></div>' +
        '<div class="field"><label for="iu-role">역할</label><select class="in" id="iu-role" data-model="issue.role" style="width:100%">' + opts(roleOpts, n.role) + '</select></div></div>' +
        (n.err ? '<p class="err" role="alert">' + esc(n.err) + '</p>' : '') +
        '<div class="row-wrap"><button class="btn btn-primary" type="submit"' + dis() + '>' + (ui.busy ? '발급 중…' : '발급') + '</button></div></form></section>' +
      '<section class="list" aria-labelledby="ul-h"><div class="sec-head"><h2 id="ul-h">발급된 계정</h2><span class="hint">사용을 끄면 그 계정은 로그인해도 아무것도 볼 수 없습니다.</span></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th scope="col">직원</th><th scope="col">부서</th><th scope="col">역할</th><th scope="col">사용</th><th scope="col">볼 수 있는 서비스</th><th scope="col">관리</th></tr></thead><tbody>' + rows + '</tbody></table></div></section></div>';
  }

  function tabDepts() {
    if (data.deptMissing) {
      return '<div class="empty">부서를 관리하려면 Supabase SQL Editor에서 <code>supabase/upgrade-v6.sql</code>을 한 번 실행해 주세요. 지금은 config.js의 부서 목록을 쓰고 있습니다.</div>';
    }
    var rows = data.departments.map(function (d) {
      var name = d.name, en = esc(name);
      var people = data.members.filter(function (m) { return m.dept === name; }).length;
      var svcs = data.services.filter(function (s) { return (s.groups || []).indexOf(name) >= 0; }).length;
      var editing = ui.deptEdit === name, conf = ui.deptDel === name;
      var nameCell = editing
        ? '<form class="row" data-submit="deptRename" data-id="' + en + '" novalidate><label class="sr" for="dp-edit">새 부서 이름</label>' +
          '<input class="in" id="dp-edit" data-model="deptEditName" value="' + esc(ui.deptEditName) + '" maxlength="30" style="height:40px;min-width:120px">' +
          '<button class="btn btn-dark btn-sm" type="submit"' + dis() + '>저장</button><button class="btn btn-text btn-sm" type="button" data-act="deptEditNo">취소</button></form>'
        : '<b>' + en + '</b>';
      var acts = editing ? '' : conf
        ? '<span class="acts"><span class="sub2">지울까요?</span><button class="btn btn-danger btn-sm" type="button" data-act="deptDelYes" data-id="' + en + '"' + dis() + '>삭제</button><button class="btn btn-text btn-sm" type="button" data-act="deptDelNo">취소</button></span>'
        : '<span class="acts"><button class="btn btn-text btn-sm" type="button" data-act="deptEdit" data-id="' + en + '">이름 바꾸기</button>' +
          (people ? '<span class="sub2" style="padding:0 8px">삭제 불가</span>' : '<button class="btn btn-text btn-sm muted" type="button" data-act="deptDelAsk" data-id="' + en + '">삭제</button>') + '</span>';
      return '<tr><td>' + nameCell + '</td><td class="nowrap">' + people + '명</td><td class="nowrap">' + svcs + '개</td><td>' + acts + '</td></tr>';
    }).join('');
    return '<div class="split"><section class="panel" aria-labelledby="dp-h"><div><h2 id="dp-h">부서 추가</h2><p class="hint">추가한 부서는 계정 발급과 서비스 접근 권한에서 바로 고를 수 있습니다.</p></div>' +
      '<form class="stack-s" data-submit="deptAdd" novalidate><label class="lbl" for="dp-new">부서 이름</label>' +
      '<div class="row"><input class="in" id="dp-new" data-model="deptNew" value="' + esc(ui.deptNew) + '" maxlength="30" placeholder="예: 디자인"><button class="btn btn-primary" type="submit"' + dis() + '>추가</button></div>' +
      (ui.deptErr ? '<p class="err" role="alert">' + esc(ui.deptErr) + '</p>' : '') + '</form></section>' +
      '<section class="list" aria-labelledby="dl-h"><div class="sec-head"><h2 id="dl-h">부서 목록</h2><span class="hint">이름을 바꾸면 소속 직원과 서비스 접근 권한도 함께 바뀝니다.</span></div>' +
      '<div class="tbl-wrap"><table class="tbl sm"><thead><tr><th scope="col">부서</th><th scope="col">직원</th><th scope="col">열린 서비스</th><th scope="col">관리</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="note">직원이 있는 부서는 지울 수 없습니다. 계정 탭에서 직원의 부서를 먼저 옮기세요. 부서를 지우면 서비스 접근 권한에서도 빠집니다.</p></section></div>';
  }

  /* ---------- Supabase 연동 ---------- */
  function fnError(err) {
    var res = err && err.context;
    if (res && typeof res.json === 'function') {
      var status = res.status;
      return res.json().then(function (j) {
        if (status === 404 && !(j && j.error)) return 'N2 패스 서버 함수(sso-ticket)가 아직 배포되지 않았습니다. 포털 관리자에게 알려 주세요.';
        return (j && (j.error || j.message)) || ('N2 패스로 열지 못했습니다. (' + status + ')');
      }).catch(function () { return status === 404 ? 'N2 패스 서버 함수(sso-ticket)가 아직 배포되지 않았습니다.' : 'N2 패스로 열지 못했습니다. (' + status + ')'; });
    }
    var m = String((err && err.message) || err || '');
    if (/Failed to send|fetch/i.test(m)) m = 'N2 패스 서버 함수(sso-ticket)에 연결하지 못했습니다. 배포 상태를 확인해 주세요.';
    return Promise.resolve(m || 'N2 패스로 열지 못했습니다.');
  }
  function errMsg(e) {
    var m = String((e && (e.message || e.error_description || e.msg)) || e || '');
    if (e && e.code === 'P0001') return m;   // DB 함수가 직접 알려 주는 안내 문구
    if (/login_type|sso_audience/.test(m) && /column|schema cache/i.test(m)) return 'DB 업그레이드가 필요합니다. Supabase SQL Editor에서 supabase/upgrade-v7.sql을 실행해 주세요.';
    if (/Failed to fetch|NetworkError|network/i.test(m)) return '서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.';
    if (/관리자가 최소 한 명/.test(m)) return '관리자가 최소 한 명은 있어야 합니다.';
    if (/duplicate key|already exists|23505/i.test(m + (e && e.code))) {
      if (/services_url|url/i.test(m + (e && e.details))) return '이미 등록된 주소입니다.';
      if (/departments_pkey/i.test(m + (e && e.details))) return '이미 있는 부서입니다.';
      if (/members_pkey|email/i.test(m + (e && e.details))) return '이미 발급된 메일 주소입니다.';
      return '이미 있는 항목입니다.';
    }
    if (/row-level security|permission denied|42501/i.test(m + (e && e.code))) return '이 작업을 할 권한이 없습니다.';
    if (/JWT|session|token/i.test(m)) return '로그인이 만료되었습니다. 다시 로그인해 주세요.';
    return '처리하지 못했습니다. (' + m + ')';
  }
  function unwrap(res) { if (res && res.error) throw res.error; return res; }

  function loadAll() {
    return Promise.all([
      sb.from('members').select('*').order('created_at'),
      sb.from('services').select('*').order('sort').order('created_at'),
      sb.from('access_requests').select('*').order('created_at'),
      sb.from('favorites').select('service_id'),
      C.SHOW_LOCKED === false ? Promise.resolve({ data: [] }) : sb.rpc('locked_services'),
      sb.from('departments').select('*').order('sort').order('name')
    ]).then(function (rs) {
      var dep = rs.pop();
      rs.forEach(unwrap);
      if (dep.error && /PGRST205|42P01|departments/i.test(String(dep.error.code) + ' ' + dep.error.message)) { data.departments = []; data.deptMissing = true; }
      else { unwrap(dep); data.departments = dep.data || []; data.deptMissing = false; }
      data.members = rs[0].data || [];
      data.services = (rs[1].data || []).map(function (s) { s.groups = s.groups || []; s.allowed_emails = s.allowed_emails || []; return s; });
      data.requests = rs[2].data || [];
      data.favs = (rs[3].data || []).map(function (x) { return x.service_id; });
      favServer = {}; data.favs.forEach(function (id) { favServer[id] = true; });
      data.locked = rs[4].data || [];
      // upgrade-v7.sql(로그인 방식 열)을 실행했는지: 서비스가 하나라도 보이면 그 행에 열이 있는지로 판단
      data.v7 = !data.services.length || Object.prototype.hasOwnProperty.call(data.services[0], 'login_type');
      var mrow = memberBy(me.email);
      if (!mrow || !mrow.active) throw { message: 'not-member' };
      me = mrow;
    });
  }
  // 버튼을 잠그고, 작업 → 다시 불러오기 → 결과 표시
  function run(task, okMsg, after) {
    ui.busy = true; ui.flash = null; render();
    return Promise.resolve().then(task).then(unwrap).then(function () { return loadAll(); }).then(function () {
      if (okMsg) flash(typeof okMsg === 'function' ? okMsg() : okMsg);
      if (after) after();
    }).catch(function (e) {
      if (e && e.message === 'not-member') return signOutWith('계정 사용이 중지되었습니다. 관리자에게 문의하세요.');
      flash(errMsg(e), true);
    }).then(function () { ui.busy = false; render(); });
  }
  function signOutWith(msg) {
    return sb.auth.signOut().catch(function () {}).then(function () {
      session = null; me = null; ui = freshUi(); ui.loginErr = msg || ''; phase = 'ready'; go('login');
    });
  }
  function enter() {
    var email = String((session && session.user && session.user.email) || '').toLowerCase();
    return sb.from('members').select('*').eq('email', email).maybeSingle().then(function (res) {
      unwrap(res);
      if (!res.data || !res.data.active) return signOutWith('관리자가 발급한 계정이 아니거나 사용이 중지된 계정입니다. 관리자에게 문의하세요.');
      me = res.data;
      return loadAll().then(function () {
        phase = 'ready';
        var keepHash = (location.hash || '').replace(/^#/, '');
        ui = freshUi();
        if (!keepHash || keepHash === 'login') go('portal'); else render();
      });
    }).catch(function (e) {
      if (e && e.message === 'not-member') return signOutWith('관리자가 발급한 계정이 아니거나 사용이 중지된 계정입니다.');
      phase = 'ready'; me = null; ui.busy = false; ui.loginErr = errMsg(e); render();
    });
  }
  function boot() {
    if (!C.SUPABASE_URL || /YOUR-PROJECT/.test(C.SUPABASE_URL) || !C.SUPABASE_KEY || /^YOUR-/.test(C.SUPABASE_KEY)) { phase = 'setup'; render(); return; }
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      phase = 'fatal'; fatalMsg = '로그인 모듈을 불러오지 못했습니다. 인터넷 연결과, 회사 방화벽에서 cdn.jsdelivr.net 접속이 막혀 있지 않은지 확인해 주세요.'; render(); return;
    }
    try {
      sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, {
        auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      });
    } catch (e) { phase = 'fatal'; fatalMsg = 'config.js의 Supabase 주소나 키가 올바르지 않습니다. (' + (e.message || e) + ')'; render(); return; }
    sb.auth.onAuthStateChange(function (event) {
      if (event === 'SIGNED_OUT' && me) { session = null; me = null; ui = freshUi(); setTimeout(function () { go('login'); }, 0); }
    });
    render();
    sb.auth.getSession().then(function (res) {
      session = res && res.data && res.data.session;
      if (session) return enter();
      phase = 'ready'; render(); focusId('lg-email');
    }).catch(function (e) { phase = 'ready'; ui.loginErr = errMsg(e); render(); });
  }

  /* ---------- 아이콘 이미지 올리기 ---------- */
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
      var d = ''; try { d = c.toDataURL('image/png'); } catch (e) {}
      if (okIcon(d)) { f.icon = d; f.iconErr = ''; } else f.iconErr = '이미지를 읽지 못했습니다. 다른 파일로 해 보세요.';
      render();
    };
    img.onerror = function () { URL.revokeObjectURL(src); f.iconErr = '이미지를 읽지 못했습니다. 다른 파일로 해 보세요.'; render(); };
    img.src = src;
  }

  /* ---------- 동작 ---------- */
  function svcCanEdit(s) { return !!s && (me.role === 'admin' || (me.role === 'maker' && s.owner_email === me.email)); }
  var ACT = {
    reload: function () { location.reload(); },
    logout: function () { ui.busy = true; render(); signOutWith(''); },
    changeEmail: function () { ui.step = 'email'; ui.loginErr = ''; ui.loginNote = ''; render(); focusId('lg-email'); },
    resend: function () {
      if (Date.now() < ui.resendAt || ui.busy) return;
      sendOtp(ui.email, '새 인증번호를 보냈습니다. 방금 받은 번호를 ' + CODE_MIN + '분 안에 입력하세요.');
    },
    cat: function (el) {
      if (ui.cat === el.dataset.v) return;
      ui.cat = el.dataset.v;
      $app.querySelectorAll('.chip[data-act="cat"]').forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.v === ui.cat)); });
      placeChipInd(true);
      renderCards(true);
    },
    profile: function (el) {
      var m = document.getElementById('pmenu'); if (!m) return;
      if (!m.hidden) { closeMenu(true); return; }
      m.hidden = false; el.setAttribute('aria-expanded', 'true');
      var b = m.querySelector('button'); if (b) b.focus();
    },
    fav: function (el) {
      // 화면을 바로 바꾸고, 저장은 뒤에서 순서대로 합니다. 실패하면 원래대로 돌려놓습니다.
      var id = el.dataset.id, on = data.favs.indexOf(id) >= 0;
      data.favs = on ? data.favs.filter(function (x) { return x !== id; }) : data.favs.concat([id]);
      renderCards(true);
      var b = $app.querySelector('.star[data-id="' + id + '"]');
      if (b) { b.focus({ preventScroll: true }); if (!on && !reduced()) b.classList.add('pop'); }
      syncFav(id);
    },
    request: function (el) {
      var id = el.dataset.id;
      run(function () { return sb.from('access_requests').insert({ service_id: id, email: me.email }); }, '권한을 요청했습니다. 승인되면 위 목록에 나타납니다.');
    },
    formReset: function () { ui.form = blankForm(); render(); focusId('rg-url'); },
    formCat: function (el) { ui.form.cat = el.dataset.v; render(); },
    formGroup: function (el) {
      var v = el.dataset.v, gs = ui.form.groups.slice();
      if (v === 'all') gs = gs.indexOf('all') >= 0 ? [] : ['all'];
      else { gs = gs.filter(function (x) { return x !== 'all'; }); gs = gs.indexOf(v) >= 0 ? gs.filter(function (x) { return x !== v; }) : gs.concat([v]); }
      ui.form.groups = gs; ui.form.err = ''; render();
    },
    formLogin: function (el) {
      ui.form.loginType = el.dataset.v;
      if (ui.form.loginType === 'sso' && !ui.form.ssoAud) ui.form.ssoAud = guessAud(ui.form.host);
      ui.form.err = ''; render();
    },
    openSso: function (el) {
      var s = svcById(el.dataset.id); if (!s) return;
      // 팝업 차단을 피하려고 누르는 순간 빈 창을 먼저 열고, 티켓을 받으면 그 창을 서비스로 보냅니다.
      var w = null;
      try { w = window.open('', '_blank'); } catch (e) { w = null; }
      if (w) { try { w.document.title = s.name; w.document.body.innerHTML = '<p style="font:15px sans-serif;padding:24px;color:#5b616b">' + esc(s.name) + ' 여는 중…</p>'; } catch (e) {} }
      el.disabled = true;
      var card = el.closest('.card'), lab = el.querySelector('.go-label'), was = lab ? lab.textContent : '';
      if (card) card.classList.add('is-opening');
      if (lab) { lab.textContent = '여는 중'; lab.insertAdjacentHTML('beforebegin', '<span class="spin" aria-hidden="true"></span>'); }
      var done = function () {
        el.disabled = false;
        if (card) card.classList.remove('is-opening');
        if (lab) { lab.textContent = was; var sp = el.querySelector('.spin'); if (sp) sp.remove(); }
      };
      sb.functions.invoke('sso-ticket', { body: { service_id: s.id } }).then(function (res) {
        if (res.error) return fnError(res.error).then(function (m) { throw new Error(m); });
        var url = res.data && res.data.url;
        if (!url || !/^https:\/\//.test(url)) throw new Error('서비스 주소를 받지 못했습니다.');
        if (w && !w.closed) { try { w.opener = null; } catch (e) {} w.location.replace(url); }
        else location.href = url;
      }).catch(function (e) {
        if (w && !w.closed) w.close();
        done();
        flash((e && e.message) || 'N2 패스로 열지 못했습니다.', true); render();
      }).then(done);
    },
    formUserRm: function (el) { ui.form.users = ui.form.users.filter(function (x) { return x !== el.dataset.v; }); render(); },
    pickIcon: function (el) {
      var v = el.dataset.v, f = ui.form;
      f.icon = v === 'site' ? originOf(f.url) + '/favicon.ico' : v === 'letter' ? '' : v;
      f.iconErr = ''; render();
    },
    togglePublic: function (el) {
      var s = svcById(el.dataset.id); if (!svcCanEdit(s)) return;
      var next = !s.is_public;
      run(function () { return sb.from('services').update({ is_public: next }).eq('id', s.id); },
        '‘' + s.name + '’' + pp(s.name) + (next ? ' 포털에 공개했습니다.' : ' 포털에서 숨겼습니다.'));
    },
    edit: function (el) {
      var s = svcById(el.dataset.id); if (!svcCanEdit(s)) return;
      ui.form = { step: 'detail', raw: '', err: '', url: s.url, host: hostOf(s.url), icon: s.icon || '', iconErr: '', name: s.name, desc: s.description || '', cat: s.category, groups: s.groups.slice(), users: s.allowed_emails.slice(), editId: s.id, loginType: loginType(s), ssoAud: s.sso_audience || guessAud(hostOf(s.url)) };
      ui.flash = null; ui.pendingDel = null; render(); focusId('rg-name');
    },
    delAsk: function (el) { ui.pendingDel = el.dataset.id; ui.flash = null; render(); },
    delNo: function () { ui.pendingDel = null; render(); },
    delYes: function (el) {
      var s = svcById(el.dataset.id); if (!svcCanEdit(s)) return;
      ui.pendingDel = null;
      if (ui.form.editId === s.id) ui.form = blankForm();
      run(function () { return sb.from('services').delete().eq('id', s.id); }, '‘' + s.name + '’' + pp(s.name) + ' 삭제했습니다.');
    },
    reqOk: function (el) {
      var q = data.requests.filter(function (x) { return x.id === el.dataset.id; })[0]; if (!q) return;
      var s = svcById(q.service_id), who = memberBy(q.email); if (!svcCanEdit(s)) return;
      var allowed = s.allowed_emails.indexOf(q.email) >= 0 ? s.allowed_emails : s.allowed_emails.concat([q.email]);
      run(function () {
        return sb.from('services').update({ allowed_emails: allowed }).eq('id', s.id).then(unwrap).then(function () {
          return sb.from('access_requests').delete().eq('id', q.id);
        });
      }, '‘' + who.name + '’님에게 ‘' + s.name + '’ 권한을 열었습니다.');
    },
    reqNo: function (el) {
      var id = el.dataset.id;
      run(function () { return sb.from('access_requests').delete().eq('id', id); }, '요청을 거절했습니다.');
    },
    deptEdit: function (el) { ui.deptEdit = el.dataset.id; ui.deptEditName = el.dataset.id; ui.deptDel = null; ui.flash = null; render(); focusId('dp-edit'); },
    deptEditNo: function () { ui.deptEdit = null; render(); },
    deptDelAsk: function (el) { ui.deptDel = el.dataset.id; ui.deptEdit = null; ui.flash = null; render(); },
    deptDelNo: function () { ui.deptDel = null; render(); },
    deptDelYes: function (el) {
      var name = el.dataset.id; ui.deptDel = null;
      run(function () { return sb.rpc('delete_department', { p_name: name }); }, '‘' + name + '’ 부서를 지웠습니다.');
    },
    memberActive: function (el) {
      var m = memberBy(el.dataset.id); if (!m || m.email === me.email) return;
      var next = !m.active;
      run(function () { return sb.from('members').update({ active: next }).eq('email', m.email); },
        '‘' + m.name + '’님 계정을 ' + (next ? '다시 쓸 수 있게 했습니다.' : '사용 중지했습니다.'));
    },
    userDelAsk: function (el) { ui.pendingUserDel = el.dataset.id; ui.flash = null; render(); },
    userDelNo: function () { ui.pendingUserDel = null; render(); },
    userDelYes: function (el) {
      var m = memberBy(el.dataset.id); if (!m || m.email === me.email) return;
      ui.pendingUserDel = null;
      run(function () {
        return sb.from('services').update({ owner_email: me.email }).eq('owner_email', m.email).then(unwrap)
          .then(function () { return sb.from('access_requests').delete().eq('email', m.email); }).then(unwrap)
          .then(function () { return sb.from('members').delete().eq('email', m.email); });
      }, '‘' + m.name + '’님 계정을 삭제했습니다. 이 직원이 담당하던 서비스는 내 담당으로 옮겼습니다.');
    }
  };

  function syncFav(id) {
    favChain = favChain.then(function () {
      var want = data.favs.indexOf(id) >= 0;
      if (!!favServer[id] === want) return;
      var req = want ? sb.from('favorites').insert({ email: me.email, service_id: id })
                     : sb.from('favorites').delete().eq('email', me.email).eq('service_id', id);
      return req.then(function (res) {
        if (res.error && !/23505|duplicate key/i.test(String(res.error.code) + res.error.message)) throw res.error;
        favServer[id] = want;
      });
    }).catch(function (e) {
      data.favs = Object.keys(favServer).filter(function (k) { return favServer[k]; });
      flash('즐겨찾기를 저장하지 못했습니다. ' + errMsg(e), true);
      render();
    });
  }

  function sendOtp(email, okNote) {
    ui.busy = true; ui.loginErr = ''; render();
    sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: true } }).then(function (res) {
      var e = res && res.error, m = String((e && e.message) || '');
      ui.busy = false;
      if (e && (e.status === 429 || /security purposes|rate limit|too many/i.test(m))) {
        ui.loginErr = '인증번호는 잠시 뒤에 다시 요청할 수 있습니다. 1분쯤 기다렸다가 해 주세요.';
      } else if (e && /Failed to fetch|NetworkError|network|fetch/i.test(m)) {
        ui.loginErr = errMsg(e);
      } else if (e && !/Database error|Signups not allowed|not allowed|saving new user/i.test(m)) {
        ui.loginErr = '인증번호를 보내지 못했습니다. (' + m + ')';
      } else {
        // 발급되지 않은 메일도 같은 화면을 보여 줘서, 어떤 메일이 발급됐는지 밖에서 알 수 없게 합니다.
        ui.step = 'code'; ui.email = email; ui.resendAt = Date.now() + RESEND * 1000; ui.loginErr = '';
        ui.loginNote = okNote || '';
      }
      render();
      focusId(ui.step === 'code' ? 'lg-code' : 'lg-email');
    }).catch(function (e) { ui.busy = false; ui.loginErr = errMsg(e); render(); });
  }

  var SUBMIT = {
    sendCode: function (form) {
      var email = form.elements.email.value.trim().toLowerCase();
      LOCAL.set(KEEP_KEY, form.elements.keep.checked ? '1' : '0');
      ui.email = email; ui.loginNote = '';
      if (!okEmail(email)) { ui.loginErr = '메일 주소를 확인해 주세요.'; render(); focusId('lg-email'); return; }
      if (!okDomain(email)) { ui.loginErr = '회사 메일(' + domainText() + ')로만 로그인할 수 있습니다.'; render(); focusId('lg-email'); return; }
      sendOtp(email);
    },
    verifyCode: function (form) {
      var token = form.elements.code.value.replace(/\s/g, '');
      if (!/^\d{6,10}$/.test(token)) { ui.loginErr = '메일에 적힌 숫자 인증번호를 입력하세요.'; render(); focusId('lg-code'); return; }
      ui.busy = true; ui.loginErr = ''; render();
      sb.auth.verifyOtp({ email: ui.email, token: token, type: 'email' }).then(function (res) {
        if (res.error || !res.data || !res.data.session) {
          var net = res.error && /Failed to fetch|NetworkError|network/i.test(String(res.error.message));
          ui.busy = false; ui.loginErr = net ? errMsg(res.error) : '인증번호가 맞지 않거나 시간이 지났습니다. 다시 받아 주세요.'; render(); focusId('lg-code'); return;
        }
        session = res.data.session;
        return enter();
      }).catch(function (e) { ui.busy = false; ui.loginErr = errMsg(e); render(); });
    },
    fetch: function () {
      var f = ui.form, r = parseUrl(f.raw);
      if (r.err) { f.err = r.err; render(); focusId('rg-url'); return; }
      var dup = data.services.filter(function (s) { return norm(s.url) === norm(r.url); })[0];
      if (dup) { f.err = '이미 등록된 주소입니다: ' + dup.name; render(); focusId('rg-url'); return; }
      ui.form = { step: 'detail', raw: f.raw, err: '', url: r.url, host: r.host, icon: r.icon, iconErr: '', name: r.name, desc: '', cat: r.cat, groups: ['all'], users: [], editId: null, loginType: 'own', ssoAud: guessAud(r.host) };
      ui.flash = null; render(); focusId('rg-name');
    },
    save: function () {
      var f = ui.form, name = f.name.trim();
      if (!name) { f.err = '서비스 이름을 입력하세요.'; render(); focusId('rg-name'); return; }
      if (!f.groups.length && !f.users.length) { f.err = '접근 권한을 하나 이상 고르세요.'; render(); return; }
      f.err = '';
      var row = { name: name, description: f.desc.trim(), icon: okIcon(f.icon), category: f.cat, groups: f.groups.slice(), allowed_emails: f.users.slice() };
      if (data.v7) {
        var aud = String(f.ssoAud || '').trim().toLowerCase();
        if (f.loginType === 'sso' && !/^[a-z0-9_-]{1,30}$/.test(aud)) { f.err = 'SSO 대상 이름은 영문 소문자, 숫자, -, _ 로 1~30자입니다. 예: eos'; render(); focusId('rg-aud'); return; }
        row.login_type = f.loginType; row.sso_audience = f.loginType === 'sso' ? aud : '';
      }
      if (f.editId) {
        var id = f.editId;
        run(function () { return sb.from('services').update(row).eq('id', id); }, '‘' + name + '’ 정보를 저장했습니다.', function () { ui.form = blankForm(); });
      } else {
        row.url = f.url; row.owner_email = me.email; row.is_public = true;
        row.sort = data.services.reduce(function (mx, s) { return Math.max(mx, s.sort || 0); }, 0) + 1;
        run(function () { return sb.from('services').insert(row); },
          '‘' + name + '’' + pp(name) + ' 등록했습니다. 권한이 있는 직원의 포털에 바로 나타납니다.', function () { ui.form = blankForm(); });
      }
    },
    deptAdd: function () {
      var name = String(ui.deptNew || '').trim();
      if (!name) { ui.deptErr = '부서 이름을 입력하세요.'; render(); focusId('dp-new'); return; }
      if (name.length > 30) { ui.deptErr = '부서 이름은 30자까지 쓸 수 있습니다.'; render(); focusId('dp-new'); return; }
      if (name === 'all' || groups().indexOf(name) >= 0) { ui.deptErr = '이미 있거나 쓸 수 없는 이름입니다.'; render(); focusId('dp-new'); return; }
      ui.deptErr = '';
      var sort = data.departments.reduce(function (mx, d) { return Math.max(mx, d.sort || 0); }, 0) + 1;
      run(function () { return sb.from('departments').insert({ name: name, sort: sort }); }, '‘' + name + '’ 부서를 추가했습니다.', function () { ui.deptNew = ''; });
    },
    deptRename: function (form) {
      var oldName = form.dataset.id, name = String(ui.deptEditName || '').trim();
      if (!name) { ui.flash = { msg: '부서 이름을 입력하세요.', err: true }; render(); focusId('dp-edit'); return; }
      if (name === oldName) { ui.deptEdit = null; render(); return; }
      if (name === 'all' || groups().indexOf(name) >= 0) { ui.flash = { msg: '이미 있거나 쓸 수 없는 이름입니다.', err: true }; render(); focusId('dp-edit'); return; }
      run(function () { return sb.rpc('rename_department', { p_old: oldName, p_new: name }); },
        '‘' + oldName + '’ 부서 이름을 ‘' + name + '’' + '(으)로 바꿨습니다. 소속 직원과 서비스 권한도 함께 바뀌었습니다.', function () { ui.deptEdit = null; });
    },
    issue: function () {
      var n = ui.issue, email = n.email.trim().toLowerCase(), name = n.name.trim();
      if (!okEmail(email)) { n.err = '메일 주소를 확인해 주세요.'; render(); focusId('iu-email'); return; }
      if (!okDomain(email)) { n.err = '회사 메일(' + domainText() + ')만 발급할 수 있습니다.'; render(); focusId('iu-email'); return; }
      if (memberBy(email)) { n.err = '이미 발급된 메일 주소입니다.'; render(); focusId('iu-email'); return; }
      if (!name) { n.err = '이름을 입력하세요.'; render(); focusId('iu-name'); return; }
      n.err = '';
      run(function () { return sb.from('members').insert({ email: email, name: name, dept: n.dept, role: n.role }); },
        '‘' + name + '’님(' + email + ') 계정을 발급했습니다. 이제 이 메일로 인증번호를 받아 로그인할 수 있습니다.', function () { ui.issue = blankIssue(); });
    }
  };

  var CHANGE = {
    memberDept: function (el) {
      var m = memberBy(el.dataset.id); if (!m) return;
      var v = el.value;
      run(function () { return sb.from('members').update({ dept: v }).eq('email', m.email); }, '‘' + m.name + '’님의 부서를 ' + v + '(으)로 바꿨습니다.');
    },
    memberRole: function (el) {
      var m = memberBy(el.dataset.id); if (!m || m.email === me.email) return;
      var v = el.value;
      run(function () { return sb.from('members').update({ role: v }).eq('email', m.email); }, '‘' + m.name + '’님의 역할을 ' + ROLE[v] + '(으)로 바꿨습니다.');
    }
  };

  $app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (el && !el.disabled && ACT[el.dataset.act]) { e.preventDefault(); ACT[el.dataset.act](el); }
  });
  $app.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-submit]');
    if (!f) return;
    e.preventDefault();
    if (!ui.busy && SUBMIT[f.dataset.submit]) SUBMIT[f.dataset.submit](f);
  });
  $app.addEventListener('input', function (e) {
    var el = e.target;
    if (el.id === 'svc-search') { ui.q = el.value; renderCards(true); return; }
    var m = el.dataset.model; if (!m) return;
    var p = m.split('.');
    if (p.length === 2) ui[p[0]][p[1]] = el.value; else ui[p[0]] = el.value;
    if (m === 'form.name') { var pv = document.getElementById('pv-name'); if (pv) pv.textContent = el.value.trim() || '이름 없음'; }
  });
  $app.addEventListener('change', function (e) {
    var el = e.target;
    if (el.dataset.model) { var p = el.dataset.model.split('.'); if (p.length === 2) ui[p[0]][p[1]] = el.value; else ui[p[0]] = el.value; }
    if (el.dataset.upload === 'icon') readIcon(el.files && el.files[0]);
    if (el.dataset.change && CHANGE[el.dataset.change] && !ui.busy) CHANGE[el.dataset.change](el);
  });
  window.addEventListener('hashchange', function () {
    ui.flash = null; ui.pendingDel = null; ui.pendingUserDel = null; ui.deptEdit = null; ui.deptDel = null; ui.deptErr = ''; ui.deptNew = '';
    render(); window.scrollTo(0, 0);
  });

  boot();
})();
