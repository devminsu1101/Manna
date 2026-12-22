# ERD (데이터 모델)

## 나눔 말씀 딱지: 요리문답 (2026-12-19 추가)

- `sharing_refs`에 `doc` · `question_start` · `question_end`를 더했다. `kind='catechism'`은 신앙고백 문서의 문 범위다. `doc`은 프론트 `features/creeds/docs.ts`의 slug이고 지금은 `heidelberg`(129문) 하나다. 한 문이면 `question_end = question_start`이다.
- 세 종류는 `sharing_refs_shape` 제약으로 서로의 칸을 비운다.
- 운영 적용 SQL: `apps/migrations/2026-12-19_sharing_refs_catechism.sql`(`2026-12-18_sharing_refs.sql` 다음).

## 나눔 말씀 딱지 (2026-12-18 추가)

- `sharing_refs`: `(sharing_id, position)` 기본 키, `kind`, `book` · `chapter` · `verse_start` · `verse_end`, `plan_slug` · `read_on`. 나눔 끝에 붙는 참고 목록이고 `position`(0~9)이 보이는 순서다 — 한 글에 10개까지.
  - `kind='bible'`: 한 장 안의 절 범위. `book`은 프론트 성경 데이터의 권 코드, 한 절이면 `verse_end = verse_start`.
  - `kind='reading_day'`: 읽기 챌린지의 하루. `plan_slug`는 `reading_plans(slug)` 외래 키(ON DELETE · ON UPDATE CASCADE).
  - 나중에 신앙고백과 요리문답이 들어오면 `kind`를 더한다.
- 나눔 삭제 시 함께 삭제된다. 여러 방에 올린 글은 방마다 딱지를 따로 가진다(D-3507과 같다).
- `sharings`의 옛 성경 참조 4컬럼(`book_id` · `chapter_num` · `verse_start` · `verse_end`)과 `type='scripture'`는 쓰지 않는다 — 한 글에 구절 하나만 담을 수 있었다.
- 운영 적용 SQL: `apps/migrations/2026-12-18_sharing_refs.sql`(`2026-12-14_reading_plans.sql` 다음).

## 성경읽기 챌린지 (2026-12-14 추가)

- `reading_plans`: `id`, `slug`(고유, 주소에 쓰임), `title`, `description`, `guide_url`(읽기표를 만든 곳의 안내 페이지, NULL 가능), `starts_on`, `ends_on`.
- `reading_plan_tracks`: `(plan_id, track)` 기본 키, `title`, `range_label`. 하루에 차례로 읽는 부분(칼럼)의 이름이다.
- `reading_plan_passages`: `(plan_id, read_on, track, position)` 기본 키, `book`(프론트 성경 데이터의 권 코드), `start_chapter`, `start_verse`, `end_chapter`, `end_verse`. 행이 있는 날짜가 읽는 날이다. 절이 NULL이면 장의 처음·끝이다. 권을 넘는 칸은 `position`으로 나뉜다.
- `reading_participants`: `(plan_id, user_id)` 기본 키, `remind_at TIME NULL`(KST, NULL이면 알림 없음), `last_reminded_on`(같은 날 두 번 보내지 않기 위한 표시), `joined_at`.
- `reading_completions`: `(plan_id, user_id, read_on)` 기본 키, `completed_at`. 하루 완료 한 번이 한 행이다. 참여를 그만둬도 지우지 않는다.
- 읽기표 삭제 시 나머지 넷이, 사용자 삭제 시 참여·완료가 함께 삭제된다. 공동체와는 외래 키로 엮지 않는다 — 누가 보이는지는 조회할 때 `community_members`로 가린다.
- 운영 적용 SQL: `apps/migrations/2026-12-14_reading_plans.sql` → `2026-12-14_reading_plans_seed.sql`(`npm run reading:build` 생성물, 다시 실행해도 참여·완료는 유지).

## 공동체 댓글·반응 (2026-11-27 추가)

