# 싸이버원 관제 리포트 API

`c1report/index.html`이 쓰는 API입니다. 처음 받은 명세(`api.md`)를 포털 구조에 맞춰 구현한 내용입니다.
구현: `supabase/functions/c1report/index.ts` (Supabase Edge Function), DB: `supabase/upgrade-c1report.sql`

## 1. 전제와 처음 명세에서 바뀐 점

| 처음 명세 | 구현 | 이유 |
|---|---|---|
| 같은 도메인의 `/api/c1report` | Supabase 서버 함수 `…/functions/v1/c1report` | 포털이 GitHub Pages(정적 호스팅)라 같은 도메인에 API를 둘 수 없음 |
| SSO 세션 쿠키 | 포털 로그인 토큰을 `Authorization: Bearer`로 보냄 | 포털이 이미 쓰는 Supabase 로그인을 그대로 씀. 쿠키를 쓰지 않으므로 CSRF 토큰도 필요 없음 |
| HTML도 SSO 게이트웨이 뒤 | HTML은 공개 저장소에 있고, 데이터는 API에서만 나옴 | GitHub Pages는 파일 단위 접근 통제가 없음. HTML에는 고객사 정보가 없고, 로그인 전에는 바로 포털 로그인으로 보냄 |
| `config.js`는 배포 때 생성 | 저장소에 둠 | 비밀 값이 없음(주소와 `demo: false`뿐) |

설정 (`c1report/config.js`):

```js
window.C1_REPORT_CONFIG = {
  apiBase: '/functions/v1/c1report',   // /functions/로 시작하면 포털 config.js의 Supabase 주소 뒤에 붙음
  ssoLoginUrl: '../?next={returnUrl}', // 포털 로그인. 로그인 뒤 이 페이지로 돌아옴
  demo: false                          // 운영에서는 false. ?demo=1 예시 화면도 막힘
};
```

## 2. 공통 규칙

| 항목 | 규칙 |
|---|---|
| 인증 | `Authorization: Bearer <포털 로그인 토큰>`, `apikey: <포털 공개 키>` |
| 인증 실패 | `401` → 페이지가 토큰을 한 번 새로 받고, 그래도 401이면 포털 로그인으로 이동 |
| 권한 없음 | `403` → "권한이 없어요" 안내 |
| 오류 본문 | `{ "message": "사용자에게 보여줄 문장" }` |
| 시간 | 한국 시간 문자열 `YYYY-MM-DD HH:mm:ss` |
| 월 | `YYYY-MM` |

### 권한

| 역할 | 누구 | 할 수 있는 일 |
|---|---|---|
| `admin` | 포털 관리자, 그리고 `C1_ADMINS` 비밀 값에 적은 직원 | 전부 |
| `viewer` | 포털 관리 콘솔에서 **관리자가 등록한** 이 서비스(주소가 `/c1report/`)를 볼 수 있게 허용된 직원(부서, 개별 허용) | 조회만 |
| (없음) | 그 밖의 직원, 발급되지 않았거나 사용 중지된 계정 | 403 |

## 3. 데이터 형식

### Customer (고객사)

```json
{
  "id": "6f1c…",
  "name": "A저축은행",
  "ips": ["203.0.113.10", "203.0.113.32/29", "198.51.100.20-198.51.100.29"],
  "hosts": ["www.a-bank.example"],
  "to": ["security@a-bank.example"],
  "cc": [],
  "reportTo": [],
  "memo": "",
  "active": true,
  "updatedAt": "2026-11-20 14:10:00",
  "updatedBy": "홍길동"
}
```

서버에서 다시 검사합니다.

