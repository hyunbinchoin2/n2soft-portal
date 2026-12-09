// =========================================================================
// 싸이버원 관제 리포트 API (Supabase Edge Function: c1report)
//
// 화면: 포털의 /c1report/ 페이지. 명세: docs/c1report-api.md
//
//  - 포털 로그인(Supabase 세션)으로 사람을 확인합니다. 세션이 없거나 만료되면 401.
//  - 조회: 포털 관리자, 또는 포털 관리 콘솔에서 이 서비스(주소가 /c1report/)를 볼 수 있게 허용된 직원
//  - 쓰기(고객사 등록·수정·삭제, 발송, 재발송, 보류 해제, 월간 보고서): 포털 관리자와 C1_ADMINS에 적은 직원만
//  - 싸이버원(c1info@cyberone.kr) 보고서 메일을 IMAP으로 읽어 이벤트로 저장하고,
//    목적지 IP로 고객사를 찾아 통보 메일을 SMTP로 보냅니다(POST /ingest, 예약 실행).
//
// 비밀 값 (Edge Functions > Secrets). 저장소에는 절대 넣지 않습니다.
//   C1_CRON_SECRET     예약 실행(POST /ingest)용 비밀 문자열 (32자 이상)
//   C1_IMAP_USER       보고서를 받는 메일 계정 (예: soc@n2soft.co.kr)
//   C1_IMAP_PASS       그 계정의 POP3/IMAP 비밀번호 (비즈메카 웹메일 환경설정에서 따로 정하는 비밀번호)
//   C1_SMTP_USER       보내는 메일 계정. 비우면 C1_IMAP_USER
//   C1_SMTP_PASS       보내는 계정 비밀번호. 비우면 C1_IMAP_PASS
// 설정 값 (선택. 비우면 기본값)
//   C1_IMAP_HOST=ezmail.bizmeka.com  C1_IMAP_PORT=993  C1_IMAP_FOLDER=INBOX
//   C1_IMAP_FROM=c1info@cyberone.kr  C1_IMAP_SINCE_DAYS=7 (처음 수집할 때 며칠 전 메일부터 읽을지)
//   C1_SMTP_HOST=ezsmtp.bizmeka.com  C1_SMTP_PORT=465 (Supabase는 25, 587 포트를 막습니다. 465는 SSL)
//   C1_SMTP_TLS        ssl 또는 starttls. 비우면 465는 ssl, 다른 포트는 starttls
//   C1_MAIL_FROM       보낸 사람 주소. 비우면 C1_SMTP_USER
//   C1_MAIL_FROM_NAME  보낸 사람 이름. 기본 "엔투소프트 보안관제센터"
//   C1_MAIL_REPLY_TO   회신 받을 주소 (선택)
//   C1_MAIL_BCC        모든 발송의 숨은 참조 (선택, 사내 보관용)
//   C1_TEST_TO         시험 모드. 값이 있으면 모든 메일을 고객사 대신 이 주소로만 보냅니다
//   C1_ADMINS          포털 관리자가 아니어도 쓰기를 허용할 직원 메일 (쉼표로 여러 명)
//   C1_AUTH_CACHE_SECONDS  로그인·권한 확인 결과를 기억하는 시간(기본 30초, 0이면 매번 확인)
//   C1_AUTO_SEND_HOURS 발생한 지 이 시간(기본 24)이 지난 보고서는 자동으로 보내지 않고 보류합니다
//                      (처음 수집하거나 오래 멈췄다 다시 돌 때 지난 일을 한꺼번에 보내지 않도록)
//   PORTAL_ORIGINS     포털 주소 (sso-ticket과 같은 값. 예: https://portal.n2soft.co.kr)
// SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_DB_URL은 Supabase가 자동으로 넣어 줍니다.
//
// 배포할 때 이 함수는 "Verify JWT(JWT 확인)"를 끕니다. 로그인 확인은 아래 코드가 직접 합니다.
// 메일 양식(renderEventNotice, renderMonthlyReport)은 c1report/index.html과 같은 코드입니다.
// 한쪽을 고치면 다른 쪽도 같이 고쳐 주세요.
// =========================================================================
import postgres from 'npm:postgres@3.4.7';
import PostalMime from 'npm:postal-mime@4.2.1';

type Sql = ReturnType<typeof postgres>;
type Conn = { read(p: Uint8Array): Promise<number | null>; write(p: Uint8Array): Promise<number>; close(): void };
export interface Deps {
  sql: Sql;
  env: (name: string) => string | undefined;
  /** 포털 로그인 토큰을 확인하고 메일 주소(소문자)를 돌려줍니다. 틀리면 ''. */
  verifyUser: (token: string, apikey: string) => Promise<string>;
  connect: (hostname: string, port: number, tls: boolean) => Promise<Conn>;
  startTls: (conn: Conn, hostname: string) => Promise<Conn>;
}

/* ───────── 공통 ───────── */
class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
const enc = new TextEncoder();
const dec = new TextDecoder();
const CORS_HEADERS = 'authorization, x-client-info, apikey, content-type, accept, x-requested-with, x-csrf-token, x-c1-cron-secret';

function settings(d: Deps) {
  const e = (k: string, def = '') => (d.env(k) ?? '').trim() || def;
  const list = (k: string) => e(k).split(/[,\s;]+/).map((x) => x.trim()).filter(Boolean);
  const imapUser = e('C1_IMAP_USER');
  const imapPass = d.env('C1_IMAP_PASS') ?? '';
  const smtpUser = e('C1_SMTP_USER', imapUser);
  return {
    origins: list('PORTAL_ORIGINS'),
    admins: list('C1_ADMINS').map((x) => x.toLowerCase()),
    cronSecret: e('C1_CRON_SECRET'),
    autoHours: Math.max(1, Number(e('C1_AUTO_SEND_HOURS', '24')) || 24),
    authCacheMs: Math.max(0, Math.min(300, Number(e('C1_AUTH_CACHE_SECONDS', '30')))) * 1000,
    imap: {
      host: e('C1_IMAP_HOST', 'ezmail.bizmeka.com'), port: Number(e('C1_IMAP_PORT', '993')) || 993,
      user: imapUser, pass: imapPass, folder: e('C1_IMAP_FOLDER', 'INBOX'),
      from: e('C1_IMAP_FROM', 'c1info@cyberone.kr').toLowerCase(),
      sinceDays: Math.min(400, Math.max(1, Number(e('C1_IMAP_SINCE_DAYS', '7')) || 7)),
    },
    smtp: {
      host: e('C1_SMTP_HOST', 'ezsmtp.bizmeka.com'), port: Number(e('C1_SMTP_PORT', '465')) || 465,
      user: smtpUser, pass: d.env('C1_SMTP_PASS') || imapPass,
      ssl: /^(ssl|tls)$/i.test(e('C1_SMTP_TLS')) || (!/^starttls$/i.test(e('C1_SMTP_TLS')) && (Number(e('C1_SMTP_PORT', '465')) || 465) === 465),
    },
    mail: {
      from: e('C1_MAIL_FROM', smtpUser), fromName: e('C1_MAIL_FROM_NAME', '엔투소프트 보안관제센터'),
      replyTo: e('C1_MAIL_REPLY_TO'), bcc: list('C1_MAIL_BCC'), testTo: e('C1_TEST_TO'),
    },
  };
}
type Settings = ReturnType<typeof settings>;

function cors(origin: string | null, origins: string[]): Record<string, string> {
  const allow = origins.length === 0 ? '*' : (origin && origins.includes(origin) ? origin : origins[0]);
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': CORS_HEADERS,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Max-Age': '7200',
    'Access-Control-Expose-Headers': 'Server-Timing',
    'Timing-Allow-Origin': '*',
    'Vary': 'Origin',
  };
}

// 한국 시간 (서머타임 없음)
const KST_MS = 9 * 3600e3;
const pad = (n: number) => String(n).padStart(2, '0');
const kstNow = () => new Date(Date.now() + KST_MS).toISOString().slice(0, 19).replace('T', ' ');
const curYM = () => kstNow().slice(0, 7);
const YM_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const ymAdd = (ym: string, n: number) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; };
const KST_FMT = 'YYYY-MM-DD HH24:MI:SS';

/* ───────── 입력 검사 ───────── */
const IP_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const ipToInt = (ip: string) => ip.split('.').reduce((a, o) => a * 256 + Number(o), 0);
const intToIp = (n: number) => [Math.floor(n / 16777216) % 256, Math.floor(n / 65536) % 256, Math.floor(n / 256) % 256, n % 256].join('.');
type Rule = { raw: string; norm?: string; start?: number; end?: number; error?: string };
// 화면(c1report/index.html)의 parseRule과 같은 규칙
function parseRule(raw: string): Rule | null {
  const str = String(raw).trim();
  if (!str) return null;
  let m: RegExpMatchArray | null;
  if (IP_RE.test(str)) { const v = ipToInt(str); return { raw: str, norm: str, start: v, end: v }; }
  if ((m = str.match(/^([\d.]+)\s*\/\s*(\d{1,2})$/)) && IP_RE.test(m[1])) {
    const bits = Number(m[2]);
    if (bits < 16 || bits > 32) return { raw: str, error: '대역은 /16에서 /32 사이로 적어주세요' };
    const size = 2 ** (32 - bits);
    const base = Math.floor(ipToInt(m[1]) / size) * size;
    return { raw: str, norm: `${intToIp(base)}/${bits}`, start: base, end: base + size - 1 };
  }
  if ((m = str.match(/^([\d.]+)\s*[-~]\s*([\d.]+)$/))) {
    let [a, b] = [m[1], m[2]];
    if (/^\d{1,3}$/.test(b) && IP_RE.test(a)) b = a.split('.').slice(0, 3).join('.') + '.' + b;
    if (IP_RE.test(a) && IP_RE.test(b)) {
      const x = ipToInt(a), y = ipToInt(b);
      if (y < x) return { raw: str, error: '끝 IP가 시작 IP보다 앞서요' };
      if (y - x >= 65536) return { raw: str, error: '범위가 너무 넓어요. 65,536개 이하로 나눠주세요' };
      return { raw: str, norm: `${a}-${b}`, start: x, end: y };
    }
  }
  return { raw: str, error: 'IP, 대역(CIDR), 범위 형식이 아니에요' };
}
// 메일 헤더에 들어가므로 ASCII 주소만 받고 줄바꿈·쉼표·꺾쇠는 막습니다.
const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const HOST_RE = /^(\*\.)?[A-Za-z0-9가-힣](?:[A-Za-z0-9가-힣-]{0,62})(?:\.[A-Za-z0-9가-힣](?:[A-Za-z0-9가-힣-]{0,62}))*(:\d{1,5})?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function strList(v: unknown, label: string, max: number): string[] {
  if (v == null || v === '') return [];
  const arr = Array.isArray(v) ? v : String(v).split(/[\n,;]+/);
  const out: string[] = [];
  for (const x of arr) {
    if (typeof x !== 'string' && typeof x !== 'number') throw new HttpError(400, `${label} 형식이 올바르지 않아요.`);
    const t = String(x).trim();
    if (t && !out.includes(t)) out.push(t);
  }
  if (out.length > max) throw new HttpError(400, `${label}은(는) ${max}개까지 넣을 수 있어요.`);
  return out;
}
function emails(v: unknown, label: string): string[] {
  const list = strList(v, label, 20).map((x) => x.toLowerCase());
  for (const x of list) if (x.length > 254 || !EMAIL_RE.test(x)) throw new HttpError(400, `${label}: ‘${x.slice(0, 80)}’은(는) 메일 주소 형식이 아니에요.`);
  return list;
}
type CustomerInput = { name: string; rules: Required<Pick<Rule, 'norm' | 'start' | 'end'>>[]; hosts: string[]; to: string[]; cc: string[]; reportTo: string[]; memo: string; active: boolean };
function readCustomer(b: Record<string, unknown>): CustomerInput {
  if (!b || typeof b !== 'object') throw new HttpError(400, '고객사 정보를 읽지 못했어요.');
  const name = String(b.name ?? '').trim().replace(/\s+/g, ' ');
  if (!name) throw new HttpError(400, '고객사명을 적어주세요.');
  if (name.length > 60) throw new HttpError(400, '고객사명은 60자까지 적을 수 있어요.');
  const rules: CustomerInput['rules'] = [];
  for (const raw of strList(b.ips, '목적지 IP', 200)) {
    const r = parseRule(raw);
    if (!r) continue;
    if (r.error) throw new HttpError(400, `목적지 IP ‘${raw.slice(0, 60)}’: ${r.error}.`);
    if (!rules.some((x) => x.norm === r.norm)) rules.push({ norm: r.norm!, start: r.start!, end: r.end! });
  }
  if (!rules.length) throw new HttpError(400, '목적지 IP를 하나 이상 적어주세요.');
  const sorted = rules.slice().sort((a, c) => a.start - c.start);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].start <= sorted[i - 1].end) throw new HttpError(400, `목적지 IP ‘${sorted[i].norm}’와 ‘${sorted[i - 1].norm}’가 서로 겹쳐요. 하나로 합쳐주세요.`);
  }
  const hosts = strList(b.hosts, '참고 호스트', 50);
  for (const x of hosts) if (x.length > 253 || !HOST_RE.test(x)) throw new HttpError(400, `참고 호스트 ‘${x.slice(0, 80)}’ 형식이 올바르지 않아요.`);
  const to = emails(b.to, '이벤트 통보 받는 사람');
  if (!to.length) throw new HttpError(400, '이벤트 통보 받는 사람을 한 명 이상 적어주세요.');
  const memo = String(b.memo ?? '').trim();
  if (memo.length > 200) throw new HttpError(400, '메모는 200자까지 적을 수 있어요.');
  return {
    name, rules, hosts, to, cc: emails(b.cc, '참조'), reportTo: emails(b.reportTo, '월간 보고서 받는 사람'), memo,
    active: b.active === undefined ? true : b.active === true || b.active === 'true',
  };
}

