-- 데이터베이스 초기화
--
-- docker-compose가 /docker-entrypoint-initdb.d/init.sql로 마운트한다.
-- 주의: 이 스크립트는 데이터 볼륨이 비어 있을 때만 실행된다. 이미 뜬 적 있는 DB에
-- 스키마 변경을 반영하려면 `docker compose down -v`로 볼륨을 지우고 다시 올려야 한다.
--
-- 본문 적재는 여기서 하지 않는다. apps/frontend/scripts/build-bible-sql.mjs가 내는
-- bible-seed.sql을 psql로 부어 넣는다. 그쪽 파일 머리말 참고.
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Books 테이블 (성경 권)
CREATE TABLE IF NOT EXISTS books (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    abbreviation VARCHAR(10) NOT NULL UNIQUE,
    -- 정경 순서 1~66. API의 book.order다.
    -- id로 대신하지 않는 이유: id는 SERIAL이라 적재 순서에 따라 달라지는 대리 키다.
    -- 정경 순서는 도메인 값이고, 이전/다음 권 이동(getPrevBook/getNextBook)이 여기 의존한다.
    -- 이름이 order가 아닌 이유: ORDER는 SQL 예약어라 쓸 때마다 큰따옴표를 달아야 한다.
    canonical_order INT NOT NULL UNIQUE,
    total_chapters INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Chapters 테이블 (장)
CREATE TABLE IF NOT EXISTS chapters (
    id SERIAL PRIMARY KEY,
    book_id INT NOT NULL REFERENCES books(id),
    chapter_num INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (book_id, chapter_num)
);

-- Verses 테이블 (절)
CREATE TABLE IF NOT EXISTS verses (
    id SERIAL PRIMARY KEY,
    chapter_id INT NOT NULL REFERENCES chapters(id),
    -- 절 번호. 묶인 절이면 시작 번호다.
    --
    -- 장 안에서 1..N으로 이어진다고 가정하면 안 된다. 개역개정은 번호를 건너뛴다 —
    -- 사도행전 24장은 6절 다음이 8절이고(6하반~8상반을 들어냈다, 본문이 직접 밝힌다),
    -- 전 성경에서 이 한 곳뿐이지만 실재한다. 배열 인덱스로 번호를 유도하면 그 장이 통째로 밀린다.
    verse_num INT NOT NULL,
    -- 개역개정이 여러 절을 한 단락으로 묶은 곳의 끝 번호. 묶이지 않았으면 NULL.
    -- 예: 신 6:18-19 → verse_num 18, end_verse_num 19. 전체 31,088절 중 11곳뿐이다.
    end_verse_num INT,
    text TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (chapter_id, verse_num),
    CONSTRAINT verses_end_after_start CHECK (end_verse_num IS NULL OR end_verse_num > verse_num)
);

-- 인덱스
CREATE INDEX idx_books_abbreviation ON books(abbreviation);
CREATE INDEX idx_chapters_book_id ON chapters(book_id);
CREATE INDEX idx_verses_chapter_id ON verses(chapter_id);

-- ═══════════════════════════════════════════════════════════════════════
-- 도메인 스키마 (docs/06_ERD.md 참고)
--
-- 화면: docs/design/screens/. 위 성경 3테이블과 달리 여기는 사용자 데이터라
-- TIMESTAMPTZ를 쓴다 — 특히 기도 "하루 기준" 집계가 타임존에 민감하다.
-- PK는 성경 테이블과 맞춰 SERIAL.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 사용자 / 인증 ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    profile_image_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- 읽기 전용 관리자(D-3625). 켜는 화면은 없다 — DB에서 손으로 켠다.
    is_admin BOOLEAN NOT NULL DEFAULT false
);

-- 소셜 로그인(Google/Kakao/Naver). 한 사용자가 여러 provider를 연결할 수 있어
-- users와 1:N으로 뗀다. provider별 고유 id로 재로그인 시 사용자를 찾는다.
CREATE TABLE IF NOT EXISTS user_identities (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider VARCHAR(20) NOT NULL,          -- google | kakao | naver
    provider_uid VARCHAR(255) NOT NULL,     -- provider가 주는 계정 고유 id
    email VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT user_identities_provider_valid CHECK (provider IN ('google','kakao','naver')),
    UNIQUE (provider, provider_uid)
);

