# API 명세서

## 요리문답 (2026-12-19)

- 나눔 딱지 한 줄에 `{ kind: "catechism", doc: "heidelberg", questionStart: 12, questionEnd: 15 }`을 더한다(`questionEnd`를 빼면 한 문). 응답에도 같은 필드가 온다. 없는 문서 · 129를 넘는 문 · 거꾸로 된 범위는 400 `붙인 말씀을 확인해 주세요.`

## 나눔 말씀 딱지 (2026-12-18)

`POST /sharings`와 `PATCH /sharings/{id}` 본문에 `refs`를, 나눔 응답(`GET /sharings?communityId=` · `GET /sharings/{id}`)에 `refs`를 더한다.

- 요청 한 줄: `{ kind: "bible", book: "dt", chapter: 6, verseStart: 4, verseEnd: 9 }`(`verseEnd` 생략 시 한 절) 또는 `{ kind: "reading_day", plan: "sigwang-2027", date: "2027-01-04" }`.
- 응답 한 줄: 위 필드에 `planTitle`(챌린지 날 딱지의 읽기표 제목)이 더해지고, 쓰지 않는 필드는 `null`. `verseEnd`는 늘 채워진다.
- 최대 10개, 순서가 보이는 순서다. 넘으면 400 `말씀은 10개까지 붙일 수 있어요.` 없는 권 · 넘는 장 · 거꾸로 된 범위 · 176절 초과 · 읽는 날이 아닌 날 · 모르는 `kind`는 400 `붙인 말씀을 확인해 주세요.`
- `POST`에서 생략하면 딱지 없음. `PATCH`에서 생략(`null`)하면 그대로, 목록이면 통째로 바꾼다(빈 목록 = 전부 빼기) — 사진과 같은 규칙.
- 여러 방에 올리면 방마다 같은 딱지를 따로 가진다.

## 성경읽기 챌린지 Reading (2026-12-14)

날짜는 모두 KST `YYYY-MM-DD`다. **GET은 로그인 없이 열려 있고** 그때 `me`는 `null`, `readers`는 빈 배열이다. 쓰기는 로그인과 CSRF 토큰이 필요하다.

| 메서드 · 경로 | 설명 |
|---|---|
| `GET /api/v1/reading/plans` | 읽기표 목록. `{ plans: [{ slug, title, description, guideUrl, startsOn, endsOn, totalDays, me }] }` |
| `GET /api/v1/reading/plans/{slug}` | 읽기표 하나. 위 항목(단 `totalDays` 대신) + `tracks: [{ track, title, rangeLabel }]`, `days: [날짜]`(읽는 날 전체), `completedDates: [날짜]` |
| `GET /api/v1/reading/plans/{slug}/days/{date}` | 그날 분량. `{ date, tracks: [{ track, passages: [{ book, startChapter, startVerse, endChapter, endVerse }] }], completed, readers: [{ userId, name, profileImageUrl, completed }] }`. 읽는 날이 아니면 404 |
| `PUT /api/v1/reading/plans/{slug}/participation` | 참여 또는 알림 시각 변경(멱등). 본문 `{ remindAt: "HH:mm" \| null }` — 30분 단위가 아니면 400. 응답은 `me` |
| `DELETE /api/v1/reading/plans/{slug}/participation` | 그만두기. 204. 완료 기록은 남는다 |
| `PUT /api/v1/reading/plans/{slug}/days/{date}/completion` | 다 읽었어요(멱등). 참여하지 않았으면 403, 앞날이면 400, 읽는 날이 아니면 404. 응답은 진행도 |
| `DELETE /api/v1/reading/plans/{slug}/days/{date}/completion` | 완료 취소. 응답은 진행도 |

- `me`: `{ joined, remindAt, progress }`. `progress`: `{ completedDays, dueDays, totalDays }` — `dueDays`는 오늘까지 읽었어야 하는 날 수라 `dueDays - completedDays`가 밀린 날 수다.
- `passages`의 `book`은 `GET /api/v1/bible/{book}/{chapter}`와 같은 권 코드다. `startVerse`가 `null`이면 장의 처음부터, `endVerse`가 `null`이면 장의 끝까지다.
- `readers`는 나와 active로 같은 공동체에 있는 참여자(나 제외)이고 읽은 사람이 먼저 온다.
- 알림: 참여자가 정한 시각이 지나면 읽는 날에 한 번 `notifications(type='reading_reminder', link_path='/bible/reading/{slug}/{date}')`를 만들고 푸시한다. 그날 이미 읽었으면 보내지 않는다.

## 공동체 댓글·반응 (2026-11-27)

모든 경로는 `/api/v1` 아래이며 로그인 필수. `communityId` 쿼리 필수, 해당 글이 연결된 방의 현재 active 멤버만 접근한다. 미가입·가입 대기·탈퇴·다른 방·기도제목은 404. 쓰기는 CSRF 필수.

| 메서드·경로 | 요청 / 응답 |
|---|---|
| `GET /sharings/{id}/discussion?communityId=…&before=…` | `comments`, `hasMore`, `commentCount`, `reactions`. 최근 원 댓글 50개와 그 답글 전부를 묶음 순(원 댓글 ID 오름차순, 각 원 댓글 뒤에 답글 ID 오름차순)으로 반환. `before`는 이전 댓글 조회용 첫 원 댓글 ID(`comments[0].id`) |
| `POST /sharings/{id}/comments?communityId=…` | `{body, requestId, replyToCommentId?}`. 1~1,000자, UUID 필수. 201 댓글 객체. 같은 글·방·작성자·요청 ID 재시도는 기존 댓글을 반환. `replyToCommentId`가 있으면 답글이며, 같은 글·방의 삭제되지 않은 댓글이 아니면 404 |
| `PATCH /sharings/{id}/comments/{commentId}?communityId=…` | `{body}` 1~1,000자. 현재 active인 본인만 수정. 댓글 객체 반환. 실제 본문 변경 시 `edited=true`, 수정 알림 없음. 답글 대상은 바뀌지 않는다. 삭제되어 자리만 남은 댓글은 404 |
| `DELETE /sharings/{id}/comments/{commentId}?communityId=…` | 본인만 삭제, 204. 다른 사람 댓글 403, 이미 없으면 204. 답글이 달린 원 댓글은 행을 남기고 `deleted=true`로 바꾼다 |
| `PUT /sharings/{id}/reaction?communityId=…` | `{key: heart}`. 하트를 선택하고 반응 배열 반환. 같은 요청 재시도는 멱등 |
| `DELETE /sharings/{id}/reaction?communityId=…` | 내 반응 취소 후 반응 배열 반환 |
| `GET /sharings/{id}/reactions?communityId=…` | 하트를 누른 사람 배열 `[{userId,name,profileImageUrl}]`. 누른 순서(오래된 순), 페이징 없음 (2026-12-09) |

댓글 객체: `id`, `parentId`, `author {userId,name,profileImageUrl}`, `replyToName`, `body`, `createdAt`(KST), `mine`, `edited`, `deleted`. 반응 객체: `key`, `count`, `mine`.

**답글 (2026-12-02).** 답글은 2단계까지만이다. `parentId`는 묶음의 원 댓글 ID(일반 댓글은 null)이고, 답글에 답하면 같은 원 댓글 아래에 붙는다. `replyToName`은 답한 댓글 작성자의 현재 이름으로 본문에 포함되지 않는다(대상이 탈퇴하면 null). 답글이 달린 원 댓글을 삭제하면 `deleted=true`, `author=null`, `mine=false`, `body="삭제된 댓글입니다"`인 자리만 남고, 남은 답글이 모두 삭제되면 그 행도 지운다. `commentCount`는 답글을 포함하고 삭제된 자리는 제외한다.
나눔 목록·상세에 `commentCount`, `reactionCount`, `canInteract`, `hearted`(내 하트 여부)를 추가했다. 상세는 선택적인 `communityId`로 방을 지정하며, 지정 시 해당 방 active 권한을 검사한다. 옛 링크는 기존 방 선택 규칙을 유지한다. 탈퇴한 글 작성자는 방을 지정하지 않은 기존 상세에서 본문은 볼 수 있지만 대화 집계는 0, `canInteract=false`다.
댓글 알림 `sharing_comment`는 본인을 제외한 현재 방 멤버인 글 작성자에게만 생성한다. 링크는 `/sharings/{id}?communityId=…#comments`. 반응 알림은 없다.
답글은 같은 `sharing_comment` 종류로 답한 댓글의 작성자(본인 제외, 현재 방 멤버)에게 “○○님이 내 댓글에 답글을 남겼어요”를 보낸다. 그 사람이 글 작성자이면 이 알림 하나만 보내고, 아니면 글 작성자에게 기존 댓글 알림도 보낸다.

## 업데이트 소식 (2026-11-26)