- `ips`: IP 하나, CIDR(/16~/32), 범위(시작-끝, 65,536개 이하). CIDR은 네트워크 주소로, `시작-끝자리` 줄임은 전체 주소로 맞춰 저장합니다.
- 같은 고객사 안에서 겹치면 `400`, 다른 고객사와 겹치면 `409`와 겹친 고객사·대역 이름. DB도 겹침을 막습니다(`exclude using gist`).
- 메일 주소는 ASCII 주소만 받고, 줄바꿈·쉼표가 섞이면 `400` (메일 헤더 조작 방지). 한 칸에 20개까지.
- 같은 이름의 고객사는 `409`.
- `reportTo`가 비어 있으면 월간 보고서는 `to`로 보냅니다. `active: false`면 통보와 보고서를 보내지 않고 보류합니다.

### Event (싸이버원 이벤트탐지 보고서 1건)

```json
{
  "id": "…",
  "ticket": "C1-0138261207-T0065",
  "occurredAt": "2026-12-07 16:07:20",
  "sourceSubject": "[싸이버원] 엔투소프트-[C1] WordPress Vulnerability Scan(4건/180초)-침해위협시도가 탐지되었습니다.",
  "name": "WordPress Vulnerability Scan",
  "category": "어플리케이션 취약점 공격",
  "attackType": "웹 어플리케이션",
  "device": "(탐지 장비 이름)",
  "action": "Deny",
  "srcIp": "192.0.2.135", "srcPort": 0, "srcCountry": "Bulgaria",
  "dstIp": "203.0.113.11", "dstPort": 80, "dstCountry": "South Korea",
  "reputation": { "source": "KISA", "reason": "KISA(한국인터넷진흥원)제공 공격자 IP" },
  "description": "…", "recommendation": "…", "response": "…",
  "signature": "Extension Filtering",
  "uri": "/wp-config.php.bak",
  "host": "*.a-bank.example:80",
  "detail": "GET /wp-config.php.bak HTTP/1.1\nHost: …",
  "customerId": "6f1c…",
  "notice": { "status": "sent", "mailId": "…" }
}
```

| 싸이버원 항목 | 필드 |
|---|---|
| 티켓번호 | `ticket` (중복 방지 기준) |
| 공격분류 / 공격유형 | `category` / `attackType` |
| 탐지장비 | `device` |
| 발생시간 | `occurredAt` |
| 탐지구분 | `action` (`Deny` 또는 `Detect`. 차단/탐지 같은 한글도 맞춰 바꿈) |
| 출발지IP / 목적지IP | `srcIp`:`srcPort` / `dstIp`:`dstPort` |
| 출발지국가 / 목적지국가 | `srcCountry` / `dstCountry` (영문 그대로) |
| 평판정보 출처 / 등록사유 | `reputation.source` / `reputation.reason` (없으면 `null`) |
| 이벤트상세내역의 공격유형 | `description` |
| 권고사항 / 조치내역 | `recommendation` / `response` |
| 보안장비탐지명 / URI / 호스트 / 상세정보 | `signature` / `uri` / `host` / `detail` |
| 메일 제목의 공격 이름 | `name` (`[C1] ` 뒤, `(n건/180초)` 앞) |

- `customerId`: 수집할 때 `dstIp`로 찾은 고객사. 없으면 `null`. 고객사를 지워도 지난 기록은 그 id를 그대로 갖습니다(화면에 '삭제된 고객사').
- `notice`: 이 이벤트로 만든 통보 메일의 상태.

### Mail (발송 기록)

```json
{
  "id": "…",
  "type": "event",
  "customerId": "6f1c…",
  "customerName": "A저축은행",
  "subject": "[엔투소프트] 보안 이벤트 탐지 안내 - WordPress Vulnerability Scan",
  "to": ["security@a-bank.example"],
  "cc": [],
  "createdAt": "2026-12-07 16:12:00",
  "sentAt": "2026-12-07 16:12:03",
  "status": "sent",
  "reason": null,
  "eventId": "…",
  "ticket": "C1-0138261207-T0065",
  "dstIp": "203.0.113.11",
  "host": "www.a-bank.example",
  "month": null
}
```

