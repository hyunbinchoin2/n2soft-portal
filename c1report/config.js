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
  demo: false,

  // 조회(목록·통계·메일 보기)를 돌릴 지역: Supabase 프로젝트(DB)가 있는 지역.
  // 이 포털의 DB는 시드니(ap-southeast-2)라서, 서버 함수도 시드니에서 돌면 DB까지 왕복이 거의 없어집니다.
  // 비우면 접속한 곳에서 가장 가까운 지역(한국이면 서울)에서 돌고, DB 질의마다 시드니까지 오갑니다.
  region: 'ap-southeast-2',

  // 메일을 보낼 수 있는 요청(재발송, 보류 해제, 월간 보고서, 고객사 등록·수정)을 돌릴 지역.
  // 비즈메카 '접속 허용 국가'가 대한민국이라 메일 보내기는 서울(ap-northeast-2)에서 해야 합니다.
  sendRegion: 'ap-northeast-2'
};
