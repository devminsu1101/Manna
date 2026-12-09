package com.manna.backend.sharing;

import com.manna.backend.common.ApiException;
import com.manna.backend.notification.NotificationService;
import com.manna.backend.prayer.PrayerService;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 대화는 글과 공동체의 쌍에 속한다. 글 작성자도 현재 active 멤버여야 읽고 참여한다. */
@Service
@Transactional
public class SharingDiscussionService {
    private final JdbcTemplate jdbc;
    private final NotificationService notifications;
    public SharingDiscussionService(JdbcTemplate jdbc, NotificationService notifications) {
        this.jdbc = jdbc;
        this.notifications = notifications;
    }
    public record Counts(long comments, long reactions, boolean hearted) {}
    /** parentId가 있으면 답글이다. 삭제되어 자리만 남은 댓글은 author가 null이다. */
    public record Comment(int id, Integer parentId, SharingService.Author author, String replyToName, String body,
            OffsetDateTime createdAt, boolean mine, boolean edited, boolean deleted) {}
    public record Reaction(String key, long count, boolean mine) {}
    public record Discussion(List<Comment> comments, boolean hasMore, long commentCount, List<Reaction> reactions) {}
    private static final List<String> KEYS = List.of("heart");
    private static final String DELETED_BODY = "삭제된 댓글입니다";
    private static final String SELECT_COMMENT = """
        SELECT c.*, u.name, u.profile_image_url, r.name AS reply_to_name FROM sharing_comments c
        JOIN users u ON u.id = c.author_id LEFT JOIN users r ON r.id = c.reply_to_user_id
        """;

    private static RowMapper<Comment> commentMapper(int me) {
        return (rs, row) -> {
            boolean deleted = rs.getObject("deleted_at") != null;
            return new Comment(rs.getInt("id"), (Integer) rs.getObject("parent_id"),
                deleted ? null : new SharingService.Author(rs.getInt("author_id"), rs.getString("name"), rs.getString("profile_image_url")),
                rs.getString("reply_to_name"), rs.getString("body"),
                rs.getObject("created_at", OffsetDateTime.class).atZoneSameInstant(PrayerService.KST).toOffsetDateTime(),
                !deleted && rs.getInt("author_id") == me, rs.getObject("updated_at") != null, deleted);
        };
    }

    public boolean canParticipate(int me, int sharing, Integer room) {
        if (room == null) return false;
        return Boolean.TRUE.equals(jdbc.queryForObject("""
            SELECT EXISTS (SELECT 1 FROM sharing_communities sc
            JOIN sharings s ON s.id = sc.sharing_id
            JOIN community_members m ON m.community_id = sc.community_id
            WHERE sc.sharing_id = ? AND sc.community_id = ? AND s.type IN ('daily','scripture')
            AND m.user_id = ? AND m.status = 'active')
            """, Boolean.class, sharing, room, me));
    }
    private void requireAccess(int me, int sharing, int room) {
        if (!canParticipate(me, sharing, room)) throw ApiException.notFound("없는 나눔입니다.");
    }

    /** 목록에서는 방 전체 집계를 한 번만 조회한다. 자리만 남은 삭제 댓글은 세지 않는다. */
    @Transactional(readOnly = true)
    public Map<Integer, Counts> counts(int room, int me) {
        Map<Integer, Counts> result = new HashMap<>();
        jdbc.query("""
            SELECT sharing_id, sum(comments) AS comments, sum(reactions) AS reactions, bool_or(hearted) AS hearted FROM (
              SELECT sharing_id, count(*) AS comments, 0 AS reactions, false AS hearted FROM sharing_comments
              WHERE community_id = ? AND deleted_at IS NULL GROUP BY sharing_id
              UNION ALL
              SELECT sharing_id, 0, count(*), bool_or(user_id = ?) FROM sharing_reactions WHERE community_id = ? GROUP BY sharing_id
            ) c GROUP BY sharing_id
            """, rs -> { result.put(rs.getInt("sharing_id"), new Counts(rs.getLong("comments"), rs.getLong("reactions"), rs.getBoolean("hearted"))); }, room, me, room);
        return result;
    }

