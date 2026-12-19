# 프로젝트 개요 — Manna

> **2026-11-23 최신 방향:** 공동체별 나눔을 유지하고 댓글·반응과 프론트 가독성 개선을 우선한다. 아래의 사람 중심 통합 피드·단일 글 전환과 관련 화면 흐름은 보류된 이전 계획이다. 구체적인 새 화면·동선은 아직 확정하지 않았다. [최신 결정](12_PRAYER_FIRST_REDESIGN.md)을 우선한다.

말씀과 기도로 함께하는 공동체 앱. 성경 읽기 + 나눔(공동체) + 중보기도를 한 앱에서.

> **2026-11-18 확정·미구현:** 기도 홈, 네 탭, 사람 중심 나눔 피드, 글별 공개 범위, 독립 기도제목·나눔 테이블, 설정·패치노트, 앱 시작 화면으로 개편한다. 전체 결정과 전환 순서는 [`12_PRAYER_FIRST_REDESIGN.md`](12_PRAYER_FIRST_REDESIGN.md). 아래 표는 **현재 구현 상태**다.

## 구조 (모노레포)

```
Manna/
├─ apps/
│  ├─ frontend/        Next.js 16 (App Router) — 사용자 앱 · PWA
│  │  └─ vercel.json   ⚠️ framework:nextjs 필수 (07_HISTORY 영역6)
│  ├─ backend/         Spring Boot 4 / Security 7 — 인증 · (향후) 도메인 API
│  ├─ init-db.sql      전 도메인 PostgreSQL 스키마 (docker-entrypoint-initdb.d)
│  └─ docker-compose.yml  Postgres 15 + pgAdmin
└─ docs/               설계·규약·ERD·히스토리
```

## 아키텍처

- **배포**: 프론트 Vercel · 백엔드 Railway(Docker) · DB Railway Postgres. 브라우저는 Vercel만 상대한다.
- **프론트(Next :3000)가 얼굴**, **백엔드(Spring :8080)는 프록시 뒤.** 브라우저는 :3000만 상대 → 세션 쿠키가 first-party. 인증 경로(`/oauth2/*`, `/login/oauth2/*`, `/logout`)만 Next가 Spring으로 rewrite 프록시.
- **성경 데이터는 Next가 로컬 JSON으로 직접 서빙** (`/api/v1/bible/*` 라우트 핸들러). 백엔드 불필요. 개역개정 66권은 `build-bible.mjs`가 권별 JSON으로 빌드.
- **인증**: Google OAuth2(OIDC) + Spring 세션. `users`/`user_identities`에 find-or-create.
- **DB 스키마는 `init-db.sql`이 소유**, Hibernate는 `ddl-auto=validate`로 검증만.

## 현재 상태 (2026-10-16 · 실사용 직전)

| 영역 | 상태 |
|---|---|
| 성경 읽기 (무한 스크롤·선택 시트·이어읽기·개역개정) | ✅ 완성·배포 |
| 구절 선택 → 복사 | ✅ 완성 (연속 절 묶어 `[권 장:범위]` 형식) |
| 홈·랜딩·로그인 화면 | ✅ 완성·배포 — 홈 기도 요약 · "지금 공동체에서는" 소식(D-3604) 실데이터 |
| Google OAuth 백엔드 | ✅ **프로덕션 실동작(2026-09-23)** — 로그인 → 상단바 프로필 이미지까지. 카톡 인앱에서도 된다(D-3001, D-2701 닫힘) |
| 마이페이지 (`/mypage`) | ✅ 프로필 이미지·이름·로그아웃. 상단바에서 로그아웃을 내린 자리(D-2403) |
| 전 도메인 ERD·스키마 | ✅ 확정 (docs/06_ERD.md) |
| 공동체 (목록·대문·생성·초대·승인) | ✅ 실데이터 (Community API 1·2차) |
| 기도 (중보기도실·상세·기도제목·기도했어요·요약) | ✅ 실데이터 (Pray API 1차) · 기도마니또, 리더가 시작(D-3601~3603) |
| 나눔 (작성·방별 목록·상세·수정·삭제) | ✅ 실데이터 (Sharing API 1차) · 방마다 따로 저장(D-3507) · 하트·댓글·답글 · 사진 0~5장(2026-12-07) |
| 성경 대문 · 읽기 챌린지 (`/bible`, `/bible/reading/…`) | ✅ 시광 성경읽기표 — 12월 준비 챌린지와 2027 읽기표 · 하루 완료 · 함께 읽는 사람 · 알림 시각(2026-12-14). 하이델베르크 요리문답 리더 `/bible/creeds/heidelberg/{문}`(2026-12-19) |
| 관리자 (`/admin`) | ✅ 읽기 전용 조회 · 업데이트 소식 작성 · 일별 활동(2026-12-07) |
| 소개 페이지 (`/landing`) | ✅ 미로그인 `/`의 도착지 · 카톡 공유용(2026-12-09) |
| 초대 링크 받는 화면 (`/invite/{code}`) | ✅ 가입 신청 → 리더 승인 (2026-10-02) |
| Vercel 프론트 배포 | ✅ manna-five-tau.vercel.app |
| Railway 백엔드 + Postgres | ✅ manna-production-f54d.up.railway.app (Dockerfile 빌드, 2026-09-23) |

> 남은 것: 실사용 전 정비(05_ROADMAP, 영역 38 — 마이페이지 · + 버튼 · 집중 모드) → 첫 공동체에 링크 공유(D-802). 알림 · 댓글/좋아요는 Phase 3.

## 문서 안내

- `00_SETUP_GUIDE.md` — **로컬 개발.** 켜는 순서 · DB 보기 · 배포 전 리허설 · 자주 겪는 문제
- `09_DEPLOYMENT.md` — **배포 매뉴얼.** 환경변수 전체 · 처음부터 다시 붙이기 · 프로덕션 스키마 · 장애 대응
- `03_API_SPEC.md` — API 계약
- `04_CONVENTIONS.md` — 커밋·네이밍·코드 스타일
- `05_ROADMAP.md` — Phase별 진행
- `06_ERD.md` — 데이터 모델 (Mermaid + 결정 근거)
- `07_HISTORY.md` — **의사결정·성공/실패 시도 기록 (append 전용)**
- `08_USER_FLOWS.md` — **사용자가 지나가는 순서.** 전이·빈 상태·막힌 곳·아직 안 정한 것(`❓`).
  시안 ↔ 라우트 대응표도 여기 있다
- `10_TESTER_FEEDBACK_PLAN.md` — 푸시·알림 전체 읽음 구현, iPhone 푸시 수신 확인. 알림 본문·닫을 때 읽음 변경은 배포 후 재검증 필요. 나눔 댓글/반응·초대 복사 안내는 미구현
- `11_INVITE_INSTALL_PLAN.md` — 가입자에게 매일 안내하는 홈 화면 설치 계획 (D-3633, 미구현)
- `12_PRAYER_FIRST_REDESIGN.md` — **다음 버전 기도 중심 개편의 확정안과 운영 데이터 전환 계획 (미구현)**
- `design/screens/` — 화면 시안 14종 (어느 장이 어느 라우트인지는 `08_USER_FLOWS.md`)
