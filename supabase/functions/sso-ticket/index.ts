// =========================================================================
// 통합 포털 SSO 티켓 발급 (Supabase Edge Function: sso-ticket)
//
// 포털에서 로그인 방식이 'sso'인 서비스의 [열기]를 누르면 호출됩니다.
//  1. 요청한 사람이 포털에 로그인했고, 발급된 활성 계정인지 확인
//  2. 그 서비스를 볼 권한이 있는지 확인 (DB 권한 규칙 그대로 적용)
//  3. 2분 동안 유효한 티켓을 만들어 "서비스주소/#sso=티켓" 형태로 돌려줌
//     - 서버가 있는 서비스(EOS 등): HS256 서명 JWT. 서비스 서버가 같은 비밀 값으로 확인
//     - Firebase로 만든 서비스(영업관리 등): Firebase 커스텀 토큰(RS256).
//       화면이 signInWithCustomToken으로 Firebase에 로그인하고, DB 규칙이 메일로 권한을 확인
//
// 필요한 비밀 값 (Edge Functions > Secrets). 대상 이름마다 둘 중 하나
//   SSO_SECRET_<대상 이름 대문자>    예: SSO_SECRET_EOS   (32자 이상, 서비스 쪽과 같은 값)
//   SSO_FIREBASE_<대상 이름 대문자>  예: SSO_FIREBASE_SALES (Firebase 서비스 계정 키 JSON 전체)
//   PORTAL_ORIGINS (선택)            예: https://hyunbinchoin2.github.io  (쉼표로 여러 개)
// SUPABASE_URL, SUPABASE_ANON_KEY는 Supabase가 자동으로 넣어 줍니다.
//
// 티켓 항목은 표준 SSO(OIDC) ID 토큰과 같은 이름을 씁니다(iss, aud, sub, email, name, iat, exp, jti).
// 나중에 표준 SSO 서버로 옮겨도 서비스 쪽 사용자 매칭 로직을 그대로 쓸 수 있습니다.
// =========================================================================
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const ISSUER = 'n2soft-portal';
const TICKET_SECONDS = 120; // 잠든 서버(Render 무료)가 깨어나는 시간까지 고려

const ORIGINS = (Deno.env.get('PORTAL_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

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

// ---- HS256 서명 (Web Crypto) ----
function base64url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function signTicket(payload: Record<string, unknown>, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const head = base64url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = base64url(enc.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(head + '.' + body)));
  return head + '.' + body + '.' + base64url(sig);
}

// ---- Firebase 커스텀 토큰 (RS256, 서비스 계정 키로 서명) ----
// 형식: https://firebase.google.com/docs/auth/admin/create-custom-tokens#create_custom_tokens_using_a_third-party_jwt_library
const FIREBASE_TOKEN_AUD = 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit';
async function firebaseCustomToken(serviceAccountJson: string, uid: string, claims: Record<string, unknown>, seconds: number): Promise<string> {
  const sa = JSON.parse(serviceAccountJson) as { client_email?: string; private_key?: string };
  if (!sa.client_email || !sa.private_key) throw new Error('service account JSON has no client_email/private_key');
  const pem = sa.private_key.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const enc = new TextEncoder();
  const now = Math.floor(Date.now() / 1000);
  const head = base64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const body = base64url(enc.encode(JSON.stringify({
    iss: sa.client_email, sub: sa.client_email, aud: FIREBASE_TOKEN_AUD,
    iat: now, exp: now + seconds, uid, claims,
  })));
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(head + '.' + body)));
  return head + '.' + body + '.' + base64url(sig);
}