/* ───────── 메일 양식 (c1report/index.html과 같은 코드) ───────── */
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const fmtN = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const fmtDT = (str: string | null) => str ? str.slice(0, 16) : '-';
const ymLabel = (ym: string) => `${ym.slice(0, 4)}년 ${Number(ym.slice(5))}월`;
const daysIn = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const pct = (a: number, b: number) => b ? Math.round(a / b * 1000) / 10 : 0;
function countBy<T>(arr: T[], fn: (x: T) => string) { const m = new Map<string, number>(); for (const x of arr) { const k = fn(x); m.set(k, (m.get(k) || 0) + 1); } return [...m].map(([key, value]) => ({ key, value })).sort((a, b) => b.value - a.value || String(a.key).localeCompare(String(b.key))); }
const COUNTRY_KO: Record<string, string> = { 'China': '중국', 'United States': '미국', 'Russia': '러시아', 'Netherlands': '네덜란드', 'Viet Nam': '베트남', 'Vietnam': '베트남', 'Bulgaria': '불가리아', 'Brazil': '브라질', 'India': '인도', 'Germany': '독일', 'South Korea': '대한민국', 'Korea, Republic of': '대한민국', 'Singapore': '싱가포르', 'France': '프랑스', 'Japan': '일본', 'Hong Kong': '홍콩', 'United Kingdom': '영국' };
const countryKo = (c: string) => COUNTRY_KO[c] || c || '-';
type Ev = ReturnType<typeof toEvent>;

