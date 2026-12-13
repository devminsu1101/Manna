-- 성경읽기 챌린지. 적용 후 2026-12-14_reading_plans_seed.sql을 실행해 읽기표를 넣는다.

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
-- 이 파일의 첫 판(guide_url 없음)을 이미 적용한 DB를 위한 줄. 새 DB에서는 아무 일도 하지 않는다.
ALTER TABLE reading_plans ADD COLUMN IF NOT EXISTS guide_url TEXT;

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
