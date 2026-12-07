-- 새 백엔드 배포 전에 적용. 기존 글은 모두 사진 없음('{}')이 된다. 여러 번 실행해도 안전하다.
-- photo_urls: 나눔에 붙인 사진 주소(Vercel Blob), 배열 순서가 보이는 순서. 최대 5장.
ALTER TABLE sharings ADD COLUMN IF NOT EXISTS photo_urls TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE sharings DROP CONSTRAINT IF EXISTS sharings_photo_count;
ALTER TABLE sharings ADD CONSTRAINT sharings_photo_count CHECK (cardinality(photo_urls) <= 5);
