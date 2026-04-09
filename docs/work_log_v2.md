# 작업 로그 - V2.0 (관리자 모드 구현)

## 목표
- 앱 실행 시 사용자(관리자) 편의를 위해 `original_roster_126.xlsx` 명단을 자동으로 로드하고,
- Gemini API Key, 구글 앱스 스크립트(GAS) URL, 드라이브 폴더 ID 구성을 환경변수 기반으로 초기화하는 **관리자 모드** 구현.

## 구현 및 수정 내용

1. **정적 자원(Excel) 이동**
   - 루트 폴더에 있던 `original_roster_126.xlsx` 파일을 `public/` 경로로 이동.
   - Vite 환경 하에서 브라우저가 스크립트로 직접 접근하여 다운로드 및 파싱할 수 있게 변경.

2. **환경변수(.env) 기반 설정값 패치 (보안 강화 및 자동화)**
   - `.env.example` 템플릿 생성:
     - `VITE_GEMINI_API_KEY`
     - `VITE_GAS_URL`
     - `VITE_DRIVE_FOLDER_ID`
   - `App.jsx`내 `useState` 초기화 로직 변경: 
     - 1순위: `import.meta.env` 환경변수값
     - 2순위: `localStorage`
     - 3순위: 빈 문자열 `''`
   - 이로 인해 `.env`가 세팅된 로컬이나 Vercel 빌드 환경에서는 초기 "Settings" 모달창이 출력되지 않고 즉각적으로 앱 사용이 가능. (Vercel 배포 시 `original_roster_126.xlsx` 은 public 저장소를 통해 호스팅되며, Vercel Dashboard의 Environment Variables 탭에 위 3가지 값을 입력해두면 안전하게 자동 연동됨).

3. **자동 명단 Fetch 및 파싱 (App.jsx)**
   - `useEffect`에 자동 로드 로직 작성. `fetch('/original_roster_126.xlsx')`로 파일을 가져와 Blob 형태로 파싱한 후, 기존 `parseRosterFromExcel` 유틸 함수로 넘겨 명단 State(`setRoster`)를 자동 초기화.

## 해결된 이슈 (Troubleshooting)
- **CORS 및 로컬 파일 접근 제약:** JS의 `File` API를 이용해 로컬 파일을 클릭(업로드) 없이 불러오는 것은 불가능하므로, 앱의 `public` 디렉터리에 엑셀 파일을 위치시켜 정적 라우팅으로 `fetch()`하여 `Blob`/`File` 객체로 변환하는 방식을 사용하여 해결.
- **보안 및 Vercel 배포 전략:** 
  - Github 저장소가 Public일 경우 엑셀 내용이 노출될 수 있으므로, Github Repo 자체를 Private으로 유지하거나 Excel 파일을 Github에 올리지 않고, Vercel 측에 직접 업로드하는 방식 권장. 
  - Vercel 배포 시, 엑셀 파일은 `public` 폴더 안에 정상적으로 존재해야 하며 Vercel 환경 변수로 API Key를 숨길 수 있었으나, Vite의 `VITE_` 프론트엔드 환경변수 특성상 클라이언트 소스에 노출되므로 관리자 본인만 사용하는 용도("Private URL")로 권장됨.

## 배포 및 다음 단계
- Vercel 업데이트 배포 진행.
- `original_roster_126.xlsx` 내부 데이터 변경 시, Vercel 배포를 새로 진행하지 않고 외부 클라우드에서 Fetch 해오도록 확장(API 기반 등) 여부 고려 가능.

> *기록자: 서기 (Scribe)*
