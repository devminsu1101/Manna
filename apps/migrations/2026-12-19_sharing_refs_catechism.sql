-- 새 백엔드 배포 전에 적용. 2026-12-18_sharing_refs.sql 다음이다. 여러 번 실행해도 안전하다.
-- ── 나눔 딱지: 요리문답 (2026-12-19) ─────────────────────────────────────
-- kind='catechism': 신앙고백 문서의 문 범위(doc · question_start~question_end). 한 문이면 시작과 끝이 같다.
-- doc은 프론트 features/creeds/docs.ts의 slug다. 지금은 'heidelberg'(129문) 하나다.
ALTER TABLE sharing_refs ADD COLUMN IF NOT EXISTS doc VARCHAR(20);
ALTER TABLE sharing_refs ADD COLUMN IF NOT EXISTS question_start SMALLINT;
ALTER TABLE sharing_refs ADD COLUMN IF NOT EXISTS question_end SMALLINT;

ALTER TABLE sharing_refs DROP CONSTRAINT IF EXISTS sharing_refs_kind_valid;
ALTER TABLE sharing_refs ADD CONSTRAINT sharing_refs_kind_valid CHECK (kind IN ('bible', 'reading_day', 'catechism'));

ALTER TABLE sharing_refs DROP CONSTRAINT IF EXISTS sharing_refs_shape;
ALTER TABLE sharing_refs ADD CONSTRAINT sharing_refs_shape CHECK (
    (kind = 'bible' AND book IS NOT NULL AND chapter >= 1 AND verse_start >= 1
        AND verse_end >= verse_start AND plan_slug IS NULL AND read_on IS NULL
        AND doc IS NULL AND question_start IS NULL AND question_end IS NULL) OR
    (kind = 'reading_day' AND plan_slug IS NOT NULL AND read_on IS NOT NULL
        AND book IS NULL AND chapter IS NULL AND verse_start IS NULL AND verse_end IS NULL
        AND doc IS NULL AND question_start IS NULL AND question_end IS NULL) OR
    (kind = 'catechism' AND doc IS NOT NULL AND question_start >= 1 AND question_end >= question_start
        AND book IS NULL AND chapter IS NULL AND verse_start IS NULL AND verse_end IS NULL
        AND plan_slug IS NULL AND read_on IS NULL)
);