const MAIL_FONT = "'Malgun Gothic','Apple SD Gothic Neo',Pretendard,sans-serif";
function mailShell(title: string, inner: string) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>@media print{body{background:#fff!important;padding:0!important}.sheet{border:0!important}}@page{size:A4;margin:14mm}</style></head>
<body style="margin:0;padding:24px 12px;background:#F2F4F7;">
<table role="presentation" class="sheet" align="center" cellpadding="0" cellspacing="0" style="width:100%;max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #E3E7EC;border-collapse:collapse;font-family:${MAIL_FONT};color:#172131;">
<tr><td style="background:#172131;padding:16px 28px;color:#ffffff;font-size:14px;font-weight:700;letter-spacing:-0.2px;">엔투소프트 보안관제센터</td></tr>
${inner}
<tr><td style="padding:18px 28px 22px;border-top:1px solid #E3E7EC;font-size:12px;line-height:1.7;color:#556072;">이 메일은 엔투소프트 보안관제 서비스의 탐지 결과를 바탕으로 작성되었습니다.<br>궁금한 점은 이 메일에 회신해 주시면 담당자가 답변드리겠습니다.</td></tr>
</table></body></html>`;
}
const mRow = (k: string, v: unknown, mono?: boolean) => `<tr><th align="left" style="width:132px;padding:9px 12px;background:#F5F7F9;border:1px solid #E3E7EC;font-size:13px;font-weight:600;color:#556072;vertical-align:top;">${esc(k)}</th><td style="padding:9px 12px;border:1px solid #E3E7EC;font-size:13px;line-height:1.6;word-break:break-all;${mono ? 'font-family:Consolas,monospace;' : ''}">${esc(v)}</td></tr>`;
const mSection = (title: string, body: string) => `<tr><td style="padding:6px 28px 18px;"><div style="font-size:15px;font-weight:700;margin:0 0 8px;">${esc(title)}</div>${body}</td></tr>`;
const mPara = (t: unknown) => `<p style="margin:0;font-size:13.5px;line-height:1.75;">${esc(t)}</p>`;

function renderEventNotice(e: Ev, cust: { name: string }) {
  const deny = e.action === 'Deny';
  const title = `보안 이벤트 탐지 안내 - ${e.name}`;
  const summary = `${fmtDT(e.occurredAt)}에 ${countryKo(e.srcCountry)} IP(${e.srcIp})에서 귀사 서버(${e.dstIp})로 ${e.name} 시도가 있었고, 보안 장비에서 ${deny ? '차단했습니다' : '탐지했습니다'}.`;
  const box = `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;"><tr><td style="padding:14px 16px;border-radius:8px;background:${deny ? '#E7F5E9' : '#FFF5DC'};font-size:13.5px;line-height:1.7;"><b style="color:${deny ? '#006C10' : '#7A5200'};">${deny ? '차단됨' : '탐지됨 (차단되지 않음)'}</b><br>${esc(summary)}</td></tr></table>`;
  const table = `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">${[
    mRow('발생 시간', fmtDT(e.occurredAt)),
    mRow('공격 이름', e.name),
    mRow('공격 분류', `${e.category} / ${e.attackType}`),
    mRow('탐지 결과', deny ? '차단 (Deny)' : '탐지 (Detect)'),
    mRow('대상 서버', `${e.dstIp}${e.dstPort ? ':' + e.dstPort : ''}`, true),
    e.host && e.host !== '-' ? mRow('대상 호스트', e.host, true) : '',
    e.uri && e.uri !== '-' ? mRow('요청 경로', e.uri, true) : '',
    mRow('출발지', `${e.srcIp} (${countryKo(e.srcCountry)})`, true),
    e.reputation ? mRow('평판 정보', `${e.reputation.source}: ${e.reputation.reason}`) : '',
    mRow('탐지 장비', `${e.device} / ${e.signature}`),
    mRow('참조 번호', e.ticket, true),
  ].join('')}</table>`;
  return mailShell(title, `
<tr><td style="padding:28px 28px 16px;"><div style="font-size:20px;font-weight:700;margin:0 0 12px;letter-spacing:-0.4px;">보안 이벤트 탐지 안내</div>
<p style="margin:0;font-size:14px;line-height:1.75;">안녕하세요, ${esc(cust.name)} 담당자님.<br>엔투소프트 보안관제센터입니다. 귀사 시스템을 대상으로 한 침해 시도가 탐지되어 알려드립니다.</p></td></tr>
<tr><td style="padding:0 28px 18px;">${box}</td></tr>
${mSection('탐지 내용', table)}
${mSection('어떤 공격인가요', mPara(e.description))}
${mSection('권고 사항', mPara(e.recommendation))}
${mSection('조치 내역', mPara(e.response))}`);
}

function renderSourceReport(e: Ev) {
  const rows: [string, unknown][] = [['티켓번호', e.ticket], ['공격분류', e.category], ['공격유형', e.attackType], ['탐지장비', e.device], ['발생시간', e.occurredAt], ['탐지구분', e.action],
    ['출발지IP', `${e.srcIp} : ${e.srcPort}`], ['목적지IP', `${e.dstIp} : ${e.dstPort}`], ['출발지국가', e.srcCountry], ['목적지국가', e.dstCountry],
    ['평판정보', e.reputation ? `${e.reputation.source} / ${e.reputation.reason}` : '-'], ['이벤트상세', e.description], ['권고사항', e.recommendation], ['조치내역', e.response],
    ['보안장비탐지명', e.signature], ['URI', e.uri], ['호스트', e.host], ['상세정보', e.detail]];
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(e.sourceSubject)}</title></head><body style="margin:0;padding:24px 12px;background:#F2F4F7;font-family:${MAIL_FONT};color:#172131;">
<div style="max-width:680px;margin:0 auto;background:#fff;border:1px solid #E3E7EC;padding:22px 24px;">
<div style="font-size:12px;color:#556072;margin-bottom:6px;">보낸 사람: 싸이버원 &lt;c1info@cyberone.kr&gt;</div>
<div style="font-size:15px;font-weight:700;margin-bottom:14px;line-height:1.5;">${esc(e.sourceSubject)}</div>
<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">${rows.map(([k, v]) => mRow(k, v, ['출발지IP', '목적지IP', 'URI', '상세정보', '티켓번호'].includes(k))).join('')}</table>
</div></body></html>`;
}

function reportBars(items: { label: string; value: number }[], total: number) {
  if (!items.length) return mPara('해당 없음');
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px;">${items.map((i) => `<tr>
<td style="padding:6px 10px 6px 0;width:38%;border-bottom:1px solid #EEF0F3;">${esc(i.label)}</td>
<td style="padding:6px 0;border-bottom:1px solid #EEF0F3;"><div style="height:12px;width:${Math.max(1, Math.round(i.value / items[0].value * 100))}%;background:#2350C8;border-radius:0 4px 4px 0;"></div></td>
<td align="right" style="padding:6px 0 6px 10px;width:84px;border-bottom:1px solid #EEF0F3;font-weight:600;white-space:nowrap;">${fmtN(i.value)}건 <span style="color:#556072;font-weight:400;">${pct(i.value, total)}%</span></td></tr>`).join('')}</table>`;
}
// 일별 막대: 아웃룩·지메일은 메일 속 SVG를 그리지 않으므로 표로 그립니다.
function reportDaily(ym: string, events: Ev[]) {
  const days = daysIn(ym), counts: number[] = Array(days).fill(0);
  events.forEach((e) => { counts[Number(e.occurredAt.slice(8, 10)) - 1]++; });
  const max = Math.max(...counts, 1), H = 120;
  const bars = counts.map((v, i) => {
    const hgt = v ? Math.max(3, Math.round(v / max * H)) : 0;
    const bar = hgt ? `<table role="presentation" cellpadding="0" cellspacing="0" width="70%" align="center" style="width:70%;border-collapse:collapse;"><tr><td height="${hgt}" bgcolor="#2350C8" style="height:${hgt}px;background:#2350C8;font-size:0;line-height:0;">&nbsp;</td></tr></table>` : '';
    return `<td valign="bottom" align="center" height="${H}" title="${i + 1}일 ${v}건" style="height:${H}px;padding:0;border-bottom:1px solid #C3C9D1;">${bar}</td>`;
  }).join('');
  const labels = counts.map((_, i) => `<td align="center" style="padding:4px 0 0;font-size:10px;color:#556072;">${i === 0 || (i + 1) % 5 === 0 ? i + 1 : ''}</td>`).join('');
  return `<p style="margin:0 0 6px;font-size:12px;color:#556072;">가장 많은 날 ${fmtN(Math.max(...counts))}건</p><table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="width:100%;border-collapse:collapse;table-layout:fixed;" aria-label="${esc(ymLabel(ym))} 일별 탐지 건수"><tr>${bars}</tr><tr>${labels}</tr></table>`;
}
function renderMonthlyReport(c: { name: string }, ym: string, events: Ev[], prevCount: number) {
  const n = events.length, deny = events.filter((e) => e.action === 'Deny').length;
  const byName = countBy(events, (e) => e.name), byCountry = countBy(events, (e) => countryKo(e.srcCountry)), bySrc = countBy(events, (e) => e.srcIp), byDst = countBy(events, (e) => e.dstIp);
  const diff = n - prevCount;
  let summary;
  if (!n) summary = `${ymLabel(ym)}에는 ${c.name}을(를) 대상으로 탐지된 침해 시도가 없습니다.`;
  else {
    summary = `${ymLabel(ym)} 한 달 동안 ${c.name}을(를) 대상으로 한 침해 시도 ${fmtN(n)}건이 탐지되었고, 이 중 ${fmtN(deny)}건(${pct(deny, n)}%)을 보안 장비에서 차단했습니다. `;
    summary += diff === 0 ? `전월과 같은 수준입니다. ` : `전월(${fmtN(prevCount)}건)보다 ${fmtN(Math.abs(diff))}건 ${diff > 0 ? '늘었습니다' : '줄었습니다'}. `;
    summary += `가장 많았던 공격은 ${byName[0].key}(${fmtN(byName[0].value)}건)이며, 출발지는 ${byCountry[0].key} 비중이 가장 높았습니다.`;
  }
  const kpi = (label: string, value: string) => `<td style="width:25%;padding:14px 14px;border:1px solid #E3E7EC;vertical-align:top;"><div style="font-size:12px;color:#556072;">${esc(label)}</div><div style="font-size:22px;font-weight:700;margin-top:2px;">${esc(value)}</div></td>`;
  const kpis = `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;"><tr>${kpi('탐지 이벤트', fmtN(n) + '건')}${kpi('차단', fmtN(deny) + '건')}${kpi('탐지만 됨', fmtN(n - deny) + '건')}${kpi('전월 대비', (diff > 0 ? '+' : '') + fmtN(diff) + '건')}</tr></table>`;
  const srcTop = bySrc.slice(0, 10).map((x) => { const e = events.find((v) => v.srcIp === x.key)!; return `<tr><td style="padding:7px 10px;border-bottom:1px solid #EEF0F3;font-family:Consolas,monospace;">${esc(x.key)}</td><td style="padding:7px 10px;border-bottom:1px solid #EEF0F3;">${esc(countryKo(e.srcCountry))}</td><td align="right" style="padding:7px 10px;border-bottom:1px solid #EEF0F3;font-weight:600;">${fmtN(x.value)}건</td></tr>`; }).join('');
  const th = (t: string) => `<th align="left" style="padding:7px 10px;background:#F5F7F9;border-bottom:1px solid #E3E7EC;font-size:12px;color:#556072;font-weight:600;">${t}</th>`;
  const list = events.slice().sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)).map((e) => `<tr>
<td style="padding:6px 8px;border-bottom:1px solid #EEF0F3;white-space:nowrap;">${esc(fmtDT(e.occurredAt).slice(5))}</td>
<td style="padding:6px 8px;border-bottom:1px solid #EEF0F3;">${esc(e.name)}</td>
<td style="padding:6px 8px;border-bottom:1px solid #EEF0F3;font-family:Consolas,monospace;">${esc(e.srcIp)}</td>
<td style="padding:6px 8px;border-bottom:1px solid #EEF0F3;font-family:Consolas,monospace;">${esc(e.dstIp)}</td>
<td style="padding:6px 8px;border-bottom:1px solid #EEF0F3;white-space:nowrap;">${e.action === 'Deny' ? '차단' : '탐지'}</td>
<td style="padding:6px 8px;border-bottom:1px solid #EEF0F3;font-family:Consolas,monospace;font-size:10.5px;color:#556072;white-space:nowrap;">${esc(e.ticket)}</td></tr>`).join('');
  const recs = byName.map((x) => events.find((e) => e.name === x.key)!).map((e) => `<li style="margin:0 0 8px;"><b>${esc(e.name)}</b>: ${esc(e.recommendation)}</li>`).join('');
  const tbl = (head: string, body: string) => `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:12.5px;"><tr>${head}</tr>${body}</table>`;
  return mailShell(`${c.name} ${ymLabel(ym)} 보안관제 월간 보고서`, `
<tr><td style="padding:30px 28px 18px;"><div style="font-size:13px;color:#556072;">${esc(ymLabel(ym))} (${esc(ym)}-01 ~ ${esc(ym)}-${daysIn(ym)})</div>
<div style="font-size:24px;font-weight:700;letter-spacing:-0.5px;margin-top:4px;">${esc(c.name)} 보안관제 월간 보고서</div>
<div style="font-size:12.5px;color:#556072;margin-top:6px;">작성: 엔투소프트 보안관제센터</div></td></tr>
${mSection('1. 요약', mPara(summary) + '<div style="height:12px"></div>' + kpis)}
${n ? mSection('2. 일별 탐지 추이', reportDaily(ym, events)) : ''}
${n ? mSection('3. 공격 유형별 현황', reportBars(byName.map((x) => ({ label: x.key, value: x.value })), n)) : ''}
${n ? mSection('4. 출발지 국가별 현황', reportBars(byCountry.slice(0, 8).map((x) => ({ label: x.key, value: x.value })), n)) : ''}
${n ? mSection('5. 공격이 많았던 출발지 IP', tbl(th('출발지 IP') + th('국가') + '<th align="right" style="padding:7px 10px;background:#F5F7F9;border-bottom:1px solid #E3E7EC;font-size:12px;color:#556072;font-weight:600;">건수</th>', srcTop)) : ''}
${n ? mSection('6. 대상 서버별 현황', reportBars(byDst.map((x) => ({ label: x.key, value: x.value })), n)) : ''}
${n ? mSection('7. 권고 사항', `<ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.7;">${recs}</ul>`) : ''}
${n ? mSection('8. 이벤트 전체 목록', tbl(th('일시') + th('공격') + th('출발지') + th('대상') + th('결과') + th('참조 번호'), list)) : ''}`);
}
const noticeSubject = (e: { name: string }) => `[엔투소프트] 보안 이벤트 탐지 안내 - ${e.name}`;
const monthlySubject = (name: string, ym: string) => `[엔투소프트] ${name} ${ymLabel(ym)} 보안관제 월간 보고서`;

/* ───────── 소켓 읽기 (IMAP, SMTP 공용) ───────── */
const IO_TIMEOUT = 30_000;
function timeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new Error(`${what} 응답이 ${ms / 1000}초 동안 없어요.`)), ms); })]).finally(() => clearTimeout(t));
}
class Reader {
  private buf = new Uint8Array(0);
  constructor(public conn: Conn, private what: string) {}
  private async fill() {
    const chunk = new Uint8Array(32768);
    const n = await timeout(this.conn.read(chunk), IO_TIMEOUT, this.what);
    if (n === null) throw new Error(`${this.what} 연결이 끊어졌어요.`);
    const next = new Uint8Array(this.buf.length + n);
    next.set(this.buf); next.set(chunk.subarray(0, n), this.buf.length);
    this.buf = next;
    if (this.buf.length > 20 * 1024 * 1024) throw new Error(`${this.what} 응답이 너무 커요.`);
  }
  async line(): Promise<string> {
    for (;;) {
      for (let i = 0; i + 1 < this.buf.length; i++) {
        if (this.buf[i] === 13 && this.buf[i + 1] === 10) { const l = this.buf.subarray(0, i); this.buf = this.buf.subarray(i + 2); return dec.decode(l); }
      }
      await this.fill();
    }
  }
  async bytes(n: number): Promise<Uint8Array> {
    while (this.buf.length < n) await this.fill();
    const b = this.buf.slice(0, n); this.buf = this.buf.subarray(n); return b;
  }
}
// 소켓은 한 번에 일부만 쓸 수 있으므로 다 쓸 때까지 반복합니다 (큰 월간 보고서).
async function writeAll(conn: Conn, data: Uint8Array) {
  let off = 0;
  while (off < data.length) off += await timeout(conn.write(data.subarray(off)), IO_TIMEOUT, '메일 서버 쓰기');
}
const b64 = (s: string | Uint8Array) => { const u = typeof s === 'string' ? enc.encode(s) : s; let bin = ''; for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(bin); };

/* ───────── IMAP (메일 읽기만, 원본은 건드리지 않음) ───────── */
// 한글 메일함 이름용 modified UTF-7 (RFC 3501)
function mutf7(s: string) {
  return s.replace(/&/g, '&-').replace(/[^\x20-\x7e]+/g, (chunk) => {
    const u = new Uint8Array(chunk.length * 2);
    for (let i = 0; i < chunk.length; i++) { const c = chunk.charCodeAt(i); u[i * 2] = c >> 8; u[i * 2 + 1] = c & 255; }
    return '&' + b64(u).replace(/=+$/, '').replace(/\//g, ',') + '-';
  });
}
const imapQuote = (s: string) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
type ImapLine = { text: string; literals: Uint8Array[] };
class Imap {
  private n = 0;
  private constructor(private conn: Conn, private r: Reader) {}
  static async open(d: Deps, host: string, port: number): Promise<Imap> {
    const conn = await timeout(d.connect(host, port, true), IO_TIMEOUT, 'IMAP 서버');
    const im = new Imap(conn, new Reader(conn, 'IMAP 서버'));
    const hello = await im.r.line();
    if (!/^\* (OK|PREAUTH)/i.test(hello)) throw new Error('IMAP 서버가 연결을 받지 않았어요: ' + hello.slice(0, 120));
    return im;
  }
  private async write(s: string) { await writeAll(this.conn, enc.encode(s)); }
  private async read(tag: string, onContinue?: () => Promise<void>): Promise<{ ok: boolean; text: string; lines: ImapLine[] }> {
    const lines: ImapLine[] = [];
    for (;;) {
      let text = await this.r.line();
      const literals: Uint8Array[] = [];
      let m: RegExpMatchArray | null;
      while ((m = text.match(/\{(\d+)\+?\}$/))) {
        literals.push(await this.r.bytes(Number(m[1])));
        text = text.slice(0, -m[0].length) + '\u0000' + await this.r.line();
      }
      if (text.startsWith(tag + ' ')) {
        const st = text.slice(tag.length + 1);
        return { ok: /^OK\b/i.test(st), text: st, lines };
      }
      if (text.startsWith('+')) { if (onContinue) await onContinue(); continue; }
      lines.push({ text, literals });
    }
  }
  async cmd(command: string, onContinue?: () => Promise<void>) {
    const tag = 'C' + (++this.n);
    await this.write(`${tag} ${command}\r\n`);
    const res = await this.read(tag, onContinue);
    if (!res.ok) throw new Error(`IMAP ${command.split(' ')[0]} 실패: ${res.text.slice(0, 160)}`);
    return res.lines;
  }
  async login(user: string, pass: string) {
    if (/^[\x20-\x7e]*$/.test(pass) && /^[\x20-\x7e]*$/.test(user)) {
      await this.cmd(`LOGIN ${imapQuote(user)} ${imapQuote(pass)}`).catch(() => { throw new Error('IMAP 로그인에 실패했어요. C1_IMAP_USER와 C1_IMAP_PASS(비즈메카 POP3/IMAP 비밀번호), POP3/IMAP 권한, 접속 허용 국가를 확인하세요.'); });
    } else {
      let sent = false;
      await this.cmd('AUTHENTICATE PLAIN', async () => { if (!sent) { sent = true; await this.write(b64(`\u0000${user}\u0000${pass}`) + '\r\n'); } }).catch(() => { throw new Error('IMAP 로그인에 실패했어요. 계정과 비밀번호를 확인하세요.'); });
    }
  }
  async select(folder: string) {
    const lines = await this.cmd(`EXAMINE ${imapQuote(mutf7(folder))}`);
    let uidvalidity = 0;
    for (const l of lines) { const m = l.text.match(/\[UIDVALIDITY (\d+)\]/i); if (m) uidvalidity = Number(m[1]); }
    return { uidvalidity };
  }
  async search(criteria: string): Promise<number[]> {
    const out: number[] = [];
    for (const l of await this.cmd(`UID SEARCH ${criteria}`)) {
      const m = l.text.match(/^\* SEARCH\b(.*)$/i);
      if (m) for (const x of m[1].trim().split(/\s+/)) if (/^\d+$/.test(x)) out.push(Number(x));
    }
    return [...new Set(out)].sort((a, b) => a - b);
  }
  async fetch(uid: number): Promise<Uint8Array | null> {
    for (const l of await this.cmd(`UID FETCH ${uid} (UID BODY.PEEK[])`)) {
      if (/^\* \d+ FETCH/i.test(l.text) && l.literals.length) return l.literals[0];
    }
    return null;
  }
  async logout() { try { await this.cmd('LOGOUT'); } catch (_) { /* 무시 */ } this.close(); }
  close() { try { this.conn.close(); } catch (_) { /* 이미 닫힘 */ } }
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const imapDate = (d: Date) => `${d.getUTCDate()}-${MON[d.getUTCMonth()]}-${d.getUTCFullYear()}`;

/* ───────── SMTP 보내기 ───────── */
function encWord(s: string) {
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  // RFC 2047: 한 조각이 75자를 넘지 않도록 글자 단위로 나눕니다.
  const parts: string[] = []; let cur = '';
  for (const ch of s) { if (enc.encode(cur + ch).length > 42) { parts.push(cur); cur = ch; } else cur += ch; }
  if (cur) parts.push(cur);
  return parts.map((p) => `=?UTF-8?B?${b64(p)}?=`).join('\r\n ');
}
const oneLine = (s: string) => String(s).replace(/[\r\n\t]+/g, ' ').trim();
const wrap76 = (s: string) => s.replace(/.{1,76}/g, '$&\r\n');
function htmlToText(html: string) {
  return html.replace(/<(style|head|title)\b[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h\d|table)>/gi, '\n').replace(/<\/t[dh]>/gi, '\t').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter((l, i, a) => l || (a[i - 1] ?? '') !== '').join('\r\n').trim();
}
function kstDateHeader() {
  const d = new Date(Date.now() + KST_MS);
  const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return `${DAY[d.getUTCDay()]}, ${pad(d.getUTCDate())} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} +0900`;
}
type Outgoing = { subject: string; html: string; to: string[]; cc: string[] };
function buildMime(s: Settings, m: Outgoing, to: string[], cc: string[], subject: string) {
  const boundary = 'n2-' + crypto.randomUUID();
  const domain = (s.mail.from.split('@')[1] || 'n2soft.co.kr').replace(/[^A-Za-z0-9.-]/g, '');
  const head = [
    `From: ${encWord(oneLine(s.mail.fromName))} <${s.mail.from}>`,
    `To: ${to.join(',\r\n ')}`,
    cc.length ? `Cc: ${cc.join(',\r\n ')}` : '',
    s.mail.replyTo ? `Reply-To: ${s.mail.replyTo}` : '',
    `Subject: ${encWord(oneLine(subject))}`,
    `Date: ${kstDateHeader()}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ].filter(Boolean).join('\r\n');
  const part = (type: string, body: string) => `--${boundary}\r\nContent-Type: ${type}; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(b64(body))}`;
  return `${head}\r\n\r\n${part('text/plain', htmlToText(m.html))}${part('text/html', m.html)}--${boundary}--\r\n`;
}
class Smtp {
  private constructor(private conn: Conn, private r: Reader) {}
  private async reply(): Promise<{ code: number; text: string }> {
    const lines: string[] = [];
    for (;;) { const l = await this.r.line(); lines.push(l.slice(4)); if (l.length < 4 || l[3] !== '-') return { code: Number(l.slice(0, 3)), text: lines.join(' ') }; }
  }
  private async cmd(line: string, ok: number[], what = line.split(' ')[0]) {
    await writeAll(this.conn, enc.encode(line + '\r\n'));
    const res = await this.reply();
    if (!ok.includes(res.code)) throw new Error(`SMTP ${what} 거부 (${res.code} ${res.text.slice(0, 200)})`);
    return res;
  }
  static async open(d: Deps, s: Settings): Promise<Smtp> {
    if (!s.smtp.user || !s.smtp.pass || !s.mail.from) throw new Error('메일 발송 설정(C1_SMTP_USER/C1_SMTP_PASS 또는 C1_IMAP_USER/C1_IMAP_PASS)이 없어요.');
    const implicit = s.smtp.ssl;
    let conn = await timeout(d.connect(s.smtp.host, s.smtp.port, implicit), IO_TIMEOUT, 'SMTP 서버');
    let sm = new Smtp(conn, new Reader(conn, 'SMTP 서버'));
    const hello = await sm.reply();
    if (hello.code !== 220) throw new Error(`SMTP 서버가 연결을 받지 않았어요 (${hello.code} ${hello.text.slice(0, 120)})`);
    let caps = (await sm.cmd('EHLO n2soft-c1report', [250])).text.toUpperCase();
    if (!implicit) {
      if (!/\bSTARTTLS\b/.test(caps)) throw new Error('SMTP 서버가 암호화 연결(STARTTLS)을 지원하지 않아 보내지 않았어요. C1_SMTP_PORT를 465로 바꿔 보세요.');
      await sm.cmd('STARTTLS', [220]);
      conn = await d.startTls(conn, s.smtp.host);
      sm = new Smtp(conn, new Reader(conn, 'SMTP 서버'));
      caps = (await sm.cmd('EHLO n2soft-c1report', [250])).text.toUpperCase();
    }
    try {
      if (/AUTH[ =][^\n]*\bPLAIN\b/.test(caps)) await sm.cmd('AUTH PLAIN ' + b64(`\u0000${s.smtp.user}\u0000${s.smtp.pass}`), [235], 'AUTH');
      else { await sm.cmd('AUTH LOGIN', [334], 'AUTH'); await sm.cmd(b64(s.smtp.user), [334], 'AUTH'); await sm.cmd(b64(s.smtp.pass), [235], 'AUTH'); }
    } catch (e) {
      sm.close();
      throw new Error('메일 서버 로그인에 실패했어요. 발송 계정과 비밀번호(비즈메카 POP3/IMAP 비밀번호), POP3/IMAP 권한을 확인하세요. ' + (e as Error).message);
    }
    return sm;
  }
  async send(envFrom: string, rcpts: string[], data: string) {
    try {
      await this.cmd(`MAIL FROM:<${envFrom}>`, [250], 'MAIL FROM');
      for (const r of rcpts) await this.cmd(`RCPT TO:<${r}>`, [250, 251], `받는 사람 ${r}`);
      await this.cmd('DATA', [354]);
      const body = data.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
      await writeAll(this.conn, enc.encode(body + (body.endsWith('\r\n') ? '' : '\r\n') + '.\r\n'));
      const res = await this.reply();
      if (res.code !== 250) throw new Error(`SMTP 본문 거부 (${res.code} ${res.text.slice(0, 200)})`);
    } catch (e) {
      try { await this.cmd('RSET', [250]); } catch (_) { /* 연결이 끊긴 경우 */ }
      throw e;
    }
  }
  async quit() { try { await this.cmd('QUIT', [221]); } catch (_) { /* 무시 */ } this.close(); }
  close() { try { this.conn.close(); } catch (_) { /* 이미 닫힘 */ } }
}
// 한 요청 안에서 SMTP 연결을 한 번만 열어 여러 통을 보냅니다.
class Mailer {
  private sm: Smtp | null = null;
  private openErr: Error | null = null;
  constructor(private d: Deps, private s: Settings) {}
  /** 보내고 { ok, reason }을 돌려줍니다. 시험 모드면 C1_TEST_TO로만 보냅니다. */
  async send(m: Outgoing): Promise<{ ok: boolean; reason: string | null }> {
    const test = this.s.mail.testTo;
    if (test && !EMAIL_RE.test(test)) return { ok: false, reason: 'C1_TEST_TO 값이 메일 주소 형식이 아니에요.' };
    const to = test ? [test] : m.to, cc = test ? [] : m.cc;
    if (!to.length) return { ok: false, reason: '받는 사람이 없어요.' };
    const rcpts = [...new Set([...to, ...cc, ...this.s.mail.bcc.filter((x) => EMAIL_RE.test(x))])];
    const data = buildMime(this.s, m, to, cc, test ? '[시험] ' + m.subject : m.subject);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        if (!this.sm) {
          if (this.openErr) throw this.openErr;
          try { this.sm = await Smtp.open(this.d, this.s); } catch (e) { this.openErr = e as Error; throw e; }
        }
        await this.sm.send(this.s.smtp.user, rcpts, data);
        return { ok: true, reason: test ? `시험 모드: ${test}로만 보냈어요. 고객사에는 가지 않았어요.` : null };
      } catch (e) {
        const msg = (e as Error).message || String(e);
        const broken = /연결이 끊어|응답이 .*없어요|Broken pipe|reset|closed/i.test(msg);
        if (this.sm && broken && attempt === 0) { this.sm.close(); this.sm = null; continue; }
        return { ok: false, reason: msg.slice(0, 300) };
      }
    }
    return { ok: false, reason: '메일을 보내지 못했어요.' };
  }
  async close() { if (this.sm) await this.sm.quit(); this.sm = null; }
}

