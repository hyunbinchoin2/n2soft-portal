# 엔투소프트 통합 포털 (PoC)

여러 도메인에 흩어진 사내 웹서비스를 한 곳에서 여는 포털의 PoC입니다.

- 로그인한 직원에게 **권한이 있는 서비스만** 보여 줍니다.
- 관리 콘솔에서 **URL만 넣으면** 서비스 카드가 만들어집니다.
- 서버 없이 정적 파일로 동작하므로 **GitHub Pages에 그대로 올릴 수 있습니다.**

> **PoC 주의**
> 로그인과 권한 검사는 모두 브라우저 안에서만 이뤄집니다. 화면과 흐름을 검증하기 위한 것이지 보안 장치가 아닙니다.
> `config.js`를 포함한 모든 파일은 사이트 주소만 알면 누구나 열어 볼 수 있습니다.
> 실제 운영 버전에서는 서버가 로그인을 확인하고, 권한 있는 서비스 목록만 내려줘야 합니다.

---

## 파일 구성

| 경로 | 내용 |
|---|---|
| `index.html` | 진입 페이지 |
| `config.js` | **서비스 목록, 계정, 부서 설정. 평소에는 이 파일만 고칩니다.** |
| `js/app.js` | 포털 동작 (로그인, 권한, 관리 콘솔) |
| `css/style.css` | 화면 스타일 |
| `assets/n2soft-logo.png` | 회사 로고 |
| `assets/icons/` | 서비스 아이콘 이미지를 넣는 폴더 (선택) |
| `.nojekyll` | GitHub Pages가 파일을 그대로 내보내도록 하는 빈 파일 |

---

## 내 PC에서 열어 보기

`index.html`을 더블클릭해 브라우저로 열면 됩니다.

회사 보안 설정 때문에 파일로 열었을 때 저장 기능이 막히는 경우가 있습니다. 그럴 때는 폴더에서 아래 명령으로 간단한 웹서버를 띄워 확인하세요.

```bash
python -m http.server 8000
# 브라우저에서 http://localhost:8000 접속
```

---

## GitHub Pages로 배포하기

빌드 과정이 없어서 파일을 올리고 설정만 켜면 됩니다.

### 1. 저장소 만들기

1. GitHub에서 **New repository**를 누릅니다.
2. 이름을 정합니다. 예: `n2soft-portal`
3. 공개 범위를 고릅니다.
   - **GitHub Free** 계정이나 조직은 **Public** 저장소에서만 Pages를 쓸 수 있습니다.
   - Private 저장소에서 쓰려면 GitHub Pro, Team, Enterprise 요금제가 필요합니다.
   - Private 저장소여도 **Pages 사이트 자체는 인터넷에 공개됩니다.** 접속자를 제한하는 비공개 Pages는 GitHub Enterprise Cloud에서만 됩니다.

### 2. 파일 올리기

**방법 A: 웹에서 올리기 (git이 없을 때)**

1. 새 저장소 화면에서 **uploading an existing file**을 누릅니다.
2. 이 폴더 안의 파일과 폴더를 모두 끌어다 놓습니다.
3. **Commit changes**를 누릅니다.

> `.nojekyll`처럼 이름이 점(.)으로 시작하는 파일은 운영체제 설정에 따라 숨겨져 있을 수 있습니다.
> 빠져도 동작에는 문제가 없습니다.

**방법 B: git으로 올리기**

```bash
cd n2soft-portal
git init
git add .
git commit -m "통합 포털 PoC"
git branch -M main
git remote add origin https://github.com/<계정 또는 조직>/n2soft-portal.git
git push -u origin main
```

### 3. Pages 켜기

1. 저장소 **Settings** → 왼쪽 메뉴 **Pages**로 갑니다.
2. **Build and deployment**의 **Source**를 **Deploy from a branch**로 둡니다.
3. **Branch**를 `main`, 폴더를 `/ (root)`로 고르고 **Save**를 누릅니다.
4. 1~2분 뒤 같은 화면 위쪽에 사이트 주소가 나타납니다.

```
https://<계정 또는 조직>.github.io/n2soft-portal/
```

### 4. 접속 확인

- 로그인 화면 맨 아래에 `PoC v4`가 보이면 정상입니다.
- 테스트 계정 버튼으로 로그인해 EOS와 뉴스 카드가 보이는지 확인하세요.

### (선택) 회사 도메인 연결

`portal.n2soft.co.kr`처럼 회사 도메인으로 열고 싶을 때 씁니다.

1. 회사 DNS에 CNAME 레코드를 추가합니다.
   - 이름: `portal`
   - 값: `<계정 또는 조직>.github.io` (저장소 이름은 넣지 않습니다)