- `GET /updates`: 공개. 게시된 소식의 `id`, `title`, `publishedAt`을 게시일·ID 내림차순 배열로 반환.
- `GET /updates/{id}`: 공개. 제목·내용·사진·게시일 상세. 미게시·없는 ID는 404.
- `GET /admin/updates`, `GET /admin/updates/{id}`: 관리자 전용 임시저장 포함 목록·상세.
- `POST /admin/updates`: `{ title, body }` 임시저장, 201. 제목 1~100자·내용 1~10,000자, 공백만 입력 불가.
- `PATCH /admin/updates/{id}`: 제목·내용 수정. 게시된 글은 즉시 반영하며 재알림 없음.
- `PATCH /admin/updates/{id}/photo`: `{ photoUrl }`, 허용된 HTTPS Public Blob URL 또는 null로 사진 교체·제거.
- `POST /admin/updates/{id}/publish`: 최초 게시 시 전체 기존 회원(작성자 포함)에게 `update_published` 앱 알림과 기존 구독 기기의 푸시 작업 생성. 링크는 `/mypage/updates/{id}`. 게시·알림·발송 작업은 한 트랜잭션이며 행 잠금으로 중복 게시의 재발송을 막는다. 기존 정책대로 읽은 알림의 미발송 푸시는 생략된다.
- 관리자 쓰기는 로그인·관리자 권한·CSRF 필수. 일반 회원은 403, 비로그인은 401.
- Next `POST /api/v1/update-photo`: multipart `id`, `photo`. CSRF·관리자 권한 확인 후 공개용 사진 한 장(JPG/PNG/WEBP, 최대 1MB)을 기존 Public Blob에 업로드하고 URL 저장. 임시저장 글 자체는 비공개지만 사진 URL은 공개다. 교체된 Blob은 보존하며 참조 없는 파일 정리는 후속 작업이다.
- `apps/migrations/2026-11-26_update_posts.sql`을 백엔드 배포 **전에** 적용한다. 예시 글은 자동 게시하지 않는다. 알림은 관리자가 게시를 확인할 때만 생성한다.

> **현재 구현 계약**이다. 2026-11-18 확정한 단일 나눔·글별 공개 범위·10,000자·활성 기도제목 한 건·설정/패치노트의 **미구현 목표**는 [`12_PRAYER_FIRST_REDESIGN.md`](12_PRAYER_FIRST_REDESIGN.md)를 따른다. 아래 2,000자 제한과 방별 댓글 초안은 현행 또는 종전 계획 기록이다.

## 다음 버전 API 계약 방향 (2026-11-18 확정, 미구현)

| 영역 | 계약 방향 |
|---|---|
| 나눔 생성·수정 | `/sharings`의 새 구현은 요청 한 번에 **글 한 행**을 만든다. 본문 1~10,000자(공백만 금지), 사진 최대 1장, 공개 모드 `all` 또는 `selected`와 선택한 공동체 목록을 받는다. 수정은 본문·사진·공개 범위를 작성자만 바꾼다. |
| 나눔 피드·상세 | `/sharings` 피드와 `/sharings/{id}` 상세는 현재 볼 수 있는 글만 돌려준다. 피드는 페이지 단위이며 긴 본문은 화면에서 일부만 표시한다. 내 글 목록은 마이페이지에서 별도 조회한다. 옛 ID는 대응표를 거쳐 새 상세로 보낸다. |
| 댓글·반응 | 글 ID만으로 대상이 정해진다. 요청에 `communityId`를 받지 않는다. 글의 현재 독자 또는 작성자만 조회·작성할 수 있다. 반응은 사용자당 한 개, 같은 키 재입력 시 취소·다른 키는 교체한다. 댓글 작성자는 자기 댓글을 삭제한다. |
| 사진 | Private Blob에 저장하고 글 상세와 동일한 권한을 확인한 뒤 인증된 경로로 전달한다. 원본과 피드 미리보기의 접근 권한을 같게 한다. |
| 기도제목 | 기존 `/pray/requests/me`의 생성·이력은 새 `prayer_requests`를 사용한다. 새 제목 생성은 이전 활성 제목 비활성화와 원자적으로 수행한다. 타인의 상세/기도실은 활성 제목 한 건만 보여준다. `POST /pray/{userId}`는 계속 사람 기준이다. |
| 패치노트·계정 | 관리자만 패치노트 임시 저장·게시·수정할 수 있고, 사용자는 게시된 내역만 설정에서 본다. 계정 삭제는 리더 위임/공동체 삭제가 선행되어야 하며 본인 확인과 연관 데이터 정리를 서버에서 강제한다. |

`selected` 모드는 고른 공동체에 **작성자·독자가 모두 현재 active**일 때만 읽는다. 나중에 가입한 다른 공동체는 자동 포함하지 않는다. `all` 모드는 조회 시점에 함께 active인 공동체를 계산한다. 본인은 자기 글을 볼 수 있다. 접근 불가한 글과 댓글·사진은 존재를 드러내지 않는다. 경로·응답 필드의 상세 명세는 구현 전 확정한다.

## 공통 규약

모든 경로는 `/api/v1` 아래. 이 절의 규칙은 **아래 모든 엔드포인트에 적용**되므로 각 명세에서
되풀이하지 않는다.

- **필드는 camelCase.** DB는 snake_case이고 변환은 경계에서 한 번만 한다.
- **인증은 세션 쿠키.** Spring Security 세션을 Next 프록시가 그대로 전달한다. 로그인이
  필요한데 없으면 `401`. 아래 표에서 **비로그인**이라 적힌 하나를 빼고 전부 로그인이 필요하다.
- **쓰기 요청(POST/PUT/PATCH/DELETE)에는 CSRF 토큰**이 필요하다(D-404, D-3101). `XSRF-TOKEN`
  쿠키 값을 `X-XSRF-TOKEN` **헤더**로 보낸다. 없거나 다르면 `403`. 프론트는 쓰기 요청을 전부
  `src/lib/api.ts`의 `apiFetch`로 보내면 이 처리가 자동으로 된다. 폼 파라미터 `_csrf`로
  쿠키 값을 보내면 안 된다 — `csrf.spa()`는 그 자리를 XOR 인코딩 값으로 읽는다.
- **`GET /api/v1/csrf`** (비로그인) — 본문 없이 `204`, `XSRF-TOKEN` 쿠키를 심는다. 쿠키가
  없을 때(첫 방문 · 로그인 직후) `apiFetch`가 알아서 부른다. Next rewrite 경유.
- **에러는 한 가지 형태**다. 성경 엔드포인트가 이미 쓰는 모양을 그대로 쓴다.
  ```json
  { "error": { "code": "NOT_FOUND", "message": "없는 권 또는 장입니다." } }
  ```
- **권한 없음은 403.** 단 **`pending` 멤버가 방 내용을 요청하면 404**를 준다 — 403은
  "그 방이 있긴 하다"를 알려 주는데, 승인 전에는 방의 존재 자체도 노출하지 않는 것이
  D-1707의 취지다.

## 엔드포인트 목록

### Bible — 초안 (검색·권 목록은 미구현)
| 메서드 | 경로 | 비고 |
|---|---|---|
| GET | `/bible/books` | 초안 |
| GET | `/bible/{book}/{chapter}` | **구현됨** — 아래 스키마 |
| GET | `/bible/search?q=` | 초안 |

### Me — 마이페이지 (D-3608 · D-3609 · D-3618)
| 메서드 | 경로 | 하는 일 |
|---|---|---|
| GET | `/me` | 현재 로그인 사용자 `{ id, name, profileImageUrl, isAdmin }` — **구현됨** |
| PATCH | `/me` | 이름 · 사진 주소 고치기 — **구현됨** |
| POST | `/me/photo` | 프로필 사진 올리기 — **Next 라우트 핸들러**(백엔드 아님) — **구현됨** |
| GET | `/me/stats?period=` | 기간별 숫자(기도한 사람 · 누른 횟수 · 나눔). period = today · week · month · all · days — **구현됨** |

### Admin — 조회 + 시험 알림 — **운영 iPhone 시험 발송 확인**
`users.is_admin`인 사람만. 아니면 `403`(조회 화면은 404로 보인다). 방에 속하지 않아도 전부 본다.
`is_admin`을 켜는 API · 화면은 없다 — DB에서 손으로 켠다(09_DEPLOYMENT).

| 메서드 | 경로 | 하는 일 |
|---|---|---|
| GET | `/admin/communities` | 전체 공동체 `[{ id, name, color, leaderName, memberCount, pendingCount, createdAt }]`, 최신순 |
| GET | `/admin/communities/{id}` | `{ id, name, color, members[{ userId, name, profileImageUrl, role, status }], sharings[{ id, type, authorName, body, createdAt }] }` |
| GET | `/admin/users` | 전체 사용자 `[{ id, name, profileImageUrl, communities[], latestRequest, createdAt }]`, 가입 최신순 |
| GET | `/admin/users/{id}` | `{ user, communities[], requests[{ id, body, visibility, createdAt }] }` — **익명 기도제목도 준다** |
| GET | `/admin/activity?date=YYYY-MM-DD` | KST 하루치 활동 `{ date, notifications[{ userId, name, createdAt, readAt, body }], prayerLogs[{ forUserId, forName, byUserId, byName, createdAt }], sharings[{ id, authorId, name, type, communityNames, body, createdAt }] }`. `date`를 생략하면 오늘(KST). `notifications`는 기도 소식(`prayed_for_you`)만이다. `prayerLogs`는 **누가 누구를 위해 기도했는지도 준다**(사용자에게는 익명). `sharings`는 기도제목을 포함하며 `communityNames`는 공동체 이름을 쉼표로 이은 문자열, 기도제목은 `null` (2026-12-07) |
| POST | `/admin/notifications/test` | `{ userId, message }` → 해당 사용자 한 명의 앱 안 알림과 푸시 발송 작업. 활성 구독이 없으면 `409`, 성공은 `202 { notificationId, subscriptionCount }` |

- 기존 API의 권한 확인은 건드리지 않고 따로 둔다 — 기존 응답은 "나" 기준(내 역할 · 오늘 기도했는지)이라 관리자에게 맞지 않는다.
- `communities[]`의 승인 대기 방은 이름 뒤에 ` (대기)`가 붙는다.