- `type`: `event`(이벤트 통보) 또는 `monthly`(월간 보고서, `month` 필수)
- `status`: `sent` / `held`(매칭 없음 또는 사용 중지) / `failed` / `queued`(보내는 중)
- `reason`: 보류·실패 이유, 또는 시험 모드 안내("시험 모드: …로만 보냈어요"). 화면에 그대로 보입니다.
- `customerName`은 보낸 시점의 이름입니다.

## 4. 엔드포인트

| 메서드 | 경로 | 설명 | 권한 |
|---|---|---|---|
| GET | `/me` | `{ name, email, role }` | 조회 |
| GET | `/customers` | 고객사 전체 | 조회 |
| POST | `/customers` | 고객사 등록. 응답은 저장된 Customer | admin |
| PUT | `/customers/{id}` | 고객사 수정 | admin |
| DELETE | `/customers/{id}` | 고객사 삭제(204). 지난 발송 기록은 남음 | admin |
| GET | `/events?from=YYYY-MM&to=YYYY-MM` | 기간 안의 이벤트(36개월까지) | 조회 |
| GET | `/mails?customerId&type&status&q&from&to&page&pageSize` | 아래 응답 형식. `pageSize` 최대 1000 | 조회 |
| GET | `/mails/{id}` | Mail + `html`(고객사가 받은 HTML). 이벤트 통보는 `sourceHtml`(받은 원본 메일, 스크립트 제거)과 `event` | 조회 |
| POST | `/mails/{id}/resend` | 실패한 메일 다시 보내기. 이벤트 통보는 목적지 IP 매칭을 다시 확인 | admin |
| POST | `/mails/held/release` | 본문 `{ dstIp }`. 지금 매칭되는 고객사로 보류 통보를 보내고 `{ sent, failed, customerName }` | admin |
| GET | `/reports/monthly/preview?customerId&month` | 미리 보기. Mail 형식 + `html`, `status: "draft"`, 이미 보냈으면 `alreadySentAt` | admin |
| POST | `/reports/monthly` | 본문 `{ customerId, month }`. 보고서를 보내고 만든 Mail | admin |
| POST | `/ingest` | 메일 수집 1회. 헤더 `x-c1-cron-secret`(예약 실행) 또는 관리자 로그인 | 예약 키 / admin |

`GET /mails` 응답:

```json
{
  "items": [ /* Mail, createdAt 내림차순, html 없음 */ ],
  "total": 968,
  "counts": { "all": 968, "byCustomer": { "6f1c…": 267, "_none": 10 } }
}
```

- `customerId=_none`은 고객사가 없는(매칭 없음으로 보류된) 메일만 돌려줍니다.
- `counts`는 고객사 필터를 뺀 나머지 조건으로 센 값입니다.
- `q`는 제목, 참조 번호, 목적지 IP, 고객사명, 받는 사람에서 찾습니다. `%`, `_`는 글자 그대로 찾습니다.

`POST /ingest` 응답 예: `{ "fetched": 9, "saved": 6, "duplicate": 1, "skipped": 1, "errors": 1, "sent": 3, "held": 2, "failed": 1, "remaining": 0 }`.
다른 수집이 진행 중이면 `{ "skipped": true }`.

## 5. 메일 양식

- 고객사로 나가는 HTML은 `renderEventNotice()`(이벤트 통보)와 `renderMonthlyReport()`(월간 보고서)입니다. 페이지와 서버 함수에 같은 코드가 있으니 한쪽을 고치면 다른 쪽도 고쳐 주세요.
- 월간 보고서의 일별 막대는 표로 그립니다. 아웃룩·지메일은 메일 속 SVG를 그리지 않기 때문입니다.
- 싸이버원 원문의 모든 값은 HTML 이스케이프한 뒤 넣습니다(공격 요청 문자열이 그대로 들어오는 데이터).
- 메일은 `multipart/alternative`(글 + HTML), UTF-8, base64. 제목과 보낸 사람 이름은 RFC 2047로 인코딩합니다.

## 6. 메일 수집 흐름

