# 과제 모아보기 (Assignment Hub)

대학생들이 여러 강의 LMS의 과제 제출 현황과 마감 기한을 한곳에서 모아볼 수 있는 통합 대시보드 웹 앱입니다.

순수 **HTML / CSS / JavaScript(ES Modules)** 로만 구성되어 있어 GitHub Pages에 바로 배포할 수 있습니다.

## 프로젝트 구조

```
assignment-hub/
├── index.html        # 메인 페이지 (SPA 뼈대)
├── style.css         # 다크 테마 + Glassmorphism UI
├── app.js            # 라우팅, 대시보드 렌더링
├── store.js          # localStorage + Web Crypto API
├── lms-adapter.js    # 모의 LMS 연동 어댑터
├── admin-panel.js    # 개발용 LMS 시뮬레이터 패널
├── .nojekyll         # GitHub Pages Jekyll 비활성화
└── README.md
```

## GitHub Pages 배포 방법

### 1. GitHub 저장소 만들기

1. [GitHub](https://github.com)에서 새 저장소를 만듭니다. (예: `assignment-hub`)
2. 아래 파일들을 저장소 **루트(최상위)** 에 업로드합니다.

### 2. GitHub Pages 활성화

1. 저장소 → **Settings** → **Pages**
2. **Build and deployment** → Source: **Deploy from a branch**
3. Branch: `main` (또는 `master`), Folder: **`/ (root)`**
4. **Save** 클릭

몇 분 후 아래 주소에서 사이트가 열립니다.

```
https://<GitHub아이디>.github.io/assignment-hub/
```

> 저장소 이름이 `username.github.io`이면 `https://<GitHub아이디>.github.io/` 로 바로 접속됩니다.

### 3. 로컬에서 Git으로 올리기 (선택)

Git이 설치되어 있다면:

```powershell
cd C:\Users\volle\Projects\assignment-hub
git init
git add .
git commit -m "과제 모아보기 MVP - GitHub Pages 배포용"
git branch -M main
git remote add origin https://github.com/<GitHub아이디>/assignment-hub.git
git push -u origin main
```

## 로컬 미리보기

Python이 있으면:

```powershell
cd C:\Users\volle\Projects\assignment-hub
python -m http.server 8000
```

브라우저에서 [http://localhost:8000](http://localhost:8000) 접속

> ES Module은 `file://` 로 직접 열면 동작하지 않을 수 있습니다. 반드시 로컬 서버 또는 GitHub Pages를 사용하세요.

## 사용 방법 (데모)

1. **회원가입** → 본인인증 번호: `123456`
2. **한국대학교** 선택 → LMS 학번/비밀번호 입력 (아무 값, 3자/4자 이상)
3. **대시보드**에서 과제 목록 확인
4. 우측 하단 **LMS 상태 시뮬레이터**로 신규 과제 추가, 오류 상황 테스트

## 기술 스택

- HTML5 / CSS3 (Glassmorphism, 반응형)
- Vanilla JavaScript (ES Modules)
- localStorage + sessionStorage
- Web Crypto API (SHA-256, AES-GCM)

## 참고

- 현재 LMS 연동은 **시뮬레이션(모의 데이터)** 입니다.
- 모든 데이터는 브라우저 **localStorage**에만 저장됩니다.
- 원본 개발 경로: `C:\Users\volle\.gemini\antigravity\scratch\assignment-hub`