#### PATCH /me — 이름 · 사진 주소 고치기

```json
{ "name": "김민수" }                                   // 204
{ "profileImageUrl": "https://….public.blob.vercel-storage.com/profiles/12-….jpg" }   // 204
```

- **보낸 칸만 바꾼다.** 둘 다 없으면 `400`.
- `name`: 앞뒤 공백은 자른다. 공백뿐 `400`, 50자 초과 `400`(`users.name VARCHAR(50)`).
- `profileImageUrl`: `https://*.public.blob.vercel-storage.com/…`(우리 Blob 스토어)만 받는다. 그 밖은 `400`.
  보통 직접 부르지 않고 아래 `POST /me/photo`가 부른다.
- **로그인할 때 Google 값으로 덮어쓰지 않는다** — 이름은 처음 가입할 때만 Google 값을 쓴다(D-3608).
  사진은 **직접 올린 적이 없을 때만** Google을 따라간다(로그인마다 갱신, D-3618).
- 프론트에서 `/api/v1/me`는 Next 라우트 핸들러(`app/api/v1/me/route.ts`)가 잡고 있어 rewrite가 닿지 않는다.
  PATCH도 그 핸들러가 쿠키 · `X-XSRF-TOKEN`을 실어 중계한다.

#### POST /me/photo — 프로필 사진 올리기 (Next 라우트 핸들러)

`multipart/form-data`의 `photo` 한 장(JPEG · PNG · WEBP, 1MB 이하). 브라우저가 미리 가운데를 잘라 400px JPEG로 줄여 보낸다.
`X-XSRF-TOKEN` 헤더가 `XSRF-TOKEN` 쿠키와 같아야 한다(`apiFetch`가 붙인다).

```json
{ "url": "https://….public.blob.vercel-storage.com/profiles/12-….jpg" }   // 200
```

- 로그인 확인(백엔드 `GET /me`) → Vercel Blob(Public 스토어)에 업로드 → 백엔드 `PATCH /me { profileImageUrl }` →
  예전에 직접 올린 사진 삭제. PATCH가 실패하면 방금 올린 파일을 지운다.
- 로컬 · 프리뷰는 `dev/profiles/…`, 운영은 `profiles/…`(`VERCEL_ENV`). 스토어는 하나다.
- 오류: CSRF 불일치 `403`, 미로그인 `401`, 파일 없음 · 형식 · 크기 `400`, Blob · 백엔드 실패 `502`.
  본문은 공통 규약과 같은 `{ "error": { "message" } }`.

#### GET /me/stats — 기간별 숫자

```json
{ "period": "week", "from": "2026-10-18", "to": "2026-10-20",
  "prayedPeople": 5, "prayedCount": 9, "sharings": 2 }
```

| `period` | 기간 (KST, 늘 오늘까지) |
|---|---|
| `today` | 오늘 |
| `week` | 이번 주 일요일부터(기도마니또와 같은 주, D-3602) |
| `month` | 이번 달 1일부터 |
| `days` + `days=N` | 오늘 포함 최근 N일 (1~365) |

- 없거나 모르는 `period`, 범위 밖 `days`는 `400`.
- `prayedPeople`: 기도한 **사람 수** — 같은 사람을 여러 날 해도 1. `prayedCount`: "기도했어요"를 **누른 횟수**(사람 × 날).
  `prayer_logs`에는 어느 기도제목을 보고 눌렀는지가 없어(사람 기준, D-303) "기도한 제목 수"는 없다.
- `sharings`: 내 나눔(`daily` · `scripture`) 수. 여러 방에 따로 올라간 같은 글(D-3507)은 종류 · 본문이 같으면 1개 —
  홈 소식(D-3604)과 같은 셈법. 기도제목은 세지 않는다.
- **기간을 하나만 받는다.** 화면이 "이번 주 기도 · 이번 달 나눔"처럼 섞으면 두 번 부른다(마이페이지가 그렇다).
  숫자마다 기간 파라미터를 따로 두면 조합만 늘어난다.

### Community — 확정 (D-1701~1708)
| 메서드 | 경로 | 하는 일 |
|---|---|---|
| GET | `/communities` | 내 공동체 목록 (승인 대기 중인 방 포함) — **구현됨** |
| POST | `/communities` | 생성 — 만든 사람이 곧 리더 — **구현됨** |
| GET | `/communities/{id}` | 대문 — 기도마니또 · 멤버 목록 — **구현됨** |
| POST | `/communities/{id}/partners` | 기도마니또 시작 (리더) — **구현됨** (D-3602) |
| PATCH | `/communities/{id}` | 이름 · 카드 색 · 커버 사진 (리더) — **구현됨** (D-3624 · D-3626) |
| POST | `/communities/{id}/leader` | 리더 넘기기 (리더) — **구현됨** (D-3626) |
| POST | `/communities/{id}/invite-code` | 초대 코드 재발급 (리더) |
| GET | `/invites/{code}` | **비로그인** — 방 이름만 미리 보기 — **구현됨** |
| POST | `/invites/{code}/requests` | 가입 신청 → `pending` — **구현됨** |
| POST | `/communities/{id}/members/{userId}/approve` | 승인 (리더) — **구현됨** |
| DELETE | `/communities/{id}/members/{userId}` | 거절 · 강퇴 · 내가 나가기 — **구현됨** |

> **거절·강퇴·나가기가 한 엔드포인트인 이유**: 셋 다 하는 일이 "그 `community_members` 행을
> 지운다"로 **동일하다.** `status`가 `pending`이면 거절, `active`면 강퇴로 읽힐 뿐이고,
> 나가기는 대상이 자기 자신인 경우다. 나누면 본문이 똑같은 핸들러가 셋이 된다.

### Pray — 확정 (D-1703~1706)

하단 탭 "기도하기"에 속한 것을 **접두사 `/pray` 하나로** 묶는다.

| 메서드 | 경로 | 하는 일 |
|---|---|---|
| GET | `/pray/room` | 중보기도실 카드 목록 (**정렬된 상태로** 내려온다) |
| GET | `/pray/summary` | 메인 최상단 카드 — 어제 받은 수 + 이번 주 기도마니또 |
| GET | `/pray/requests/me` | 내 기도제목 **이력** |
| POST | `/pray/requests/me` | 새 기도제목 — 이력에 쌓는다 |
| GET | `/pray/requests/{userId}` | 그 사람의 **최신** 기도제목 (상세 화면) |
| POST | `/pray/{userId}` | 그 사람을 위해 **기도했어요** |

> **이름이 둘로 갈리는 이유.** 이 도메인에는 성격이 다른 두 가지가 있다 —
> **기도제목**(사람이 쓴 내용, `sharings(type='prayer')`)과 **기도 행위**(한 사람이 다른
> 사람에게 한 일, `prayer_logs`)다. 테이블도 의미도 다르므로 `/pray/requests/...`와
> `/pray/{userId}`로 나눈다. 둘을 한 이름에 밀어 넣으면
> `/prayers/{userId}/pray` 같은, 같은 말이 두 뜻으로 겹치는 주소가 나온다.
>
> **`/pray/requests/me`가 컬렉션인 이유.** 본인은 자기 기도제목 **이력**을 본다(D-1706).
> 저장이 append-only라 목록이 실제로 쌓이므로 이 주소는 컬렉션이 맞고, 그래서
> **`POST`가 컬렉션에 하나 추가하는 정통 형태**가 된다. 작성 폼은 이 목록의 첫 항목을
> 채워 넣는다. 이력 화면 자체는 MVP에서 빼지만 **주소는 지금 맞게 잡아 둔다.**
>
> ⚠️ **`room` · `summary` · `requests`는 `{userId}` 자리의 예약어다.** Spring MVC는 리터럴
> 경로를 경로 변수보다 먼저 매칭하므로 동작에는 문제가 없지만, **이 셋과 겹치는 이름을
> 나중에 사용자 식별자로 쓸 수 없다.** `{userId}`는 숫자라 실제로 부딪힐 일은 없다.
>
> ⚠️ 초안의 `POST /prayers/{id}/pray`에서 `{id}`는 기도제목이었다. 기도의 단위가 **사람**이
> 됐으므로(`06_ERD.md`) `{userId}`로 바로잡는다. 어느 제목을 보고 눌렀는지는 기록하지 않는다.
>
> **기도마니또 전용 엔드포인트는 두지 않는다.** 초안의 `GET /prayers/partner`를 없앤다. 기도마니또는
> 화면 **두 곳**에 나오는데 둘의 값이 다르다 — 대문은 **그 방의** 짝(`GET /communities/{id}`의
> `prayerPartner`), 메인은 **내 모든 방의 짝 중 하나**(`GET /pray/summary`의 `partner`)다.
> 각자 그 화면의 응답에 실려 오므로 전용 경로가 따로 필요 없다.
> ⚠️ **둘을 같은 값으로 보고 한쪽을 지우면 안 된다.** 그러면 메인이 그릴 수 없게 된다.
> 기도마니또는 한 방향이다(D-3601) — 어디서든 "내가 맡은 사람"만 나오고 "나를 맡은 사람"은 어디에도 없다.
> 리더가 시작하기 전(D-3602)에는 양쪽 다 비어 있다.