- `sharing_comments`: ID, 나눔·공동체·작성자, 1,000자 본문, 요청 UUID, 생성 시각. `(sharing_id, community_id, author_id, request_id)` 고유 제약으로 중복 댓글·알림을 방지한다.
- `sharing_reactions`: `(sharing_id, community_id, user_id)` 기본 키와 `reaction_key`(heart), 생성 시각.
- 두 테이블은 `sharing_communities(sharing_id, community_id)`를 복합 외래 키로 참조한다. 글·방 연결 삭제 시 해당 대화가 함께 삭제되고 사용자 삭제 시 본인 댓글·반응도 삭제된다. 기존 나눔 데이터는 변경하지 않는다.
- 운영 적용 SQL: `apps/migrations/2026-11-27_sharing_discussions.sql`. 아래 예전 글 통합 모델은 현재 실행 기준이 아니다.
- **답글 (2026-12-02 추가)**: `sharing_comments.parent_id`(묶음의 원 댓글, 자기 참조 FK·ON DELETE CASCADE, 일반 댓글은 NULL — 2단계까지만이라 답글의 `parent_id`는 항상 원 댓글이다), `reply_to_user_id`(`@` 대상, `users` FK·ON DELETE SET NULL), `deleted_at`(답글이 남아 자리만 남긴 원 댓글. 본문은 안내 문구로 덮어쓴다). 운영 적용 SQL: `apps/migrations/2026-12-02_sharing_comment_replies.sql`. 사용자 삭제 시 그 사람의 원 댓글과 함께 아래 답글도 지워진다 — 회원 탈퇴 구현 때 재검토.

## 업데이트 소식 (2026-11-26 추가)

`update_posts`: `id SERIAL PK`, `title VARCHAR(100)`, `body TEXT`(최대 10,000자), `photo_url TEXT NULL`, `published_at TIMESTAMPTZ NULL`, `created_at TIMESTAMPTZ`. 게시 시각이 NULL이면 관리자 임시저장, 값이 있으면 공개다. 기존 `sharings`와 별도이며 최초 게시 시 `notifications(type='update_published')`와 기존 `push_deliveries`에 기록한다. 배포 전 `apps/migrations/2026-11-26_update_posts.sql` 적용 필요.

## 현재 스키마 (2026-12-22 기준)

Manna의 전체 데이터 모델. 성경 3테이블(`books` · `chapters` · `verses`)과 도메인 20테이블, 로그인 세션 2테이블(`SPRING_SESSION` · `SPRING_SESSION_ATTRIBUTES`, Spring Session JDBC 정의 그대로라 아래 그림에서 뺀다)이다. 위 날짜별 메모는 각 추가 때의 기록이고, 아래 다이어그램과 표가 그 결과를 한데 모은 것이다.

- **성경 3테이블은 비어 있을 수 있다.** 성경 본문은 프론트 JSON(`features/bible/data/`)이 들고 있고, 말씀 딱지(`sharing_refs`)는 `books` 대신 프론트의 권 코드(`gn` 등)를 쓴다. `sharings`의 옛 성경 참조 4컬럼(`book_id` ~ `verse_end`)은 쓰지 않는다.
- **보류된 다음 모델:** 2026-11-18의 `sharing_posts` · `sharing_post_audiences` · `prayer_requests` · `patch_notes` 모델은 구현하지 않았다. 공동체별 나눔을 유지하기로 했고(2026-11-23) 개별 기도제목 관리는 보류했다(2026-12-02). 댓글 · 반응은 `sharing_comments` · `sharing_reactions`로 공동체별로, 관리자 소식은 `update_posts`로 따로 구현했다. 예전 설계는 [`12_PRAYER_FIRST_REDESIGN.md`](12_PRAYER_FIRST_REDESIGN.md)에 있다.

- **실제 스키마:** `apps/init-db.sql` — 이 문서와 컬럼·제약이 일치한다. 스키마가 진실이고 이 문서는 설명이다. 운영 DB에는 `apps/migrations/`의 파일을 날짜순으로 적용한다.
- **화면 근거:** `docs/design/screens/`
- **검증:** 임시 Postgres에 부어 화면 시나리오 6종이 돌고 나쁜 데이터 13종이 제약에 막히는 것을 확인했다.

## 다이어그램

**보는 곳:** 앱의 개발 문서 화면(`/dev/docs/06_ERD`)이 mermaid로 그린다. GitHub에서도 그려진다. 편집기에서 원문만 보이면 mermaid 미리보기 확장이 필요하다.

