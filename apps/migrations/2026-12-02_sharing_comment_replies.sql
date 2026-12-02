-- 새 백엔드 배포 전에 적용. 기존 댓글은 모두 일반 댓글(parent_id NULL)로 유지한다.
-- parent_id: 묶음의 원 댓글(2단계까지만). reply_to_user_id: @ 대상. deleted_at: 답글이 남아 자리만 남긴 원 댓글.
ALTER TABLE sharing_comments ADD COLUMN IF NOT EXISTS parent_id INT REFERENCES sharing_comments(id) ON DELETE CASCADE;
ALTER TABLE sharing_comments ADD COLUMN IF NOT EXISTS reply_to_user_id INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE sharing_comments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_sharing_comments_parent ON sharing_comments(parent_id) WHERE parent_id IS NOT NULL;