### Sharing (나눔) — 확정 (D-3501~3507)
| 메서드 | 경로 | 하는 일 |
|---|---|---|
| POST | `/sharings` | 나눔 올리기 — 공동체 하나 이상 필수, 방마다 글이 따로 생긴다 |
| GET | `/sharings?communityId=` | 한 방의 나눔, 최신순 (공동체별로만 본다) |
| GET | `/sharings/feed` | 홈 "지금 공동체에서는" — 내 방 사람들의 최근 나눔 (D-3604, 기도제목 제외 D-3619) |
| GET | `/sharings/{id}` | 나눔 상세 |
| PATCH | `/sharings/{id}` | 본문 고치기 (작성자만) |
| DELETE | `/sharings/{id}` | 지우기 (작성자만) |

> 기도제목은 저장이 `sharings(type='prayer')`이지만 **경로는 `/pray` 아래에 둔다.** 테이블이
> 같다고 API까지 같을 이유는 없고, 기도는 Phase 2 · 나눔 전체는 Phase 3이다.

### Notification — 앱 안 알림·푸시 — **운영 iPhone 푸시 수신 확인, 최신 본문·읽음 시점은 재검증 전**
| 메서드 | 경로 | 하는 일 |
|---|---|---|
| GET | `/notifications` | 최근 30일, 최신순 50개 `{ notifications: [{ id, type, body, linkPath, read, createdAt }] }` |
| GET | `/notifications/unread-count` | 상단 벨 빨간 점 `{ count }` (같은 30일) |
| POST | `/notifications/{id}/read` | 하나 읽음. `204`. 남의 알림이면 `404` |
| POST | `/notifications/read-all` | 벨 시트를 닫을 때 기존 미읽음 **전체**를 읽고 최근 30일·50개 목록을 반환. `200` |
| GET | `/notifications/push-key` | 로그인한 사용자에게 VAPID 공개 키 `{ publicKey }`. 미설정이면 `503` |
| POST | `/notifications/subscriptions` | 현재 기기의 `{ endpoint, keys: { p256dh, auth } }` 등록 또는 계정 재연결. `204` |
| DELETE | `/notifications/subscriptions` | `{ endpoint }`로 **본인 기기만** 해제. `204` |

- `type`과 받는 사람:
  - `join_request`: 가입 신청 → 그 방 리더
  - `join_approved`: 승인 → 신청자
  - `new_sharing`: 새 나눔 → 고른 방들의 active 멤버. 작성자 제외, 겹치는 사람은 처음 겹친 방 하나. 링크는 그 방 글
  - `partners_started`: 기도마니또 시작 → 그 방 멤버(시작한 리더 제외)
  - `prayed_for_you`: "날 위해 n명이 기도하고 있어요"
  - `admin_test`: 관리자 시험 발송 → 지정한 사용자 한 명
- `prayed_for_you`는 자정 이후 벨 조회에서 먼저 만들 수 있다. KST 매일 06:00 배치는 그날 행이 없으면
  만들고, 아직 읽지 않은 행에만 푸시를 예약한다. 전날 기도자가 0명이면 만들지 않는다(D-1705).
- 벨을 열 때는 `GET /notifications`로 조회만 하고, 닫을 때 `read-all`로 날짜·50개 제한 없이 그 사용자의 기존 미읽음을 모두 읽는다. 푸시 본문은 앱 안 알림의 `body`와 같다. 푸시 발송 실패는
  앱 안 알림을 지우지 않는다. 30일이 지난 알림은 삭제하지 않고 목록·점에서만 뺀다.
- 관리자 시험 API는 서버에서 관리자 권한을 확인하고, 메시지는 앞뒤 공백을 제거한 뒤 1~120자만 받는다.
  `202`는 발송 작업을 저장했다는 뜻이며 휴대폰에 표시됐다는 뜻은 아니다.

### 초기 테스터 피드백 — 나눔 댓글·반응 계획안 (D-3630)

현재 구현 API는 위 표와 아래 Sharing 절이 기준이다. **이 절의 방별 댓글·반응 초안은 2026-11-18 단일 글·글 단위 대화 결정으로 대체됐다. 구현하지 않는다.** 새 계약의 권한·저장 단위는 `12_PRAYER_FIRST_REDESIGN.md`를 따른다. 아래 표는 당시 초안 기록이다.

| 메서드 | 경로 | 계획한 동작 |
|---|---|---|
| GET | `/sharings/{id}/comments?communityId=` | 해당 방의 댓글, 오래된 순. active 멤버만. `{ "comments": [...] }` |
| POST | `/sharings/{id}/comments` | `{ "communityId": 3, "body": "..." }`로 작성. `201` |
| DELETE | `/sharings/{id}/comments/{commentId}` | 작성자 본인 댓글 삭제. `204` |
| GET | `/sharings/{id}/reactions?communityId=` | `{ "counts": [{ "key": "warm", "count": 2 }], "myKey": "warm" }` |
| PUT | `/sharings/{id}/reaction` | `{ "communityId": 3, "key": "warm" }`로 내 반응 선택·교체. `204` |
| DELETE | `/sharings/{id}/reaction?communityId=` | 내 반응 취소. `204` |

- 댓글·반응은 `type='prayer'`에 적용하지 않는다. 요청의 `communityId`는 그 글의 `sharing_communities` 연결과 현재 사용자의 active 가입을 **둘 다** 확인한다. 다른 방·pending·비멤버·기도제목은 `404`; 볼 수 있는 남의 댓글 삭제는 `403`. 본문은 공백 금지·최대 500자, 반응 키는 `hi | warm | tears | together`만 허용한다. 댓글·반응 알림은 이번 범위에 넣지 않는다.
- 과거 한 글이 여러 방에 연결된 행도 있으므로 댓글·반응은 `(sharing_id, community_id)`별로 분리한다. 글을 볼 수 있는 작성자라도 현재 active 멤버가 아니면 그 방의 댓글·반응은 볼 수 없다. 초대 복사 안내는 브라우저 동작만 바뀌므로 API 추가가 없다.

---

## 확정된 스키마

### GET /api/v1/bible/{book}/{chapter}

성경 한 장을 읽는다. 프론트엔드가 현재 Next 라우트 핸들러로 구현해 쓰고 있으며
(`apps/frontend/src/app/api/v1/bible/[book]/[chapter]/route.ts`), 백엔드는 **이 응답 형태를
그대로** 구현하면 된다. 그러면 프론트는 `NEXT_PUBLIC_BIBLE_API_BASE_URL` 하나만 바꾸면 전환된다.

**Path 파라미터**

| 이름 | 타입 | 설명 |
|---|---|---|
| `book` | string | 권 약어. `books.abbreviation`. 예: `gn`, `ps`, `1co`, `re` |
| `chapter` | int | 장 번호. 1부터 `books.total_chapters`까지 |

**200 응답** — 필드는 모두 camelCase (DB는 snake_case, 변환은 경계에서)

```json
{
  "book": {
    "abbrev": "gn",
    "name": "창세기",
    "order": 1,
    "totalChapters": 50
  },
  "chapterNum": 3,
  "verses": [
    { "verseNum": 1, "text": "그런데 뱀은 여호와 하나님이 지으신 들짐승 중에 가장 간교하니라 ..." },
    { "verseNum": 2, "text": "여자가 뱀에게 말하되 동산 나무의 열매를 우리가 먹을 수 있으나" }
  ]
}
```

| 필드 | DB 대응 |
|---|---|
| `book.abbrev` | `books.abbreviation` |
| `book.name` | `books.name` (한글 권 이름) |
| `book.order` | `books.canonical_order` (정경 순서 1~66) |
| `book.totalChapters` | `books.total_chapters` |
| `chapterNum` | `chapters.chapter_num` |
| `verses[].verseNum` | `verses.verse_num` |
| `verses[].endVerseNum` | `verses.end_verse_num` (없으면 필드 자체를 생략) |
| `verses[].text` | `verses.text` |

**번역본** — 개역개정. 아래 두 가지는 손상이 아니라 정본의 표기이므로 클라이언트가 감당해야 한다.

**1) 절 번호는 장 안에서 1..N으로 이어지지 않는다.** 배열 인덱스로 번호를 유도하면 안 된다.
개역개정은 사도행전 24장에서 6하반~8상반을 들어내어 **7절이 존재하지 않는다**(6절 본문이
`(6하반-8상반 없음)`이라고 직접 밝힌다). 전 성경에서 이 한 곳뿐이지만, 인덱스로 계산하면
그 장의 번호가 통째로 밀린다.

```json
{ "verseNum": 6, "text": "그가 또 성전을 더럽게 하려 하므로 우리가 잡았사오니 (6하반-8상반 없음)" },
{ "verseNum": 8, "text": "당신이 친히 그를 심문하시면 우리가 고발하는 이 모든 일을 아실 수 있나이다 하니" }
```

**2) 여러 절이 한 단락으로 묶인 곳이 11군데 있다.** 이때만 `endVerseNum`이 붙는다.
화면에는 `18-19`로 보여준다 — 시작 번호만 찍으면 다음이 20이라 절이 빠진 것처럼 읽힌다.
식별자(`toVerseId`)는 시작 번호로 만든다.

```json
{ "verseNum": 18, "endVerseNum": 19, "text": "여호와께서 보시기에 정직하고 선량한 일을 행하라 ..." }
```

해당 위치: 신 6:18-19, 신 15:4-5, 신 30:9-10, 대상 16:12-13, 시 92:1-3, 시 105:5-6,
렘 32:3-5, 렘 33:10-11, 겔 24:4-5, 행 15:25-26, 롬 9:1-2.

또한 사본상 생략된 절 13곳(마 17:21, 18:11, 23:14 / 막 9:44, 9:46, 11:26, 15:28 /
눅 17:36, 23:17 / 행 8:37, 15:34, 28:29 / 롬 16:24)은 번호를 유지한 채 `text`가 `(없음)`이다.
빈 문자열이 아니라 실제 본문이므로 그대로 렌더한다.

