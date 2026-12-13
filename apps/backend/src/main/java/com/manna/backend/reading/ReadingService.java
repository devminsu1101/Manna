package com.manna.backend.reading;

import com.manna.backend.common.ApiException;
import com.manna.backend.prayer.PrayerService;
import java.sql.Date;
import java.sql.Time;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 성경읽기 챌린지의 규칙.
 *
 * <p>읽기표는 날짜별 분량이 미리 정해진 달력이다. {@code reading_plan_passages}에 행이 있는 날짜가
 * 읽는 날이고, 없는 날(주말)은 쉬는 날이다. 본문은 프론트가 갖고 있으므로 여기서는 권 코드와
 * 장·절 범위만 준다.
 *
 * <p>완료는 하루 단위다. 네 칼럼을 모아 보여 주는 이유가 다 읽게 하려는 것이라 칼럼별로 나누지
 * 않는다. 지난 날은 나중에 채울 수 있고 앞날은 그날이 와야 채울 수 있다. "오늘"은 KST다.
 *
 * <p>읽기표 조회는 로그인 없이도 된다 — 그때 {@code me}는 null이다. 누가 읽었는지는 나와 active로
 * 같은 공동체에 있는 참여자만 보인다(중보기도실과 같은 기준).
 */
@Service
public class ReadingService {

    private final JdbcTemplate jdbc;

    public ReadingService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ── 응답 ─────────────────────────────────────────────────────────────

    /** dueDays = 오늘까지 읽었어야 하는 날 수. completedDays와의 차이가 앞섬·뒤처짐이다. */
    public record Progress(int completedDays, int dueDays, int totalDays) {}

    /** remindAt은 "HH:mm"(KST), 알림을 끄면 null. */
    public record Mine(boolean joined, String remindAt, Progress progress) {}

    /** guideUrl은 읽기표를 만든 곳의 안내 페이지. 없으면 null. */
    public record PlanSummary(
            String slug, String title, String description, String guideUrl,
            String startsOn, String endsOn, int totalDays, Mine me) {}

    public record PlanList(List<PlanSummary> plans) {}

    public record Track(int track, String title, String rangeLabel) {}

    public record PlanDetail(
            String slug, String title, String description, String guideUrl, String startsOn, String endsOn,
            List<Track> tracks, List<String> days, Mine me, List<String> completedDates) {}

    /** startVerse가 null이면 장의 처음부터, endVerse가 null이면 장의 끝까지. */
    public record Passage(String book, int startChapter, Integer startVerse, int endChapter, Integer endVerse) {}

    public record TrackPassages(int track, List<Passage> passages) {}

    public record Reader(Integer userId, String name, String profileImageUrl, boolean completed) {}

    public record Day(String date, List<TrackPassages> tracks, boolean completed, List<Reader> readers) {}

    private record PlanRow(
            int id, String slug, String title, String description, String guideUrl,
            LocalDate startsOn, LocalDate endsOn) {}

    static LocalDate today() {
        return LocalDate.now(PrayerService.KST);
    }

