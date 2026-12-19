package com.manna.backend.sharing;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oidcLogin;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.manna.backend.community.Community;
import com.manna.backend.community.CommunityMember;
import com.manna.backend.community.CommunityMemberRepository;
import com.manna.backend.community.CommunityRepository;
import com.manna.backend.domain.User;
import com.manna.backend.domain.UserIdentity;
import com.manna.backend.repository.UserIdentityRepository;
import com.manna.backend.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sharing API — 공동체 필수, active만 보기, 작성자만 수정·삭제.
 * 로컬 도커 DB에 붙어 돌고, 테스트마다 롤백한다. 사전 조건: apps/에서 docker compose up -d.
 */
@SpringBootTest(properties = {"GOOGLE_CLIENT_ID=test", "GOOGLE_CLIENT_SECRET=test"})
@AutoConfigureMockMvc
@Transactional
class SharingApiTests {

    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired UserIdentityRepository identities;
    @Autowired CommunityRepository communities;
    @Autowired CommunityMemberRepository members;

    private User user(String sub) {
        User u = users.save(new User(sub, null));
        identities.save(new UserIdentity(u, "google", sub, null));
        return u;
    }

    private static RequestPostProcessor as(String sub) {
        return oidcLogin().idToken(t -> t.subject(sub));
    }

    /** 방을 만들고 사람들을 active로 넣는다. 첫 사람이 리더다. */
    private Community room(String name, User... people) {
        Community c = communities.save(new Community(name, people[0], name.substring(0, 1) + "code0000"));
        for (int i = 0; i < people.length; i++) {
            members.save(
                new CommunityMember(
                    c, people[i], i == 0 ? CommunityMember.LEADER : CommunityMember.MEMBER,
                    CommunityMember.ACTIVE));
        }
        return c;
    }