**보는 순서:** 먼저 묶음 지도로 어떤 묶음이 있고 어떻게 이어지는지 본다. 그다음 궁금한 묶음의 그림에서 컬럼과 관계를 본다. 묶음은 사용자가 앱에서 하는 일 순서다 — 로그인하고(계정) 방에 들어가서(공동체) 나누고 기도하고(나눔과 대화 · 기도), 성경을 읽고(성경읽기 챌린지), 소식을 받는다(알림).

**선 읽는 법:** `||`가 붙은 쪽이 '하나', 까마귀발(`o{`)이 붙은 쪽이 '0개 이상'이다. 예를 들어 `users ||--o{ sharings`는 '사용자 한 명이 나눔을 0개 이상 쓴다'다. 이름만 있는 회색 상자는 다른 묶음의 테이블이다. 선이 겹치지 않게 `users`로 가는 선 일부는 그리지 않고 컬럼 설명에 `users`라고 적었다.

### 묶음 지도

```mermaid
---
config:
  flowchart:
    curve: linear
---
flowchart LR
    subgraph ACC["계정"]
        direction TB
        users
        user_identities
    end
    subgraph COM["공동체"]
        direction TB
        communities
        community_members
    end
    subgraph SHR["나눔과 대화"]
        direction TB
        sharings
        sharing_communities
        sharing_comments
        sharing_reactions
        sharing_refs
    end
    subgraph PRY["기도"]
        direction TB
        prayer_logs
        prayer_partners
    end
    subgraph RDG["성경읽기 챌린지"]
        direction TB
        reading_plans
        reading_plan_tracks
        reading_plan_passages
        reading_participants
        reading_completions
    end
    subgraph NTF["알림"]
        direction TB
        notifications
        push_subscriptions
        push_deliveries
    end
    subgraph ADM["관리자 소식"]
        update_posts
    end

    ACC -- "가입 · 방 만들기" --> COM
    COM -- "방마다 올림" --> SHR
    COM -- "기도마니또" --> PRY
    ACC -- "기도함 · 기도받음" --> PRY
    ACC -- "글 · 댓글 · 하트" --> SHR
    ACC -- "참여 · 다 읽음" --> RDG
    RDG -- "챌린지 날 딱지" --> SHR
    ACC -- "받음 · 켠 기기" --> NTF
    ADM -. "게시할 때 알림" .-> NTF
```

### 계정과 공동체

로그인(`user_identities`)과 방 가입(`community_members`). 가입 신청은 `status='pending'`으로 들어와 리더가 승인하면 `active`가 된다.

```mermaid
erDiagram
    users ||--o{ user_identities : "소셜 연결"
    users ||--o{ communities : "만듦(created_by)"
    users ||--o{ community_members : "가입"
    communities ||--o{ community_members : "구성원"
    users {
        int id PK
        string name
        string profile_image_url
        bool is_admin "DB에서 손으로 켬"
        timestamptz created_at
    }
    user_identities {
        int id PK
        int user_id FK
        string provider "google|kakao|naver"
        string provider_uid
        string email
    }
    communities {
        int id PK
        string name
        int created_by FK
        string invite_code "초대 링크. 재발급 가능"
        string color
        string cover_image_url
    }
    community_members {
        int id PK
        int community_id FK
        int user_id FK
        string role "leader|member"
        string status "pending|active"
        bool pinned "내 목록 위에 고정"
    }
```

### 나눔과 대화

글은 `sharings`, 어느 방에 올렸는지는 `sharing_communities`다. 댓글 · 하트는 글이 아니라 '방에 올린 글'(`sharing_communities`)에 붙는다 — 같은 글이라도 방마다 대화가 따로다. 말씀 딱지(`sharing_refs`)는 `kind`에 따라 쓰는 칸이 다르다. 기도제목도 `sharings(type='prayer')`이고 방에 올리지 않는다.