**404 응답** — 없는 권이거나 장 번호가 범위 밖일 때

```json
{ "error": { "code": "NOT_FOUND", "message": "없는 권 또는 장입니다." } }
```

**캐시 헤더**

```
Cache-Control: public, max-age=86400, stale-while-revalidate=31536000
```

`immutable`을 쓰지 않는다. 불변인 것은 성경 본문이지 우리가 저장한 데이터가 아니다.
실제로 원본을 통째로 갈아엎은 적이 있다 — 이전 개역한글 소스는 27개 권에서 장 끝 절이 잘려
155절이 없었고, 욥기는 36장이 통째로 빠져 그 뒤 장 번호가 하나씩 밀려 있었다.
URL이 배포마다 동일하므로 `immutable`이면 이미 읽은 클라이언트에 수정본이 최대 1년간
도달하지 못한다. 그 사이 사용자는 잘못된 장 번호를 계속 본다. SWR은 성능은 동일하면서
24시간 내에 자가 치유된다.

**호출 패턴** — 리더는 장이 끝나갈 때 다음 장을 미리 부른다(연속 스크롤). 첫 장은 서버 렌더로
내려가므로 이 엔드포인트를 타지 않는다.

---

### Community

#### GET /communities — 내 공동체 목록

각 줄은 **이름 + 인원 수만**이다(D-1002). "새 나눔 3건" 같은 지표는 데이터가 쌓인 뒤에야
의미가 생기고 지금 붙이면 전부 0이다. 배지를 얹을 자리는 남겨 둔다.

```json
{
  "communities": [
    { "id": 3, "name": "2026-2기 수요 새가족반", "status": "active",
      "color": "mint", "coverImageUrl": "https://….public.blob.vercel-storage.com/communities/3-x.jpg",
      "memberCount": 12, "role": "leader", "pendingCount": 2 },
    { "id": 7, "name": "푸른교회 수도권지부", "status": "pending" }
  ]
}
```

- **`status: "pending"`인 방도 준다.** 신청한 사실이 안 보이면 사용자는 신청이 안 된 줄 알고
  또 신청한다. 다만 그 줄에는 **`memberCount`를 주지 않는다** — 인원 수도 방의 내용이고,
  `pending`은 아무것도 못 본다(D-1707). 이름은 이미 초대 페이지에서 본 것이라 무방하다.
- `memberCount`는 **`active` 멤버만** 센다.
- `role` · `pendingCount`는 리더에게만 나간다. 멤버에게는 필드 자체가 없다.
- `color` · `coverImageUrl`(카드 꾸미기, D-3624)은 `active`에게만. `color`는
  `yellow | mint | pink | green | blue | purple`, `coverImageUrl`은 올리기 전엔 `null`.

#### POST /communities — 생성

```json
// 요청. color는 선택 — 없으면 yellow (D-3624)
{ "name": "만나 개발팀", "color": "mint" }

// 201
{ "id": 12, "name": "만나 개발팀", "inviteCode": "k7mQ2xR9tB" }
```

⚠️ **만든 사람의 `community_members` 행은 `status='active'`, `role='leader'`를 명시적으로
넣는다.** `status`의 DEFAULT가 `'pending'`이라 그대로 두면 **생성자가 자기 방에 승인 대기로
갇힌다.** 승인해 줄 리더가 그 자신이므로 빠져나올 수 없다.

#### GET /communities/{id} — 대문

```json
{
  "id": 3,
  "name": "2026-2기 수요 새가족반",
  "color": "mint",
  "coverImageUrl": null,
  "myUserId": 5,
  "myRole": "leader",
  "inviteCode": "k7mQ2xR9tB",
  "prayerPartner": { "userId": 12, "name": "김현정", "profileImageUrl": null },
  "partnersStarted": true,
  "members": [
    { "userId": 12, "name": "김현정", "profileImageUrl": null, "role": "member" }
  ],
  "pendingMembers": [
    { "userId": 20, "name": "이수진" }
  ]
}
```

- `myUserId`: 나가기 버튼이 `DELETE .../members/{myUserId}`로 쓴다.
- **`pendingMembers`는 리더에게만.** 멤버 응답에는 필드가 아예 없다.
- `inviteCode`는 active 멤버 모두에게 간다 — 초대는 누구나, 승인은 리더만(D-3628).
- `prayerPartner`는 **이 방의** 짝이다. 메인의 기도마니또(`GET /pray/summary`)은 내 모든 방의 짝
  중 하나라 값이 다르다 — 같은 것으로 보고 한쪽을 지우면 안 된다.
  **이 방에서 내가 맡은 사람**이다(D-3601). 리더가 시작하기 전, 이번 주 중간에 들어온 경우,
  맡은 사람이 주 중간에 나간 경우에는 `null`이고, 화면은 그 상태를 감당해야 한다.
  카드는 사진 · 이름이고 누르면 `/prayer?u={userId}`로 간다(D-3622). 기도제목이 없어도 기도실에서
  기도할 수 있으므로 예전의 `hasRequest`는 뺐다.
- `partnersStarted`: 리더가 기도마니또를 시작했는지. 리더 화면의 "기도마니또 시작하기" 버튼을 숨기는 데 쓴다.
- **읽을 때 이번 주 기도마니또를 만든다**(D-3603). 시작한 방에 이번 주 행이 없으면 이 호출 ·
  `GET /pray/room` · `GET /pray/summary` 중 처음 오는 쪽이 만든다. 그래서 GET이지만 쓰기 트랜잭션이다.
- **신청 시각(`requestedAt`)을 주지 않는다.** `community_members`에 있는 시각 컬럼은
  `joined_at`인데 `pending` 행은 아직 합류하지 않아 의미가 어긋나고, MVP의 승인 화면은
  이름만 있으면 된다. 필요해지면 컬럼을 제대로 만들고 그때 넣는다.
- **내가 이 방의 `pending`이면 `404`.** 403이 아닌 이유는 공통 규약에 있다.
- 공지사항·갤러리는 없다(D-1003). 갤러리는 오브젝트 스토리지가 새로 필요하다.

#### POST /communities/{id}/partners — 기도마니또 시작 (리더)

본문 없음. `204`. 그 순간의 active 멤버 전원을 섞어 원형(A→B→C→…→A)으로 잇는다(D-3601).

- 리더가 아니면 `403`. 이미 시작했으면 `409`. active 멤버가 2명 미만이면 `400`.
- 첫 주는 **그 주 토요일까지**다. `week_start`는 그 주 일요일(KST)이라, 수요일에 시작해도 첫 주의
  `week_start`는 그 주 일요일이다. 이후 매주 일요일에 새로 섞는다(D-3603, 읽을 때 생성).
- 주 중간에 들어온 사람은 다음 일요일부터 배정된다.
- 2명이면 서로 맡는다. 홀수여도 모두가 정확히 한 명을 맡고 한 명에게 맡겨진다.

#### PATCH /communities/{id} — 이름 · 카드 꾸미기 (리더) ✅ D-3624 · D-3626

```json
{ "name": "청년부 1팀", "color": "green", "coverImageUrl": "https://….public.blob.vercel-storage.com/communities/3-x.jpg" }
```

- **보낸 칸만 바꾼다**(`PATCH /me`와 같은 규칙). 다 없으면 `400`. `204`.
- `name`은 앞뒤 공백을 자르고 저장한다. 공백뿐이거나 100자를 넘으면 `400`.
- `color`는 프리셋 6개만(DB CHECK와 같다), 아니면 `400`. 리더가 아니면 `403`.
- `coverImageUrl`은 **우리 Vercel Blob 주소만** 받는다(`ProfilePhoto.isUploaded`) — 아무 주소나 받으면 멤버
  화면에 임의 이미지를 띄울 수 있다. 실제 업로드는 프론트 `POST /api/v1/community-cover`(multipart
  `communityId` + `photo`)가 한다: 리더 확인 → Blob 업로드 → 이 PATCH → 예전 사진 삭제.
  ⚠️ 그 라우트가 `/communities/{id}/cover`가 아닌 이유: `/api/v1/communities/:path*` rewrite가 동적 라우트보다
  먼저 걸려 백엔드로 가 버린다.
- 계층은 이름 문자열로만 표현한다(`06_ERD.md`).

#### POST /communities/{id}/leader — 리더 넘기기 (리더) ✅ D-3626

```json
{ "userId": 12 }
```

- 나는 `member`, 받은 사람은 `leader`가 된다. 한 트랜잭션이라 방마다 리더 한 명은 그대로다. `204`.
- 리더가 아니면 `403`. 나 자신이면 `400`. 받는 사람이 이 방의 active 멤버가 아니면(승인 대기 포함) `404`.
- 넘긴 뒤에는 멤버라 나갈 수 있다(`DELETE .../members/{내 id}`).

#### POST /communities/{id}/invite-code — 재발급 (리더)

```json
// 204 아님. 새 코드를 바로 써야 하므로 돌려준다.
{ "inviteCode": "p3Wn8kL5vC" }
```

**이전 코드는 즉시 무효**가 된다. 만료는 두지 않고 재발급만 한다(D-1708) — 승인이 있어서
코드가 새도 피해가 "가입 신청이 하나 뜬다"로 줄기 때문이다.

#### GET /invites/{code} — **비로그인**

```json
{ "communityName": "2026-2기 수요 새가족반" }
```

