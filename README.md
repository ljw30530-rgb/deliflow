# 🚚 Deliflow

> 중소 물류기업을 위한 **AI 배차·배송 관리 B2B SaaS**
> 엑셀만 올리면 배차안 3개를 자동으로 만들고, 기사에게는 **앱 설치 없이 문자 링크 하나로** 배송 정보를 전달합니다.

<p align="center">
  <img src="docs/images/dashboard.png" alt="배송 대시보드" width="90%">
</p>

---

## 💡 왜 만들었나

중소 물류센터의 배차는 아직도 **엑셀 + 전화 + 단톡방**으로 돌아가는 경우가 많습니다.

- 배차 담당자는 매일 아침 배송지 수십 곳을 머릿속으로 나눠 기사에게 배정합니다.
- 기사는 배송지 주소, 납품 시간, 하역 위치, 특이사항을 메시지에서 일일이 찾아봐야 합니다.
- 기존 배차 솔루션은 기사 전용 앱 설치를 요구해서, 기사가 자주 바뀌는 현장에서는 도입하기 어렵습니다.

Deliflow는 **담당자가 쓰던 엑셀을 그대로 입력값으로 받고**, **기사는 문자 링크만 누르면** 되도록 설계했습니다.

---

## ✨ 주요 기능

### 1. 엑셀 업로드로 배송지·차량·기사 등록
- 배송지, 차량, 기사 각각 엑셀/CSV 템플릿 제공
- 컬럼명이 조금 달라도 인식 (`거래처` / `업체명` / `거래처명` 모두 같은 컬럼으로 처리)
- 주소를 등록하면 **카카오 Local API로 좌표 자동 변환**

<p align="center">
  <img src="docs/images/step1-waypoints.png" alt="배송지 선택" width="80%">
</p>

### 2. 배차안 3가지 자동 생성 + 지연 위험도 비교
같은 배송지와 차량으로 **전략이 다른 3개의 배차안**을 만들고, 담당자가 비교해서 고릅니다.

| 전략 | 기준 |
|------|------|
| ⏰ 지연 최소형 | 납품 마감 시간이 빠른 곳부터 배송 |
| 🛣️ 이동거리 최소형 | Nearest Neighbor로 총 이동거리 최소화 |
| 👥 업무량 균등형 | 기사별 배송지 수를 균등하게 배분 |

- 냉장 배송지는 냉장 차량에만 배정하는 **제약 조건** 적용
- 각 배차안마다 **ML 모델이 예측한 지연 위험도**(낮음 / 중간 / 높음)를 보조 지표로 표시
- 최종 선택은 담당자가 합니다. 모델은 판단을 돕는 역할만 합니다.

<p align="center">
  <img src="docs/images/step2-vehicles-drivers.png" alt="차량·기사 선택" width="80%">
  <img src="docs/images/step3-plans.png" alt="배차안 비교" width="80%">
</p>

### 3. 기사에게 링크 발송 (앱 설치 X)
- 기사마다 **당일 만료되는 랜덤 토큰 링크**(`/d/<token>`) 생성
- Solapi로 SMS 발송 (알림톡 연동 준비)
- 개발·시연용 **dry-run 모드**로 실제 문자 없이 전체 흐름 테스트 가능

<p align="center">
  <img src="docs/images/step4-send.png" alt="발송 확인" width="80%">
</p>

### 4. 기사용 모바일 웹
- 배송 순서, 납품 시간, 하역 위치, 특이사항, 냉장·검수 뱃지
- 배송지별 **티맵 / 카카오맵 / 네이버지도 길안내** 딥링크
- 메모 입력, 완료 사진 업로드, 배송 완료 체크 → 진행률 표시

<p align="center">
  <img src="docs/images/driver-mobile.png" alt="기사 모바일 화면" width="320">
</p>

### 5. 실시간 배송 대시보드
- 카카오 지도 위에 **기사별 색상 마커 + 배송 순서 + 경로 폴리라인**
- 배송 중 / 완료 현황, 배송 건별 상세 정보

---

## 🛠 기술 스택

| 레이어 | 기술 |
|--------|------|
| Frontend | Next.js (TypeScript) — 관리자 웹 + 기사 모바일 웹 |
| Backend | FastAPI (Python 3.13), Pydantic, SQLAlchemy, Alembic |
| DB | PostgreSQL |
| 배차 엔진 | 규칙 기반 군집화 + Nearest Neighbor 경로 |
| ML | scikit-learn (HistGradientBoostingRegressor) |
| 지도 | Kakao Maps JS SDK, Kakao Local API |
| 알림 | Solapi (SMS) |
| 인증 | JWT (관리자), 당일 만료 랜덤 토큰 (기사) |
| 배포 | Railway (Docker) |

---

## 🏗 아키텍처

```
┌──────────────────┐      ┌──────────────────┐      ┌──────────────┐
│ 관리자 웹         │      │ FastAPI          │      │ PostgreSQL   │
│ (Next.js)        │◀────▶│  /api/v1/...     │◀────▶│              │
└──────────────────┘ JWT  │                  │      └──────────────┘
                          │  ├ 배차 엔진 (ml/dispatch)
┌──────────────────┐      │  ├ 지연 위험도 예측 (ml/predict)
│ 기사 모바일 웹     │◀────▶│  ├ 지오코딩 ──────▶ Kakao Local API
│ (/d/<token>)     │token │  └ 알림 발송 ─────▶ Solapi SMS
└──────────────────┘      └──────────────────┘
```

