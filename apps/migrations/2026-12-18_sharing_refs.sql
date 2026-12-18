-- 새 백엔드 배포 전에 적용. 2026-12-14_reading_plans.sql 다음이다(reading_plans.slug를 참조한다). 여러 번 실행해도 안전하다.
-- ── 나눔 딱지 (2026-12-18) ────────────────────────────────────────────────
-- 나눔 끝에 붙는 참고 목록. 한 줄이 딱지 하나이고, 누르면 그 자리로 간다.
-- kind='bible': 한 장 안의 절 범위(book · chapter · verse_start~verse_end). 한 절이면 시작과 끝이 같다.
-- kind='reading_day': 읽기 챌린지의 하루(plan_slug · read_on). 누르면 그 날 화면으로 간다.
-- 나중에 신앙고백과 요리문답이 들어오면 kind를 더한다. sharings의 옛 성경 참조 4컬럼은 쓰지 않는다.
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
    PRIMARY KEY (sharing_id, position),
    CONSTRAINT sharing_refs_position_valid CHECK (position BETWEEN 0 AND 9),
    CONSTRAINT sharing_refs_kind_valid CHECK (kind IN ('bible', 'reading_day')),
    CONSTRAINT sharing_refs_shape CHECK (
        (kind = 'bible' AND book IS NOT NULL AND chapter >= 1 AND verse_start >= 1
            AND verse_end >= verse_start AND plan_slug IS NULL AND read_on IS NULL) OR
        (kind = 'reading_day' AND plan_slug IS NOT NULL AND read_on IS NOT NULL
            AND book IS NULL AND chapter IS NULL AND verse_start IS NULL AND verse_end IS NULL)
    )
);