- **방 이름만 준다.** 어디 들어가는지 모른 채 로그인을 요구하면 이탈하므로 먼저 보여주되
  (D-1005), 그 이상은 로그인 전에 노출할 것이 아니다. 인원 수도 주지 않는다.
- 없는 코드이거나 재발급으로 무효가 된 코드면 `404`.
- **로그인했고 이미 그 방 사람이면** 상태가 붙는다 — 화면이 `active`는 대문으로 보내고
  `pending`은 "승인 대기 중"을 보여 준다. `communityId`는 `active`에게만 준다.
  ```json
  { "communityName": "2026-2기 수요 새가족반", "myStatus": "active", "communityId": 3 }
  ```

#### POST /invites/{code}/requests — 가입 신청

```json
// 201
{ "communityId": 3, "status": "pending" }
```

- **자동 가입이 아니다.** 로그인 복귀 후 버튼을 한 번 더 누르게 한다(D-1005) — 잘못 누른
  링크를 되돌릴 수 없기 때문이다.
- 이미 `pending`이거나 `active`면 `409`.

#### POST /communities/{id}/members/{userId}/approve — 승인 (리더)

`204`. 대상이 `pending`이 아니면 `409`.

승인 결과는 앱 안 알림으로 저장하고, 허용한 기기에는 푸시 발송 작업도 만든다. 신청은 리더에게,
승인은 신청자에게 간다(D-3627, D-3629). 운영 실수신은 아직 검증 전이다.

#### DELETE /communities/{id}/members/{userId} — 거절 · 강퇴 · 나가기

`204`. 호출할 수 있는 사람은 **리더**이거나 **자기 자신**뿐이고, 그 외에는 `403`.

⚠️ **마지막 리더는 나갈 수 없다 — `409`.** 리더가 없는 방에는 승인할 사람이 없어 아무도 새로
들어오지 못한다. 리더가 방을 떠나려면 먼저 리더를 넘기거나(`POST /communities/{id}/leader`, D-3626)
아래 삭제를 쓴다(D-3621).

강퇴되거나 나간 사람이 그 방에 올린 나눔은 **남는다**. 다시 들어오려면 초대 링크로 신청하고 승인을 받는다.

#### DELETE /communities/{id} — 공동체 삭제 (리더)

`204`. 리더가 아니면 `403`, 없는 방은 `404`. 멤버가 남아 있어도 지울 수 있다.
멤버 · 기도마니또 · 그 방의 나눔이 함께 지워진다. 방마다 글이 따로라(D-3507) 다른 방의 나눔은 그대로다.
기도제목은 방과 엮이지 않아(D-3401) 남는다.

---

### Pray

#### 누가 누구를 볼 수 있는가 (모든 `/pray` 응답의 전제)

두 층으로 갈린다. **섞으면 안 된다.**

1. **사람이 보이는 조건** — 나와 **`active`로 같은 공동체에 속한** 사람. `pending`인 쪽이
   있으면 어느 방향으로도 보이지 않는다.
2. **그 사람의 기도제목이 보이는 조건** — 1을 만족하면 그 사람의 **최신 공개(`public`)
   기도제목** 하나. 어느 방에 올렸는지는 묻지 않는다.

**기도제목은 공동체와 엮지 않는다**(D-3401, 2026-10-04). 기도제목은 어느 방에 거는 글이 아니라
그 사람의 것이라 `sharing_communities`에 쓰지 않는다. 누가 보는지는 **조회 시점의** 1번 규칙이
정한다 — 나중에 같은 방에 들어온 사람도 이전에 올린 최신 기도제목을 본다. 익명 기도제목(D-906)이
열리면 공동체 바깥으로도 흘러가므로, 작성 자체는 공동체가 없어도 된다.
~~그 사람이 나와 공유하는 공동체에 올린 것만 보인다~~ → D-3401로 폐기.

**"오늘"·"어제"는 KST(`Asia/Seoul`)다**(D-3402). 아래 SQL의 `CURRENT_DATE`는 설명용이고,
구현은 서버가 KST 날짜를 계산해 파라미터로 넘긴다 — DB 세션 타임존(Railway는 UTC)을 따르면
아침 9시에 날이 바뀐다. 응답의 시각(`createdAt`)도 `+09:00`으로 내린다.

기도제목이 하나도 안 보이는 사람도 **카드는 만든다**(D-903). 조용한 사람이 기도에서 배제되면
안 되고, 그 빈 카드가 곧 작성 유도의 자리다.

⚠️ **나 자신은 넣지 않는다.** 중보기도는 남을 위한 것이고, `POST /pray/{userId}`가 자기
자신이면 `400`이라 **카드는 보이는데 버튼이 안 눌리는 상태**가 된다. 내 기도제목은
`/pray/requests/me`가 따로 있다.

#### GET /pray/room — 중보기도실

화면이 **구획 셋**으로 나뉘므로 응답도 그렇게 준다. 평평한 배열 하나를 정렬만 해서 주면
**클라이언트가 "이 사람이 기도마니또인가"를 다시 판정해 경계를 계산해야 한다** — 서버가 이미 아는
규칙을 두 곳에 두게 된다.

```json
{
  "partners": [
    {
      "userId": 12,
      "name": "김현정",
      "profileImageUrl": null,
      "communities": [ { "id": 3, "name": "2026-2기 수요 새가족반" } ],
      "partnerIn": [ { "id": 3, "name": "2026-2기 수요 새가족반" } ],
      "request": {
        "body": "1. 나의 한정적인 생각으로...\n2. 나를 둘러싼 공동체와...",
        "createdAt": "2026-08-27T09:14:00Z",
        "daysAgo": 4
      },
      "prayedByMeToday": false
    }
  ],
  "members": [
    {
      "userId": 20, "name": "이수진",
      "communities": [ { "id": 3, "name": "2026-2기 수요 새가족반" } ],
      "request": null,
      "prayedByMeToday": true
    }
  ]
}
```

| 구획 | 필드 | 무엇 |
|---|---|---|
| 상 | `partners` | 이번 주 기도마니또 = 내가 맡은 사람(D-3601). 공동체마다 한 명이라 **모임이 3개면 최대 3명** |
| 중 | `members` | 볼 수 있는 나머지 사람 — **기도마니또는 뺀다** |
| 하 | (없음) | 익명 기도제목. **MVP 제외**(D-906) |

- ⚠️ **`members`에서 기도마니또를 반드시 뺀다.** 안 빼면 같은 사람이 두 구획에 나온다.
- ⚠️ **익명 구획은 필드 자체를 만들지 않는다.** 지금 넣으면 항상 빈 배열이고, 붙일 때는
  `visibility='anonymous'` 조회 규칙이 새로 필요해 어차피 설계가 따로 온다(D-906).
  나중에 `anonymous` 필드를 **더하는** 것은 기존 클라이언트를 깨지 않는다.
- ⚠️ **`partners`는 빈 배열일 수 있다** — 리더가 아직 시작하지 않았거나(D-3602) 이번 주 중간에
  들어왔다. 화면은 그 구획을 **통째로 숨겨야** 한다 — 제목만 덩그러니 남으면 안 된다.
- 맡은 사람이 주 중간에 방을 나가면 `partners`에서 빠진다(active 멤버만 본다).
- 이 호출이 이번 주 기도마니또를 만들 수 있다(D-3603, 읽을 때 생성) — `GET /communities/{id}` 참고.
- `partnerIn`은 `partners`에만 있다. 한 사람이 두 방에서 모두 내 짝일 수 있어 배열이다.
- **사람 단위로 합친다**(D-905). 여러 방에 걸쳐도 카드는 하나이고 `communities`가 여럿이 된다.
- **구획 안에서 방으로 다시 나누지 않는다**(D-904). 시안(`Pray Page.png`)의 공동체별 목록은
  이 결정 이전 것이다.
- `request: null` = 기도제목이 없거나 내게 보이는 것이 없는 사람. **기도는 누를 수 있다.**
- `daysAgo`는 서버가 계산해 넣는다 — 클라이언트 시계를 믿지 않는다.
- **페이징 없다.** MVP 규모에서 수십 명이고, 정렬 기준이 서버 계산이라 커서를 얹으면
  설계가 커진다. 필요해지면 그때 붙인다.

**정렬은 구획 안에서만 적용한다** (D-1703 → D-1907 → D-1908 → **D-1909에서 현재 형태로**)

```sql
ORDER BY
  prayed_today_by_me ASC,              -- 1. 오늘 내가 아직 안 한 사람 먼저
  latest_request_at DESC NULLS LAST,   -- 2. 기도제목이 최신인 사람 먼저
  last_prayed_by_me ASC NULLS FIRST,   -- 3. 내가 오래 안 한 사람 먼저
  u.id ASC                             -- 4. 동점은 언제나 같은 순서로
```

**키마다 주어가 다르다.** 1·3은 나, 2·4는 그 사람이다.

```sql
-- 1. prayed_today_by_me: 오늘 내가 이 사람을 위해 기도했나. 목록을 크게 둘로 가른다.
EXISTS (SELECT 1 FROM prayer_logs
        WHERE pray_by = :me AND prayed_for_user_id = u.id AND prayed_on = CURRENT_DATE)

-- 2. latest_request_at: 응답의 request.createdAt과 같은 값이라 새로 계산할 것이 없다.
--    TIMESTAMPTZ(초 단위)라 동점이 사실상 없다 — 기도제목이 있는 사람은 여기서 다 갈린다.
--    그 사람의 최신 public 기도제목(D-3401 — 방 조인 없음).

-- 3. last_prayed_by_me: 내가 이 사람에게 마지막으로 기도한 날. NULL이면 한 번도 안 했다.
SELECT max(prayed_on) FROM prayer_logs
WHERE pray_by = :me AND prayed_for_user_id = u.id
```