Deno.serve(async (req: Request): Promise<Response> => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) });
  if (req.method !== 'POST') return reply({ error: 'POST 요청만 받습니다.' }, 405, origin);

  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return reply({ error: '포털에 로그인한 뒤 다시 열어 주세요.' }, 401, origin);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  // 공개 키(anon/publishable). 예전 anon 키가 없는 프로젝트면 포털이 요청에 실어 보낸 공개 키를 씁니다.
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || req.headers.get('apikey') || '';
  if (!supabaseUrl || !anonKey) return reply({ error: '서버 함수 설정(SUPABASE_URL/공개 키)을 읽지 못했습니다.' }, 500, origin);
  // 요청한 사람의 로그인 정보로 DB를 읽으므로, 포털과 똑같은 권한 규칙(RLS)이 적용됩니다.
  const sb = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await sb.auth.getUser(auth.slice(7));
  const email = (userData?.user?.email ?? '').toLowerCase();
  if (userErr || !email) return reply({ error: '포털 로그인이 만료되었습니다. 다시 로그인해 주세요.' }, 401, origin);

  let input: { service_id?: unknown } = {};
  try { input = await req.json(); } catch (_) { /* 본문 없음 */ }
  const serviceId = String(input?.service_id ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(serviceId)) return reply({ error: '열 서비스를 찾지 못했습니다.' }, 400, origin);

  const { data: me } = await sb.from('members').select('email, name, dept, role, active').eq('email', email).maybeSingle();
  if (!me || !me.active) return reply({ error: '관리자가 발급한 계정이 아니거나 사용이 중지된 계정입니다.' }, 403, origin);

  const { data: svc } = await sb.from('services')
    .select('id, name, url, is_public, groups, allowed_emails, owner_email, login_type, sso_audience')
    .eq('id', serviceId).maybeSingle();
  const groups: string[] = svc?.groups ?? [];
  const allowed: string[] = svc?.allowed_emails ?? [];
  const canOpen = !!svc && (me.role === 'admin' || svc.owner_email === email ||
    (svc.is_public && (groups.includes('all') || groups.includes(me.dept) || allowed.includes(email))));
  if (!canOpen) return reply({ error: '이 서비스를 열 권한이 없습니다.' }, 403, origin);
  if (svc.login_type !== 'sso' || !/^[a-z0-9_-]{1,30}$/.test(svc.sso_audience ?? '')) {
    return reply({ error: '이 서비스는 포털 SSO로 설정되어 있지 않습니다.' }, 400, origin);
  }

  const envKey = svc.sso_audience.toUpperCase().replace(/-/g, '_');
  const base = String(svc.url).replace(/#.*$/, '').replace(/\/+$/, '');

  // Firebase로 만든 서비스: Firebase 커스텀 토큰
  const firebaseName = 'SSO_FIREBASE_' + envKey;
  const firebaseJson = Deno.env.get(firebaseName) ?? '';
  if (firebaseJson) {
    let token: string;
    try {
      // uid는 포털 메일로 고정. 서비스 DB 규칙은 n2pass_email 항목으로 사람을 확인합니다.
      token = await firebaseCustomToken(firebaseJson, ('n2pass:' + email).slice(0, 128),
        { n2pass_email: email, n2pass_name: me.name }, TICKET_SECONDS);
    } catch (_) {
      return reply({ error: `Firebase 서비스 계정 키(${firebaseName})를 읽지 못했습니다. 포털 관리자에게 알려 주세요.` }, 500, origin);
    }
    return reply({ url: base + '/#sso=' + token, expires_in: TICKET_SECONDS }, 200, origin);
  }

  const secretName = 'SSO_SECRET_' + envKey;
  const secret = Deno.env.get(secretName) ?? '';
  if (secret.length < 32) {
    return reply({ error: `SSO 비밀 키(${secretName})가 설정되지 않았습니다. 포털 관리자에게 알려 주세요.` }, 500, origin);
  }

  const now = Math.floor(Date.now() / 1000);
  const ticket = await signTicket({
    iss: ISSUER,
    aud: svc.sso_audience,
    sub: email,
    email,
    name: me.name,
    dept: me.dept,
    role: me.role,
    iat: now,
    nbf: now - 5,
    exp: now + TICKET_SECONDS,
    jti: crypto.randomUUID(),
  }, secret);

  return reply({ url: base + '/#sso=' + ticket, expires_in: TICKET_SECONDS }, 200, origin);
});
