package com.manna.backend.reading;

import com.manna.backend.notification.NotificationService;
import com.manna.backend.prayer.PrayerService;
import java.sql.Date;
import java.sql.Time;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 참여자가 정한 시각에 "오늘 읽을 분량"을 알린다.
 *
 * <p>5분마다 돌면서 "알림 시각이 지났고, 오늘 아직 안 보냈고, 오늘이 읽는 날이고, 아직 안 읽은"
 * 사람을 찾는다. 정각에만 맞추지 않고 '지났는가'로 보는 이유는 재배포로 그 시각을 건너뛰어도
 * 다음 실행에서 따라잡기 위해서다. {@code last_reminded_on}을 먼저 바꾸고 바뀐 행에만 보내므로
 * 두 번 돌아도 한 번만 간다.
 */
@Component
public class ReadingReminderJob {

    static final String TYPE = "reading_reminder";

    private final JdbcTemplate jdbc;
    private final NotificationService notifications;

    public ReadingReminderJob(JdbcTemplate jdbc, NotificationService notifications) {
        this.jdbc = jdbc;
        this.notifications = notifications;
    }

    private record Due(int planId, int userId, String slug, String title) {}

    @Scheduled(cron = "0 */5 * * * *", zone = "Asia/Seoul")
    public void tick() {
        runAt(LocalDate.now(PrayerService.KST), LocalTime.now(PrayerService.KST));
    }

    public void runAt(LocalDate today, LocalTime now) {
        Date day = Date.valueOf(today);
        List<Due> due = jdbc.query(
            "SELECT p.plan_id, p.user_id, pl.slug, pl.title FROM reading_participants p "
                + "JOIN reading_plans pl ON pl.id = p.plan_id "
                + "WHERE p.remind_at IS NOT NULL AND p.remind_at <= ? "
                + "AND (p.last_reminded_on IS NULL OR p.last_reminded_on < ?) "
                + "AND EXISTS (SELECT 1 FROM reading_plan_passages g WHERE g.plan_id = p.plan_id AND g.read_on = ?) "
                + "AND NOT EXISTS (SELECT 1 FROM reading_completions c "
                + "  WHERE c.plan_id = p.plan_id AND c.user_id = p.user_id AND c.read_on = ?)",
            (rs, n) -> new Due(rs.getInt(1), rs.getInt(2), rs.getString(3), rs.getString(4)),
            Time.valueOf(now.withNano(0)), day, day, day);
        for (Due one : due) {
            int claimed = jdbc.update(
                "UPDATE reading_participants SET last_reminded_on = ? WHERE plan_id = ? AND user_id = ? "
                    + "AND (last_reminded_on IS NULL OR last_reminded_on < ?)",
                day, one.planId(), one.userId(), day);
            if (claimed == 1) {
                notifications.notify(List.of(one.userId()), TYPE,
                    "오늘 읽을 말씀이 기다리고 있어요 · " + one.title(),
                    "/bible/reading/" + one.slug() + "/" + today);
            }
        }
    }
}