- **3번이 `recent_received`(그 사람이 모두에게서 받은 수)를 대체했다** (D-1908).
  받은 수는 전원에게 **같은 순서**를 줘서, 모두가 같은 사람을 맨 위에서 보고 거기에 기도가
  몰렸다가 다음 사람으로 옮겨 가는 쏠림을 만든다. 내 기준으로 바꾸면 목록이 사람마다 달라지고,
  각자가 자기가 소홀했던 사람을 챙기는 것의 합이 오히려 더 고르게 퍼진다.
  덤으로 **"최근 7일"이라는 근거 없는 숫자가 사라졌다** — `max(prayed_on)`은 창을 안 쓴다.
- **2번은 `TIMESTAMPTZ`라 거의 다 갈린다.** 그래서 3번은 실질적으로 **기도제목이 없는
  사람들끼리의 순서**를 정한다. D-903이 지켜지는 자리가 거기다 — 조용한 사람도 내가 오래
  안 챙겼으면 그 무리의 맨 위로 올라온다. 3번을 빼고 `u.id`로만 두면 그 무리의 순서가
  영구히 고정돼, D-1703이 이름순을 반려한 것과 같은 함정에 빠진다.
- **3번의 `prayed_on`은 `DATE`라 같은 날이면 동점이다.** 4번이 그것을 받는다.
- 이름순을 쓰지 않는 이유: 앞사람만 계속 기도받아 "모두가 공평히 기도받는다"(D-303)가 무너진다.
  **최신순은 이름순과 다르다** — 고정이 아니라 업데이트하면 올라가므로 순환한다.
- ⚠️ **오늘 기도한 뒤 그 사람이 기도제목을 바꿔도 1순위는 안 풀린다** (D-1910). 하루 한 번이
  `prayer_logs`의 UNIQUE 제약이고, 체크의 뜻은 "이 글을 읽었다"가 아니라 "오늘 이 사람을 위해
  기도했다"이다 — 단위가 사람이라(D-303) 제목이 바뀌어도 그 사실은 변하지 않는다.
  그날 안에 올라온 급한 기도제목을 알리는 일은 **알림 도메인(Phase 3)**의 몫이지 정렬의 몫이 아니다.
- ⚠️ **마지막 키가 없으면 안 된다.** 앞 순위가 같은 사람이 흔한데, 타이브레이커가 없으면
  같은 조건에서도 요청마다 순서가 뒤집힌다.
- ⚠️ **기도마니또는 정렬 키가 아니라 구획이다.** `ORDER BY`에 "기도마니또인가"를 넣어 한 목록의 맨 위로
  올리는 방법도 있지만, 그러면 클라이언트가 어디까지가 기도마니또인지 알 수 없어 제목을 못 붙인다.
- **인덱스가 하나 필요하다**: `idx_prayer_logs_by_me(pray_by, prayed_for_user_id, prayed_on)`.
  1번과 3번이 둘 다 `pray_by = :me`로 시작하는데, 기존 `idx_prayer_logs_target_day`는
  "받는 사람" 기준이라 그 필터를 못 탄다.

**⚠️ 순서 고정은 클라이언트가 한다 (서버는 무상태)**
서버는 부를 때마다 위 규칙으로 새로 정렬한다. 그런데 **"기도했어요"를 누르면 그 사람의
1순위 키가 뒤집혀** 목록으로 돌아왔을 때 방금 기도한 사람이 아래로 사라진다. 무엇을 했는지
확인할 수 없고 스크롤 위치도 의미를 잃는다 — 성경 리더의 스크롤 튐(D-1101~1105)과 같은
종류의 문제다.

- 목록에 처음 들어올 때 받은 **`userId` 순서를 구획별로 sessionStorage에 둔다.** 사람 상세를
  갔다 돌아오면 그 순서를 그대로 쓴다. 구획 사이를 옮겨 다니는 사람은 없으므로 구획마다
  독립적으로 고정하면 된다.
- **다른 탭(성경·공동체·홈)에 갔다가 기도실로 다시 들어오면 버리고 새로 부른다.**
  탭 단위 수명이 "이번에 기도하는 흐름"과 정확히 맞는다 — 쿠키가 아니라 sessionStorage인
  이유도 D-1506과 같다.
- **순서는 고정이어도 카드 표시는 갱신한다.** `prayedByMeToday`가 그것을 위해 있다.

#### GET /pray/requests/{userId} — 상세 화면

```json
{
  "userId": 12,
  "name": "김현정",
  "profileImageUrl": null,
  "communities": [ { "id": 3, "name": "2026-2기 수요 새가족반" } ],
  "request": { "body": "1. ...", "createdAt": "2026-08-27T18:14:00+09:00", "daysAgo": 4 },
  "prayedByMeToday": false
}
```

목록의 항목 하나와 같은 모양이다(`partnerIn`만 없다 — 상세 화면이 사진을 쓰므로 `profileImageUrl`은 있다). 목록을 들고 들어가면 이 호출이 필요 없지만, **링크로 바로
들어오거나 새로고침하면 필요하다.** 볼 수 없는 사람이면 `404`.

#### POST /pray/{userId} — "기도했어요"

`204`.

- `prayer_logs`에 `(prayed_for_user_id, pray_by, prayed_on=오늘)`을 넣는다.
  `UNIQUE` 제약이 있어 **두 번 눌러도 하나다 — 멱등하다.** 중복은 에러가 아니라 성공으로 받는다.
- 자기 자신이면 `400`(자기참조 금지 제약). 볼 수 없는 사람이면 `404`.
- **어느 기도제목을 보고 눌렀는지 기록하지 않는다.** 기도의 단위가 제목이 아니라 사람이라
  `prayer_logs`에 `sharing_id`가 아예 없다.
- ⚠️ **응답에 카운트를 돌려주지 않는다.** 카운트는 어제 기준이라(D-901) 오늘 누른 것이 오늘
  보이는 숫자를 바꾸지 않는다. **돌려줄 새 숫자가 없다.**
- 상세 화면의 "취소하기"는 **그냥 뒤로 가기**다. 기록을 지우는 것이 아니므로 대응하는
  `DELETE`가 없다.

#### GET /pray/summary — 메인 최상단

메인의 "사랑으로 나누세요" 카드 **두 줄을 한 번에** 준다 — 어제 받은 수와 이번 주 기도마니또.
호출을 나누면 한 카드를 그리는 데 두 번을 부른다.

```json
{
  "yesterdayCount": 5,
  "partner": { "userId": 12, "name": "현솔", "communityName": "2026-2기 수요 새가족반" },
  "partnerTotal": 3
}
```

```sql
SELECT count(*) FROM prayer_logs
 WHERE prayed_for_user_id = :me AND prayed_on = CURRENT_DATE - 1;
```

- **0이면 "0명이 기도했어요"를 쓰지 않는다**(D-1705). 0은 틀린 숫자가 아니라 *"어제의 기도로
  오늘을 산다"*가 성립하지 않는 상태이고, 앱 밖의 기도까지 세는 숫자도 아니다.
  그 자리를 **기도 유도로 바꾼다** — 받은 것이 없을 때 주는 쪽으로 돌리는 것이 중보기도의
  취지와 맞고, 실제로 0을 깨는 유일한 경로다(내가 누르면 상대에게 앱을 열 이유가 생긴다).
- **유도 문구("나의 기도가 필요한 곳이 있어요")는 API가 관여하지 않는다.** 고정 텍스트 +
  중보기도실 링크다. 특정인을 지목해 내려주면 "누구를 고를 것인가" 규칙이 서버에 하나 더
  생기는데, 그 규칙은 이미 `/pray/room`의 구획과 정렬에 있다. **같은 규칙을 두 곳에 두지 않는다.**
- 기도한 사람은 익명이라 이름을 주지 않는다(D-902). `pray_by`는 저장하되 노출하지 않는다.

**`partner` — 기도마니또가 여럿일 때 누구를 보여주나**

기도마니또는 공동체마다 한 명이라 모임이 3개면 3명이다. 메인에는 **오늘 내가 아직 기도하지 않은
사람** 하나를 보여준다. 동점이면 `/pray/room`의 2·3순위(적게 받은 순 → `id` 순)로 가른다.
**모두 기도했어도 이름을 그대로 보여준다** — `/pray/room` 맨 위 구획의 첫 사람이다(사용자 결정, 2026-10-16).

- **랜덤으로 고르지 않는다.** 새로고침마다 이름이 바뀌면 *"이번주 기도마니또"* 이라는 말 자체가
  거짓이 된다. 이 규칙은 바뀌긴 하되 **바뀌는 데 이유가 있다** — 내가 기도했기 때문이다.
  D-1705에서 랜덤 문구를 반려한 것과 같은 판단이다.
- 눌러 들어가면 **그 사람의 기도 상세**(`/prayer/{userId}`)로 간다(사용자 결정, 2026-10-16). ~~중보기도실 목록으로
  보낸다~~ — 짝 이름을 보고 누른 사람은 그 사람의 기도제목을 보러 온 것이다.

| 응답 | 뜻 | 화면 |
|---|---|---|
| `partner: null` (`partnerTotal: 0`) | 기도마니또가 없다 — 리더가 아직 시작 안 함(D-3602) 등 | 기도마니또 줄을 통째로 숨긴다 |
| `partner: {...}` | 기도마니또가 있다 | "이번주 기도마니또는 ○○님이에요" → `/prayer/{userId}` |