    // ── 조회 ─────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public PlanList plans(Integer me) {
        List<PlanRow> rows = jdbc.query(
            "SELECT id, slug, title, description, guide_url, starts_on, ends_on FROM reading_plans ORDER BY starts_on, id",
            (rs, n) -> planRow(rs));
        return new PlanList(rows.stream().map(plan -> summary(plan, me)).toList());
    }

    @Transactional(readOnly = true)
    public PlanDetail plan(String slug, Integer me) {
        PlanRow plan = find(slug);
        List<Track> tracks = jdbc.query(
            "SELECT track, title, range_label FROM reading_plan_tracks WHERE plan_id = ? ORDER BY track",
            (rs, n) -> new Track(rs.getInt(1), rs.getString(2), rs.getString(3)), plan.id());
        List<String> days = jdbc.query(
            "SELECT DISTINCT read_on FROM reading_plan_passages WHERE plan_id = ? ORDER BY read_on",
            (rs, n) -> rs.getDate(1).toLocalDate().toString(), plan.id());
        List<String> completed = me == null ? List.of() : jdbc.query(
            "SELECT read_on FROM reading_completions WHERE plan_id = ? AND user_id = ? ORDER BY read_on",
            (rs, n) -> rs.getDate(1).toLocalDate().toString(), plan.id(), me);
        return new PlanDetail(plan.slug(), plan.title(), plan.description(), plan.guideUrl(), plan.startsOn().toString(),
            plan.endsOn().toString(), tracks, days, mine(plan, me), completed);
    }

    @Transactional(readOnly = true)
    public Day day(String slug, LocalDate date, Integer me) {
        PlanRow plan = find(slug);
        Map<Integer, List<Passage>> byTrack = new LinkedHashMap<>();
        jdbc.query(
            "SELECT track, book, start_chapter, start_verse, end_chapter, end_verse FROM reading_plan_passages "
                + "WHERE plan_id = ? AND read_on = ? ORDER BY track, position",
            rs -> {
                byTrack.computeIfAbsent(rs.getInt(1), key -> new ArrayList<>()).add(new Passage(
                    rs.getString(2), rs.getInt(3), (Integer) rs.getObject(4), rs.getInt(5), (Integer) rs.getObject(6)));
            },
            plan.id(), Date.valueOf(date));
        if (byTrack.isEmpty()) {
            throw ApiException.notFound("읽는 날이 아닙니다.");
        }
        List<TrackPassages> tracks = byTrack.entrySet().stream()
            .map(entry -> new TrackPassages(entry.getKey(), entry.getValue())).toList();
        if (me == null) {
            return new Day(date.toString(), tracks, false, List.of());
        }
        boolean completed = Boolean.TRUE.equals(jdbc.queryForObject(
            "SELECT EXISTS (SELECT 1 FROM reading_completions WHERE plan_id = ? AND user_id = ? AND read_on = ?)",
            Boolean.class, plan.id(), me, Date.valueOf(date)));
        // 나와 active로 같은 공동체에 있는 참여자. 읽은 사람이 먼저 온다.
        List<Reader> readers = jdbc.query(
            "SELECT u.id, u.name, u.profile_image_url, (c.user_id IS NOT NULL) AS completed "
                + "FROM reading_participants p JOIN users u ON u.id = p.user_id "
                + "LEFT JOIN reading_completions c ON c.plan_id = p.plan_id AND c.user_id = p.user_id AND c.read_on = ? "
                + "WHERE p.plan_id = ? AND p.user_id <> ? AND EXISTS ("
                + "  SELECT 1 FROM community_members mine JOIN community_members theirs "
                + "    ON theirs.community_id = mine.community_id "
                + "  WHERE mine.user_id = ? AND mine.status = 'active' "
                + "    AND theirs.user_id = p.user_id AND theirs.status = 'active') "
                + "ORDER BY completed DESC, c.completed_at, u.name",
            (rs, n) -> new Reader(rs.getInt(1), rs.getString(2), rs.getString(3), rs.getBoolean(4)),
            Date.valueOf(date), plan.id(), me, me);
        return new Day(date.toString(), tracks, completed, readers);
    }

    // ── 참여 · 알림 시각 ─────────────────────────────────────────────────

    /** 참여하거나 알림 시각을 바꾼다. 이미 참여했으면 시각만 바뀐다. */
    @Transactional
    public Mine participate(String slug, Integer me, String remindAt) {
        PlanRow plan = find(slug);
        LocalTime time = parseRemindAt(remindAt);
        // 오늘 그 시각이 이미 지났으면 오늘은 보낸 것으로 친다. 아니면 저녁에 참여한 사람이
        // 아침 7시 알림을 그 자리에서 받는다.
        LocalDate reminded = time != null && !time.isAfter(LocalTime.now(PrayerService.KST)) ? today() : null;
        jdbc.update(
            "INSERT INTO reading_participants (plan_id, user_id, remind_at, last_reminded_on) VALUES (?, ?, ?, ?) "
                + "ON CONFLICT (plan_id, user_id) DO UPDATE SET remind_at = EXCLUDED.remind_at, "
                + "last_reminded_on = GREATEST(reading_participants.last_reminded_on, EXCLUDED.last_reminded_on)",
            plan.id(), me, time == null ? null : Time.valueOf(time), reminded == null ? null : Date.valueOf(reminded));
        return mine(plan, me);
    }

    /** 그만둔다. 완료 기록은 남겨 두어 다시 참여하면 이어진다. */
    @Transactional
    public void leave(String slug, Integer me) {
        jdbc.update("DELETE FROM reading_participants WHERE plan_id = ? AND user_id = ?", find(slug).id(), me);
    }

    // ── 다 읽었어요 ──────────────────────────────────────────────────────

    @Transactional
    public Progress complete(String slug, LocalDate date, Integer me) {
        PlanRow plan = find(slug);
        requireParticipant(plan, me);
        if (date.isAfter(today())) {
            throw ApiException.badRequest("아직 오지 않은 날은 완료할 수 없어요.");
        }
        Integer passages = jdbc.queryForObject(
            "SELECT count(*) FROM reading_plan_passages WHERE plan_id = ? AND read_on = ?",
            Integer.class, plan.id(), Date.valueOf(date));
        if (passages == null || passages == 0) {
            throw ApiException.notFound("읽는 날이 아닙니다.");
        }
        jdbc.update(
            "INSERT INTO reading_completions (plan_id, user_id, read_on) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
            plan.id(), me, Date.valueOf(date));
        return progress(plan, me);
    }

    @Transactional
    public Progress uncomplete(String slug, LocalDate date, Integer me) {
        PlanRow plan = find(slug);
        jdbc.update("DELETE FROM reading_completions WHERE plan_id = ? AND user_id = ? AND read_on = ?",
            plan.id(), me, Date.valueOf(date));
        return progress(plan, me);
    }

    // ── 내부 ─────────────────────────────────────────────────────────────

    static LocalDate parseDate(String value) {
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException e) {
            throw ApiException.notFound("읽는 날이 아닙니다.");
        }
    }

    /** "HH:mm", 30분 단위만. null이나 빈 값은 알림 끄기. */
    static LocalTime parseRemindAt(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            LocalTime time = LocalTime.parse(value);
            if (time.getMinute() % 30 != 0 || time.getSecond() != 0 || time.getNano() != 0) {
                throw ApiException.badRequest("알림 시각은 30분 단위로 정해 주세요.");
            }
            return time;
        } catch (DateTimeParseException e) {
            throw ApiException.badRequest("알림 시각 형식이 올바르지 않습니다.");
        }
    }

    private PlanRow find(String slug) {
        return jdbc.query(
                "SELECT id, slug, title, description, guide_url, starts_on, ends_on FROM reading_plans WHERE slug = ?",
                (rs, n) -> planRow(rs), slug)
            .stream().findFirst().orElseThrow(() -> ApiException.notFound("없는 읽기표입니다."));
    }

    private static PlanRow planRow(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new PlanRow(rs.getInt(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5),
            rs.getDate(6).toLocalDate(), rs.getDate(7).toLocalDate());
    }

    private void requireParticipant(PlanRow plan, Integer me) {
        Boolean joined = jdbc.queryForObject(
            "SELECT EXISTS (SELECT 1 FROM reading_participants WHERE plan_id = ? AND user_id = ?)",
            Boolean.class, plan.id(), me);
        if (!Boolean.TRUE.equals(joined)) {
            throw ApiException.forbidden("챌린지에 먼저 참여해 주세요.");
        }
    }

    private PlanSummary summary(PlanRow plan, Integer me) {
        return new PlanSummary(plan.slug(), plan.title(), plan.description(), plan.guideUrl(), plan.startsOn().toString(),
            plan.endsOn().toString(), totalDays(plan), mine(plan, me));
    }

    private Mine mine(PlanRow plan, Integer me) {
        if (me == null) {
            return null;
        }
        List<String> remindAt = jdbc.query(
            "SELECT to_char(remind_at, 'HH24:MI') FROM reading_participants WHERE plan_id = ? AND user_id = ?",
            (rs, n) -> rs.getString(1), plan.id(), me);
        return new Mine(!remindAt.isEmpty(), remindAt.isEmpty() ? null : remindAt.get(0), progress(plan, me));
    }

    private int totalDays(PlanRow plan) {
        return count("SELECT count(DISTINCT read_on) FROM reading_plan_passages WHERE plan_id = ?", plan.id());
    }

    private Progress progress(PlanRow plan, Integer me) {
        int completed = count(
            "SELECT count(*) FROM reading_completions WHERE plan_id = ? AND user_id = ?", plan.id(), me);
        int due = count(
            "SELECT count(DISTINCT read_on) FROM reading_plan_passages WHERE plan_id = ? AND read_on <= ?",
            plan.id(), Date.valueOf(today()));
        return new Progress(completed, due, totalDays(plan));
    }

    private int count(String sql, Object... args) {
        Integer value = jdbc.queryForObject(sql, Integer.class, args);
        return value == null ? 0 : value;
    }
}