-- ── 공동체 ─────────────────────────────────────────────────────────────
-- 계층 없이 평평하다. 카톡 단톡방처럼 생성 시 이름을 짓고 모임장이 바꿀 수 있다.
-- "푸른교회 수도권지부" 같은 계층은 이름 문자열로만 표현한다. parent_id를 두지 않는 이유:
-- 교회-지부-반 3단계가 확정된 요구가 아니고, 나중에 필요하면 그때 추가하는 게 낫다.
CREATE TABLE IF NOT EXISTS communities (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    created_by INT NOT NULL REFERENCES users(id),
    -- 초대 링크가 곧 코드다(D-1004). id와 별개 컬럼인 이유: 재발급하면 코드가 바뀌는데
    -- id는 세 테이블이 FK로 참조한다. 만료는 두지 않고 재발급만 한다(D-1708).
    invite_code VARCHAR(16) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- 목록 카드 꾸미기(D-3624). 색은 프리셋 6개 중 하나, 사진은 리더가 올린 Vercel Blob 주소.
    color VARCHAR(16) NOT NULL DEFAULT 'yellow'
        CHECK (color IN ('yellow', 'mint', 'pink', 'green', 'blue', 'purple')),
    cover_image_url TEXT
);

-- 가입은 리더 승인을 거친다(D-1707). pending은 방 내용을 하나도 못 본다 — 그것이 승인의
-- 존재 이유다. 절반만 보여주면 승인이 아무것도 막지 못한다.
-- ⚠️ status DEFAULT가 'pending'이라, 공동체를 만든 사람의 행은 반드시 status='active',
--    role='leader'를 명시적으로 넣어야 한다. 안 그러면 생성자가 자기 방에 승인 대기로 갇힌다.
CREATE TABLE IF NOT EXISTS community_members (
    id SERIAL PRIMARY KEY,
    community_id INT NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL DEFAULT 'member',    -- leader | member
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | active (D-1707)
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT community_members_role_valid CHECK (role IN ('leader','member')),
    CONSTRAINT community_members_status_valid CHECK (status IN ('pending','active')),
    UNIQUE (community_id, user_id)
);

-- ── 나눔 ───────────────────────────────────────────────────────────────
-- 타입 3종. 성경 참조는 scripture에만, 공개/익명은 prayer에만 의미가 있다.
-- prayer 타입이 곧 기도제목이다 — 작성 화면이 나눔과 동일해 별도 테이블을 두지 않는다.
-- 기도 상세는 그 사람의 "최신" prayer 나눔만 보여준다(ORDER BY created_at DESC LIMIT 1).
-- append-only라 이력은 남고, "최신만"은 조회 시점의 규칙이다.
CREATE TABLE IF NOT EXISTS sharings (
    id SERIAL PRIMARY KEY,
    author_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL,                       -- daily | scripture | prayer
    visibility VARCHAR(20) NOT NULL DEFAULT 'public', -- public | anonymous (prayer에만 의미)
    body TEXT NOT NULL,
    -- 성경 참조(scripture 타입만). 삼하 5:1-10 → book_id + 5 + 1 + 10.
    book_id INT REFERENCES books(id),
    chapter_num INT,
    verse_start INT,
    verse_end INT,                                   -- 단절 참조(요 3:16)면 NULL
    photo_urls TEXT[] NOT NULL DEFAULT '{}',         -- 붙인 사진 주소(Vercel Blob). 배열 순서가 보이는 순서
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT sharings_photo_count CHECK (cardinality(photo_urls) <= 5),
    CONSTRAINT sharings_type_valid CHECK (type IN ('daily','scripture','prayer')),
    CONSTRAINT sharings_visibility_valid CHECK (visibility IN ('public','anonymous')),
    -- 성경 참조는 전부 있거나 전부 없어야 한다(부분 참조 금지).
    CONSTRAINT sharings_scripture_ref CHECK (
        (book_id IS NULL AND chapter_num IS NULL AND verse_start IS NULL) OR
        (book_id IS NOT NULL AND chapter_num IS NOT NULL AND verse_start IS NOT NULL)
    ),
    CONSTRAINT sharings_verse_range CHECK (verse_end IS NULL OR verse_end >= verse_start)
);