```mermaid
erDiagram
    users ||--o{ sharings : "작성(author_id)"
    sharings ||--o{ sharing_communities : "올린 방"
    communities ||--o{ sharing_communities : "받은 나눔"
    sharing_communities ||--o{ sharing_comments : "방별 댓글"
    sharing_communities ||--o{ sharing_reactions : "방별 하트"
    sharing_comments ||--o{ sharing_comments : "답글(parent_id)"
    sharings ||--o{ sharing_refs : "말씀 딱지"
    reading_plans ||--o{ sharing_refs : "챌린지 날(plan_slug)"
    sharings {
        int id PK
        int author_id FK
        string type "daily|scripture|prayer"
        string visibility "public|anonymous"
        text body
        string photo_urls "사진 0~5개"
        int book_id FK "옛 성경 참조, 안 씀"
        int chapter_num "옛, 안 씀"
        int verse_start "옛, 안 씀"
        int verse_end "옛, 안 씀"
    }
    sharing_communities {
        int sharing_id PK,FK
        int community_id PK,FK
    }
    sharing_comments {
        int id PK
        int sharing_id FK
        int community_id FK
        int author_id FK "users"
        text body "1~1000자"
        uuid request_id "중복 전송 방지"
        int parent_id FK "답글이면 원 댓글"
        int reply_to_user_id FK "@ 대상"
        timestamptz updated_at
        timestamptz deleted_at "자리만 남긴 원 댓글"
    }
    sharing_reactions {
        int sharing_id PK,FK
        int community_id PK,FK
        int user_id PK,FK "users"
        string reaction_key "heart"
    }
    sharing_refs {
        int sharing_id PK,FK
        smallint position PK "0~9, 보이는 순서"
        string kind "bible|reading_day|catechism"
        string book "bible"
        smallint chapter "bible"
        smallint verse_start "bible"
        smallint verse_end "bible"
        string plan_slug FK "reading_day"
        date read_on "reading_day"
        string doc "catechism"
        smallint question_start "catechism"
        smallint question_end "catechism"
    }
```

### 기도

'기도했어요'(`prayer_logs`)는 기도제목이 아니라 사람에게 하루 한 번이다. 기도마니또(`prayer_partners`)는 방마다 주마다 맺는다.

```mermaid
erDiagram
    users ||--o{ prayer_logs : "기도함(pray_by)"
    users ||--o{ prayer_logs : "기도받음(prayed_for)"
    communities ||--o{ prayer_partners : "주간 매칭"
    users ||--o{ prayer_partners : "맡음 · 맡겨짐"
    prayer_logs {
        int id PK
        int prayed_for_user_id FK "기도받는 사람"
        int pray_by FK "기도한 사람"
        date prayed_on "하루 한 번"
    }
    prayer_partners {
        int id PK
        int community_id FK
        date week_start
        int user_id FK
        int partner_id FK
    }
```

### 성경읽기 챌린지

`reading_plans`와 칼럼 · 분량(`reading_plan_tracks` · `reading_plan_passages`)은 seed 파일로 넣는 고정 데이터다. 사람마다 쌓이는 것은 참여(`reading_participants`)와 하루 완료(`reading_completions`)다.

```mermaid
erDiagram
    reading_plans ||--o{ reading_plan_tracks : "칼럼"
    reading_plans ||--o{ reading_plan_passages : "날짜별 분량"
    reading_plans ||--o{ reading_participants : "참여"
    reading_plans ||--o{ reading_completions : "하루 완료"
    reading_plans {
        int id PK
        string slug UK "주소에 쓰임"
        string title
        string guide_url
        date starts_on
        date ends_on
    }
    reading_plan_tracks {
        int plan_id PK,FK
        smallint track PK
        string title
        string range_label
    }
    reading_plan_passages {
        int plan_id PK,FK
        date read_on PK
        smallint track PK
        smallint position PK "권을 넘는 칸"
        string book
        smallint start_chapter
        smallint start_verse "NULL이면 장 처음"
        smallint end_chapter
        smallint end_verse "NULL이면 장 끝"
    }
    reading_participants {
        int plan_id PK,FK
        int user_id PK,FK "users"
        time remind_at "KST, NULL이면 알림 없음"
        date last_reminded_on
        timestamptz joined_at
    }
    reading_completions {
        int plan_id PK,FK
        int user_id PK,FK "users"
        date read_on PK
        timestamptz completed_at "그날 읽었는지 구분"
    }
```

### 알림과 관리자 소식

앱 안 알림이 `notifications`에 쌓이면, 알림을 켠 기기(`push_subscriptions`)마다 발송 작업(`push_deliveries`)이 하나씩 생긴다. `update_posts`는 외래 키가 없다 — 처음 게시할 때 `notifications(type='update_published')`를 만들 뿐이다.

