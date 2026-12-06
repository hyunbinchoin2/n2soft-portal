// =========================================================================
// 통합 포털: 사이트 공유 이미지 찾기 (Supabase Edge Function: site-meta)
//
// 관리 콘솔에서 로그인 방식이 'N2 채널'(누구나 보는 회사 채널)인 서비스를 등록할 때,
// 그 사이트의 공유 이미지(og:image, 링크를 보낼 때 뜨는 썸네일)를 찾아 돌려줍니다.
// 브라우저에서는 다른 사이트의 HTML을 직접 읽을 수 없어서 서버 함수가 대신 읽습니다.
//
//  1. 요청한 사람이 포털에 로그인한 관리자 또는 서비스 담당자인지 확인
//  2. 주소가 http/https이고 사내 주소·IP 주소가 아닌지 확인
//  3. 그 페이지의 HTML 앞부분(최대 600KB)을 읽어 og:image / twitter:image를 찾음
//  4. { image, title } 을 돌려줌 (이미지는 https 주소만)
//
// 필요한 비밀 값: 없음. (SUPABASE_URL, SUPABASE_ANON_KEY는 Supabase가 자동으로 넣어 줍니다)
// PORTAL_ORIGINS를 sso-ticket에 넣어 두었다면 여기에도 같은 값이 적용됩니다(같은 프로젝트 비밀 값).
// =========================================================================
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const ORIGINS = (Deno.env.get('PORTAL_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const MAX_BYTES = 600_000;
const TIMEOUT_MS = 7000;

function corsHeaders(origin: string | null): Record<string, string> {
  const allow = ORIGINS.length === 0 ? '*' : (origin && ORIGINS.includes(origin) ? origin : ORIGINS[0]);
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}
function reply(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// 사내망·자기 자신으로 향하는 주소는 읽지 않습니다.
export function blockedHost(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.lan')) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true;      // IPv4 주소를 직접 넣은 경우
  if (h.includes(':') || h.startsWith('[')) return true;    // IPv6
  if (!h.includes('.')) return true;
  return false;
}

function decode(s: string): string {
  return s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0*39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).trim();
}

// <meta property="og:image" content="..."> 같은 태그에서 값을 꺼냅니다. 속성 순서와 따옴표 종류는 상관없습니다.
export function parseMeta(html: string): { image: string; title: string } {
  const head = html.slice(0, MAX_BYTES);
  const metas: Record<string, string> = {};
  for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs: Record<string, string> = {};
    for (const m of tag.matchAll(/([a-zA-Z_:.-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
      attrs[m[1].toLowerCase()] = decode(m[3] ?? m[4] ?? m[5] ?? '');
    }
    const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase();
    if (key && attrs.content && !(key in metas)) metas[key] = attrs.content;
  }
  const image = metas['og:image:secure_url'] || metas['og:image'] || metas['og:image:url'] || metas['twitter:image'] || metas['twitter:image:src'] || metas['image'] || '';
  const titleTag = head.match(/<title[^>]*>([^<]{1,300})<\/title>/i);
  const title = metas['og:title'] || (titleTag ? decode(titleTag[1]) : '');
  return { image, title };
}

// 상대 주소를 페이지 주소 기준으로 바꾸고, https 이미지 주소만 돌려줍니다.
export function absoluteImage(src: string, pageUrl: string): string {
  if (!src) return '';
  try {
    const u = new URL(src, pageUrl);
    if (u.protocol === 'http:') u.protocol = 'https:';   // 포털이 https라서 http 이미지는 브라우저가 막습니다
    if (u.protocol !== 'https:' || blockedHost(u.hostname)) return '';
    return u.href;
  } catch (_) { return ''; }
}

async function readText(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value); total += value.length;
  }
  try { await reader.cancel(); } catch (_) { /* 이미 끝남 */ }
  const buf = new Uint8Array(Math.min(total, MAX_BYTES));
  let off = 0;
  for (const c of chunks) { const part = c.subarray(0, Math.max(0, buf.length - off)); buf.set(part, off); off += part.length; if (off >= buf.length) break; }
  return new TextDecoder('utf-8', { fatal: false }).decode(buf);
}

Deno.serve(async (req: Request): Promise<Response> => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) });
  if (req.method !== 'POST') return reply({ error: 'POST 요청만 받습니다.' }, 405, origin);

  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return reply({ error: '포털에 로그인한 뒤 다시 해 주세요.' }, 401, origin);
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || req.headers.get('apikey') || '';
  if (!supabaseUrl || !anonKey) return reply({ error: '서버 함수 설정(SUPABASE_URL/공개 키)을 읽지 못했습니다.' }, 500, origin);
  const sb = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userErr } = await sb.auth.getUser(auth.slice(7));
  const email = (userData?.user?.email ?? '').toLowerCase();
  if (userErr || !email) return reply({ error: '포털 로그인이 만료되었습니다. 다시 로그인해 주세요.' }, 401, origin);
  const { data: me } = await sb.from('members').select('role, active').eq('email', email).maybeSingle();
  if (!me || !me.active || (me.role !== 'admin' && me.role !== 'maker')) return reply({ error: '관리자나 서비스 담당자만 쓸 수 있습니다.' }, 403, origin);

  let input: { url?: unknown } = {};
  try { input = await req.json(); } catch (_) { /* 본문 없음 */ }
  let target: URL;
  try { target = new URL(String(input?.url ?? '')); } catch (_) { return reply({ error: '주소 형식이 올바르지 않습니다.' }, 400, origin); }
  if (!/^https?:$/.test(target.protocol) || blockedHost(target.hostname)) return reply({ error: '이 주소는 읽을 수 없습니다. 밖에서 열리는 사이트 주소인지 확인해 주세요.' }, 400, origin);

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(target.href, {
      redirect: 'follow', signal: ctl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; N2PortalPreview/1.0)', 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'ko,en;q=0.8' },
    });
    const finalUrl = res.url || target.href;
    if (blockedHost(new URL(finalUrl).hostname)) return reply({ error: '이 주소는 읽을 수 없습니다.' }, 400, origin);
    if (!res.ok) return reply({ error: `사이트가 응답하지 않았습니다. (${res.status}) 이미지를 직접 올려 주세요.` }, 502, origin);
    const type = res.headers.get('content-type') ?? '';
    if (!/html/i.test(type)) return reply({ image: '', title: '' }, 200, origin);
    const meta = parseMeta(await readText(res));
    return reply({ image: absoluteImage(meta.image, finalUrl), title: meta.title.slice(0, 120) }, 200, origin);
  } catch (e) {
    const timeout = (e as Error)?.name === 'AbortError';
    return reply({ error: timeout ? '사이트가 너무 늦게 응답했습니다. 이미지를 직접 올려 주세요.' : '사이트를 읽지 못했습니다. 이미지를 직접 올려 주세요.' }, 502, origin);
  } finally {
    clearTimeout(timer);
  }
});