-- 나눔↔공동체. 다대다 테이블이지만 글 하나엔 방 하나만 건다 — 여러 방을 고르면 방마다 글을 따로 만든다(D-3507).
CREATE TABLE IF NOT EXISTS sharing_communities (
    sharing_id INT NOT NULL REFERENCES sharings(id) ON DELETE CASCADE,
    community_id INT NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    PRIMARY KEY (sharing_id, community_id)
);

-- ── 기도 ───────────────────────────────────────────────────────────────
-- "기도했어요" 로그. 단위는 **사람**이다(기도제목이 아니다).
--
-- 기도 상세의 버튼은 사람 카드(예: 김현정)에 하나 붙어 있지 제목마다 있지 않다. 좋아요식
-- (제목 기준)이면 인기 제목에 기도가 몰리는데, 중보기도의 취지와 어긋난다. 그래서 키가
-- (기도받는 사람, 기도한 사람, 날짜)다. 한 사람을 하루 한 번, 매일 리셋.
--
-- 카운트("어제 N명이 날 위해 기도")는 여기서 파생한다:
--   SELECT count(*) FROM prayer_logs WHERE prayed_for_user_id = :me AND prayed_on = :yesterday
-- sharing_id를 두지 않는 이유: 어느 제목을 보고 눌렀는지 기록하지 않기로 했고(한 사람은
-- 최신 제목 하나만 노출), 집중모드 "이미 기도한 사람 건너뛰기"도 사람 단위라 이 키로 충분하다.
CREATE TABLE IF NOT EXISTS prayer_logs (
    id SERIAL PRIMARY KEY,
    prayed_for_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- 기도받는 사람
    pray_by INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,             -- 기도한 사람
    prayed_on DATE NOT NULL,                         -- 하루 기준. 같은 날 중복 방지.
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT prayer_logs_not_self CHECK (prayed_for_user_id <> pray_by),
    UNIQUE (prayed_for_user_id, pray_by, prayed_on)
);

-- 기도마니또(D-3601): 공동체 내 주간, 한 방향 원형. 리더가 시작하고 이후 주는 읽을 때 만든다(D-3603).
-- 방향이 있는 관계다(user_id가 partner_id를 위해 기도). 받는 사람은 누가 자기를 맡았는지 모른다.
CREATE TABLE IF NOT EXISTS prayer_partners (
    id SERIAL PRIMARY KEY,
    community_id INT NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    week_start DATE NOT NULL,                         -- 그 주의 시작일(주 식별자)
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    partner_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT prayer_partners_not_self CHECK (user_id <> partner_id),
    -- 한 공동체에서 한 주에 한 사람은 기도마니또 하나. 화면의 "이번주 기도마니또는 ○○님".
    UNIQUE (community_id, week_start, user_id)
);

-- ── 알림 ───────────────────────────────────────────────────────────────
-- read_at이 NULL이면 안 읽음 = 상단 벨의 빨간 배지. 부분 인덱스로 안읽음만 빠르게 센다.
CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(30) NOT NULL,              -- prayer_partner | new_sharing | prayed_for_you ...
    body TEXT NOT NULL,
    link_path VARCHAR(255),                 -- 누르면 갈 앱 경로. 예: /prayer
    prayer_date DATE,                       -- 기도 소식이 집계한 KST 날짜
    read_at TIMESTAMPTZ,                    -- NULL이면 안 읽음
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 도메인 인덱스 — 외래키 조회 경로에 건다.
CREATE INDEX idx_user_identities_user ON user_identities(user_id);
CREATE INDEX idx_community_members_user ON community_members(user_id);
CREATE INDEX idx_community_members_community ON community_members(community_id);
CREATE INDEX idx_sharings_author ON sharings(author_id);
-- 그 사람의 최신 prayer 나눔을 뽑는 경로(author + type + 최신순).
CREATE INDEX idx_sharings_author_type_recent ON sharings(author_id, type, created_at DESC);
CREATE INDEX idx_sharing_communities_community ON sharing_communities(community_id);
-- "어제 나를 위해 기도한 사람" 집계 경로.
CREATE INDEX idx_prayer_logs_target_day ON prayer_logs(prayed_for_user_id, prayed_on);
-- 중보기도실 정렬 2순위 "내가 마지막으로 이 사람에게 기도한 날"(D-1908). 위 인덱스는 받는 사람
-- 기준이라 pray_by = :me 필터를 못 탄다. max(prayed_on)을 뒤에서 잡을 수 있게 열 순서를 맞춘다.
CREATE INDEX idx_prayer_logs_by_me ON prayer_logs(pray_by, prayed_for_user_id, prayed_on);
CREATE INDEX idx_prayer_partners_lookup ON prayer_partners(community_id, week_start);
-- 안읽은 알림만 빠르게(배지). 읽은 알림은 인덱스에서 빠진다.
CREATE INDEX idx_notifications_unread ON notifications(user_id) WHERE read_at IS NULL;
CREATE UNIQUE INDEX uq_notifications_prayer_day ON notifications(user_id, prayer_date)
    WHERE type = 'prayed_for_you' AND prayer_date IS NOT NULL;

