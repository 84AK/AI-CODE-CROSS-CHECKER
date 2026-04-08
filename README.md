# AI CODE CROSS-CHECKER (v2.2)

![Screenshot](https://img.shields.io/badge/Status-Latest-brightgreen)
![Tech](https://img.shields.io/badge/Stack-React%20|%20Vite%20|%20Tailwind-blue)

학생들이 제출한 웹 개발 과제(`ZIP`) 파일을 브라우저에서 즉시 압축 해제하고 정답 코드와 교차 검증하며, AI(Gemini 3)를 통해 생활기록부용 피드백을 자동 생성하는 강력한 코드 리뷰 도구입니다.

## 🌟 주요 특징

- **2026 Bento Grid UI:** 정보를 직관적인 박스 형태로 배치하여 시각적 효율성을 극대화한 UI.
- **Glassmorphism 2.0:** 반투명 레이어와 깊이감 있는 디자인으로 프리미엄 사용자 경험 제공.
- **구글 드라이브 동기화:** Google Apps Script(GAS)를 통해 학생들의 제출물을 실시간으로 연동.
- **AI 기반 교차 검증:** 제미나이(Gemini 3 Flash/Pro) 모델을 활용하여 코드의 정확도와 창의성을 평가.
- **개인정보 보호:** 모든 파일 처리는 서버 전송 없이 브라우저 내에서 수행되어 데이터 보안을 보장합니다.

## 🛠️ 기술 스택

- **Core:** React 19, JavaScript (ES2026+)
- **Build Tool:** Vite
- **Styling:** Vanilla CSS + Tailwind CSS (V4)
- **Animation:** Framer Motion, View Transitions API
- **Icons:** Lucide-React
- **Database (Client-side):** LocalStorage, JSZip (In-memory)

## 📖 사용 방법

1. **설정:** 우측 상단의 `Settings` 버튼을 눌러 Gemini API Key, GAS URL, Folder ID를 입력합니다.
2. **명단 업로드:** `roster_data.csv` 또는 엑셀 파일을 업로드하여 학생 명단을 불러옵니다.
3. **제출물 연동:**
   - **ZIP 업로드:** 학생들이 제출한 ZIP 파일 뭉치를 드래그 앤 드롭합니다.
   - **드라이브 동기화:** GAS 연동 시 버튼 하나로 드라이브의 최신 제출물을 가져옵니다.
4. **AI 평가:** 분석 시작 버튼을 눌러 학생의 코드를 분석하고 등급 및 세특 피드백을 확인합니다.
5. **리포트 저장:** 모든 평가 결과는 CSV 파일로 저장하여 관리할 수 있습니다.

## 🔗 관련 링크

- **공식 홈페이지:** [아크랩스 (AK LABS)](https://litt.ly/aklabs)
- **개발 지원:** 2026 최신 웹 트렌드 프라이빗 가이드

---

Copyright © 2026 AK LABS. All rights reserved.