```mermaid
erDiagram
    users ||--o{ notifications : "받음"
    users ||--o{ push_subscriptions : "알림 켠 기기"
    notifications ||--o{ push_deliveries : "발송 작업"
    push_subscriptions ||--o{ push_deliveries : "보낼 곳"
    notifications {
        int id PK
        int user_id FK
        string type
        text body
        string link_path
        date prayer_date "기도 소식의 집계 날짜"
        timestamptz read_at "NULL이면 안 읽음"
    }
    push_subscriptions {
        bigint id PK
        int user_id FK
        text endpoint UK
        text p256dh
        text auth
        timestamptz created_at "처음 켠 때"
        timestamptz updated_at "이 기기에서 앱을 마지막으로 연 때"
    }
    push_deliveries {
        bigint id PK
        int notification_id FK
        bigint subscription_id FK
        int attempts
        timestamptz next_attempt_at
        timestamptz claimed_until
        timestamptz sent_at "NULL이면 아직"
        string last_error
    }
    update_posts {
        int id PK
        string title
        text body "최대 10000자"
        string photo_url
        timestamptz published_at "NULL이면 임시저장"
    }
```

## 테이블

| 테이블 | 역할 | 핵심 제약 |
|---|---|---|
| `users` | 사용자 프로필 | — |
| `user_identities` | 소셜 로그인 | `UNIQUE(provider, provider_uid)`. 한 user가 여러 provider 연결 |
| `communities` | 공동체 | `created_by → users`, `UNIQUE(invite_code)` |
| `community_members` | 소속 | `UNIQUE(community_id, user_id)`, role leader/member, status pending/active |
| `sharings` | 나눔 | type/visibility CHECK, 성경참조 전부-또는-전무 CHECK, 절 범위 CHECK, 사진 5장 이하 CHECK(`sharings_photo_count`, 2026-12-07) |
| `sharing_communities` | 나눔↔공동체 (다대다) | 복합 PK |
| `prayer_logs` | "기도했어요" | `UNIQUE(prayed_for, pray_by, prayed_on)`, 자기참조 금지 |
| `prayer_partners` | 기도마니또 | `UNIQUE(community_id, week_start, user_id)`, 자기참조 금지 |
| `notifications` | 앱 안 알림 | `read_at IS NULL` = 안읽음. 기도 소식은 `(user_id, prayer_date)` 고유 |
| `push_subscriptions` | 알림을 켠 기기 하나가 한 행 | `UNIQUE(endpoint)`, 사용자 삭제 시 함께 삭제. 아래 '알림 구독 행의 수명' 참고 |
| `push_deliveries` | 알림별·기기별 발송 작업 | `UNIQUE(notification_id, subscription_id)`, 알림·구독 삭제 시 함께 삭제. `sent_at IS NULL`이면 아직 못 보냈다(`last_error`) |
| `sharing_comments` | 공동체별 댓글 · 답글 | `(sharing_id, community_id)` → `sharing_communities` 복합 FK, `UNIQUE(sharing_id, community_id, author_id, request_id)`, 답글은 2단계까지 |
| `sharing_reactions` | 공동체별 하트 | PK `(sharing_id, community_id, user_id)`, `reaction_key='heart'`만 |
| `sharing_refs` | 나눔의 말씀 딱지 | PK `(sharing_id, position)`, `position` 0~9(10개까지), `sharing_refs_shape`가 `kind`별로 칸을 가른다 |
| `update_posts` | 관리자 업데이트 소식 | `published_at IS NULL` = 임시저장. 나눔과 별개 |
| `reading_plans` | 성경읽기 챌린지 읽기표 | `UNIQUE(slug)`, `ends_on >= starts_on` |
| `reading_plan_tracks` | 읽기표의 칼럼 이름 | PK `(plan_id, track)` |
| `reading_plan_passages` | 날짜 · 칼럼별 읽을 분량 | PK `(plan_id, read_on, track, position)`. 행이 있는 날이 읽는 날. seed 파일(`npm run reading:build`)로만 채운다 |
| `reading_participants` | 챌린지 참여 · 알림 시각 | PK `(plan_id, user_id)` |
| `reading_completions` | '다 읽었어요' 한 번이 한 행 | PK `(plan_id, user_id, read_on)`. 참여를 그만둬도 지우지 않는다 |