-- 한 사용자에게 여러 기기. endpoint는 기기 구독의 고유 키이며 계정 전환 시 재연결한다.
CREATE TABLE IF NOT EXISTS push_subscriptions (
    id BIGSERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_push_subscriptions_user ON push_subscriptions(user_id);

-- 알림 저장과 함께 발송 작업을 기록한다. 서버 재시작 뒤에도 미발송 건을 재시도한다.
CREATE TABLE IF NOT EXISTS push_deliveries (
    id BIGSERIAL PRIMARY KEY,
    notification_id INT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    subscription_id BIGINT NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
    attempts INT NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    claimed_until TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    last_error VARCHAR(255),
    UNIQUE(notification_id, subscription_id)
);
CREATE INDEX idx_push_deliveries_pending ON push_deliveries(next_attempt_at)
    WHERE sent_at IS NULL;

-- ── 로그인 세션 (Spring Session JDBC, D-3620) ─────────────────────────────
-- 세션을 메모리에 두면 Railway 재배포마다 전원이 로그아웃된다. 정의는 spring-session-jdbc의
-- schema-postgresql.sql 그대로다(라이브러리가 이 이름 · 형태를 쿼리한다). 엔티티가 아니라
-- ddl-auto=validate와 무관하고, 자동 생성은 끈다(spring.session.jdbc.initialize-schema=never).
CREATE TABLE IF NOT EXISTS SPRING_SESSION (
    PRIMARY_ID CHAR(36) NOT NULL,
    SESSION_ID CHAR(36) NOT NULL,
    CREATION_TIME BIGINT NOT NULL,
    LAST_ACCESS_TIME BIGINT NOT NULL,
    MAX_INACTIVE_INTERVAL INT NOT NULL,
    EXPIRY_TIME BIGINT NOT NULL,
    PRINCIPAL_NAME VARCHAR(100),
    CONSTRAINT SPRING_SESSION_PK PRIMARY KEY (PRIMARY_ID)
);
CREATE UNIQUE INDEX IF NOT EXISTS SPRING_SESSION_IX1 ON SPRING_SESSION (SESSION_ID);
CREATE INDEX IF NOT EXISTS SPRING_SESSION_IX2 ON SPRING_SESSION (EXPIRY_TIME);
CREATE INDEX IF NOT EXISTS SPRING_SESSION_IX3 ON SPRING_SESSION (PRINCIPAL_NAME);

CREATE TABLE IF NOT EXISTS SPRING_SESSION_ATTRIBUTES (
    SESSION_PRIMARY_ID CHAR(36) NOT NULL,
    ATTRIBUTE_NAME VARCHAR(200) NOT NULL,
    ATTRIBUTE_BYTES BYTEA NOT NULL,
    CONSTRAINT SPRING_SESSION_ATTRIBUTES_PK PRIMARY KEY (SESSION_PRIMARY_ID, ATTRIBUTE_NAME),
    CONSTRAINT SPRING_SESSION_ATTRIBUTES_FK FOREIGN KEY (SESSION_PRIMARY_ID) REFERENCES SPRING_SESSION(PRIMARY_ID) ON DELETE CASCADE
);

-- 사용자별 공동체 고정.
ALTER TABLE community_members ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT false;
-- 새 백엔드를 배포하기 전에 적용한다. 소식을 자동 게시하거나 알림을 생성하지 않는다.
CREATE TABLE IF NOT EXISTS update_posts (
    id SERIAL PRIMARY KEY,
    title VARCHAR(100) NOT NULL CHECK (length(trim(title)) > 0),
    body TEXT NOT NULL CHECK (length(trim(body)) > 0 AND length(body) <= 10000),
    photo_url TEXT,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- 새 백엔드 배포 전에 적용. 기존 나눔은 유지하며 공동체별 대화만 추가한다.
CREATE TABLE IF NOT EXISTS sharing_comments (
    id SERIAL PRIMARY KEY,
    sharing_id INT NOT NULL,
    community_id INT NOT NULL,
    author_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 1000),
    request_id UUID NOT NULL,
    updated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    parent_id INT REFERENCES sharing_comments(id) ON DELETE CASCADE,   -- 묶음의 원 댓글. 2단계까지만
    reply_to_user_id INT REFERENCES users(id) ON DELETE SET NULL,      -- @ 대상
    deleted_at TIMESTAMPTZ,                                            -- 답글이 남아 자리만 남긴 원 댓글
    FOREIGN KEY (sharing_id, community_id) REFERENCES sharing_communities(sharing_id, community_id) ON DELETE CASCADE,
    UNIQUE (sharing_id, community_id, author_id, request_id)
);
CREATE INDEX IF NOT EXISTS idx_sharing_comments_thread ON sharing_comments(sharing_id, community_id, id);
CREATE INDEX IF NOT EXISTS idx_sharing_comments_parent ON sharing_comments(parent_id) WHERE parent_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS sharing_reactions (
    sharing_id INT NOT NULL,
    community_id INT NOT NULL,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reaction_key VARCHAR(20) NOT NULL CHECK (reaction_key IN ('heart')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (sharing_id, community_id, user_id),
    FOREIGN KEY (sharing_id, community_id) REFERENCES sharing_communities(sharing_id, community_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sharing_comments_community ON sharing_comments(community_id, sharing_id);
CREATE INDEX IF NOT EXISTS idx_sharing_reactions_community ON sharing_reactions(community_id, sharing_id);

-- ── 성경읽기 챌린지 (2026-12-14) ──────────────────────────────────────────
-- 읽기표 분량은 migrations/2026-12-14_reading_plans_seed.sql로 넣는다(생성 파일).

-- 읽기표 한 개. slug가 주소에 쓰인다(/bible/reading/{slug}/{날짜}).
CREATE TABLE IF NOT EXISTS reading_plans (
    id SERIAL PRIMARY KEY,
    slug VARCHAR(60) NOT NULL UNIQUE,
    title VARCHAR(100) NOT NULL,
    description TEXT,
    guide_url TEXT,                         -- 읽기표를 만든 곳의 안내 페이지. 참여 시트에 링크로 보인다
    starts_on DATE NOT NULL,
    ends_on DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT reading_plans_period_valid CHECK (ends_on >= starts_on)
);

-- 하루에 차례로 읽는 부분(칼럼)의 이름. 시광 읽기표는 네 개다.
CREATE TABLE IF NOT EXISTS reading_plan_tracks (
    plan_id INT NOT NULL REFERENCES reading_plans(id) ON DELETE CASCADE,
    track SMALLINT NOT NULL,
    title VARCHAR(50) NOT NULL,
    range_label VARCHAR(50) NOT NULL,
    PRIMARY KEY (plan_id, track)
);

-- 날짜 · 칼럼별 분량. 행이 있는 날짜가 곧 읽는 날이다(주말은 행이 없다).
-- `욥 42·시 1-2`처럼 권을 넘는 칸은 같은 날 같은 칼럼의 position 1, 2로 나뉜다.
-- start_verse가 NULL이면 장의 처음부터, end_verse가 NULL이면 장의 끝까지다.
CREATE TABLE IF NOT EXISTS reading_plan_passages (
    plan_id INT NOT NULL REFERENCES reading_plans(id) ON DELETE CASCADE,
    read_on DATE NOT NULL,
    track SMALLINT NOT NULL,
    position SMALLINT NOT NULL,
    book VARCHAR(10) NOT NULL,              -- 프론트 성경 데이터의 권 코드. 예: gn
    start_chapter SMALLINT NOT NULL,
    start_verse SMALLINT,
    end_chapter SMALLINT NOT NULL,
    end_verse SMALLINT,
    PRIMARY KEY (plan_id, read_on, track, position),
    CONSTRAINT reading_plan_passages_range_valid CHECK (start_chapter >= 1 AND end_chapter >= start_chapter)
);

-- 참여. 눌러야 참여한다. remind_at은 KST 기준 알림 시각이고 NULL이면 알림을 받지 않는다.
-- last_reminded_on은 같은 날 두 번 보내지 않기 위한 표시다.
CREATE TABLE IF NOT EXISTS reading_participants (
    plan_id INT NOT NULL REFERENCES reading_plans(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    remind_at TIME,
    last_reminded_on DATE,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (plan_id, user_id)
);

-- 하루 완료. 네 칼럼을 다 읽고 누르는 '다 읽었어요' 한 번이 한 행이다.
-- completed_at으로 그날 읽었는지 나중에 채웠는지 구분할 수 있다(이벤트 추첨용).
CREATE TABLE IF NOT EXISTS reading_completions (
    plan_id INT NOT NULL REFERENCES reading_plans(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    read_on DATE NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (plan_id, user_id, read_on)
);
-- "이 날 읽은 사람" 조회 경로.
CREATE INDEX IF NOT EXISTS idx_reading_completions_day ON reading_completions(plan_id, read_on);

-- ── 나눔 딱지 (2026-12-18) ────────────────────────────────────────────────
-- 나눔 끝에 붙는 참고 목록. 한 줄이 딱지 하나이고, 누르면 그 자리로 간다.
-- kind='bible': 한 장 안의 절 범위(book · chapter · verse_start~verse_end). 한 절이면 시작과 끝이 같다.
-- kind='reading_day': 읽기 챌린지의 하루(plan_slug · read_on). 누르면 그 날 화면으로 간다.
-- kind='catechism': 신앙고백 문서의 문 범위(doc · question_start~question_end, 2026-12-19). doc은 프론트 features/creeds/docs.ts의 slug다.
-- sharings의 옛 성경 참조 4컬럼은 쓰지 않는다.
-- position은 0부터 보이는 순서다. 0~9라 한 글에 10개까지다.
CREATE TABLE IF NOT EXISTS sharing_refs (
    sharing_id INT NOT NULL REFERENCES sharings(id) ON DELETE CASCADE,
    position SMALLINT NOT NULL,
    kind VARCHAR(20) NOT NULL,
    book VARCHAR(10),                       -- 프론트 성경 데이터의 권 코드. 예: gn
    chapter SMALLINT,
    verse_start SMALLINT,
    verse_end SMALLINT,
    plan_slug VARCHAR(60) REFERENCES reading_plans(slug) ON DELETE CASCADE ON UPDATE CASCADE,
    read_on DATE,
    doc VARCHAR(20),                        -- 신앙고백 문서 slug. 예: heidelberg
    question_start SMALLINT,
    question_end SMALLINT,
    PRIMARY KEY (sharing_id, position),
    CONSTRAINT sharing_refs_position_valid CHECK (position BETWEEN 0 AND 9),
    CONSTRAINT sharing_refs_kind_valid CHECK (kind IN ('bible', 'reading_day', 'catechism')),
    CONSTRAINT sharing_refs_shape CHECK (
        (kind = 'bible' AND book IS NOT NULL AND chapter >= 1 AND verse_start >= 1
            AND verse_end >= verse_start AND plan_slug IS NULL AND read_on IS NULL
            AND doc IS NULL AND question_start IS NULL AND question_end IS NULL) OR
        (kind = 'reading_day' AND plan_slug IS NOT NULL AND read_on IS NOT NULL
            AND book IS NULL AND chapter IS NULL AND verse_start IS NULL AND verse_end IS NULL
            AND doc IS NULL AND question_start IS NULL AND question_end IS NULL) OR
        (kind = 'catechism' AND doc IS NOT NULL AND question_start >= 1 AND question_end >= question_start
            AND book IS NULL AND chapter IS NULL AND verse_start IS NULL AND verse_end IS NULL
            AND plan_slug IS NULL AND read_on IS NULL)
    )
);
