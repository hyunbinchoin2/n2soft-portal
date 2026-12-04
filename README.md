# 엔투소프트 통합 포털

여러 도메인에 흩어진 사내 웹서비스를 한 곳에서 여는 포털입니다.

- **회사 메일로 받은 인증번호로만 로그인**합니다. 비밀번호는 없습니다.
- **계정은 관리자가 발급**합니다. 발급되지 않은 메일로는 가입도 로그인도 되지 않습니다.
- 로그인한 직원에게 **권한이 있는 서비스만** 내려갑니다. 서비스 주소는 페이지 소스에 들어 있지 않습니다.
- 관리 콘솔에서 **URL만 넣으면** 서비스 카드가 만들어집니다.

화면은 GitHub Pages(정적 파일)에 올리고, 로그인 메일 발송과 데이터 저장은 [Supabase](https://supabase.com)가 맡습니다.

```
직원 브라우저 ──▶ GitHub Pages (index.html, js, css)
      │
      └──▶ Supabase ── Auth: 인증번호 메일 발송·확인
                    └─ Postgres: 계정·서비스·권한 (행 단위 보안으로 보호)
```

---

## 파일 구성

| 경로 | 내용 |
|---|---|
| `index.html` | 진입 페이지 |
| `config.js` | **Supabase 연결 정보, 메일 도메인, 부서·분류 목록** |
| `js/app.js` | 포털 동작 (메일 인증, 권한, 관리 콘솔) |
| `css/style.css` | 화면 스타일 |
| `supabase/schema.sql` | **DB 테이블, 권한 규칙, 초기 관리자와 서비스.** Supabase에서 한 번 실행합니다 |
| `assets/n2soft-logo.png` | 회사 로고 |
| `assets/icons/` | 서비스 아이콘 이미지를 넣는 폴더 (선택) |
| `.nojekyll` | GitHub Pages가 파일을 그대로 내보내게 하는 빈 파일 |

---

## 처음 설정하기

순서대로 한 번만 하면 됩니다. 1~4는 Supabase, 5는 GitHub입니다.

### 1. Supabase 프로젝트 만들기

1. [supabase.com](https://supabase.com)에 가입하고 **New project**를 누릅니다.
2. 이름(예: `n2soft-portal`), DB 비밀번호, **Region은 Northeast Asia (Seoul)**를 고릅니다.
3. 프로젝트가 만들어질 때까지 1~2분 기다립니다.

> 무료 요금제 프로젝트는 일주일 동안 아무도 쓰지 않으면 일시 정지됩니다. 대시보드에서 다시 켤 수 있습니다.
> 실제 운영으로 넘어가면 유료 요금제를 검토하세요.

### 2. DB 만들기

1. 왼쪽 메뉴 **SQL Editor** → **New query**를 누릅니다.
2. `supabase/schema.sql` 파일 내용을 전부 붙여 넣고 **Run**을 누릅니다.
3. **Table Editor**에 `members`, `services`, `access_requests`, `favorites` 테이블이 생겼는지 확인합니다.

이 단계에서 다음이 만들어집니다.

- 첫 관리자 계정 `hbchoi@n2soft.co.kr`
  - 이름은 `포털 관리자`로 들어갑니다.
  - 실행 전에 `schema.sql` 맨 아래에서 이름과 부서를 고치거나, 나중에 Table Editor의 `members`에서 바꾸세요.
- 서비스 2개: EOS (`https://eos.n2soft.co.kr`), 뉴스 (`https://news.n2soft.co.kr`)
- 권한 규칙
  - 발급된 계정만 데이터를 볼 수 있습니다.
  - 부서와 개별 허용에 맞는 서비스만 보입니다.
  - 발급되지 않은 메일은 가입이 막힙니다.
  - 관리자는 최소 한 명 남아 있어야 합니다.

`schema.sql`은 여러 번 실행해도 됩니다. 이미 있는 계정과 서비스는 건너뜁니다.

### 3. 인증번호 메일 설정

Supabase 기본 메일은 로그인 **링크**를 보냅니다. 이 포털은 **6자리 인증번호**를 입력하는 방식이라 메일 내용을 바꿔야 합니다.

**① 가입 허용 켜 두기**

**Authentication → Sign In / Providers**에서 Email이 켜져 있고, **Allow new users to sign up**이 켜져 있는지 확인합니다.

발급된 직원이 처음 로그인할 때 Supabase에 사용자가 만들어지기 때문에 이 설정이 꺼져 있으면 안 됩니다. 아무나 가입하는 것은 `schema.sql`의 트리거가 막아 줍니다.

**② 인증번호 유효 시간**

같은 화면의 Email 설정에서 **Email OTP Expiration**을 `600`(10분) 정도로 줄이는 것을 권장합니다. **Email OTP Length**는 `6`이면 됩니다.

**③ 메일 내용 바꾸기**

**Authentication → Emails → Templates**에서 **Confirm signup**과 **Magic Link** 두 템플릿을 모두 아래 내용으로 바꿉니다.
처음 로그인하는 직원에게는 Confirm signup 메일이, 그 다음부터는 Magic Link 메일이 갑니다.

- 제목: `[엔투소프트] 통합 포털 인증번호`
- 내용:

```html
<h2>엔투소프트 통합 포털 인증번호</h2>
<p>아래 인증번호를 로그인 화면에 입력하세요. 10분 동안 쓸 수 있습니다.</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px">{{ .Token }}</p>
<p>본인이 요청하지 않았다면 이 메일은 무시하세요.</p>
```

메일에 링크를 넣지 않는 이유가 있습니다. 회사 메일의 보안 검사기가 링크를 미리 열어 버리면 로그인 링크가 이미 쓴 것으로 처리되는 문제가 자주 생기는데, 인증번호 방식은 이 문제를 피할 수 있습니다.

**④ Gmail로 메일 보내기 (직원에게 보내려면 필수)**

Supabase 기본 메일 발송은 테스트용입니다. 시간당 보낼 수 있는 양이 아주 적고, 받을 수 있는 주소도 Supabase 프로젝트 팀원 메일로 제한됩니다.
직원에게 인증번호를 보내려면 Gmail 계정으로 발송하도록 연결합니다.

발송 전용 계정을 하나 정하세요.

- 회사 메일이 Google Workspace라면 `portal@n2soft.co.kr` 같은 계정을 만들어 쓰는 것을 권장합니다.
- 일반 Gmail 계정(`...@gmail.com`)도 됩니다.
- 개인 메일함을 쓰면 그 사람이 퇴사하거나 비밀번호를 바꿀 때 로그인 메일이 멈추니 피하세요.

**4-1. 발송 계정에서 앱 비밀번호 만들기**

Gmail은 보안 때문에 평소 로그인 비밀번호로는 외부 발송을 허용하지 않습니다. 대신 앱 비밀번호를 씁니다.

1. 발송 계정으로 Google에 로그인합니다.
2. **Google 계정 관리 → 보안**에서 **2단계 인증**을 켭니다. 켜져 있지 않으면 앱 비밀번호 메뉴가 보이지 않습니다.
3. [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)로 갑니다.
4. 앱 이름에 `Supabase 통합 포털`을 넣고 **만들기**를 누릅니다.
5. 화면에 나온 **16자리 앱 비밀번호**를 복사합니다. 이 화면을 닫으면 다시 볼 수 없습니다.

> Google Workspace에서 앱 비밀번호 메뉴가 없다면, 회사 Workspace 관리자에게 확인을 요청하세요.
> 관리 콘솔 **보안 → 인증 → 2단계 인증**에서 사용자가 2단계 인증을 켤 수 있게 허용돼 있어야 합니다.

**4-2. Supabase에 Gmail 연결하기**

**Authentication → Emails → SMTP Settings**에서 **Enable Custom SMTP**를 켜고 아래처럼 넣은 뒤 **Save**를 누릅니다.

| 항목 | 넣을 값 |
|---|---|
| Sender email | 발송 계정 주소 그대로. 예: `portal@n2soft.co.kr` |
| Sender name | `엔투소프트 통합 포털` |
| Host | `smtp.gmail.com` |
| Port number | `465` |
| Username | 발송 계정 주소 (Sender email과 같게) |
| Password | 4-1에서 만든 16자리 앱 비밀번호 (띄어쓰기 없이) |

Sender email은 반드시 발송 계정 주소와 같게 넣으세요. 다른 주소를 넣어도 Gmail이 보낸 사람을 발송 계정으로 바꿔 버립니다.

**4-3. 발송 한도 맞추기**

Gmail은 하루에 보낼 수 있는 양이 정해져 있습니다. 일반 Gmail은 약 500통, Google Workspace는 계정당 약 2,000통입니다.

**Authentication → Rate Limits**에서 시간당 메일 발송 수를 직원 수에 맞게 정하되, 하루 합계가 이 한도를 넘지 않게 하세요.
직원 100명 규모라면 시간당 `60`이면 충분합니다.

**4-4. 시험 발송**

포털에서 `hbchoi@n2soft.co.kr`로 인증번호를 받아 봅니다.

- 메일이 오면 연결된 것입니다.
- 받은 편지함에 없으면 스팸함을 확인하세요. 스팸으로 분류되면 회사 메일 관리자에게 발송 계정 주소를 허용 목록에 넣어 달라고 요청하세요.

**⑤ 사이트 주소 등록**

**Authentication → URL Configuration**의 **Site URL**에 포털 주소를 넣습니다. 예: `https://<계정>.github.io/n2soft-portal/`

### 4. `config.js`에 연결 정보 넣기

1. Supabase **Project Settings → API Keys**(또는 상단 **Connect** 버튼)에서 다음 두 값을 복사합니다.
   - **Project URL**: `https://xxxx.supabase.co`
   - **Publishable key**: 예전 화면에서는 **anon public** 키
2. `config.js`의 `SUPABASE_URL`, `SUPABASE_KEY`에 붙여 넣습니다.

```js
SUPABASE_URL: 'https://xxxx.supabase.co',
SUPABASE_KEY: 'sb_publishable_...',
```

> Publishable(anon) 키는 브라우저에 공개되는 것을 전제로 만든 키라 저장소에 올려도 됩니다. 데이터는 DB의 권한 규칙이 지킵니다.
> **`service_role` 또는 `secret` 키는 절대 넣지 마세요.** 이 키가 새면 모든 권한 규칙이 무시됩니다.

### 5. GitHub Pages로 배포하기

1. GitHub에서 새 저장소를 만듭니다. 예: `n2soft-portal`
   - GitHub 무료 요금제에서는 Public 저장소여야 Pages를 쓸 수 있습니다.
   - 이 폴더에는 비밀 정보가 없어서 Public이어도 괜찮습니다.
2. 이 폴더의 파일을 모두 올립니다.
   - 웹에서 올리기: 새 저장소 화면의 **uploading an existing file**에 끌어다 놓기
   - git으로 올리기:

   ```bash
   cd n2soft-portal
   git init
   git add .
   git commit -m "통합 포털"
   git branch -M main
   git remote add origin https://github.com/<계정 또는 조직>/n2soft-portal.git
   git push -u origin main
   ```

3. 저장소 **Settings → Pages**로 갑니다. Source는 **Deploy from a branch**, Branch는 `main` / `(root)`로 고르고 **Save**를 누릅니다.
4. 1~2분 뒤 `https://<계정 또는 조직>.github.io/n2soft-portal/`로 열립니다.

### 6. 첫 로그인

1. 포털 주소에서 `hbchoi@n2soft.co.kr`을 입력하고 **인증번호 받기**를 누릅니다.
2. 메일로 온 6자리를 입력하면 관리자로 들어갑니다.
3. **관리 콘솔 → 계정**에서 직원 계정을 발급합니다.

---

## 운영하기

### 계정 발급

**관리 콘솔 → 계정**에서 회사 메일, 이름, 부서, 역할을 넣고 **발급**을 누릅니다.

발급한 뒤 직원에게 포털 주소만 알려 주면 됩니다. 직원은 그 메일로 인증번호를 받아 들어옵니다.

| 역할 | 할 수 있는 일 |
|---|---|
| 관리자 | 모든 서비스 관리, 계정 발급·부서·역할·사용 중지·삭제, 모든 권한 요청 승인 |
| 서비스 담당자 | 자기가 만든 서비스를 URL로 등록·수정, 자기 서비스에 온 권한 요청 승인 |
| 일반 직원 | 권한 있는 서비스 이용, 즐겨찾기, 권한 요청 |

- **사용**을 끄면 그 계정은 인증번호를 받아도 아무것도 볼 수 없습니다. 퇴사자는 사용을 끄거나 삭제하세요.
- 계정을 삭제하면 그 직원이 담당하던 서비스는 삭제한 관리자 담당으로 옮겨집니다.
- 관리자는 항상 한 명 이상 있어야 합니다. 마지막 관리자는 역할을 바꾸거나 삭제할 수 없습니다.

### 서비스 등록

**관리 콘솔 → 서비스**에 URL을 넣고 **불러오기**를 누릅니다. 이름, 아이콘, 분류, 볼 수 있는 부서를 정하고 등록하면 바로 모든 직원에게 반영됩니다.

- **접근 권한**
  - **전체 직원**을 고르면 모두에게 보입니다.
  - 부서를 고르면 그 부서 직원에게만 보입니다.
  - 권한 요청을 승인한 직원은 부서와 상관없이 개별로 열립니다.
- **공개** 스위치를 끄면 담당자와 관리자 외에는 보이지 않습니다.
- **아이콘**은 내장 아이콘을 고르거나, 사이트 favicon을 쓰거나, 이미지를 올릴 수 있습니다.

### 부서와 분류 바꾸기

`config.js`의 `GROUPS`(부서)와 `CATS`(분류)를 고치고 커밋하면 됩니다.

부서 이름을 바꿨다면 이미 발급한 계정의 부서와 서비스의 접근 권한도 관리 콘솔에서 맞춰 주세요.

### 회사 도메인 연결 (선택)

`portal.n2soft.co.kr`처럼 회사 도메인으로 열고 싶을 때 씁니다.

1. 회사 DNS에 CNAME 레코드 `portal` → `<계정 또는 조직>.github.io`를 추가합니다.
2. 저장소 **Settings → Pages → Custom domain**에 `portal.n2soft.co.kr`을 넣고 저장합니다.
3. DNS가 확인되면 **Enforce HTTPS**를 켭니다.
4. Supabase **URL Configuration**의 Site URL도 새 주소로 바꿉니다.

---

## 보안 구조

- **로그인**
  - Supabase Auth가 인증번호를 메일로 보내고 확인합니다.
  - 브라우저에는 로그인 토큰만 저장됩니다. 로그인 상태 유지를 고르지 않으면 창을 닫을 때 사라집니다.
- **발급된 계정만 가입**: `auth.users`에 새 사용자가 생길 때 `members`에 있는 메일인지 DB 트리거가 확인합니다.
- **데이터 접근**
  - 모든 테이블에 행 단위 보안(RLS)이 켜져 있습니다. 화면을 조작해도 DB가 권한 밖의 데이터를 내주지 않습니다.
  - 권한 없는 서비스는 이름과 대상 부서만 보이고 주소는 내려가지 않습니다.
- **로그인 화면**
  - 발급되지 않은 메일을 넣어도 "인증번호를 보냈습니다"와 같은 화면이 나옵니다.
  - 그래서 밖에서 어떤 메일이 발급됐는지 알 수 없습니다.
- **외부 파일**
  - 로그인 라이브러리(supabase-js 2.119.0)는 버전을 고정했습니다.
  - 무결성 값(`integrity`)으로 위변조된 파일은 실행되지 않습니다.

---

## 문제가 생길 때

| 증상 | 확인할 것 |
|---|---|
| "설정이 필요합니다" 화면이 나온다 | `config.js`의 `SUPABASE_URL`, `SUPABASE_KEY`를 채웠는지 |
| "로그인 모듈을 불러오지 못했습니다" | 회사 방화벽이 `cdn.jsdelivr.net`을 막고 있는지 |
| 인증번호 메일이 오지 않는다 | 스팸함, 관리 콘솔에서 발급과 사용 여부, SMTP 설정, Rate Limits |
| 로그인 화면에 "인증번호를 보내지 못했습니다"가 나온다 | 4-2의 Password가 앱 비밀번호인지(평소 Gmail 비밀번호는 안 됨), Username과 Sender email이 같은 계정인지, 발송 계정의 2단계 인증이 켜져 있는지 |
| 한동안 잘 오다가 갑자기 안 온다 | Gmail 하루 발송 한도(일반 약 500통, Workspace 약 2,000통)를 넘었는지, 발송 계정 비밀번호를 바꿔 앱 비밀번호가 무효가 됐는지 |
| 메일에 숫자가 아니라 링크가 온다 | 3단계 ③의 두 템플릿에 `{{ .Token }}`을 넣었는지 |
| 인증번호가 틀리다고 나온다 | 가장 최근에 받은 번호인지, 유효 시간(기본 1시간, 권장 10분)이 지났는지 |
| 로그인 후 "발급한 계정이 아니거나 사용이 중지된 계정" | `members`에 그 메일이 있고 `active`가 켜져 있는지 |
| 고친 내용이 안 보인다 | 저장소 Actions에서 Pages 배포가 끝났는지, Ctrl + Shift + R로 강력 새로고침 |

---

## 이전 PoC에서 바뀐 점

- 테스트 계정 버튼, 아이디·비밀번호 로그인, "PoC 데이터 초기화"를 없앴습니다.
- 서비스와 계정은 이제 `config.js`가 아니라 Supabase DB에 있습니다. 관리 콘솔에서 바꾸면 모든 직원에게 바로 반영됩니다.
- 이전 PoC에서 브라우저에 저장한 데이터와 `admin`, `dev01`, `user01` 계정은 더 이상 쓰지 않습니다.