/* ───────── 싸이버원 보고서 읽기 ───────── */
// DB 글자 칸에는 빈 문자(0x00) 같은 제어 문자를 넣을 수 없습니다. 공격 요청 원문에 섞여 오므로 \x00 같은 글자로 바꿔 둡니다.
const ctrl = (v: string) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, (c) => '\\x' + c.charCodeAt(0).toString(16).padStart(2, '0'));
function decodeEntities(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|nbsp|amp|lt|gt|quot|apos|#39);/gi, (_, x: string) => {
    const k = x.toLowerCase();
    if (k === 'nbsp') return ' '; if (k === 'amp') return '&'; if (k === 'lt') return '<'; if (k === 'gt') return '>';
    if (k === 'quot') return '"'; if (k === 'apos' || k === '#39') return "'";
    const code = k.startsWith('#x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
  });
}
const cleanCell = (s: string) => decodeEntities(s).replace(/\r/g, '').split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
/** HTML 표를 문서 순서대로 [행][칸] 글자로 바꿉니다. 표 안의 표도 각자 행이 됩니다. */
export function htmlRows(html: string): string[][] {
  html = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|head|title)\b[\s\S]*?<\/\1\s*>/gi, '');
  const rows: { at: number; cells: string[] }[] = [];
  const stack: { at: number; cells: string[]; open: boolean }[] = [];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>|([^<]+)/g;
  let m: RegExpExecArray | null;
  const add = (t: string) => { const top = stack[stack.length - 1]; if (top && top.open) top.cells[top.cells.length - 1] += t; };
  while ((m = re.exec(html))) {
    if (m[3] !== undefined) { add(m[3]); continue; }
    const close = m[1] === '/', tag = m[2].toLowerCase();
    if (tag === 'tr') {
      if (!close) stack.push({ at: m.index, cells: [], open: false });
      else { const r = stack.pop(); if (r && r.cells.length) rows.push({ at: r.at, cells: r.cells.map(cleanCell) }); }
    } else if (tag === 'td' || tag === 'th') {
      const top = stack[stack.length - 1];
      if (!top) continue;
      if (!close) { top.cells.push(''); top.open = true; } else top.open = false;
    } else if (tag === 'br' || ((tag === 'p' || tag === 'div' || tag === 'li') && close)) add('\n');
  }
  while (stack.length) { const r = stack.pop()!; if (r.cells.length) rows.push({ at: r.at, cells: r.cells.map(cleanCell) }); }
  return rows.sort((a, b) => a.at - b.at).map((r) => r.cells);
}
const normLabel = (s: string) => s.replace(/[\s:：·\-_()（）[\]<>.]/g, '').toUpperCase();
const LABELS: Record<string, string> = {
  '티켓번호': 'ticket', '공격분류': 'category', '공격유형': 'attackType', '탐지장비': 'device', '발생시간': 'occurredAt', '발생일시': 'occurredAt',
  '탐지구분': 'action', '출발지IP': 'src', '목적지IP': 'dst', '출발지국가': 'srcCountry', '목적지국가': 'dstCountry', '출발지포트': 'srcPort', '목적지포트': 'dstPort',
  '평판정보': 'reputation', '평판정보출처': 'repSource', '출처': 'repSource', '평판정보등록사유': 'repReason', '등록사유': 'repReason',
  '이벤트상세내역': '#detail', '이벤트상세': 'description', '권고사항': 'recommendation', '조치내역': 'response', '보안장비탐지명': 'signature',
  'URI': 'uri', 'URL': 'uri', '호스트': 'host', 'HOST': 'host', '상세정보': 'detail',
};
/** 메일 본문(표)에서 항목을 뽑습니다. 이름표 칸 다음 칸을 값으로 읽습니다. */
export function extractFields(html: string, text: string): Record<string, string> {
  const f: Record<string, string> = {};
  let inDetail = false;
  const put = (key: string, val: string) => {
    if (key === '#detail') { inDetail = true; return; }
    if (key === 'attackType' && (inDetail || f.attackType !== undefined)) key = 'description';
    if (f[key] === undefined || f[key] === '') f[key] = val;
  };
  const rows = html ? htmlRows(html) : [];
  for (const cells of rows) {
    for (let i = 0; i < cells.length; i++) {
      const lab = LABELS[normLabel(cells[i])];
      if (lab) {
        if (lab === '#detail') { put(lab, ''); const nx = cells[i + 1]; if (nx !== undefined && !LABELS[normLabel(nx)]) { put('description', nx); i++; } continue; }
        const nx = cells[i + 1];
        if (nx !== undefined && !LABELS[normLabel(nx)]) { put(lab, nx); i++; }
        continue;
      }
      // "티켓번호 : C1-..." 처럼 한 칸에 이름과 값이 같이 있는 경우
      const mm = cells[i].match(/^([^:：\n]{1,12})\s*[:：]\s*([\s\S]+)$/);
      if (mm && LABELS[normLabel(mm[1])]) put(LABELS[normLabel(mm[1])], mm[2].trim());
    }
  }
  if (!f.ticket) {
    // 표가 아닌 글 본문: "이름 : 값" 줄
    const lines = (text || (html ? htmlToText(html) : '')).split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (LABELS[normLabel(lines[i])] === '#detail') { put('#detail', ''); continue; }
      const mm = lines[i].match(/^\s*([^:：\t]{1,14}?)\s*(?:[:：]|\t)\s*(.*)$/);
      if (!mm) continue;
      const lab = LABELS[normLabel(mm[1])];
      if (!lab) continue;
      if (lab === '#detail') { put(lab, ''); continue; }
      put(lab, mm[2].trim() || (lines[i + 1] ?? '').trim());
    }
  }
  return f;
}
function sanitizeHtml(html: string) {
  return html.replace(/<(script|iframe|object|embed|form|base|link|meta)\b[\s\S]*?(<\/\1\s*>|\/?>)/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"')
    .slice(0, 400_000);
}
type ParsedEvent = {
  ticket: string; occurredAt: string; sourceSubject: string; name: string; category: string; attackType: string; device: string; action: string;
  srcIp: string; srcPort: number | null; srcCountry: string; dstIp: string; dstPort: number | null; dstCountry: string;
  reputation: { source: string; reason: string } | null; description: string; recommendation: string; response: string;
  signature: string; uri: string; host: string; detail: string;
};
export function parseReport(html: string, text: string, subject: string, date: Date | null): ParsedEvent | null {
  html = ctrl(html); text = ctrl(text); subject = ctrl(subject);
  const f = extractFields(html, text);
  let ticket = (f.ticket || '').split(/\s/)[0];
  if (!ticket) { const m = (subject + '\n' + (text || htmlToText(html))).match(/\bC1-[0-9A-Za-z]+-T\d+\b/); if (m) ticket = m[0]; }
  if (!ticket || ticket.length > 80) return null;
  const ipPort = (v?: string) => { const m = String(v || '').match(/(\d{1,3}(?:\.\d{1,3}){3})(?:\s*:\s*(\d{1,5}))?/); return m ? { ip: m[1], port: m[2] !== undefined ? Number(m[2]) : null } : { ip: String(v || '').trim().slice(0, 64), port: null }; };
  const src = ipPort(f.src), dst = ipPort(f.dst);
  if (src.port === null && /^\d+$/.test(f.srcPort || '')) src.port = Number(f.srcPort);
  if (dst.port === null && /^\d+$/.test(f.dstPort || '')) dst.port = Number(f.dstPort);
  let occurredAt = '';
  const dm = String(f.occurredAt || '').match(/(\d{4})[-./년]\s*(\d{1,2})[-./월]\s*(\d{1,2})일?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (dm) occurredAt = `${dm[1]}-${pad(+dm[2])}-${pad(+dm[3])} ${pad(+dm[4])}:${dm[5]}:${dm[6] ?? '00'}`;
  else if (date && !isNaN(date.getTime())) occurredAt = new Date(date.getTime() + KST_MS).toISOString().slice(0, 19).replace('T', ' ');
  else occurredAt = kstNow();
  const act = String(f.action || '').trim();
  const action = /deny|차단|block|drop/i.test(act) ? 'Deny' : /detect|탐지|alert|monitor/i.test(act) ? 'Detect' : act.slice(0, 20);
  let reputation: ParsedEvent['reputation'] = null;
  const rv = String(f.reputation || '').trim();
  if (f.repSource || f.repReason) reputation = { source: (f.repSource || '').trim(), reason: (f.repReason || '').trim() };
  else if (rv && rv !== '-' && !/^(없음|해당\s*없음|N\/?A|none)$/i.test(rv)) {
    const i = rv.search(/\s*[/／]\s*/);
    reputation = i > 0 ? { source: rv.slice(0, i).trim(), reason: rv.slice(i).replace(/^\s*[/／]\s*/, '').trim() } : { source: rv, reason: '' };
  }
  const sm = subject.match(/\[C1\]\s*(.+?)\s*\(\s*\d+\s*건\s*\/\s*\d+\s*초\s*\)/);
  const one = (v?: string, max = 300) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const name = one(sm ? sm[1] : (f.signature || f.attackType || '보안 이벤트'), 200);
  return {
    ticket, occurredAt, sourceSubject: one(subject, 500), name,
    category: one(f.category), attackType: one(f.attackType), device: one(f.device), action,
    srcIp: src.ip, srcPort: src.port, srcCountry: one(f.srcCountry, 80), dstIp: dst.ip, dstPort: dst.port, dstCountry: one(f.dstCountry, 80),
    reputation, description: (f.description || '').trim().slice(0, 4000), recommendation: (f.recommendation || '').trim().slice(0, 4000),
    response: (f.response || '').trim().slice(0, 4000), signature: one(f.signature), uri: one(f.uri, 2000), host: one(f.host, 300),
    detail: (f.detail || '').trim().slice(0, 20000),
  };
}

/* ───────── DB 행 → 화면 형식 ───────── */
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
const toCustomer = (r: Row) => ({
  id: r.id, name: r.name, ips: r.ips ?? [], hosts: r.hosts ?? [], to: r.to_addrs ?? [], cc: r.cc_addrs ?? [], reportTo: r.report_to ?? [],
  memo: r.memo ?? '', active: !!r.active, updatedAt: r.updated_at_kst ?? null, updatedBy: r.updated_by ?? '',
});
const jsonVal = (v: unknown) => typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch (_) { return null; } })() : v;
function toEvent(r: Row) {
  const rep = jsonVal(r.reputation) as { source?: string; reason?: string } | null;
  return {
    id: r.id as string, ticket: r.ticket as string, occurredAt: r.occurred_kst as string, sourceSubject: r.source_subject as string,
    name: r.name as string, category: r.category as string, attackType: r.attack_type as string, device: r.device as string, action: r.action as string,
    srcIp: r.src_ip as string, srcPort: (r.src_port ?? 0) as number, srcCountry: r.src_country as string,
    dstIp: r.dst_ip as string, dstPort: (r.dst_port ?? 0) as number, dstCountry: r.dst_country as string,
    reputation: rep && (rep.source || rep.reason) ? { source: rep.source ?? '', reason: rep.reason ?? '' } : null,
    description: r.description as string, recommendation: r.recommendation as string, response: r.response as string,
    signature: r.signature as string, uri: r.uri as string, host: r.host as string, detail: r.detail as string,
    customerId: (r.customer_id ?? null) as string | null,
    notice: r.notice_id ? { status: r.notice_status as string, mailId: r.notice_id as string } : null,
  };
}
const toMail = (r: Row) => ({
  id: r.id, type: r.type, customerId: r.customer_id ?? null, customerName: r.customer_name ?? null, subject: r.subject,
  to: r.to_addrs ?? [], cc: r.cc_addrs ?? [], createdAt: r.created_kst, sentAt: r.sent_kst ?? null, status: r.status, reason: r.reason ?? null,
  eventId: r.event_id ?? null, ticket: r.ticket ?? null, dstIp: r.dst_ip ?? null, host: r.host ?? null, month: r.month ?? null,
});

