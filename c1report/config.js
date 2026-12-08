/* =========================================================================
   싸이버원 관제 리포트 페이지 설정 (c1report/index.html 옆에 둡니다)

   비밀 값은 없습니다. Supabase 주소와 공개 키는 포털의 config.js(한 단계 위 폴더)에서 읽습니다.
   ========================================================================= */
window.C1_REPORT_CONFIG = {
  // API 주소. /functions/로 시작하면 포털 config.js의 Supabase 주소 뒤에 붙습니다.
  // 예: https://YOUR-PROJECT.supabase.co/functions/v1/c1report
  apiBase: '/functions/v1/c1report',

  // 로그인이 필요할 때 보낼 곳. {returnUrl}은 지금 주소로 바뀌고, 포털이 로그인 뒤 이 페이지로 돌려보냅니다.
  ssoLoginUrl: '../?next={returnUrl}',

  // 운영에서는 반드시 false. API 오류를 그대로 보여 주고, ?demo=1 예시 화면도 막습니다.
  demo: false
};