### 알림 구독 행의 수명

- **생긴다:** 기기에서 알림을 켜면 그 기기의 `endpoint`(브라우저 회사 푸시 서버가 정해 준 주소)로 한 행이 생긴다. 한 사람이 폰과 PC에서 켜면 두 행이다.
- **고쳐진다:** 알림이 허용된 기기에서 앱 문서를 새로 불러올 때마다 `PushSessionSync`가 구독을 다시 보내고, 서버는 같은 `endpoint` 행의 `user_id` · 키 · `updated_at`을 고친다. 그래서 `updated_at`은 사실상 그 기기에서 앱을 마지막으로 연 때이고, 같은 기기에서 다른 계정으로 로그인하면 행이 그 계정으로 옮겨 간다. 앱 안에서 화면만 옮겨 다닐 때는 바뀌지 않는다.
- **지워진다:** 앱의 알림 설정에서 끄면 바로 지운다. 푸시 서버가 구독이 사라졌다고 응답해도(410 등) 지운다. 휴대폰 설정에서 알림을 끄거나 앱을 지운 경우는 다음 발송이 거절될 때까지 남는다. 껐다 다시 켜면 `endpoint`가 새로 나와 새 행이 된다.
- **기기 이름은 저장하지 않는다.** User-Agent를 받지 않는다. `endpoint` 도메인으로 푸시 서비스만 구분된다(`web.push.apple.com` = 애플, `fcm.googleapis.com` = Chrome 계열 · 갤럭시 등, `mozilla.com` = Firefox).

## 설계 결정과 근거

화면만 봐서는 안 나오는, 관계를 좌우한 판단들이다.

### 공동체는 계층 없이 평평하다
화면에 "푸른교회 수도권지부", "2026-2기 수요 새가족반"처럼 계층이 보이지만, `parent_id`를 두지 않는다. 카톡 단톡방처럼 **생성 시 이름을 짓고 모임장이 바꾸는** 모델이다. 교회-지부-반 3단계가 확정된 요구가 아니라, 지금 트리를 넣으면 안 쓰는 복잡도만 생긴다. 필요해지면 `parent_id` 한 컬럼으로 자기참조 트리를 나중에 얹는다.

### 가입은 초대 링크 + 리더 승인을 거친다
기도제목은 이 앱에서 가장 사적인 데이터라 **링크를 주운 사람이 그대로 들어오면 안 된다**(D-1004, D-1707). 그래서 컬럼 둘이 붙는다.

- **`communities.invite_code`** — 링크가 곧 코드다. **`id`와 별개인 이유는 재발급 때문이다**: 코드를 방 ID로 쓰면 재발급이 곧 방을 새로 만드는 일이 되고, `id`를 FK로 참조하는 `community_members`·`sharing_communities`·`prayer_partners`가 전부 깨진다. 만료는 두지 않고 **재발급만** 한다(D-1708) — 승인이 있으면 코드 유출의 피해가 "가입 신청이 하나 뜬다"로 줄어들기 때문이다.
- **`community_members.status`** — `pending`은 방 내용을 **하나도** 못 본다. 그것이 승인의 존재 이유다. 리더는 `created_by`가 자동으로 `role='leader'`이며, 위임·복수 리더는 MVP에서 제외한다.
- ⚠️ **`status` DEFAULT가 `'pending'`이라 생성자도 그대로 두면 자기 방에 갇힌다.** 공동체 생성 시 리더 행은 `status='active'`, `role='leader'`를 명시적으로 넣는다.
- 주소가 둘로 나뉜다 — `/invite/{code}`는 코드로 방을 찾고, `/communities/{id}`는 멤버가 쓴다. `id`가 순차 정수로 노출돼도 승인 전에는 아무것도 보이지 않아 MVP에서는 문제가 아니다.

### 기도 카운트는 "사람 기준 + 하루 하나"다 (제목 기준 아님)
가장 중요한 결정. "기도했어요"의 단위가 **기도제목이 아니라 사람**이다.