function sqlParts(sql: Sql) {
  const custCols = sql`c.id, c.name, c.ips, c.hosts, c.to_addrs, c.cc_addrs, c.report_to, c.memo, c.active, c.updated_by, to_char(c.updated_at at time zone 'Asia/Seoul', ${KST_FMT}) as updated_at_kst`;
  const evCols = sql`e.id, e.ticket, to_char(e.occurred_at, ${KST_FMT}) as occurred_kst, e.source_subject, e.name, e.category, e.attack_type, e.device, e.action,
    e.src_ip, e.src_port, e.src_country, e.dst_ip, e.dst_port, e.dst_country, e.reputation, e.description, e.recommendation, e.response,
    e.signature, e.uri, e.host, e.detail, e.customer_id, n.id as notice_id, n.status as notice_status`;
  const evFrom = sql`public.c1_events e left join lateral (select m.id, m.status from public.c1_mails m where m.event_id = e.id and m.type = 'event' limit 1) n on true`;
  const mailCols = sql`m.id, m.type, m.customer_id, m.customer_name, m.subject, m.to_addrs, m.cc_addrs, m.status, m.reason, m.event_id, m.ticket, m.dst_ip, m.host, m.month,
    to_char(m.created_at at time zone 'Asia/Seoul', ${KST_FMT}) as created_kst, to_char(m.sent_at at time zone 'Asia/Seoul', ${KST_FMT}) as sent_kst`;
  return { custCols, evCols, evFrom, mailCols };
}
async function audit(sql: Sql, actor: string, action: string, target: string, detail: Record<string, unknown>) {
  await sql`insert into public.c1_audit (actor, action, target, detail) values (${actor}, ${action}, ${target}, ${JSON.stringify(detail)}::jsonb)`;
}
/** 목적지 IP가 들어가는 고객사 (발송 직전에도 다시 부릅니다) */
async function matchCustomer(sql: Sql, ip: string): Promise<Row | null> {
  if (!IP_RE.test(ip)) return null;
  const { custCols } = sqlParts(sql);
  const rows = await sql`select ${custCols} from public.c1_customer_ranges r join public.c1_customers c on c.id = r.customer_id
    where r.ip_range @> ${ipToInt(ip)}::bigint limit 1`;
  return rows[0] ?? null;
}
async function eventsOf(sql: Sql, customerId: string, ym: string) {
  const { evCols, evFrom } = sqlParts(sql);
  const rows = await sql`select ${evCols} from ${evFrom} where e.customer_id = ${customerId}
    and e.occurred_at >= ${ym + '-01'}::text::timestamp and e.occurred_at < ${ymAdd(ym, 1) + '-01'}::text::timestamp order by e.occurred_at`;
  return rows.map(toEvent);
}