    private ResultActions share(String sub, String json) throws Exception {
        return mvc.perform(
            post("/api/v1/sharings")
                .with(as(sub))
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json));
    }

    private int shareTo(String sub, String body, Community... rooms) throws Exception {
        StringBuilder ids = new StringBuilder();
        for (Community c : rooms) {
            ids.append(ids.isEmpty() ? "" : ",").append(c.getId());
        }
        String res =
            share(sub, "{\"type\":\"daily\",\"body\":\"" + body + "\",\"communityIds\":[" + ids + "]}")
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return JsonPath.read(res, "$.id");
    }

    @Test
    void 공동체_없이는_못_올리고_내_방에만_올린다() throws Exception {
        User a = user("a");
        User c = user("c");
        Community ab = room("A방", a);
        Community cc = room("C방", c);
        User p = user("p");
        members.save(new CommunityMember(ab, p, CommunityMember.MEMBER, CommunityMember.PENDING));

        share("a", "{\"type\":\"daily\",\"body\":\"안녕\",\"communityIds\":[]}")
            .andExpect(status().isBadRequest());
        share("a", "{\"type\":\"prayer\",\"body\":\"안녕\",\"communityIds\":[" + ab.getId() + "]}")
            .andExpect(status().isBadRequest());
        share("a", "{\"type\":\"daily\",\"body\":\"안녕\",\"communityIds\":[" + cc.getId() + "]}")
            .andExpect(status().isForbidden());
        // pending은 방이 없는 것처럼
        share("p", "{\"type\":\"daily\",\"body\":\"안녕\",\"communityIds\":[" + ab.getId() + "]}")
            .andExpect(status().isNotFound());
    }

    @Test
    void 걸린_방의_active만_본다() throws Exception {
        User a = user("a");
        User b = user("b");
        User c = user("c");
        User p = user("p");
        Community ab = room("A방", a, b);
        Community cc = room("C방", c);
        members.save(new CommunityMember(ab, p, CommunityMember.MEMBER, CommunityMember.PENDING));

        int first = shareTo("a", "첫 나눔", ab);
        int second = shareTo("a", "  둘째 나눔  ", ab, ab);

        mvc.perform(get("/api/v1/sharings").param("communityId", "" + ab.getId()).with(as("b")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.sharings.length()").value(2))
            .andExpect(jsonPath("$.sharings[0].id").value(second))
            .andExpect(jsonPath("$.sharings[0].body").value("둘째 나눔"))
            .andExpect(jsonPath("$.sharings[0].author.name").value("a"))
            .andExpect(jsonPath("$.sharings[0].mine").value(false));
        mvc.perform(get("/api/v1/sharings").param("communityId", "" + cc.getId()).with(as("c")))
            .andExpect(jsonPath("$.sharings.length()").value(0));

        mvc.perform(get("/api/v1/sharings/" + first).with(as("a")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.mine").value(true))
            .andExpect(jsonPath("$.communityId").value(ab.getId()));
        mvc.perform(get("/api/v1/sharings/" + first).with(as("b")))
            .andExpect(status().isOk());

        // 다른 방 · pending은 목록도 상세도 못 본다
        mvc.perform(get("/api/v1/sharings").param("communityId", "" + ab.getId()).with(as("p")))
            .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/sharings").param("communityId", "" + ab.getId()).with(as("c")))
            .andExpect(status().isForbidden());
        for (String sub : new String[] {"c", "p"}) {
            mvc.perform(get("/api/v1/sharings/" + first).with(as(sub)))
                .andExpect(status().isNotFound());
        }
    }

    @Test
    void 사진은_다섯장까지_올린_순서대로_붙고_방마다_따로_고친다() throws Exception {
        User a = user("a");
        Community one = room("A방", a);
        Community two = room("B방", a);
        String p = "https://x.public.blob.vercel-storage.com/";
        String rooms = "\"communityIds\":[" + one.getId() + "," + two.getId() + "]";
        String head = "{\"type\":\"daily\",\"body\":\"사진 글\"," + rooms + ",\"photoUrls\":[";

        // 6장 · 남의 주소는 못 올린다
        share("a", head + "\"" + String.join("\",\"", java.util.Collections.nCopies(6, p + "x.jpg")) + "\"]}")
            .andExpect(status().isBadRequest());
        share("a", head + "\"https://evil.example.com/x.jpg\"]}").andExpect(status().isBadRequest());

        int id = JsonPath.read(
            share("a", head + "\"" + p + "1.jpg\",\"" + p + "2.jpg\"]}")
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),
            "$.id");
        mvc.perform(get("/api/v1/sharings/" + id).with(as("a")))
            .andExpect(jsonPath("$.photoUrls[0]").value(p + "1.jpg"))
            .andExpect(jsonPath("$.photoUrls[1]").value(p + "2.jpg"));

        // 사진을 안 보내면 그대로, 보내면 그 방 글만 통째로 바뀐다
        mvc.perform(patch("/api/v1/sharings/" + id).with(as("a")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"고친 글\"}"))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/sharings/" + id).with(as("a")))
            .andExpect(jsonPath("$.photoUrls.length()").value(2));
        mvc.perform(patch("/api/v1/sharings/" + id).with(as("a")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"body\":\"고친 글\",\"photoUrls\":[\"" + p + "2.jpg\",\"" + p + "3.jpg\"]}"))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/sharings/" + id).with(as("a")))
            .andExpect(jsonPath("$.photoUrls[0]").value(p + "2.jpg"))
            .andExpect(jsonPath("$.photoUrls[1]").value(p + "3.jpg"));
        mvc.perform(get("/api/v1/sharings?communityId=" + two.getId()).with(as("a")))
            .andExpect(jsonPath("$.sharings[0].photoUrls[0]").value(p + "1.jpg"))
            .andExpect(jsonPath("$.sharings[0].photoUrls.length()").value(2));

        // 사진 없이 올린 글은 빈 목록
        mvc.perform(get("/api/v1/sharings/" + shareTo("a", "글만", one)).with(as("a")))
            .andExpect(jsonPath("$.photoUrls").isEmpty());
    }

    @Test
    void 작성자만_고치고_지운다() throws Exception {
        User a = user("a");
        User b = user("b");
        user("c");
        Community ab = room("A방", a, b);
        int id = shareTo("a", "원래 글", ab);

        String edit = "{\"body\":\"고친 글\"}";
        mvc.perform(patch("/api/v1/sharings/" + id).with(as("b")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(edit))
            .andExpect(status().isForbidden());
        mvc.perform(patch("/api/v1/sharings/" + id).with(as("c")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(edit))
            .andExpect(status().isNotFound());
        mvc.perform(patch("/api/v1/sharings/" + id).with(as("a")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(edit))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/sharings/" + id).with(as("b")))
            .andExpect(jsonPath("$.body").value("고친 글"));

        mvc.perform(delete("/api/v1/sharings/" + id).with(as("b")).with(csrf()))
            .andExpect(status().isForbidden());
        mvc.perform(delete("/api/v1/sharings/" + id).with(as("a")).with(csrf()))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/sharings/" + id).with(as("a")))
            .andExpect(status().isNotFound());
    }

    @Test
    void 홈_소식은_내_방_사람들의_나눔이고_기도제목과_내_것은_없다() throws Exception {
        User a = user("a");
        User b = user("b");
        User c = user("c");
        Community r1 = room("1방", a, b);
        Community r2 = room("2방", b, a);
        Community rc = room("C방", c);

        shareTo("b", "두 방에 같은 글", r1, r2);
        shareTo("a", "내 글", r1);
        shareTo("c", "다른 방 글", rc);
        mvc.perform(post("/api/v1/pray/requests/me").with(as("b")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"첫 줄\\n둘째 줄\"}"))
            .andExpect(status().isCreated());

        // b의 나눔만(두 방이지만 한 번). 기도제목 · 내 글 · 다른 방 글은 없다
        mvc.perform(get("/api/v1/sharings/feed").with(as("a")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items.length()").value(1))
            .andExpect(jsonPath("$.items[0].userId").value(b.getId()))
            .andExpect(jsonPath("$.items[0].name").value("b"))
            .andExpect(jsonPath("$.items[0].firstLine").value("두 방에 같은 글"));
    }

    @Test
    void 여러_방에_올리면_방마다_따로_고치고_지운다() throws Exception {
        User a = user("a");
        Community ra = room("A방", a);
        Community rb = room("B방", a);
        int inA = shareTo("a", "같은 글", ra, rb);

        String listB =
            mvc.perform(get("/api/v1/sharings").param("communityId", "" + rb.getId()).with(as("a")))
                .andExpect(jsonPath("$.sharings.length()").value(1))
                .andReturn()
                .getResponse()
                .getContentAsString();
        int inB = JsonPath.read(listB, "$.sharings[0].id");
        assertNotEquals(inA, inB);

        mvc.perform(patch("/api/v1/sharings/" + inA).with(as("a")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"A만 고침\"}"))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/sharings/" + inB).with(as("a")))
            .andExpect(jsonPath("$.body").value("같은 글"));

        mvc.perform(delete("/api/v1/sharings/" + inA).with(as("a")).with(csrf()))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/sharings").param("communityId", "" + ra.getId()).with(as("a")))
            .andExpect(jsonPath("$.sharings.length()").value(0));
        mvc.perform(get("/api/v1/sharings").param("communityId", "" + rb.getId()).with(as("a")))
            .andExpect(jsonPath("$.sharings[0].id").value(inB));
    }

    private ResultActions comment(String sub, int id, int room, String body, String request) throws Exception {
        return mvc.perform(post("/api/v1/sharings/" + id + "/comments").param("communityId", "" + room)
            .with(as(sub)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"body\":\"" + body + "\",\"requestId\":\"" + request + "\"}"));
    }
    private ResultActions discussion(String sub, int id, int room) throws Exception {
        return mvc.perform(get("/api/v1/sharings/" + id + "/discussion").param("communityId", "" + room).with(as(sub)));
    }
    private ResultActions react(String sub, int id, int room, String key) throws Exception {
        return mvc.perform(put("/api/v1/sharings/" + id + "/reaction").param("communityId", "" + room)
            .with(as(sub)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"key\":\"" + key + "\"}"));
    }

    @Test
    void 댓글_재시도는_한번만_저장하고_작성자에게만_알린다() throws Exception {
        User a = user("a"), b = user("b"), c = user("c");
        Community room = room("A방", a, b, c);
        int id = shareTo("a", "나눔", room);
        jdbc.update("INSERT INTO push_subscriptions(user_id, endpoint, p256dh, auth) VALUES (?, ?, 'test', 'test')",
            a.getId(), "https://example.invalid/comment-test/" + a.getId());
        String request = java.util.UUID.randomUUID().toString();
        int commentId = JsonPath.read(comment("b", id, room.getId(), "  응원해요  ", request)
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        comment("b", id, room.getId(), "  응원해요  ", request).andExpect(jsonPath("$.id").value(commentId));
        discussion("b", id, room.getId()).andExpect(jsonPath("$.commentCount").value(1))
            .andExpect(jsonPath("$.comments[0].body").value("응원해요"))
            .andExpect(jsonPath("$.comments[0].mine").value(true));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM notifications WHERE type = 'sharing_comment' AND user_id = ?", Integer.class, a.getId()));
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM notifications WHERE type = 'sharing_comment' AND user_id IN (?, ?)", Integer.class, b.getId(), c.getId()));
        assertEquals("/sharings/" + id + "?communityId=" + room.getId() + "#comments",
            jdbc.queryForObject("SELECT link_path FROM notifications WHERE type = 'sharing_comment' AND user_id = ?", String.class, a.getId()));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM push_deliveries d JOIN notifications n ON n.id = d.notification_id WHERE n.type = 'sharing_comment' AND n.user_id = ?", Integer.class, a.getId()));
        comment("a", id, room.getId(), "고마워요", java.util.UUID.randomUUID().toString()).andExpect(status().isCreated());
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM notifications WHERE type = 'sharing_comment' AND user_id = ?", Integer.class, a.getId()));
        mvc.perform(delete("/api/v1/sharings/" + id + "/comments/" + commentId).param("communityId", "" + room.getId()).with(as("a")).with(csrf()))
            .andExpect(status().isForbidden());
        mvc.perform(delete("/api/v1/sharings/" + id + "/comments/" + commentId).param("communityId", "" + room.getId()).with(as("b")).with(csrf()))
            .andExpect(status().isNoContent());
        discussion("b", id, room.getId()).andExpect(jsonPath("$.commentCount").value(1));
    }

    @Test
    void 예전_다중연결_글도_방별로_분리하고_탈퇴자는_차단한다() throws Exception {
        User a = user("a"), b = user("b"), c = user("c"), p = user("p");
        Community first = room("A방", a, b), second = room("B방", a, c);
        members.saveAndFlush(new CommunityMember(first, p, CommunityMember.MEMBER, CommunityMember.PENDING));
        int id = shareTo("a", "나눔", first);
        jdbc.update("INSERT INTO sharing_communities VALUES (?, ?)", id, second.getId());
        comment("b", id, first.getId(), "A에서만", java.util.UUID.randomUUID().toString()).andExpect(status().isCreated());
        react("b", id, first.getId(), "heart").andExpect(status().isOk());
        discussion("a", id, second.getId()).andExpect(jsonPath("$.commentCount").value(0))
            .andExpect(jsonPath("$.reactions[0].count").value(0));
        for (String sub : new String[]{"c", "p"}) {
            discussion(sub, id, first.getId()).andExpect(status().isNotFound());
            comment(sub, id, first.getId(), "안됨", java.util.UUID.randomUUID().toString()).andExpect(status().isNotFound());
            react(sub, id, first.getId(), "heart").andExpect(status().isNotFound());
        }
        mvc.perform(get("/api/v1/sharings/" + id).param("communityId", "" + first.getId()).with(as("a")))
            .andExpect(jsonPath("$.commentCount").value(1)).andExpect(jsonPath("$.reactionCount").value(1));
        mvc.perform(get("/api/v1/sharings/" + id).param("communityId", "" + second.getId()).with(as("a")))
            .andExpect(jsonPath("$.commentCount").value(0));
        jdbc.update("DELETE FROM community_members WHERE community_id = ? AND user_id = ?", first.getId(), a.getId());
        discussion("a", id, first.getId()).andExpect(status().isNotFound());
        comment("b", id, first.getId(), "탈퇴 후", java.util.UUID.randomUUID().toString()).andExpect(status().isCreated());
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM notifications WHERE type = 'sharing_comment' AND user_id = ?", Integer.class, a.getId()));
    }

    @Test
    void 하트는_멱등하게_선택_취소하고_글삭제시_대화도_삭제한다() throws Exception {
        User a = user("a"), b = user("b");
        Community room = room("A방", a, b);
        int id = shareTo("a", "나눔", room);
        react("b", id, room.getId(), "heart").andExpect(jsonPath("$[0].count").value(1));
        mvc.perform(get("/api/v1/sharings").param("communityId", "" + room.getId()).with(as("b")))
            .andExpect(jsonPath("$.sharings[0].hearted").value(true))
            .andExpect(jsonPath("$.sharings[0].reactionCount").value(1));
        mvc.perform(get("/api/v1/sharings").param("communityId", "" + room.getId()).with(as("a")))
            .andExpect(jsonPath("$.sharings[0].hearted").value(false))
            .andExpect(jsonPath("$.sharings[0].reactionCount").value(1));

        react("b", id, room.getId(), "heart").andExpect(jsonPath("$[0].count").value(1));
        react("b", id, room.getId(), "heart").andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].count").value(1)).andExpect(jsonPath("$[0].mine").value(true));
        mvc.perform(delete("/api/v1/sharings/" + id + "/reaction").param("communityId", "" + room.getId()).with(as("b")).with(csrf()))
            .andExpect(jsonPath("$[0].count").value(0));
        react("b", id, room.getId(), "invalid").andExpect(status().isBadRequest());
        react("b", id, room.getId(), "warm").andExpect(status().isBadRequest());
        comment("b", id, room.getId(), " ", java.util.UUID.randomUUID().toString()).andExpect(status().isBadRequest());
        comment("b", id, room.getId(), "가".repeat(1001), java.util.UUID.randomUUID().toString()).andExpect(status().isBadRequest());
        comment("b", id, room.getId(), "좋아요", java.util.UUID.randomUUID().toString()).andExpect(status().isCreated());
        react("b", id, room.getId(), "heart");
        mvc.perform(delete("/api/v1/sharings/" + id).with(as("a")).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/sharings/" + id).with(as("a"))).andExpect(status().isNotFound());
        // 테스트 트랜잭션은 요청 간 유지되므로 명시적으로 flush한다.
        entities.flush();
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM sharing_comments WHERE sharing_id = ?", Integer.class, id));
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM sharing_reactions WHERE sharing_id = ?", Integer.class, id));
    }
    @Autowired jakarta.persistence.EntityManager entities;

    @Test
    void 하트_누른_사람은_그_방_멤버에게만_보인다() throws Exception {
        User a = user("a"), b = user("b");
        user("c");
        Community room = room("A방", a, b);
        int id = shareTo("a", "나눔", room);
        react("b", id, room.getId(), "heart");
        mvc.perform(get("/api/v1/sharings/" + id + "/reactions").param("communityId", "" + room.getId()).with(as("a")))
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].userId").value(b.getId()))
            .andExpect(jsonPath("$[0].name").value("b"));
        mvc.perform(get("/api/v1/sharings/" + id + "/reactions").param("communityId", "" + room.getId()).with(as("c")))
            .andExpect(status().isNotFound());
    }

    @Test
    void 댓글은_최신50건을_오래된순으로_보여주고_이전페이지와_겹치지_않는다() throws Exception {
        User a = user("a"); Community room = room("A방", a);
        int id = shareTo("a", "나눔", room);
        for (int i = 0; i < 55; i++) jdbc.update("INSERT INTO sharing_comments(sharing_id, community_id, author_id, body, request_id) VALUES (?, ?, ?, ?, ?)",
            id, room.getId(), a.getId(), "댓글" + i, java.util.UUID.randomUUID());
        String response = discussion("a", id, room.getId()).andExpect(jsonPath("$.comments.length()").value(50))
            .andExpect(jsonPath("$.comments[0].body").value("댓글5"))
            .andExpect(jsonPath("$.comments[49].body").value("댓글54"))
            .andExpect(jsonPath("$.hasMore").value(true)).andReturn().getResponse().getContentAsString();
        int cursor = JsonPath.read(response, "$.comments[0].id");
        mvc.perform(get("/api/v1/sharings/" + id + "/discussion").param("communityId", "" + room.getId()).param("before", "" + cursor).with(as("a")))
            .andExpect(jsonPath("$.comments.length()").value(5)).andExpect(jsonPath("$.hasMore").value(false))
            .andExpect(jsonPath("$.comments[0].body").value("댓글0"));
    }

    @Test
    void 인증과_csrf가_필수이고_기도제목에는_대화를_붙일수없다() throws Exception {
        User a = user("a"); Community room = room("A방", a);
        int id = shareTo("a", "나눔", room);
        mvc.perform(get("/api/v1/sharings/" + id + "/discussion").param("communityId", "" + room.getId()))
            .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/sharings/" + id + "/comments").param("communityId", "" + room.getId()).with(as("a"))
            .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"안녕\",\"requestId\":\"" + java.util.UUID.randomUUID() + "\"}"))
            .andExpect(status().isForbidden());
        jdbc.update("UPDATE sharings SET type = 'prayer' WHERE id = ?", id);
        discussion("a", id, room.getId()).andExpect(status().isNotFound());
        comment("a", id, room.getId(), "안됨", java.util.UUID.randomUUID().toString()).andExpect(status().isNotFound());
        react("a", id, room.getId(), "heart").andExpect(status().isNotFound());
    }

    @Test
    void 공동체_연결삭제는_해당방의_대화만_지운다() throws Exception {
        User a = user("a"); Community first = room("A방", a), second = room("B방", a);
        int id = shareTo("a", "나눔", first);
        jdbc.update("INSERT INTO sharing_communities VALUES (?, ?)", id, second.getId());
        comment("a", id, first.getId(), "첫방", java.util.UUID.randomUUID().toString());
        comment("a", id, second.getId(), "둘째방", java.util.UUID.randomUUID().toString());
        react("a", id, first.getId(), "heart");
        jdbc.update("DELETE FROM sharing_communities WHERE sharing_id = ? AND community_id = ?", id, first.getId());
        discussion("a", id, first.getId()).andExpect(status().isNotFound());
        discussion("a", id, second.getId()).andExpect(jsonPath("$.commentCount").value(1));
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM sharing_reactions WHERE sharing_id = ? AND community_id = ?", Integer.class, id, first.getId()));
    }

    @Test
    void 댓글은_본인만_수정하고_수정표시는_조회에도_유지되며_재알림하지않는다() throws Exception {
        User a = user("a"), b = user("b"), c = user("c");
        Community room = room("A방", a, b), other = room("B방", c);
        int id = shareTo("a", "나눔", room);
        int cid = JsonPath.read(comment("b", id, room.getId(), "원문", java.util.UUID.randomUUID().toString())
            .andExpect(jsonPath("$.edited").value(false)).andReturn().getResponse().getContentAsString(), "$.id");
        String path = "/api/v1/sharings/" + id + "/comments/" + cid;
        for (String sub : new String[]{"a", "c"}) {
            mvc.perform(patch(path).param("communityId", "" + room.getId()).with(as(sub)).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"변경\"}"))
                .andExpect(sub.equals("a") ? status().isForbidden() : status().isNotFound());
        }
        mvc.perform(patch(path).param("communityId", "" + other.getId()).with(as("b")).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"변경\"}")).andExpect(status().isNotFound());
        mvc.perform(patch(path).param("communityId", "" + room.getId()).with(as("b"))
            .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"변경\"}")).andExpect(status().isForbidden());
        mvc.perform(patch(path).param("communityId", "" + room.getId()).with(as("b")).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"원문\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.edited").value(false));
        for (String body : new String[]{" ", "가".repeat(1001)}) {
            mvc.perform(patch(path).param("communityId", "" + room.getId()).with(as("b")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"" + body + "\"}"))
                .andExpect(status().isBadRequest());
        }
        mvc.perform(patch(path).param("communityId", "" + room.getId()).with(as("b")).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"수정한 댓글\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.body").value("수정한 댓글")).andExpect(jsonPath("$.edited").value(true));
        discussion("a", id, room.getId()).andExpect(jsonPath("$.comments[0].edited").value(true))
            .andExpect(jsonPath("$.comments[0].body").value("수정한 댓글"));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM notifications WHERE type = 'sharing_comment' AND user_id = ?", Integer.class, a.getId()));
        jdbc.update("DELETE FROM community_members WHERE community_id = ? AND user_id = ?", room.getId(), b.getId());
        mvc.perform(patch(path).param("communityId", "" + room.getId()).with(as("b")).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"탈퇴 후\"}")).andExpect(status().isNotFound());
    }

    private int reply(String sub, int id, int room, String body, int to) throws Exception {
        return JsonPath.read(mvc.perform(post("/api/v1/sharings/" + id + "/comments").param("communityId", "" + room)
            .with(as(sub)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"body\":\"" + body + "\",\"requestId\":\"" + java.util.UUID.randomUUID() + "\",\"replyToCommentId\":" + to + "}"))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
    }
    private int notified(User u) {
        return jdbc.queryForObject("SELECT count(*) FROM notifications WHERE type = 'sharing_comment' AND user_id = ?", Integer.class, u.getId());
    }
    private void remove(String sub, int id, int room, int comment) throws Exception {
        mvc.perform(delete("/api/v1/sharings/" + id + "/comments/" + comment).param("communityId", "" + room).with(as(sub)).with(csrf()))
            .andExpect(status().isNoContent());
    }

    @Test
    void 답글은_한_묶음에_붙고_대상에게_알리며_원댓글_삭제시_자리만_남긴다() throws Exception {
        User a = user("a"), b = user("b"), c = user("c");
        Community room = room("A방", a, b, c);
        int rid = room.getId();
        int id = shareTo("a", "나눔", room), other = shareTo("a", "다른 글", room);
        int root = JsonPath.read(comment("b", id, rid, "원댓글", java.util.UUID.randomUUID().toString())
            .andReturn().getResponse().getContentAsString(), "$.id");
        int later = JsonPath.read(comment("c", id, rid, "나중 댓글", java.util.UUID.randomUUID().toString())
            .andReturn().getResponse().getContentAsString(), "$.id");
        assertEquals(2, notified(a));

        // c가 b에게 답글: b에게 답글 알림, 글 주인 a에게는 기존 댓글 알림.
        int first = reply("c", id, rid, "답글1", root);
        assertEquals(1, notified(b));
        assertEquals(3, notified(a));
        // a(글 주인)가 답글에 답글: 같은 묶음에 붙고 @는 c. 본인에게는 알리지 않는다.
        int second = reply("a", id, rid, "답글2", first);
        assertEquals(1, notified(c));
        assertEquals(3, notified(a));
        // b가 글 주인 a의 답글에 답글: a에게 한 번만 간다.
        reply("b", id, rid, "답글3", second);
        assertEquals(4, notified(a));

        // 묶음 순서: 원댓글, 답글 셋, 그다음 나중 댓글. 개수는 답글 포함.
        discussion("a", id, rid).andExpect(jsonPath("$.commentCount").value(5))
            .andExpect(jsonPath("$.comments[0].id").value(root))
            .andExpect(jsonPath("$.comments[1].parentId").value(root))
            .andExpect(jsonPath("$.comments[1].replyToName").value("b"))
            .andExpect(jsonPath("$.comments[2].parentId").value(root))
            .andExpect(jsonPath("$.comments[2].replyToName").value("c"))
            .andExpect(jsonPath("$.comments[4].id").value(later));

        // 다른 글의 댓글이나 없는 댓글에는 답할 수 없다.
        mvc.perform(post("/api/v1/sharings/" + other + "/comments").param("communityId", "" + rid)
            .with(as("c")).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"body\":\"안됨\",\"requestId\":\"" + java.util.UUID.randomUUID() + "\",\"replyToCommentId\":" + root + "}"))
            .andExpect(status().isNotFound());

        // 답글이 달린 원 댓글 삭제: 자리만 남고 개수에서 빠지며, 답할 수도 고칠 수도 없다.
        remove("b", id, rid, root);
        discussion("a", id, rid).andExpect(jsonPath("$.commentCount").value(4))
            .andExpect(jsonPath("$.comments[0].deleted").value(true))
            .andExpect(jsonPath("$.comments[0].body").value("삭제된 댓글입니다"))
            .andExpect(jsonPath("$.comments[0].author").doesNotExist())
            .andExpect(jsonPath("$.comments[0].mine").value(false))
            .andExpect(jsonPath("$.comments[1].body").value("답글1"));
        mvc.perform(get("/api/v1/sharings/" + id).param("communityId", "" + rid).with(as("a")))
            .andExpect(jsonPath("$.commentCount").value(4));
        mvc.perform(post("/api/v1/sharings/" + id + "/comments").param("communityId", "" + rid)
            .with(as("c")).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"body\":\"안됨\",\"requestId\":\"" + java.util.UUID.randomUUID() + "\",\"replyToCommentId\":" + root + "}"))
            .andExpect(status().isNotFound());
        mvc.perform(patch("/api/v1/sharings/" + id + "/comments/" + root).param("communityId", "" + rid).with(as("b")).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"되살리기\"}")).andExpect(status().isNotFound());

        // 남은 답글이 모두 지워지면 자리도 사라진다.
        remove("c", id, rid, first);
        remove("a", id, rid, second);
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM sharing_comments WHERE id = ?", Integer.class, root));
        int third = jdbc.queryForObject("SELECT id FROM sharing_comments WHERE parent_id = ?", Integer.class, root);
        remove("b", id, rid, third);
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM sharing_comments WHERE id = ?", Integer.class, root));
        discussion("a", id, rid).andExpect(jsonPath("$.commentCount").value(1))
            .andExpect(jsonPath("$.comments.length()").value(1));
    }

    @Test
    void 말씀_딱지는_순서대로_붙고_방마다_따로_고치며_열개까지다() throws Exception {
        User a = user("a");
        Community one = room("A방", a);
        Community two = room("B방", a);
        jdbc.update("INSERT INTO reading_plans (slug, title, starts_on, ends_on)"
            + " VALUES ('ref-plan', '시험 읽기표', DATE '2027-01-04', DATE '2027-01-05')");
        jdbc.update("INSERT INTO reading_plan_passages (plan_id, read_on, track, position, book, start_chapter, end_chapter)"
            + " SELECT id, DATE '2027-01-04', 1, 1, 'gn', 1, 1 FROM reading_plans WHERE slug = 'ref-plan'");

        String refs = "[{\"kind\":\"bible\",\"book\":\"dt\",\"chapter\":6,\"verseStart\":4,\"verseEnd\":9},"
            + "{\"kind\":\"bible\",\"book\":\"re\",\"chapter\":21,\"verseStart\":4},"
            + "{\"kind\":\"reading_day\",\"plan\":\"ref-plan\",\"date\":\"2027-01-04\"},"
            + "{\"kind\":\"catechism\",\"doc\":\"heidelberg\",\"questionStart\":12,\"questionEnd\":15}]";
        String res = share("a", "{\"type\":\"daily\",\"body\":\"말씀\",\"communityIds\":[" + one.getId() + "," + two.getId()
                + "],\"refs\":" + refs + "}")
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        int inA = JsonPath.read(res, "$.id");
        int inB = jdbc.queryForObject(
            "SELECT sharing_id FROM sharing_communities WHERE community_id = ?", Integer.class, two.getId());

        mvc.perform(get("/api/v1/sharings/" + inA).with(as("a")))
            .andExpect(jsonPath("$.refs.length()").value(4))
            .andExpect(jsonPath("$.refs[0].book").value("dt"))
            .andExpect(jsonPath("$.refs[0].verseEnd").value(9))
            .andExpect(jsonPath("$.refs[1].verseEnd").value(4))      // 한 절이면 끝이 시작과 같다
            .andExpect(jsonPath("$.refs[2].kind").value("reading_day"))
            .andExpect(jsonPath("$.refs[2].date").value("2027-01-04"))
            .andExpect(jsonPath("$.refs[2].planTitle").value("시험 읽기표"))
            .andExpect(jsonPath("$.refs[3].kind").value("catechism"))
            .andExpect(jsonPath("$.refs[3].doc").value("heidelberg"))
            .andExpect(jsonPath("$.refs[3].questionStart").value(12))
            .andExpect(jsonPath("$.refs[3].questionEnd").value(15));
        mvc.perform(get("/api/v1/sharings").param("communityId", "" + one.getId()).with(as("a")))
            .andExpect(jsonPath("$.sharings[0].refs.length()").value(4));

        // 고치면 이 방의 글만 통째로 바뀐다. refs를 빼면 그대로다.
        mvc.perform(patch("/api/v1/sharings/" + inA).with(as("a")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"고침\"}"))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/sharings/" + inA).with(as("a"))).andExpect(jsonPath("$.refs.length()").value(4));
        mvc.perform(patch("/api/v1/sharings/" + inA).with(as("a")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"body\":\"고침\",\"refs\":[{\"kind\":\"bible\",\"book\":\"ps\",\"chapter\":23,\"verseStart\":1}]}"))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/sharings/" + inA).with(as("a")))
            .andExpect(jsonPath("$.refs.length()").value(1))
            .andExpect(jsonPath("$.refs[0].book").value("ps"));
        mvc.perform(get("/api/v1/sharings/" + inB).with(as("a"))).andExpect(jsonPath("$.refs.length()").value(4));
        mvc.perform(patch("/api/v1/sharings/" + inA).with(as("a")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"고침\",\"refs\":[]}"))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/sharings/" + inA).with(as("a"))).andExpect(jsonPath("$.refs.length()").value(0));

        // 없는 권 · 넘는 장 · 거꾸로 된 범위 · 읽는 날이 아닌 날 · 없는 문서 · 넘는 문 · 11개는 받지 않는다.
        for (String bad : new String[] {
            "{\"kind\":\"bible\",\"book\":\"xx\",\"chapter\":1,\"verseStart\":1}",
            "{\"kind\":\"bible\",\"book\":\"jn\",\"chapter\":5,\"verseStart\":1}",
            "{\"kind\":\"bible\",\"book\":\"ps\",\"chapter\":23,\"verseStart\":3,\"verseEnd\":2}",
            "{\"kind\":\"reading_day\",\"plan\":\"ref-plan\",\"date\":\"2027-01-05\"}",
            "{\"kind\":\"catechism\",\"doc\":\"westminster\",\"questionStart\":1}",
            "{\"kind\":\"catechism\",\"doc\":\"heidelberg\",\"questionStart\":129,\"questionEnd\":130}",
            "{\"kind\":\"catechism\",\"doc\":\"heidelberg\",\"questionStart\":15,\"questionEnd\":12}",
            "{\"kind\":\"confession\"}"}) {
            share("a", "{\"type\":\"daily\",\"body\":\"x\",\"communityIds\":[" + one.getId() + "],\"refs\":[" + bad + "]}")
                .andExpect(status().isBadRequest());
        }
        String eleven = String.join(",", java.util.Collections.nCopies(11,
            "{\"kind\":\"bible\",\"book\":\"ps\",\"chapter\":1,\"verseStart\":1}"));
        share("a", "{\"type\":\"daily\",\"body\":\"x\",\"communityIds\":[" + one.getId() + "],\"refs\":[" + eleven + "]}")
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.message").value("말씀은 10개까지 붙일 수 있어요."));
    }
}
