package com.manna.backend.reading;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oidcLogin;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.manna.backend.community.Community;
import com.manna.backend.community.CommunityMember;
import com.manna.backend.community.CommunityMemberRepository;
import com.manna.backend.community.CommunityRepository;
import com.manna.backend.domain.User;
import com.manna.backend.domain.UserIdentity;
import com.manna.backend.prayer.PrayerService;
import com.manna.backend.repository.UserIdentityRepository;
import com.manna.backend.repository.UserRepository;
import java.sql.Date;
import java.time.LocalDate;
import java.time.LocalTime;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reading API — 공개 조회, 눌러야 참여, 하루 완료 규칙, 같은 공동체에만 보이는 읽은 사람, 알림 시각.
 * 로컬 도커 DB에 붙어 돌고, 테스트마다 롤백한다. 사전 조건: apps/에서 docker compose up -d.
 *
 * <p>읽기표는 어제 · 오늘 · 내일 사흘짜리를 테스트가 직접 만든다. 실제 시드에 기대지 않는다.
 */
@SpringBootTest(properties = {"GOOGLE_CLIENT_ID=test", "GOOGLE_CLIENT_SECRET=test"})
@AutoConfigureMockMvc
@Transactional
class ReadingApiTests {

    private static final String PLAN = "/api/v1/reading/plans/test-plan";

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired UserIdentityRepository identities;
    @Autowired CommunityRepository communities;
    @Autowired CommunityMemberRepository members;
    @Autowired JdbcTemplate jdbc;
    @Autowired ReadingReminderJob reminderJob;

    private final LocalDate today = LocalDate.now(PrayerService.KST);
    private int planId;

    @BeforeEach
    void plan() {
        planId = jdbc.queryForObject(
            "INSERT INTO reading_plans (slug, title, guide_url, starts_on, ends_on) "
                + "VALUES ('test-plan', '시험 읽기표', 'https://example.com/guide', ?, ?) "
                + "RETURNING id",
            Integer.class, Date.valueOf(today.minusDays(1)), Date.valueOf(today.plusDays(1)));
        jdbc.update("INSERT INTO reading_plan_tracks (plan_id, track, title, range_label) VALUES "
            + "(?, 1, '창조와 역사', '창세기~에스더'), (?, 2, '복음서', '마태복음~사도행전')", planId, planId);
        for (int offset = -1; offset <= 1; offset++) {
            Date day = Date.valueOf(today.plusDays(offset));
            jdbc.update("INSERT INTO reading_plan_passages "
                + "(plan_id, read_on, track, position, book, start_chapter, start_verse, end_chapter, end_verse) VALUES "
                + "(?, ?, 1, 1, 'gn', 1, NULL, 2, NULL), (?, ?, 2, 1, 'mt', 13, 24, 13, NULL), "
                + "(?, ?, 2, 2, 'mk', 1, NULL, 1, NULL)", planId, day, planId, day, planId, day);
        }
    }

    private User user(String sub) {
        User u = users.save(new User(sub, null));
        identities.save(new UserIdentity(u, "google", sub, null));
        return u;
    }

    private static RequestPostProcessor as(String sub) {
        return oidcLogin().idToken(t -> t.subject(sub));
    }

    private void room(String name, User... people) {
        Community c = communities.save(new Community(name, people[0], name.substring(0, 1) + "code0000"));
        for (int i = 0; i < people.length; i++) {
            members.save(new CommunityMember(
                c, people[i], i == 0 ? CommunityMember.LEADER : CommunityMember.MEMBER, CommunityMember.ACTIVE));
        }
    }