~~`partner: null`, `partnerTotal: 3` = 모두 기도함 → "모두를 위해 기도했어요"~~ — 없앴다(2026-10-16).
이제 `partner`가 null이면 곧 짝이 없는 것이다. `partnerTotal`은 맡은 사람 수로 남겨 두지만 화면은 읽지 않는다.

⚠️ **가입 첫날은 `yesterdayCount: 0` + `partnerTotal: 0`이다.** 카드의 두 줄이 다 비는 유일한
상태이고, 실제로 모든 신규 사용자가 여기서 시작한다. 화면은 이 경우를 반드시 감당해야 한다.

#### GET /pray/requests/me — 내 기도제목 이력

```json
{
  "requests": [
    { "id": 88, "body": "1. ...", "visibility": "public", "createdAt": "2026-08-27T18:14:00+09:00" }
  ]
}
```

`visibility`는 이력 화면이 공개/비공개 **태그**로만 쓴다(D-3609). 비공개 작성이 막혀 있어(D-3403) 당분간 모두 `public`.

최신순. 이력 화면(`/prayer/requests` — 한때 마이페이지로 합쳤다가(D-3609) 2026-12-07 되돌렸다)이 `createdAt` 앞 10자를 날짜로 쓴다 —
`+09:00`이라 그대로 KST 날짜다. 공동체는 없다(D-3401).

#### POST /pray/requests/me — 기도제목 업데이트

```json
// 요청
{ "body": "1. ...\n2. ..." }

// 201
{ "id": 91, "body": "1. ...", "createdAt": "2026-08-31T11:10:00+09:00" }
```

- **"수정"이 아니라 "업데이트"다**(D-1706). 기존 행을 고치지 않고 **새 행을 쌓는다.** 화면에는
  이어지는 하나로 보이고, `created_at`이 갱신되므로 카드의 "○일 전"이 저절로 맞는다.
- **공동체를 받지 않는다**(D-2301, D-3401). 공동체가 하나도 없어도 `201`이다.
  ~~`communityIds` 필수, 빈 배열 `400`, 남의 방 `403`~~ → 폐기.
- 빈 본문(공백뿐)은 `400`. 앞뒤 공백은 잘라 저장한다.
- **`visibility`를 받지 않는다**(D-3403). 익명 기도제목의 열람 구역(D-906)이 생길 때까지 항상
  `'public'`이다. 작성 폼의 "비공개"도 그때까지 눌리지 않는다.
### Sharing

#### 누가 무엇을 볼 수 있는가

- 나눔은 **방에 거는 글**이다(D-3501). 글 하나는 방 하나에만 걸린다(`sharing_communities` 1줄, D-3507).
- 볼 수 있는 사람 = **그 방의 active + 작성자 본인.** pending은 못 본다(D-1707).
- `type`은 `daily` · `scripture`뿐이다. `prayer` 행은 이 경로에 없는 것으로 친다(404) — 기도제목은
  `/pray` 아래다(D-3401).

공통 응답 한 줄(`Item`):

```json
{
  "id": 12,
  "type": "daily",
  "body": "요즘 ...",
  "author": { "userId": 3, "name": "김현정", "profileImageUrl": "https://..." },
  "createdAt": "2026-10-07T16:20:00+09:00",
  "mine": false,
  "communityId": 3
}
```

`createdAt`은 `+09:00`(D-3402). 제목 컬럼은 없다 — 목록은 본문 첫 줄을 제목처럼 쓴다.
`communityId`는 이 글이 걸린 방이다(글 하나 = 방 하나, D-3507). 상세의 "공동체로"가 그 대문으로 간다. 방이 지워졌으면 `null`.

#### POST /sharings — 올리기

```json
// 요청
{ "type": "daily", "body": "...", "communityIds": [1, 4] }

// 201
{ "id": 12 }
```

- `photoUrls`(선택, 2026-12-07): 사진 주소 0~5개, 배열 순서가 보이는 순서. Next `POST /api/v1/sharing-photo`(multipart `photo` 한 장, JPG/PNG/WEBP 최대 1MB, CSRF·로그인 필수)가 Public Blob에 올리고 돌려준 `{ url }`만 받는다 — 6개 이상이거나 Blob 주소가 아니면 `400`. 여러 방에 올리면 방마다 같은 주소를 각자 가진다. 응답(목록·상세)의 `photoUrls`는 항상 배열이다. 사진 주소는 공개이고, 쓰이지 않게 된 Blob 정리는 후속 작업이다.
- `communityIds` 빈 배열 `400`(D-3501). 중복은 하나로 친다.
- **방마다 글을 따로 만든다**(D-3507). `[1, 4]`면 글이 2개 생기고, 응답 `id`는 첫 방(`1`)의 글이다.
  한 방의 글을 고치거나 지워도 다른 방의 글은 그대로다.
- 각 방은 대문과 같은 규칙: 없는 방 · 내가 pending `404`, 멤버 아님 `403`.
- `type`이 `daily`/`scripture`가 아니면 `400`. 본문은 공백뿐이면 `400`, 2000자까지, 앞뒤 공백은 자른다.
- 성경 구절 참조는 아직 받지 않는다(4컬럼 전부 NULL).

#### GET /sharings?communityId= — 한 방의 나눔

```json
{ "sharings": [ Item, ... ] }   // 최신순
```

- 대문과 같은 규칙(없는 방 · pending `404`, 비멤버 `403`).
- **페이징 없음**(D-3505). 대문은 앞 3개, "더보기"는 전부.

#### GET /sharings/feed — 홈 "지금 공동체에서는"

글 목록이 아니라 **"누가 무엇을 했는지"** 소식이다(D-3604). 최신순 **3개**.

```json
{
  "items": [
    { "id": 41, "userId": 7, "name": "승현", "firstLine": "[매일묵상] 260508 삼하 5:1-10", "createdAt": "2026-10-15T21:02:00+09:00" }
  ]
}
```

- **내 것은 없다.** 내가 한 일을 "민수님이 나눔을 남겼어요"로 다시 보는 건 소식이 아니다.
- 내가 active인 방에 걸린 나눔. 화면은 `/sharings/{id}`로 간다.
- **기도제목은 없다**(D-3619). 사람마다 최신 하나만 쓰는데, 올릴 때마다 줄이 늘어 같은 사람이 3줄을 차지했다. 기도제목은 홈 위쪽 기도 요약과 중보기도실이 보여 준다.
- **같은 글은 한 번만.** 여러 방에 따로 올라간 글(D-3507)은 작성자 · 종류 · 본문이 같으면 하나로 친다.
- 상단 벨 알림(Phase 3)과 역할이 다르다 — 벨은 "나에게 온 것", 이건 "공동체에서 일어난 일"이다.
- 비로그인 `401`. 홈은 비로그인도 열리므로 화면이 빈 목록으로 받는다.

#### GET /sharings/{id} — 상세

`Item`. 볼 수 없으면 `404`(403 아님 — 존재를 알리지 않는다). 댓글·좋아요는 후속(D-3503).

#### PATCH /sharings/{id} — 본문 · 사진 고치기

```json
{ "body": "...", "photoUrls": ["https://…"] }   // 204
```

- **본문과 사진**(D-3504). `photoUrls`를 생략하면 사진은 그대로, 보내면 목록을 통째로 바꾼다(빈 배열 = 전부 빼기, 규칙은 POST와 같다). 타입 · 방은 바꿀 수 없다. 그 방의 글만 바뀐다(D-3507). "수정됨" 표시는 없다(`updated_at` 없음).
- 작성자만(D-3506). 볼 수 있는 남의 글 `403`, 볼 수 없는 글 `404`.

#### DELETE /sharings/{id} — 지우기

`204`. 권한 규칙은 PATCH와 같다. 그 방의 글만 지운다(D-3507) — 다른 방에 올린 같은 내용의 글은 남는다.

### 공동체 고정·최신 나눔 정렬 (2026-11-26)

- `GET /communities`: active 멤버에게 `pinned`와 `latestSharingAt`(최신 나눔 작성 시각, 없으면 생략)을 반환한다. pending에는 노출하지 않는다. 응답은 가입순이며 화면에서 아래 기준으로 정렬한다.
- `PATCH /communities/{id}/pin`: `{ "pinned": true }`로 본인의 공동체를 고정한다. false로 해제. active 멤버만 가능하며 성공 204.
- 본인 글을 포함하고 기도제목(`prayer`)은 제외한 `MAX(sharings.created_at)`을 집계한다. 최신 시각을 저장하는 별도 컬럼은 없다.
- 고정 우선, 각 그룹 안에서 최신 나눔 작성순으로 정렬한다. 나눔이 없으면 그룹 뒤로 보내며 날짜가 같거나 모두 없으면 가입순을 유지한다. 방문·열람 여부는 순서에 영향을 주지 않는다.
- 사진 안 오른쪽 위에 배경 없는 북마크 고정 버튼을 표시한다. 고정 전에는 흰색 윤곽선, 고정 후에는 노란색 채움으로 표시한다.
- 공동체 읽음 추적과 `POST /communities/{id}/sharings/read`는 제거한다. 알림 읽음 처리는 유지한다.
- 고정 컬럼이 없는 기존 DB에는 `apps/migrations/2026-11-26_community_preferences.sql`을 먼저 적용한다. 읽음 추적을 제거한 백엔드 배포 후 `apps/migrations/2026-11-26_remove_sharings_read_at.sql`로 불필요한 컬럼을 삭제한다. 기존 마이그레이션은 이력으로 유지한다.