/* ───────── 로그인과 권한 ───────── */
type User = { email: string; name: string; role: 'admin' | 'viewer' };
// 같은 인스턴스 안에서는 확인한 로그인과 권한을 잠깐 기억해, 요청마다 Supabase 로그인 서버와 DB를 다시 묻지 않습니다.
const tokenSeen = new Map<string, { email: string; until: number }>();
const tokenWait = new Map<string, Promise<string>>();
const userSeen = new Map<string, { user: User | null; deny: string; until: number }>();
function jwtExp(t: string) {
  try { const p = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return Number(p.exp) || 0; } catch (_) { return 0; }
}
async function emailOf(d: Deps, token: string, apikey: string) {
  const now = Date.now(), hit = tokenSeen.get(token);
  if (hit && hit.until > now) return hit.email;
  let p = tokenWait.get(token);
  if (!p) { p = d.verifyUser(token, apikey).finally(() => tokenWait.delete(token)); tokenWait.set(token, p); }
  const email = (await p).toLowerCase();
  if (email) {
    const exp = jwtExp(token) * 1000;
    if (tokenSeen.size > 1000) tokenSeen.clear();
    tokenSeen.set(token, { email, until: Math.min(now + 60_000, exp || now + 60_000) });
  }
  return email;
}
async function authenticate(req: Request, d: Deps, s: Settings): Promise<User> {
  const auth = req.headers.get('Authorization') ?? '';
  const m = auth.match(/^Bearer\s+(\S+)$/i);
  if (!m) throw new HttpError(401, '포털 로그인이 필요해요.');
  const email = await emailOf(d, m[1], req.headers.get('apikey') ?? '');
  if (!email) throw new HttpError(401, '포털 로그인이 만료되었어요. 다시 로그인해 주세요.');
  const now = Date.now(), seen = userSeen.get(email);
  if (seen && seen.until > now) { if (seen.user) return seen.user; throw new HttpError(403, seen.deny); }
  // 포털 관리 콘솔에서 이 서비스(주소가 .../c1report/)를 볼 수 있게 허용된 직원만 조회할 수 있습니다.
  // 관리자가 등록한 서비스만 인정합니다. 담당자(maker)가 같은 주소로 서비스를 따로 만들어도 권한이 생기지 않습니다.
  const [me] = await d.sql`select m.name, m.dept, m.role, m.active, exists (
      select 1 from public.services s join public.members o on o.email = s.owner_email and o.role = 'admin' and o.active
      where s.is_public and s.url ~* ${'^https?://[^/?#]+(/[^?#]*)?/c1report/?([?#].*)?$'}
        and ('all' = any(s.groups) or m.dept = any(s.groups) or m.email = any(s.allowed_emails))) as can_view
    from public.members m where m.email = ${email}`;
  let user: User | null = null, deny = '';
  if (!me || !me.active) deny = '포털에서 발급한 계정이 아니거나 사용이 중지된 계정이에요.';
  else if (me.role === 'admin' || s.admins.includes(email)) user = { email, name: me.name, role: 'admin' };
  else if (me.can_view) user = { email, name: me.name, role: 'viewer' };
  else deny = '싸이버원 관제 리포트를 볼 권한이 없어요. 포털 관리자에게 권한을 요청하세요.';
  if (s.authCacheMs > 0) { if (userSeen.size > 1000) userSeen.clear(); userSeen.set(email, { user, deny, until: now + s.authCacheMs }); }
  if (!user) throw new HttpError(403, deny);
  return user;
}
const needAdmin = (u: User) => { if (u.role !== 'admin') throw new HttpError(403, '관리자만 할 수 있어요.'); };
function safeEqual(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/* ───────── 고객사 ───────── */
async function saveCustomer(d: Deps, u: User, id: string | null, body: Row) {
  const c = readCustomer(body);
  const { custCols } = sqlParts(d.sql);
  try {
    return await d.sql.begin(async (tx) => {
      // deno-lint-ignore no-explicit-any
      const t = tx as any as Sql;
      let before: Row | null = null;
      if (id) {
        before = (await t`select ${custCols} from public.c1_customers c where c.id = ${id} for update`)[0] ?? null;
        if (!before) throw new HttpError(404, '고객사를 찾지 못했어요. 다른 사람이 지웠을 수 있어요.');
      }
      const [same] = await t`select id from public.c1_customers where lower(name) = lower(${c.name}) and id is distinct from ${id}::uuid limit 1`;
      if (same) throw new HttpError(409, '같은 이름의 고객사가 이미 있어요.');
      for (const r of c.rules) {
        const [hit] = await t`select c.name, r.rule from public.c1_customer_ranges r join public.c1_customers c on c.id = r.customer_id
          where r.ip_range && int8range(${r.start}::bigint, ${r.end}::bigint, '[]') and r.customer_id is distinct from ${id}::uuid limit 1`;
        if (hit) throw new HttpError(409, `목적지 IP ‘${r.norm}’ 대역이 ${hit.name}에 등록된 ‘${hit.rule}’ 대역과 겹쳐요. 한 IP는 한 고객사에만 넣을 수 있어요.`);
      }
      const ips = c.rules.map((r) => r.norm);
      let row: Row;
      if (id) {
        [row] = await t`update public.c1_customers set name = ${c.name}, ips = ${ips}::text[], hosts = ${c.hosts}::text[], to_addrs = ${c.to}::text[],
          cc_addrs = ${c.cc}::text[], report_to = ${c.reportTo}::text[], memo = ${c.memo}, active = ${c.active}, updated_at = now(), updated_by = ${u.name}
          where id = ${id} returning id`;
        await t`delete from public.c1_customer_ranges where customer_id = ${id}`;
      } else {
        [row] = await t`insert into public.c1_customers (name, ips, hosts, to_addrs, cc_addrs, report_to, memo, active, updated_by)
          values (${c.name}, ${ips}::text[], ${c.hosts}::text[], ${c.to}::text[], ${c.cc}::text[], ${c.reportTo}::text[], ${c.memo}, ${c.active}, ${u.name}) returning id`;
      }
      for (const r of c.rules) {
        await t`insert into public.c1_customer_ranges (customer_id, rule, ip_range) values (${row.id}, ${r.norm}, int8range(${r.start}::bigint, ${r.end}::bigint, '[]'))`;
      }
      const [saved] = await t`select ${custCols} from public.c1_customers c where c.id = ${row.id}`;
      const out = toCustomer(saved);
      await audit(t, u.email, id ? 'customer.update' : 'customer.create', out.id, {
        name: out.name, ips: out.ips, to: out.to, cc: out.cc, reportTo: out.reportTo, active: out.active,
        ...(before ? { before: { name: before.name, ips: before.ips, to: before.to_addrs, cc: before.cc_addrs, reportTo: before.report_to, active: before.active } } : {}),
      });
      return out;
    });
  } catch (e) {
    if ((e as { code?: string }).code === '23P01') throw new HttpError(409, '목적지 IP 대역이 다른 고객사와 겹쳐요. 한 IP는 한 고객사에만 넣을 수 있어요.');
    throw e;
  }
}

/* ───────── 발송 기록 ───────── */
function mailFilter(sql: Sql, q: URLSearchParams, withCustomer: boolean) {
  const type = q.get('type') || '', status = q.get('status') || '', from = q.get('from') || '', to = q.get('to') || '';
  const text = (q.get('q') || '').trim().slice(0, 100), cid = q.get('customerId') || '';
  if (type && !['event', 'monthly'].includes(type)) throw new HttpError(400, '종류 값이 올바르지 않아요.');
  if (status && !['sent', 'held', 'failed', 'queued'].includes(status)) throw new HttpError(400, '상태 값이 올바르지 않아요.');
  if ((from && !YM_RE.test(from)) || (to && !YM_RE.test(to))) throw new HttpError(400, '기간은 YYYY-MM 형식으로 보내주세요.');
  if (withCustomer && cid && cid !== '_none' && !UUID_RE.test(cid)) throw new HttpError(400, '고객사 값이 올바르지 않아요.');
  const like = '%' + text.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
  return sql`true
    ${type ? sql`and m.type = ${type}` : sql``}
    ${status ? sql`and m.status = ${status}` : sql``}
    ${from ? sql`and m.created_at >= (${from + '-01'}::text::timestamp at time zone 'Asia/Seoul')` : sql``}
    ${to ? sql`and m.created_at < (${ymAdd(to, 1) + '-01'}::text::timestamp at time zone 'Asia/Seoul')` : sql``}
    ${text ? sql`and (m.subject ilike ${like} or coalesce(m.ticket, '') ilike ${like} or coalesce(m.dst_ip, '') ilike ${like}
      or coalesce(m.customer_name, '') ilike ${like} or array_to_string(m.to_addrs, ' ') ilike ${like})` : sql``}
    ${withCustomer && cid === '_none' ? sql`and m.customer_id is null` : sql``}
    ${withCustomer && cid && cid !== '_none' ? sql`and m.customer_id = ${cid}::uuid` : sql``}`;
}
async function mailById(sql: Sql, id: string) {
  if (!UUID_RE.test(id)) return null;
  const { mailCols } = sqlParts(sql);
  const [r] = await sql`select ${mailCols}, m.html from public.c1_mails m where m.id = ${id}`;
  return r ?? null;
}
async function eventById(sql: Sql, id: string | null) {
  if (!id) return null;
  const { evCols, evFrom } = sqlParts(sql);
  const [r] = await sql`select ${evCols}, e.source_html from ${evFrom} where e.id = ${id}`;
  return r ?? null;
}
/** 이벤트 통보 1통을 보내고 기록을 고칩니다. */
async function sendNotice(d: Deps, mailer: Mailer, mailId: string, ev: Ev, cust: Row, actor: string) {
  const out: Outgoing = { subject: noticeSubject(ev), html: renderEventNotice(ev, { name: cust.name }), to: cust.to_addrs ?? [], cc: cust.cc_addrs ?? [] };
  const r = await mailer.send(out);
  await d.sql`update public.c1_mails set customer_id = ${cust.id}, customer_name = ${cust.name}, subject = ${out.subject}, to_addrs = ${out.to}::text[], cc_addrs = ${out.cc}::text[],
    html = ${out.html}, status = ${r.ok ? 'sent' : 'failed'}, sent_at = ${r.ok ? d.sql`now()` : null}, reason = ${r.reason}, attempts = attempts + 1, sent_by = ${actor}
    where id = ${mailId}`;
  return r.ok;
}

/* ───────── 메일 수집 ───────── */
async function storeEvent(d: Deps, s: Settings, mailer: Mailer, ev: ParsedEvent, sourceHtml: string, messageId: string) {
  const sql = d.sql;
  const [ins] = await sql`insert into public.c1_events (ticket, occurred_at, source_subject, name, category, attack_type, device, action,
      src_ip, src_port, src_country, dst_ip, dst_port, dst_country, reputation, description, recommendation, response, signature, uri, host, detail, source_html, message_id)
    values (${ev.ticket}, ${ev.occurredAt}::text::timestamp, ${ev.sourceSubject}, ${ev.name}, ${ev.category}, ${ev.attackType}, ${ev.device}, ${ev.action},
      ${ev.srcIp}, ${ev.srcPort}, ${ev.srcCountry}, ${ev.dstIp}, ${ev.dstPort}, ${ev.dstCountry}, ${ev.reputation ? JSON.stringify(ev.reputation) : null}::jsonb,
      ${ev.description}, ${ev.recommendation}, ${ev.response}, ${ev.signature}, ${ev.uri}, ${ev.host}, ${ev.detail}, ${sourceHtml || null}, ${messageId || null})
    on conflict (ticket) do nothing returning id`;
  if (!ins) return 'duplicate' as const;
  const cust = await matchCustomer(sql, ev.dstIp);
  if (cust) await sql`update public.c1_events set customer_id = ${cust.id} where id = ${ins.id}`;
  const subject = noticeSubject(ev);
  const ageH = (Date.now() - Date.parse(ev.occurredAt.replace(' ', 'T') + '+09:00')) / 3600e3;
  const stale = ageH > s.autoHours;
  if (!cust || !cust.active || stale) {
    const reason = !cust ? `목적지 IP ${ev.dstIp || '(없음)'}에 매칭된 고객사가 없어요.`
      : !cust.active ? `${cust.name}은(는) 사용 중지 상태라 보내지 않았어요.`
      : `발생한 지 ${Math.floor(ageH)}시간이 지난 보고서라 자동으로 보내지 않았어요. 보내려면 고객사 IP 매칭에서 보내세요.`;
    await sql`insert into public.c1_mails (type, customer_id, customer_name, subject, status, reason, event_id, ticket, dst_ip, host)
      values ('event', ${cust ? cust.id : null}, ${cust ? cust.name : null}, ${subject}, 'held', ${reason}, ${ins.id}, ${ev.ticket}, ${ev.dstIp}, ${ev.host})`;
    return 'held' as const;
  }
  const [m] = await sql`insert into public.c1_mails (type, customer_id, customer_name, subject, to_addrs, cc_addrs, status, event_id, ticket, dst_ip, host)
    values ('event', ${cust.id}, ${cust.name}, ${subject}, ${cust.to_addrs}::text[], ${cust.cc_addrs}::text[], 'queued', ${ins.id}, ${ev.ticket}, ${ev.dstIp}, ${ev.host}) returning id`;
  const full = await eventById(sql, ins.id);
  return (await sendNotice(d, mailer, m.id, toEvent(full!), cust, 'system')) ? 'sent' as const : 'failed' as const;
}
const MAX_PER_RUN = 40, RUN_BUDGET_MS = 100_000;
export async function ingest(d: Deps, s: Settings, actor: string) {
  const sql = d.sql;
  const [st] = await sql`update public.c1_ingest_state set lease_until = now() + interval '4 minutes', last_run_at = now()
    where id = 1 and (lease_until is null or lease_until < now()) returning uidvalidity, last_uid`;
  if (!st) return { skipped: true, message: '다른 수집 작업이 진행 중이에요.' };
  const sum = { fetched: 0, saved: 0, duplicate: 0, skipped: 0, errors: 0, sent: 0, held: 0, failed: 0, remaining: 0 };
  const started = Date.now();
  const mailer = new Mailer(d, s);
  let im: Imap | null = null;
  const log = (uid: number, mid: string, subject: string, status: string, reason: string | null) =>
    sql`insert into public.c1_ingest_log (uid, message_id, subject, status, reason) values (${uid}, ${mid.slice(0, 300)}, ${subject.slice(0, 300)}, ${status}, ${reason})`;
  try {
    if (!s.imap.user || !s.imap.pass) throw new Error('메일 수집 설정(C1_IMAP_USER, C1_IMAP_PASS)이 없어요.');
    im = await Imap.open(d, s.imap.host, s.imap.port);
    await im.login(s.imap.user, s.imap.pass);
    const sel = await im.select(s.imap.folder);
    let last = Number(st.last_uid || 0);
    if (st.uidvalidity === null || Number(st.uidvalidity) !== sel.uidvalidity) {
      last = 0;
      await sql`update public.c1_ingest_state set uidvalidity = ${sel.uidvalidity}, last_uid = 0 where id = 1`;
    }
    const since = new Date(Date.now() - s.imap.sinceDays * 86400e3);
    const crit = last > 0 ? `UID ${last + 1}:* FROM ${imapQuote(s.imap.from)}` : `SINCE ${imapDate(since)} FROM ${imapQuote(s.imap.from)}`;
    const uids = (await im.search(crit)).filter((u) => u > last);
    let done = 0;
    for (const uid of uids) {
      if (done >= MAX_PER_RUN || Date.now() - started > RUN_BUDGET_MS) break;
      done++;
      const raw = await im.fetch(uid);
      sum.fetched++;
      let subject = '', mid = '';
      try {
        if (!raw) throw new Error('메일 본문을 받지 못했어요.');
        const pm = await PostalMime.parse(raw);
        subject = ctrl(pm.subject || ''); mid = ctrl(pm.messageId || '');
        const html = ctrl(pm.html || ''), text = ctrl(pm.text || '');
        const from = (pm.from?.address || '').toLowerCase();
        if (from !== s.imap.from) { sum.skipped++; await log(uid, mid, subject, 'skipped', `보낸 사람이 ${from || '(없음)'}이에요.`); }
        else if (!/탐지/.test(subject)) { sum.skipped++; await log(uid, mid, subject, 'skipped', '이벤트 탐지 보고서 제목이 아니에요.'); }
        else {
          const ev = parseReport(html, text, subject, pm.date ? new Date(pm.date) : null);
          if (!ev) { sum.errors++; await log(uid, mid, subject, 'error', '본문에서 티켓번호를 찾지 못했어요. 보고서 양식이 바뀌었는지 확인하세요.'); }
          else {
            const r = await storeEvent(d, s, mailer, ev, html ? sanitizeHtml(html) : '', mid);
            if (r === 'duplicate') { sum.duplicate++; await log(uid, mid, subject, 'duplicate', `이미 받은 티켓 ${ev.ticket}`); }
            else { sum.saved++; sum[r]++; }
          }
        }
      } catch (e) {
        sum.errors++;
        await log(uid, mid, subject, 'error', ctrl((e as Error).message || String(e)).slice(0, 500));
      }
      await sql`update public.c1_ingest_state set last_uid = greatest(last_uid, ${uid}) where id = 1`;
    }
    sum.remaining = Math.max(0, uids.length - done);
    await im.logout(); im = null;
    await sql`update public.c1_ingest_state set last_ok_at = now(), last_error = null where id = 1`;
    if (sum.saved || sum.errors) await audit(sql, actor, 'ingest', 'imap', sum);
    return sum;
  } catch (e) {
    const msg = ((e as Error).message || String(e)).slice(0, 500);
    await sql`update public.c1_ingest_state set last_error = ${msg} where id = 1`;
    throw new HttpError(502, msg);
  } finally {
    if (im) im.close();
    await mailer.close().catch(() => {});
    await sql`update public.c1_ingest_state set lease_until = null where id = 1`;
  }
}

/* ───────── 라우팅 ───────── */
async function readJson(req: Request): Promise<Row> {
  const t = await req.text();
  if (t.length > 200_000) throw new HttpError(413, '보낸 내용이 너무 커요.');
  if (!t) return {};
  try { const v = JSON.parse(t); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch (_) { /* 아래 */ }
  throw new HttpError(400, '요청 내용을 읽지 못했어요.');
}
async function route(req: Request, d: Deps, s: Settings, path: string[], q: URLSearchParams): Promise<unknown> {
  const M = req.method, sql = d.sql;
  const { custCols, evCols, evFrom, mailCols } = sqlParts(sql);

  // 예약 실행: 비밀 키 또는 관리자
  if (path[0] === 'ingest' && path.length === 1 && M === 'POST') {
    const key = req.headers.get('x-c1-cron-secret') ?? '';
    if (key) {
      if (s.cronSecret.length < 32) throw new HttpError(500, 'C1_CRON_SECRET이 설정되지 않았거나 너무 짧아요(32자 이상).');
      if (!safeEqual(key, s.cronSecret)) throw new HttpError(401, '예약 실행 키가 맞지 않아요.');
      return await ingest(d, s, 'cron');
    }
    const u = await authenticate(req, d, s); needAdmin(u);
    return await ingest(d, s, u.email);
  }

  const u = await authenticate(req, d, s);
  const [a, b, c] = path;

  // testMode: C1_TEST_TO가 있으면 모든 메일이 고객사 대신 시험 주소로만 갑니다. 화면에서 알림을 띄웁니다.
  if (a === 'me' && !b && M === 'GET') return { name: u.name, email: u.email, role: u.role, testMode: !!s.mail.testTo };

  if (a === 'customers') {
    if (!b && M === 'GET') return (await sql`select ${custCols} from public.c1_customers c order by c.name, c.created_at`).map(toCustomer);
    if (!b && M === 'POST') { needAdmin(u); return await saveCustomer(d, u, null, await readJson(req)); }
    if (b && !c && UUID_RE.test(b)) {
      if (M === 'PUT') { needAdmin(u); return await saveCustomer(d, u, b, await readJson(req)); }
      if (M === 'DELETE') {
        needAdmin(u);
        const [gone] = await sql`delete from public.c1_customers where id = ${b} returning name, ips`;
        if (!gone) throw new HttpError(404, '고객사를 찾지 못했어요.');
        await audit(sql, u.email, 'customer.delete', b, { name: gone.name, ips: gone.ips });
        return null;
      }
    }
  }

  if (a === 'events' && !b && M === 'GET') {
    const from = q.get('from') || curYM(), to = q.get('to') || from;
    if (!YM_RE.test(from) || !YM_RE.test(to) || from > to) throw new HttpError(400, '기간은 YYYY-MM 형식으로, 시작이 끝보다 앞서게 보내주세요.');
    if (ymAdd(from, 36) <= to) throw new HttpError(400, '한 번에 36개월까지 볼 수 있어요.');
    const rows = await sql`select ${evCols} from ${evFrom}
      where e.occurred_at >= ${from + '-01'}::text::timestamp and e.occurred_at < ${ymAdd(to, 1) + '-01'}::text::timestamp order by e.occurred_at`;
    return rows.map(toEvent);
  }

  if (a === 'mails') {
    if (!b && M === 'GET') {
      const page = Math.max(1, Math.floor(Number(q.get('page')) || 1));
      const size = Math.min(1000, Math.max(1, Math.floor(Number(q.get('pageSize')) || 30)));
      const where = mailFilter(sql, q, true), whereNoCust = mailFilter(sql, q, false);
      const [items, [{ total }], counts] = await Promise.all([
        sql`select ${mailCols} from public.c1_mails m where ${where} order by m.created_at desc, m.id desc limit ${size} offset ${(page - 1) * size}`,
        sql`select count(*)::int as total from public.c1_mails m where ${where}`,
        sql`select coalesce(m.customer_id::text, '_none') as k, count(*)::int as n from public.c1_mails m where ${whereNoCust} group by 1`,
      ]);
      const byCustomer: Record<string, number> = {}; let all = 0;
      for (const r of counts) { byCustomer[r.k] = r.n; all += r.n; }
      return { items: items.map(toMail), total, counts: { all, byCustomer } };
    }
    if (b === 'held' && c === 'release' && M === 'POST') {
      needAdmin(u);
      const ip = String((await readJson(req)).dstIp ?? '').trim();
      if (!IP_RE.test(ip)) throw new HttpError(400, '목적지 IP 형식이 올바르지 않아요.');
      const cust = await matchCustomer(sql, ip);
      if (!cust) throw new HttpError(409, `${ip}에 매칭된 고객사가 아직 없어요. 고객사를 먼저 등록하세요.`);
      if (!cust.active) throw new HttpError(409, `${cust.name}은(는) 사용 중지 상태예요. 사용으로 바꾼 뒤 보내세요.`);
      const held = await sql`select m.id, m.event_id from public.c1_mails m where m.status = 'held' and m.type = 'event' and m.dst_ip = ${ip} order by m.created_at limit 200`;
      if (!held.length) throw new HttpError(409, `${ip}로 보류된 통보가 없어요.`);
      const mailer = new Mailer(d, s);
      let sent = 0, failed = 0, lastReason = '';
      try {
        for (const h of held) {
          const ev = await eventById(sql, h.event_id);
          if (!ev) { failed++; continue; }
          await sql`update public.c1_events set customer_id = ${cust.id} where id = ${h.event_id}`;
          if (await sendNotice(d, mailer, h.id, toEvent(ev), cust, u.email)) sent++;
          else { failed++; const [x] = await sql`select reason from public.c1_mails where id = ${h.id}`; lastReason = x?.reason ?? ''; }
        }
      } finally { await mailer.close(); }
      await audit(sql, u.email, 'mail.release', ip, { customerId: cust.id, customerName: cust.name, sent, failed });
      if (!sent && failed) throw new HttpError(502, `보내지 못했어요. ${lastReason}`.trim());
      return { sent, failed, customerName: cust.name };
    }
    if (b && !c && M === 'GET') {
      const r = await mailById(sql, b);
      if (!r) throw new HttpError(404, '발송 기록을 찾지 못했어요.');
      const out: Row = { ...toMail(r), html: r.html ?? null };
      if (r.type === 'event') {
        const ev = await eventById(sql, r.event_id);
        if (ev) { const e = toEvent(ev); out.event = e; out.sourceHtml = ev.source_html || renderSourceReport(e); }
        if (!out.html && ev && r.customer_name && r.status !== 'held') out.html = renderEventNotice(toEvent(ev), { name: r.customer_name });
      } else if (!out.html && r.customer_id && r.month) {
        const [cr] = await sql`select name from public.c1_customers where id = ${r.customer_id}`;
        const evs = await eventsOf(sql, r.customer_id, r.month);
        const prev = (await eventsOf(sql, r.customer_id, ymAdd(r.month, -1))).length;
        out.html = renderMonthlyReport({ name: cr?.name ?? r.customer_name }, r.month, evs, prev);
      }
      return out;
    }
    if (b && c === 'resend' && M === 'POST') {
      needAdmin(u);
      const r = await mailById(sql, b);
      if (!r) throw new HttpError(404, '발송 기록을 찾지 못했어요.');
      // 보낸 메일(sent)도 다시 보낼 수 있습니다. 고객사가 받지 못했다고 할 때, 시험 모드로 보냈던 메일을 실제로 보낼 때 씁니다.
      if (!['failed', 'queued', 'sent'].includes(r.status)) throw new HttpError(409, r.status === 'held' ? '보류된 통보는 고객사 IP 매칭 화면에서 보내세요.' : '이 메일은 다시 보낼 수 없어요.');
      if (!r.customer_id) throw new HttpError(400, '받는 고객사가 없는 메일은 다시 보낼 수 없어요.');
      const [cust] = await sql`select ${custCols} from public.c1_customers c where c.id = ${r.customer_id}`;
      if (!cust) throw new HttpError(409, '고객사가 지워져 다시 보낼 수 없어요.');
      if (!cust.active) throw new HttpError(409, `${cust.name}은(는) 사용 중지 상태라 보내지 않았어요.`);
      const mailer = new Mailer(d, s);
      try {
        if (r.type === 'event') {
          const ev = await eventById(sql, r.event_id);
          if (!ev) throw new HttpError(409, '원본 이벤트가 없어 다시 보낼 수 없어요.');
          // 발송 직전에 목적지 IP 매칭을 다시 확인합니다.
          const now = await matchCustomer(sql, ev.dst_ip);
          if (!now || now.id !== cust.id) throw new HttpError(409, `목적지 IP ${ev.dst_ip}의 고객사 매칭이 바뀌었어요. 고객사 IP 매칭을 확인하세요.`);
          await sendNotice(d, mailer, r.id, toEvent(ev), cust, u.email);
        } else {
          const evs = await eventsOf(sql, cust.id, r.month);
          const prev = (await eventsOf(sql, cust.id, ymAdd(r.month, -1))).length;
          const out: Outgoing = { subject: monthlySubject(cust.name, r.month), html: renderMonthlyReport({ name: cust.name }, r.month, evs, prev), to: cust.report_to?.length ? cust.report_to : cust.to_addrs, cc: cust.cc_addrs ?? [] };
          const res = await mailer.send(out);
          await sql`update public.c1_mails set customer_name = ${cust.name}, subject = ${out.subject}, to_addrs = ${out.to}::text[], cc_addrs = ${out.cc}::text[], html = ${out.html},
            status = ${res.ok ? 'sent' : 'failed'}, sent_at = ${res.ok ? sql`now()` : null}, reason = ${res.reason}, attempts = attempts + 1, sent_by = ${u.email} where id = ${r.id}`;
        }
      } finally { await mailer.close(); }
      const after = await mailById(sql, r.id);
      await audit(sql, u.email, 'mail.resend', r.id, { type: r.type, customerName: cust.name, status: after!.status, reason: after!.reason });
      if (after!.status !== 'sent') throw new HttpError(502, `다시 보내지 못했어요. ${after!.reason ?? ''}`.trim());
      return toMail(after!);
    }
  }

  if (a === 'reports' && b === 'monthly') {
    const readTarget = async (cid: unknown, month: unknown) => {
      const id = String(cid ?? ''), ym = String(month ?? '');
      if (!UUID_RE.test(id)) throw new HttpError(400, '고객사를 골라주세요.');
      if (!YM_RE.test(ym) || ym > curYM()) throw new HttpError(400, '대상 월이 올바르지 않아요.');
      const [cust] = await sql`select ${custCols} from public.c1_customers c where c.id = ${id}`;
      if (!cust) throw new HttpError(404, '고객사를 찾지 못했어요.');
      const evs = await eventsOf(sql, id, ym);
      const prev = (await eventsOf(sql, id, ymAdd(ym, -1))).length;
      const to: string[] = cust.report_to?.length ? cust.report_to : cust.to_addrs;
      return { cust, ym, to, cc: (cust.cc_addrs ?? []) as string[], subject: monthlySubject(cust.name, ym), html: renderMonthlyReport({ name: cust.name }, ym, evs, prev) };
    };
    if (c === 'preview' && M === 'GET') {
      needAdmin(u);
      const t = await readTarget(q.get('customerId'), q.get('month'));
      const [sentRow] = await sql`select to_char(max(sent_at) at time zone 'Asia/Seoul', ${KST_FMT}) as at from public.c1_mails
        where type = 'monthly' and customer_id = ${t.cust.id} and month = ${t.ym} and status = 'sent'`;
      return { type: 'monthly', status: 'draft', customerId: t.cust.id, customerName: t.cust.name, month: t.ym, subject: t.subject, to: t.to, cc: t.cc, html: t.html, alreadySentAt: sentRow?.at ?? null };
    }
    if (!c && M === 'POST') {
      needAdmin(u);
      const body = await readJson(req);
      const t = await readTarget(body.customerId, body.month);
      if (!t.cust.active) throw new HttpError(409, `${t.cust.name}은(는) 사용 중지 상태라 보내지 않았어요.`);
      const [m] = await sql`insert into public.c1_mails (type, customer_id, customer_name, subject, to_addrs, cc_addrs, status, month, html, sent_by)
        values ('monthly', ${t.cust.id}, ${t.cust.name}, ${t.subject}, ${t.to}::text[], ${t.cc}::text[], 'queued', ${t.ym}, ${t.html}, ${u.email}) returning id`;
      const mailer = new Mailer(d, s);
      let res;
      try { res = await mailer.send({ subject: t.subject, html: t.html, to: t.to, cc: t.cc }); } finally { await mailer.close(); }
      await sql`update public.c1_mails set status = ${res.ok ? 'sent' : 'failed'}, sent_at = ${res.ok ? sql`now()` : null}, reason = ${res.reason}, attempts = 1 where id = ${m.id}`;
      await audit(sql, u.email, 'report.send', m.id, { customerId: t.cust.id, customerName: t.cust.name, month: t.ym, ok: res.ok, reason: res.reason });
      const after = await mailById(sql, m.id);
      if (!res.ok) throw new HttpError(502, `보고서를 보내지 못했어요. ${res.reason ?? ''} 발송 내역에서 다시 보낼 수 있어요.`.trim());
      return toMail(after!);
    }
  }
  throw new HttpError(404, '없는 주소예요.');
}

export async function handle(req: Request, d: Deps): Promise<Response> {
  const s = settings(d);
  const headers = { ...cors(req.headers.get('Origin'), s.origins), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  const url = new URL(req.url);
  const rest = url.pathname.replace(/^.*?\/c1report(?=\/|$)/, '');
  const t0 = Date.now();
  if (req.method === 'POST' && (rest === '' || rest === '/') && /^text\/plain/i.test(req.headers.get('Content-Type') ?? '')) {
    // 브라우저는 Authorization 헤더가 붙은 요청마다 사전 확인(OPTIONS)을 한 번 더 보냅니다.
    // 페이지는 그 왕복을 없애려고 {m: 메서드, p: 경로, b: 본문, t: 토큰, k: 공개 키}를 글자 본문 하나로 보냅니다.
    let env: Row;
    try {
      const txt = await req.text();
      if (txt.length > 300_000) throw new Error('big');
      env = JSON.parse(txt);
    } catch (_) { return new Response(JSON.stringify({ message: '요청 내용을 읽지 못했어요.' }), { status: 400, headers }); }
    const m = String(env?.m ?? ''), p = String(env?.p ?? '');
    if (!['GET', 'POST', 'PUT', 'DELETE'].includes(m) || !/^\/[A-Za-z0-9/_\-.%?=&:+,~]*$/.test(p) || p.includes('..') || p.length > 2000 || /^\/?($|\?)/.test(p)) {
      return new Response(JSON.stringify({ message: '요청 형식이 올바르지 않아요.' }), { status: 400, headers });
    }
    const h = new Headers({ 'Content-Type': 'application/json' });
    if (env.t) h.set('Authorization', 'Bearer ' + String(env.t));
    if (env.k) h.set('apikey', String(env.k));
    const o = req.headers.get('Origin'); if (o) h.set('Origin', o);
    const inner = new Request(new URL('/c1report' + p, url.origin).toString(), { method: m, headers: h, body: m === 'GET' || m === 'DELETE' ? undefined : JSON.stringify(env.b ?? {}) });
    return await handle(inner, d);
  }
  try {
    let path: string[];
    try { path = rest.split('/').filter(Boolean).map(decodeURIComponent); } catch (_) { throw new HttpError(400, '주소가 올바르지 않아요.'); }
    const out = await route(req, d, s, path, url.searchParams);
    const timing = { 'Server-Timing': `app;dur=${Date.now() - t0}` };
    if (out === null || out === undefined) return new Response(null, { status: 204, headers: { ...headers, ...timing } });
    return new Response(JSON.stringify(out), { status: 200, headers: { ...headers, ...timing } });
  } catch (e) {
    if (e instanceof HttpError) return new Response(JSON.stringify({ message: e.message }), { status: e.status, headers });
    console.error('c1report', e);
    return new Response(JSON.stringify({ message: '서버에서 요청을 처리하지 못했어요. 잠시 뒤 다시 해 보세요.' }), { status: 500, headers });
  }
}

/* ───────── 실제 실행 ───────── */
let realDeps: Deps | null = null;
function makeRealDeps(): Deps {
  const dbUrl = Deno.env.get('SUPABASE_DB_URL') ?? '';
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, '');
  return {
    sql: postgres(dbUrl, { prepare: false, max: 3, idle_timeout: 20, onnotice: () => {} }),
    env: (k) => Deno.env.get(k),
    async verifyUser(token, apikey) {
      const key = Deno.env.get('SUPABASE_ANON_KEY') || apikey;
      if (!supabaseUrl || !key) return '';
      const r = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
      if (!r.ok) return '';
      const j = await r.json().catch(() => null);
      return String(j?.email ?? '').toLowerCase();
    },
    connect: (hostname, port, tls) => tls ? Deno.connectTls({ hostname, port }) : Deno.connect({ hostname, port }),
    // deno-lint-ignore no-explicit-any
    startTls: (conn, hostname) => Deno.startTls(conn as any, { hostname }),
  };
}
// 테스트에서는 이 파일을 불러 handle()만 씁니다.
if (!(globalThis as { C1REPORT_TEST?: boolean }).C1REPORT_TEST) {
  Deno.serve((req) => handle(req, realDeps ??= makeRealDeps()));
}