    private void join(String sub, String remindAt) throws Exception {
        mvc.perform(put(PLAN + "/participation").with(as(sub)).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"remindAt\":" + (remindAt == null ? "null" : "\"" + remindAt + "\"") + "}"))
            .andExpect(status().isOk());
    }

    @Test
    void 로그인_없이도_읽기표와_그날_분량을_본다() throws Exception {
        mvc.perform(get(PLAN))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.title").value("시험 읽기표"))
            .andExpect(jsonPath("$.guideUrl").value("https://example.com/guide"))
            .andExpect(jsonPath("$.days.length()").value(3))
            .andExpect(jsonPath("$.tracks.length()").value(2))
            .andExpect(jsonPath("$.me").doesNotExist());

        // 칼럼 순서대로, 권을 넘는 칸은 두 구간으로. 비어 있는 절은 null이다.
        mvc.perform(get(PLAN + "/days/" + today))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.tracks.length()").value(2))
            .andExpect(jsonPath("$.tracks[0].passages[0].book").value("gn"))
            .andExpect(jsonPath("$.tracks[0].passages[0].startVerse").doesNotExist())
            .andExpect(jsonPath("$.tracks[1].passages.length()").value(2))
            .andExpect(jsonPath("$.tracks[1].passages[0].startVerse").value(24))
            .andExpect(jsonPath("$.tracks[1].passages[1].book").value("mk"))
            .andExpect(jsonPath("$.completed").value(false))
            .andExpect(jsonPath("$.readers.length()").value(0));
    }

    @Test
    void 읽는_날이_아니면_404() throws Exception {
        mvc.perform(get(PLAN + "/days/" + today.plusDays(5))).andExpect(status().isNotFound());
        mvc.perform(get(PLAN + "/days/not-a-date")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/reading/plans/none")).andExpect(status().isNotFound());
    }

    @Test
    void 참여와_완료는_로그인이_필요하다() throws Exception {
        mvc.perform(put(PLAN + "/participation").with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"remindAt\":null}"))
            .andExpect(status().isUnauthorized());
        mvc.perform(put(PLAN + "/days/" + today + "/completion").with(csrf()))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void 참여해야_완료할_수_있다() throws Exception {
        user("a");
        mvc.perform(put(PLAN + "/days/" + today + "/completion").with(as("a")).with(csrf()))
            .andExpect(status().isForbidden());

        join("a", null);
        mvc.perform(get(PLAN).with(as("a")))
            .andExpect(jsonPath("$.me.joined").value(true))
            .andExpect(jsonPath("$.me.remindAt").doesNotExist());
    }

    @Test
    void 지난_날은_채우고_앞날은_못_채운다_그리고_진행도를_돌려준다() throws Exception {
        user("a");
        join("a", null);

        // 오늘까지 읽었어야 하는 날은 어제 · 오늘 이틀
        mvc.perform(put(PLAN + "/days/" + today + "/completion").with(as("a")).with(csrf()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.completedDays").value(1))
            .andExpect(jsonPath("$.dueDays").value(2))
            .andExpect(jsonPath("$.totalDays").value(3));
        // 두 번 눌러도 하나
        mvc.perform(put(PLAN + "/days/" + today + "/completion").with(as("a")).with(csrf()))
            .andExpect(jsonPath("$.completedDays").value(1));
        // 밀린 어제
        mvc.perform(put(PLAN + "/days/" + today.minusDays(1) + "/completion").with(as("a")).with(csrf()))
            .andExpect(jsonPath("$.completedDays").value(2));
        // 내일은 아직
        mvc.perform(put(PLAN + "/days/" + today.plusDays(1) + "/completion").with(as("a")).with(csrf()))
            .andExpect(status().isBadRequest());
        // 읽는 날이 아닌 날
        mvc.perform(put(PLAN + "/days/" + today.minusDays(5) + "/completion").with(as("a")).with(csrf()))
            .andExpect(status().isNotFound());

        mvc.perform(get(PLAN).with(as("a")))
            .andExpect(jsonPath("$.completedDates.length()").value(2))
            .andExpect(jsonPath("$.me.progress.completedDays").value(2));
        mvc.perform(get(PLAN + "/days/" + today).with(as("a")))
            .andExpect(jsonPath("$.completed").value(true));

        mvc.perform(delete(PLAN + "/days/" + today + "/completion").with(as("a")).with(csrf()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.completedDays").value(1));
    }

    @Test
    void 읽은_사람은_같은_공동체의_참여자만_보인다() throws Exception {
        User a = user("a");
        User b = user("b");
        User c = user("c");
        User d = user("d");
        user("x");
        room("A방", a, b, c);
        room("D방", d);
        join("a", null);
        join("b", null);
        join("d", null);   // 다른 방
        join("x", null);   // 방 없음
        // c는 같은 방이지만 참여하지 않았다
        mvc.perform(put(PLAN + "/days/" + today + "/completion").with(as("b")).with(csrf()))
            .andExpect(status().isOk());
        mvc.perform(put(PLAN + "/days/" + today + "/completion").with(as("d")).with(csrf()))
            .andExpect(status().isOk());

        mvc.perform(get(PLAN + "/days/" + today).with(as("a")))
            .andExpect(jsonPath("$.readers.length()").value(1))
            .andExpect(jsonPath("$.readers[0].userId").value(b.getId()))
            .andExpect(jsonPath("$.readers[0].completed").value(true));
        // 어제는 b가 읽지 않았다
        mvc.perform(get(PLAN + "/days/" + today.minusDays(1)).with(as("a")))
            .andExpect(jsonPath("$.readers[0].completed").value(false));
    }

    @Test
    void 알림_시각은_30분_단위이고_바꿀_수_있다() throws Exception {
        user("a");
        join("a", "07:00");
        mvc.perform(get("/api/v1/reading/plans").with(as("a")))
            .andExpect(jsonPath("$.plans[?(@.slug == 'test-plan')].me.remindAt").value("07:00"));
        join("a", "21:30");
        mvc.perform(get(PLAN).with(as("a"))).andExpect(jsonPath("$.me.remindAt").value("21:30"));

        mvc.perform(put(PLAN + "/participation").with(as("a")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"remindAt\":\"07:10\"}"))
            .andExpect(status().isBadRequest());
    }

    @Test
    void 그만둬도_완료_기록은_남는다() throws Exception {
        user("a");
        join("a", null);
        mvc.perform(put(PLAN + "/days/" + today + "/completion").with(as("a")).with(csrf()));
        mvc.perform(delete(PLAN + "/participation").with(as("a")).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(get(PLAN).with(as("a")))
            .andExpect(jsonPath("$.me.joined").value(false))
            .andExpect(jsonPath("$.me.progress.completedDays").value(1));
    }

    private long reminders(User user) {
        return jdbc.queryForObject(
            "SELECT count(*) FROM notifications WHERE user_id = ? AND type = 'reading_reminder'",
            Long.class, user.getId());
    }

    private void remindAt(User user, String time) {
        jdbc.update("INSERT INTO reading_participants (plan_id, user_id, remind_at) VALUES (?, ?, ?::time)",
            planId, user.getId(), time);
    }

    @Test
    void 알림은_정한_시각이_지나면_하루에_한_번_아직_안_읽은_사람에게만_간다() {
        User early = user("early");
        User late = user("late");
        User done = user("done");
        User off = user("off");
        remindAt(early, "07:00");
        remindAt(late, "21:00");
        remindAt(done, "07:00");
        jdbc.update("INSERT INTO reading_participants (plan_id, user_id) VALUES (?, ?)", planId, off.getId());
        jdbc.update("INSERT INTO reading_completions (plan_id, user_id, read_on) VALUES (?, ?, ?)",
            planId, done.getId(), Date.valueOf(today));

        reminderJob.runAt(today, LocalTime.of(7, 5));
        assertThat(reminders(early)).isEqualTo(1);
        assertThat(reminders(late)).isZero();
        assertThat(reminders(done)).isZero();
        assertThat(reminders(off)).isZero();
        assertThat(jdbc.queryForObject(
            "SELECT link_path FROM notifications WHERE user_id = ? AND type = 'reading_reminder'",
            String.class, early.getId())).isEqualTo("/bible/reading/test-plan/" + today);

        // 다시 돌아도 한 번뿐이고, 늦은 사람은 그 시각이 되어야 받는다
        reminderJob.runAt(today, LocalTime.of(7, 10));
        assertThat(reminders(early)).isEqualTo(1);
        reminderJob.runAt(today, LocalTime.of(21, 0));
        assertThat(reminders(late)).isEqualTo(1);

        // 읽는 날이 아니면 보내지 않는다
        reminderJob.runAt(today.plusDays(5), LocalTime.of(23, 0));
        assertThat(reminders(early)).isEqualTo(1);
    }

    @Test
    void 시각이_지난_뒤에_참여하면_오늘은_알리지_않는다() throws Exception {
        User a = user("a");
        join("a", "00:00");
        reminderJob.runAt(today, LocalTime.of(23, 55));
        assertThat(reminders(a)).isZero();
    }
}
