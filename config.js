/* =========================================================================
   엔투소프트 통합 포털 설정 (PoC)

   서비스를 추가하거나 바꾸려면 이 파일의 SERVICES 목록을 고치고
   DATA_VERSION 숫자를 1 올린 뒤 커밋하세요. 자세한 방법은 README.md에 있습니다.

   주의: 이 파일은 누구나 브라우저에서 열어 볼 수 있습니다.
         실제 비밀번호나 외부에 알려지면 안 되는 주소는 넣지 마세요.
   ========================================================================= */
window.PORTAL_CONFIG = {
  // 브라우저 저장 공간 이름. 보통 바꿀 일이 없습니다.
  STORAGE_KEY: 'n2soft-portal-poc',

  // 이 파일의 USERS, SERVICES, INITIAL_DATA를 바꿨다면 1 올리세요.
  // 올리면 직원 브라우저가 다음 접속 때 이 파일 기준으로 다시 시작합니다.
  // (관리 콘솔에서 따로 바꾼 내용, 즐겨찾기, 대기 중인 권한 요청은 초기화됩니다)
  DATA_VERSION: 2,

  // 관리 콘솔 > 설정 > 데이터 내보내기로 만든 JSON을 붙여 넣으면
  // 아래 USERS, SERVICES 대신 그 데이터로 시작합니다. 쓰지 않으면 null.
  INITIAL_DATA: null,

  // true: 권한 없는 서비스를 잠긴 상태로 보여 주고 권한 요청을 받습니다.
  // false: 권한 없는 서비스는 아예 보이지 않습니다.
  SHOW_LOCKED: true,

  // 로그인 화면 아래 테스트 계정 버튼. 실제 직원에게 공개하기 전에는 false로 바꾸세요.
  SHOW_TEST_ACCOUNTS: true,

  // 부서와 서비스 분류
  GROUPS: ['경영지원', '개발', '영업', '기획'],
  CATS: ['업무', '개발', '영업', '경영'],

  // 계정. role: 'admin'(관리자) | 'maker'(서비스 담당자) | 'member'(일반 직원)
  // password는 처음 데이터를 만들 때 해시로 바꿔 저장하지만, 이 파일에는 그대로 보입니다.
  USERS: [
    { id: 'admin',  name: '포털 관리자', dept: '경영지원', role: 'admin',  password: 'admin1234!' },
    { id: 'dev01',  name: '개발 테스트', dept: '개발',     role: 'maker',  password: 'test1234!' },
    { id: 'user01', name: '영업 테스트', dept: '영업',     role: 'member', password: 'test1234!' }
  ],

  // 서비스 목록
  //   id     : 영문 고유값 (겹치면 안 됨)
  //   name   : 포털에 보일 이름
  //   desc   : 한 줄 설명 (없으면 '')
  //   url    : 서비스 주소 (http:// 또는 https://)
  //   icon   : 다음 중 하나
  //            - 'i:아이콘이름'  포털 내장 아이콘
  //              layers news grid chart doc check calendar clock users mail chat
  //              book code server wallet cart folder shield headset globe
  //            - 'assets/icons/파일이름.png'  저장소에 넣은 이미지 (png, jpg, svg, webp, ico)
  //            - 'https://.../favicon.ico'   외부 이미지 주소
  //            - ''  이름 첫 글자
  //   cat    : CATS 중 하나
  //   groups : 볼 수 있는 부서. ['all']이면 전체 직원, 예: ['개발', '기획']
  //   owner  : 담당자 계정 id
  SERVICES: [
    { id: 'eos',  name: 'EOS',  desc: '', url: 'https://eos.n2soft.co.kr',  icon: 'i:layers', cat: '업무', groups: ['all'], owner: 'admin' },
    { id: 'news', name: '뉴스', desc: '', url: 'https://news.n2soft.co.kr', icon: 'i:news',   cat: '업무', groups: ['all'], owner: 'admin' }
  ]
};