    /** 원 댓글 최신 50개와 그 답글 전부를 묶음 순(원 댓글, 답글들)으로 돌려준다. before는 첫 원 댓글 ID. */
    @Transactional(readOnly = true)
    public Discussion read(int me, int sharing, int room, Integer before) {
        requireAccess(me, sharing, room);
        // ponytail: 묶음 안 답글은 페이징하지 않는다. 한 묶음이 수백 건을 넘으면 답글에도 커서를 붙인다.
        List<Comment> comments = new ArrayList<>(jdbc.query("""
            WITH roots AS (SELECT id FROM sharing_comments
              WHERE sharing_id = ? AND community_id = ? AND parent_id IS NULL AND id < ? ORDER BY id DESC LIMIT 51)
            """ + SELECT_COMMENT + """
            WHERE c.id IN (SELECT id FROM roots) OR c.parent_id IN (SELECT id FROM roots)
            ORDER BY COALESCE(c.parent_id, c.id), c.id
            """, commentMapper(me), sharing, room, before == null ? Integer.MAX_VALUE : before));
        boolean more = comments.stream().filter(c -> c.parentId() == null).count() > 50;
        if (more) {
            // 가장 오래된 묶음(맨 앞 원 댓글과 그 답글)을 뺀다.
            comments.remove(0);
            while (!comments.isEmpty() && comments.get(0).parentId() != null) comments.remove(0);
        }
        long count = jdbc.queryForObject("SELECT count(*) FROM sharing_comments WHERE sharing_id = ? AND community_id = ? AND deleted_at IS NULL",
            Long.class, sharing, room);
        return new Discussion(comments, more, count, reactions(me, sharing, room));
    }