### 도메인 모델
```
Company               # B2B 테넌트 (회사 단위 가입)
├── AdminUser         # 배차 담당자
├── Vehicle           # 차량 (적재량, 냉장 여부, 운행 시간)
├── Driver            # 기사 (근무 시간, 연락처)
├── Waypoint          # 배송지 (주소·좌표, 납품 시간창, 냉장·검수·반품 여부)
└── DispatchPlan      # 하루치 배차안 (후보 3개 → 담당자가 선택)
    ├── Route[]       # 기사별 배송 순서
    └── DriverLink    # 기사에게 보내는 토큰 링크
```

---

## 🤖 지연 위험도 예측 모델

실제 운영 데이터가 아직 없어서, **가상 시뮬레이션으로 학습 데이터를 직접 만들었습니다.**

```
ml/simulation/generator.py  수도권 배송 시나리오 무작위 생성 (배송지 5~55곳, 기사 2~6명)
ml/simulation/simulate.py   배차 엔진 실행 + 교통 혼잡·하역 편차 노이즈 → 지연 비율 계산
ml/train/train.py           HistGradientBoostingRegressor 학습 → ml/models/delay_risk.pkl
ml/predict/features.py      학습·추론 공용 피처 정의 (train/serve skew 방지)
ml/predict/scorer.py        모델 로드 + 실패 시 규칙 기반으로 자동 폴백
```

- 6,000개 시나리오 (18,000행) 학습 → **MAE 0.084 / 구간 정확도 80%**
- R²가 0.55에 그친 건 시뮬레이션에 일부러 넣은 현실 노이즈 때문입니다. 수치를 부풀리지 않았습니다.
- 모델 파일이 없거나 로드에 실패해도 **규칙 기반으로 자동 전환**되어 서비스가 멈추지 않습니다.

---

## 🔥 트러블슈팅

### Next.js rewrites가 배포 환경에서 `localhost`를 가리키는 문제
- **원인:** `next.config.mjs`의 rewrites는 **빌드 타임**에 `routes-manifest.json`에 고정됩니다. Railway 빌드 시점에 `API_URL`이 없어서 `localhost:8000`이 박혔습니다.
- **해결:** Dockerfile builder 스테이지에 `ARG API_URL`을 추가하고, Railway Build Arguments로 주입했습니다.

### 엑셀 업로드 시 `Field required` 오류
- **원인:** 공용 fetch 래퍼가 FormData 요청에도 `Content-Type: application/json`을 강제로 넣어서 multipart boundary가 깨졌습니다.
- **해결:** body가 FormData면 Content-Type을 생략하고 브라우저가 boundary를 붙이도록 수정했습니다.

### SMS는 갔는데 화면엔 "발송 실패"
- **원인:** Solapi 응답 구조가 문서와 달랐습니다. 코드는 `resultList`를 기대했는데, 실제 응답은 `groupInfo` + `failedMessageList`였습니다.
- **해결:** 실제 응답을 로그로 확인한 뒤 파싱 로직을 다시 작성했습니다.

### 카카오 지도 SDK `document.write` 오류 / `maps is undefined`
- **원인:** 비동기로 로드한 스크립트에서 `document.write`가 차단됐고, JS SDK 도메인이 등록되지 않은 상태였습니다.
- **해결:** `autoload=false` + `kakao.maps.load()` 콜백 방식으로 바꾸고, 콘솔의 **JavaScript SDK 도메인**에 배포 주소를 등록했습니다.

### LightGBM 배포 실패
- **원인:** macOS와 Railway 양쪽에서 `libomp` 네이티브 의존성 문제가 발생했습니다.
- **해결:** 같은 히스토그램 기반 GBM이면서 네이티브 의존성이 없는 sklearn `HistGradientBoostingRegressor`로 교체했습니다.

---

## 📁 프로젝트 구조

```
Deliflow/
├── backend/            # FastAPI
│   └── app/
│       ├── api/v1/endpoints/   # auth, dispatch, drivers, vehicles, waypoints
│       ├── core/               # JWT, 의존성
│       ├── models/             # SQLAlchemy 모델
│       ├── schemas/            # Pydantic 스키마
│       └── services/           # 배차 실행, 엑셀 파싱, 지오코딩, 알림
├── frontend/           # Next.js
│   └── src/app/
│       ├── dashboard/          # 배송 대시보드 (지도)
│       ├── dispatch/           # 배차 생성 4단계
│       ├── waypoints/ vehicles/ drivers/
│       └── d/[token]/          # 기사 모바일 웹
├── ml/
│   ├── dispatch/       # 배차 엔진
│   ├── simulation/     # 학습 데이터 생성
│   ├── train/          # 모델 학습
│   └── predict/        # 추론 + 폴백
└── infra/
```

---

## 🚀 로컬 실행

```bash
# Backend
cd backend
cp .env.example .env    # DATABASE_URL, SECRET_KEY 등 입력
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000

# Frontend
cd frontend
npm install
npm run dev             # http://localhost:3000
```

---

## 🗺 로드맵

| 단계 | 내용 | 상태 |
|------|------|------|
| 1단계 MVP | 엑셀 업로드 → 배차안 생성 → 기사 링크 발송 → 완료 체크 | ✅ 완료 |
| 1단계 보완 | 카카오 지도 대시보드, 좌표 자동 변환 | ✅ 완료 |
| 2단계 | 지연 위험도 ML 예측, 배차안 비교 UI | 🔄 진행 중 |
| 3단계 | 파일럿 업체 실데이터 수집 → 모델 재학습, OR-Tools VRP 도입 | ⏳ 예정 |
| 4단계 | 멀티 테넌트 SaaS 고도화 (요금제, 알림톡) | ⏳ 예정 |