1. 5분마다 예약 작업(`supabase/c1report-schedule.sql`)이 `POST /ingest`를 부릅니다.
2. IMAP으로 받은편지함을 **읽기 전용**(EXAMINE, BODY.PEEK)으로 열어, 지난번 이후의 `c1info@cyberone.kr` 메일만 찾습니다. 메일을 지우거나 읽음 표시하지 않습니다. 처음에는 `C1_IMAP_SINCE_DAYS`일 전부터 읽습니다.
3. 제목에 '탐지'가 없는 메일은 건너뛰고, 본문 표에서 항목을 읽어 Event로 저장합니다(`ticket` 중복은 건너뜀). EUC-KR·UTF-8, base64·quoted-printable, 표 안의 표, 글만 있는 메일을 읽습니다.
4. `dstIp`로 고객사를 찾아
   - 찾았고 사용 중: 통보 메일을 만들어 보냄 → `sent` 또는 `failed`
   - 없거나 사용 중지: `held`, 관리 페이지에 표시
5. 한 번에 40통, 100초까지 처리하고 나머지는 다음 실행에 이어 갑니다. 동시에 두 번 돌지 않습니다.
6. 건너뛰거나 읽지 못한 메일은 `c1_ingest_log`에 이유와 함께 남습니다.
7. 공통 안내: 제목이 `[싸이버원] 정보보호 소식`·`[싸이버원] 보안업데이트`로 시작하고 보낸 사람이 `C1_BULLETIN_FROM`(기본 `C1_IMAP_FROM`)이면 Mail `type: "bulletin"`, `status: "pending"`으로 저장합니다(`message_id`로 중복 방지). 이름을 엔투소프트로 바꾸고 위험한 코드를 지운 HTML과 원본, 그림·첨부(`c1_mail_files`, 실행 파일 제외, 합계 6MB)를 함께 둡니다. `C1_BULLETIN_AUTO=on`이면 바로 보내되, SPF·DMARC 실패나 `C1_AUTO_SEND_HOURS`보다 오래된 메일은 `pending`으로 둡니다.
   - 보내기: `POST /mails/:id/resend` (관리자). 사용 중인 고객사마다 한 통씩(통보·참조·월간 보고서 주소를 합쳐 To) 보내고, 고객사별 결과를 `deliveries`에 남깁니다. 일부 실패면 `failed`, 다시 보내면 못 보낸 곳에만 갑니다. 이미 `sent`면 409. 시험 모드면 시험 주소로 한 통만 보내고 `pending`으로 둡니다.
   - 지우기: `DELETE /mails/:id` (관리자, `pending`만).
   - 목록: `GET /mails?type=bulletin` 또는 `customerId=_bulletin`, `status=pending`. 상세는 `kind`, `deliveries`, `files`, `audience`(보낼 고객사 수·주소 수)를 더 돌려줍니다.

## 7. 보안 체크리스트

- [x] 모든 API는 포털 로그인 토큰이 없으면 401, 발급·활성 계정이 아니면 403
- [x] 쓰기 API는 서버에서 `admin` 권한 확인
- [x] 고객사 IP 대역 겹침을 서버와 DB(제약 조건)에서 막음
- [x] 재발송 직전에 `dstIp` 매칭을 다시 확인, 보류 해제는 그 순간의 매칭으로 보냄
- [x] 고객사 등록·수정·삭제, 재발송, 보류 해제, 월간 보고서 발송, 수집 결과를 `c1_audit`에 기록(누가, 언제, 무엇을, 바뀌기 전 값)
- [x] c1_ 표는 RLS로 브라우저 접근을 막고 서버 함수만 씀
- [x] 처음 운영할 때 `C1_TEST_TO`로 모든 메일을 사내 주소 한 곳으로만 보냄
- [ ] (해당 없음) 포털 안에 iframe으로 넣지 않고 별도 페이지로 엶
- [ ] 폰트는 jsDelivr CDN을 씁니다. 막혀도 시스템 글꼴로 보입니다.