- **근거:** 기도 상세 화면(`Pray Page - Detail`)의 "기도했어요" 버튼은 사람 카드(김현정)에 **하나** 붙어 있다. 그 사람의 기도제목 4개는 카드 안 내용일 뿐, 제목마다 버튼이 있지 않다.
- **왜 제목 기준(좋아요식)이 아닌가:** 제목별로 좋아요를 쌓으면 인기 제목에 기도가 몰리고 조용한 사람은 0에 머문다 — 중보기도의 취지와 어긋난다. 사람 기준이면 모두가 공평히 기도받는다.
- **그래서 `prayer_logs` 키가 `(prayed_for_user_id, pray_by, prayed_on)`이다.** 한 사람을 하루 한 번, 매일 리셋. `sharing_id`는 아예 없다 — 어느 제목을 보고 눌렀는지 기록하지 않기로 했다.
- **카운트 파생:** "어제 N명이 날 위해 기도했어요" =
  ```sql
  SELECT count(*) FROM prayer_logs
   WHERE prayed_for_user_id = :me AND prayed_on = :yesterday;
  ```
  전날 기준인 이유: 오늘은 아직 쌓이는 중이라 완결된 어제를 보여준다(싸이월드 투데이의 직전일 버전).
- **집중모드 "이미 기도한 사람 건너뛰기"**도 이 키로 성립한다 — 오늘 `pray_by=나`인 로그가 없는 사람만 남긴다. 로그 없이 카운트만 뒀다면 이게 불가능했다.

### 기도제목 = prayer 타입 나눔, 최신 하나만 노출
별도 `prayers` 테이블을 두지 않는다. 저장하는 것이 나눔과 같은 모양(작성자 + 본문 + 공개 여부)이기 때문이다. 기도제목은 `sharings(type='prayer')`이고, 기도 상세는 그 사람의 **최신** prayer 나눔만 보여준다:
```sql
SELECT * FROM sharings WHERE author_id = :who AND type = 'prayer'
 ORDER BY created_at DESC LIMIT 1;
```
append-only라 이력은 남고, "최신만"은 조회 시점의 규칙이다. 여러 기도제목이 좋아요처럼 병렬로 쌓이지 않는다.

그래서 **화면의 말은 "수정"이 아니라 "업데이트"다**(D-1706). 편집 폼에 기존 내용을 채워 열고 저장하면 새 행이 생기므로 사용자에게는 이어지는 하나로 보이고, `created_at`이 갱신돼 카드의 "○일 전"이 저절로 맞는다. 1:1 UPDATE로 바꾸지 않은 이유는 이력을 잃기 때문이다 — 본인만 보는 기도제목 이력 화면은 MVP에서 빼지만 데이터는 이미 쌓인다.

### 나눔↔공동체는 다대다
나눔 작성 화면에 공동체 체크박스가 여러 개다(수요 새가족반 + 푸른교회 수도권지부). 슬랙에서 한 메시지를 여러 채널에 크로스포스트하듯, 한 나눔을 여러 방에 공유한다. `sharing_communities` 조인 테이블. → **D-3507로 바뀜**: 여러 방을 고르면 방마다 글이 따로 생기고, 글 하나는 방 하나에만 걸린다(수정·삭제·댓글이 방 안에서만).

⚠️ **기도제목(`type='prayer'`)은 방을 고르지 않는다**(D-2301). 기도제목은 내 카드 하나고, 정하는 것은 어느 방에 걸지가 아니라 그 카드를 남들에게 보일지 말지(`visibility`)다. **`sharing_communities`에 아무것도 쓰지 않는다**(D-3401) — 누가 보는지는 조회 시점의 "나와 active로 같은 방" 규칙이 정한다. ~~저장 시점에 내 active 공동체 전부를 채운다~~ → 폐기: 공동체가 없을 때 저장할 곳이 없고, 나중에 들어온 방에는 안 보이며, 익명 기도제목(D-906)은 방 바깥으로 흘러간다. 중보기도실에 공동체 드릴다운이 없고(D-904) `prayer_logs`에 `community_id`가 없는 것과 같은 방향이다: 기도는 방 단위가 아니라 사람 단위다.

