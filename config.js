/* =========================================================================
   엔투소프트 통합 포털 설정

   계정, 서비스, 권한은 모두 Supabase DB에 저장됩니다.
   이 파일에는 Supabase 연결 정보와 화면에 쓰는 선택지만 둡니다.
   설정 방법은 README.md를 보세요.
   ========================================================================= */
window.PORTAL_CONFIG = {
  // Supabase 프로젝트 주소와 공개 키 (Project Settings > API Keys)
  // publishable 키(또는 예전 화면의 anon public 키)를 넣으세요. service_role / secret 키는 절대 넣지 마세요.
  SUPABASE_URL: 'https://ucnavutksxtariqbiyun.supabase.co',
  SUPABASE_KEY: 'sb_publishable_UlY4FKhwuKzPm2uWRAn4WQ_jz_iHyYX',

  // 이 도메인의 메일만 로그인과 계정 발급에 쓸 수 있습니다.
  EMAIL_DOMAINS: ['n2soft.co.kr'],

  // true: 권한 없는 서비스를 이름만 잠긴 상태로 보여 주고 권한 요청을 받습니다. (주소는 보이지 않습니다)
  // false: 권한 없는 서비스는 아예 보이지 않습니다.
  SHOW_LOCKED: true,

  // 부서와 서비스 분류. 부서 이름을 바꾸면 이미 발급한 계정의 부서도 맞춰 주세요.
  GROUPS: ['경영지원', '개발', '영업', '기획'],
  CATS: ['업무', '개발', '영업', '경영'],

  // 인증번호 다시 보내기까지 기다리는 시간(초). Supabase 기본 제한이 60초입니다.
  RESEND_SECONDS: 60
};