    public Comment comment(int me, int sharing, int room, String body, UUID requestId, Integer replyTo) {
        requireAccess(me, sharing, room);
        if (body == null || body.isBlank() || body.length() > 1000) throw ApiException.badRequest("댓글은 1~1000자로 입력해 주세요.");
        Integer parent = null, target = null;
        if (replyTo != null) {
            // 같은 글·방의 살아 있는 댓글에만 답한다. 답글에 답하면 같은 묶음에 붙고 @만 그 사람이 된다.
            List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT COALESCE(parent_id, id) AS parent, author_id FROM sharing_comments
                WHERE id = ? AND sharing_id = ? AND community_id = ? AND deleted_at IS NULL
                """, replyTo, sharing, room);
            if (rows.isEmpty()) throw ApiException.notFound("없는 댓글입니다.");
            parent = ((Number) rows.get(0).get("parent")).intValue();
            target = ((Number) rows.get(0).get("author_id")).intValue();
        }
        List<Integer> inserted = jdbc.queryForList("""
            INSERT INTO sharing_comments(sharing_id, community_id, author_id, body, request_id, parent_id, reply_to_user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (sharing_id, community_id, author_id, request_id) DO NOTHING RETURNING id
            """, Integer.class, sharing, room, me, body.strip(), requestId, parent, target);
        if (!inserted.isEmpty()) {
            Integer author = jdbc.queryForObject("SELECT author_id FROM sharings WHERE id = ?", Integer.class, sharing);
            String name = jdbc.queryForObject("SELECT name FROM users WHERE id = ?", String.class, me);
            String link = "/sharings/" + sharing + "?communityId=" + room + "#comments";
            // @ 대상이 글 주인이기도 하면 답글 알림 한 번만 보낸다.
            if (target != null && target != me && canParticipate(target, sharing, room))
                notifications.notify(List.of(target), "sharing_comment", name + "님이 내 댓글에 답글을 남겼어요", link);
            if (author != me && !author.equals(target) && canParticipate(author, sharing, room))
                notifications.notify(List.of(author), "sharing_comment", name + "님이 나눔에 댓글을 남겼어요", link);
        }
        return jdbc.queryForObject(SELECT_COMMENT + "WHERE c.sharing_id = ? AND c.community_id = ? AND c.author_id = ? AND c.request_id = ?",
            commentMapper(me), sharing, room, me, requestId);
    }

    public Comment update(int me, int sharing, int room, int comment, String body) {
        requireAccess(me, sharing, room);
        if (body == null || body.isBlank() || body.length() > 1000) throw ApiException.badRequest("댓글은 1~1000자로 입력해 주세요.");
        List<Integer> authors = jdbc.queryForList("""
            SELECT author_id FROM sharing_comments
            WHERE id = ? AND sharing_id = ? AND community_id = ? AND deleted_at IS NULL FOR UPDATE
            """, Integer.class, comment, sharing, room);
        if (authors.isEmpty()) throw ApiException.notFound("없는 댓글입니다.");
        if (authors.get(0) != me) throw ApiException.forbidden("본인 댓글만 수정할 수 있습니다.");
        // 동일 본문 재저장·재시도는 수정 시각을 바꾸지 않는다. 수정 알림도 보내지 않고 답글 대상도 그대로다.
        jdbc.update("UPDATE sharing_comments SET body = ?, updated_at = now() WHERE id = ? AND body IS DISTINCT FROM ?",
            body.strip(), comment, body.strip());
        return jdbc.queryForObject(SELECT_COMMENT + "WHERE c.id = ?", commentMapper(me), comment);
    }

    /** 답글이 달린 원 댓글은 본문을 지우고 자리만 남긴다. 마지막 답글이 지워지면 그 자리도 없앤다. */
    public void delete(int me, int sharing, int room, int comment) {
        requireAccess(me, sharing, room);
        List<Map<String, Object>> rows = jdbc.queryForList("""
            SELECT author_id, parent_id FROM sharing_comments
            WHERE id = ? AND sharing_id = ? AND community_id = ? AND deleted_at IS NULL FOR UPDATE
            """, comment, sharing, room);
        if (rows.isEmpty()) return;
        if (((Number) rows.get(0).get("author_id")).intValue() != me) throw ApiException.forbidden("본인 댓글만 삭제할 수 있습니다.");
        if (Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM sharing_comments WHERE parent_id = ?)", Boolean.class, comment))) {
            jdbc.update("UPDATE sharing_comments SET body = ?, deleted_at = now(), updated_at = NULL WHERE id = ?", DELETED_BODY, comment);
            return;
        }
        jdbc.update("DELETE FROM sharing_comments WHERE id = ?", comment);
        Object parent = rows.get(0).get("parent_id");
        if (parent != null) jdbc.update("""
            DELETE FROM sharing_comments p WHERE p.id = ? AND p.deleted_at IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM sharing_comments r WHERE r.parent_id = p.id)
            """, parent);
    }

    public List<Reaction> react(int me, int sharing, int room, String key) {
        requireAccess(me, sharing, room);
        if (key == null) {
            jdbc.update("DELETE FROM sharing_reactions WHERE sharing_id = ? AND community_id = ? AND user_id = ?", sharing, room, me);
        } else {
            if (!KEYS.contains(key)) throw ApiException.badRequest("지원하지 않는 반응입니다.");
            jdbc.update("""
                INSERT INTO sharing_reactions(sharing_id, community_id, user_id, reaction_key) VALUES (?, ?, ?, ?)
                ON CONFLICT (sharing_id, community_id, user_id) DO UPDATE SET reaction_key = EXCLUDED.reaction_key
                """, sharing, room, me, key);
        }
        return reactions(me, sharing, room);
    }
    /** 하트를 누른 사람을 누른 순서로 돌려준다. 하트를 누를 수 있는 사람(그 방의 active 멤버)만 본다. */
    @Transactional(readOnly = true)
    public List<SharingService.Author> reactors(int me, int sharing, int room) {
        requireAccess(me, sharing, room);
        // ponytail: 페이징 없음. 방 인원이 상한이다. 방이 수백 명이 되면 커서를 붙인다.
        return jdbc.query("""
            SELECT u.id, u.name, u.profile_image_url FROM sharing_reactions r JOIN users u ON u.id = r.user_id
            WHERE r.sharing_id = ? AND r.community_id = ? ORDER BY r.created_at, u.id
            """, (rs, row) -> new SharingService.Author(rs.getInt("id"), rs.getString("name"), rs.getString("profile_image_url")),
            sharing, room);
    }
    private List<Reaction> reactions(int me, int sharing, int room) {
        Map<String, Reaction> found = new HashMap<>();
        jdbc.query("""
            SELECT reaction_key, count(*) AS n, bool_or(user_id = ?) AS mine FROM sharing_reactions
            WHERE sharing_id = ? AND community_id = ? GROUP BY reaction_key
            """, rs -> { String key = rs.getString("reaction_key"); found.put(key, new Reaction(key, rs.getLong("n"), rs.getBoolean("mine"))); }, me, sharing, room);
        return KEYS.stream().map(key -> found.getOrDefault(key, new Reaction(key, 0, false))).toList();
    }
}