2. 저장소 **Settings → Pages → Custom domain**에 `portal.n2soft.co.kr`을 입력하고 **Save**를 누릅니다. 저장소에 `CNAME` 파일이 자동으로 생깁니다.
3. DNS가 확인되면 **Enforce HTTPS**를 켭니다. 인증서 발급에 몇 분에서 길게는 하루 정도 걸릴 수 있습니다.

---

## 서비스 추가·수정하기

### 방법 A: `config.js` 고치기 (권장)

모든 직원에게 똑같이 반영됩니다. 서비스 담당자가 Pull Request로 올리고, 관리자가 확인한 뒤 병합하는 흐름을 권장합니다.

1. `config.js`의 `SERVICES`에 한 줄을 추가합니다.

   ```js
   { id: 'wiki', name: '사내 위키', desc: '업무 매뉴얼과 회의록', url: 'https://wiki.n2soft.co.kr',
     icon: 'i:book', cat: '업무', groups: ['개발', '기획'], owner: 'dev01' },
   ```

2. 같은 파일의 `DATA_VERSION`을 1 올립니다. 예: `2` → `3`
3. 커밋하고 푸시합니다. 1~2분 뒤 사이트에 반영됩니다.

`DATA_VERSION`을 올리면 직원 브라우저가 다음 접속 때 `config.js` 기준으로 다시 시작합니다.
그래서 관리 콘솔에서 따로 바꾼 내용, 즐겨찾기, 대기 중인 권한 요청도 함께 초기화됩니다.

### 방법 B: 관리 콘솔에서 등록하기

1. 관리자나 서비스 담당자로 로그인합니다.
2. **관리 콘솔 → 서비스**에 URL을 넣고 **불러오기**를 누릅니다.
3. 이름, 아이콘, 볼 수 있는 부서를 정하고 등록합니다.

관리 콘솔에서 바꾼 내용은 **그 브라우저에만** 저장됩니다. 모든 직원에게 반영하려면 다음 순서로 옮기세요.

1. **관리 콘솔 → 설정 → 데이터 내보내기**에서 JSON을 복사합니다.
2. `config.js`의 `INITIAL_DATA: null` 자리에 붙여 넣습니다.
3. `DATA_VERSION`을 1 올리고 커밋합니다.

### 아이콘 넣기

| 방법 | `icon` 값 예시 |
|---|---|
| 내장 아이콘 | `'i:news'`, `'i:layers'`, `'i:chart'` 등 (목록은 `config.js` 주석 참고) |
| 저장소에 이미지 넣기 | 파일을 `assets/icons/eos.png`로 올리고 `'assets/icons/eos.png'` |
| 사이트 favicon | `'https://eos.n2soft.co.kr/favicon.ico'` |
| 이름 첫 글자 | `''` |

정사각형 PNG나 SVG를 권장합니다. 64px 이상이면 선명하게 보입니다.

---

## 테스트 계정

| 아이디 | 비밀번호 | 역할 | 부서 |
|---|---|---|---|
| `admin` | `admin1234!` | 관리자 | 경영지원 |
| `dev01` | `test1234!` | 서비스 담당자 | 개발 |
| `user01` | `test1234!` | 일반 직원 | 영업 |

로그인 화면의 테스트 계정 버튼을 누르면 바로 로그인됩니다.
예전 테스트 데이터가 꼬였다면 버튼 아래 **PoC 데이터 초기화**를 누르세요.

### 역할별로 할 수 있는 일

| 역할 | 할 수 있는 일 |
|---|---|
| 관리자 | 모든 서비스 등록·수정·숨김, 직원 추가·부서·역할·비밀번호 관리, 권한 요청 승인, 데이터 내보내기·가져오기 |
| 서비스 담당자 | 자기가 등록한 서비스만 등록·수정, 자기 서비스에 대한 권한 요청 승인 |
| 일반 직원 | 권한 있는 서비스 이용, 즐겨찾기, 권한 요청, 비밀번호 변경 |

---

## 직원에게 공개하기 전에 확인할 것

- [ ] `config.js`의 `SHOW_TEST_ACCOUNTS`를 `false`로 바꿨다.
- [ ] `config.js`의 테스트 계정 비밀번호를 바꾸거나, 테스트 계정을 지웠다.
- [ ] 저장소가 Public이면 `config.js`와 소스가 모두 공개된다는 점을 확인했다.
- [ ] 외부에 알려지면 안 되는 서비스 주소가 `config.js`에 없다.

---

## 고친 내용이 안 보일 때

- GitHub Pages는 푸시 후 반영까지 1~2분 걸립니다. 저장소 **Actions** 탭에서 `pages build and deployment`가 끝났는지 확인하세요.
- 브라우저가 예전 파일을 최대 10분 정도 기억할 수 있습니다. **Ctrl + Shift + R**(Mac은 **Cmd + Shift + R**)로 강력 새로고침하세요.
- `config.js`를 고쳤는데 서비스 목록이 그대로라면 `DATA_VERSION`을 올렸는지 확인하세요.