### 나눔 타입 3종, 필드 유무가 타입에 달림
`daily`(일상) / `scripture`(성경) / `prayer`(기도제목). 성경 참조 4컬럼은 scripture에만, 공개/익명은 prayer에만 의미가 있다. `sharings_scripture_ref` CHECK가 "성경 참조는 전부 있거나 전부 없어야 한다"를 강제해 부분 참조를 막는다.

### 기도마니또는 방향이 있는 주간 매칭
`(community_id, week_start, user_id)`가 유니크 — 한 공동체에서 한 주에 한 사람은 기도마니또 하나. `user_id → partner_id`는 방향이 있다 — **기도마니또**(D-3601): 섞은 순서로 원형(A→B→C→A)을 만들어 홀수여도 모두가 한 명을 맡고 한 명에게 맡겨진다. 리더가 시작하고(D-3602), 이후 매주 일요일 분은 스케줄러 없이 **읽을 때 만든다**(D-3603). "시작했는가"는 그 방에 행이 하나라도 있는지로 본다 — 컬럼을 따로 두지 않는다.

## 의도적 제외

- **성경 읽기 진도(last-read):** 테이블로 만들지 않는다. 이미 프론트에서 쿠키로 구현돼 있고(`apps/frontend/src/features/bible/last-read.ts`), 서버 계정에 묶을 이유가 아직 없다. 기기 간 동기화가 요구되면 그때 `user_reading_progress(user_id, book_id, chapter_num, updated_at)`를 얹는다.
- **좋아요/댓글(당시 MVP 제외):** 이 14개 화면에는 나눔 좋아요·댓글 UI가 없었다. **2026-11-27에 공동체별 댓글 · 하트로 구현했다**(`sharing_comments` · `sharing_reactions`). 2026-11-18의 글 단위 댓글 · 캐릭터 반응 모델은 쓰지 않는다. 기도 기록(`prayer_logs`)은 별개다.
- **오늘의 말씀(@dailymayim):** 메인의 "오늘의 말씀"은 외부 채널 인용으로 보인다. 자체 콘텐츠가 아니면 테이블이 아니라 설정/피드 연동 문제다. 출처가 확정되면 재검토.

## API 명세 대응

`03_API_SPEC.md`의 엔드포인트가 어느 테이블을 다루는지:

| 엔드포인트 | 테이블 |
|---|---|
| `GET/POST /communities`, `GET/PATCH /communities/{id}` | `communities`, `community_members` |
| `GET /invites/{code}`, `POST /invites/{code}/requests` | `communities.invite_code` → `community_members(status='pending')` |
| `POST /communities/{id}/invite-code` | `communities.invite_code` (재발급) |
| `POST /communities/{id}/members/{userId}/approve` | `community_members.status` → `'active'` |
| `DELETE /communities/{id}/members/{userId}` | `community_members` 행 삭제 (거절·강퇴·나가기 공용) |
| `GET/POST /pray/requests/me`, `GET /pray/requests/{userId}` | `sharings(type='prayer')` (공동체 조인 없음, D-3401) + `community_members`(볼 수 있는가) |
| `GET /pray/room` | `community_members` + `sharings` + `prayer_logs` (정렬) |
| `POST /pray/{userId}` | `prayer_logs` |
| `GET /pray/summary` | `prayer_logs` (어제 집계) |
| `GET /communities/{id}`의 `prayerPartner`(그 방의 짝) · `GET /pray/summary`의 `partner`(내 짝 중 하나) · `GET /pray/room`의 `partners` 구획 — 리더가 시작하기 전에는 빈다(D-3602) | `prayer_partners` |
| `POST /sharings`, `GET /sharings?communityId=`, `GET /sharings/feed` | `sharings`, `sharing_communities` |
| (로그인) | `users`, `user_identities` |
| (알림 배지) | `notifications` |

**✅ 해결됨** — 초안의 `POST /prayers/{id}/pray`는 `{id}`가 기도제목을 가리켜 기도의 단위(사람)와 어긋났다. `POST /pray/{userId}`로 바로잡았다. 아울러 **기도제목(`sharings`)과 기도 행위(`prayer_logs`)는 경로에서도 갈라 둔다** — `/pray/requests/...`와 `/pray/{userId}`. 한 이름에 두 뜻을 담으면 `/prayers/{userId}/pray` 같은 주소가 나온다.
