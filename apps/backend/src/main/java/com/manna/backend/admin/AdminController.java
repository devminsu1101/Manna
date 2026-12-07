package com.manna.backend.admin;

import com.manna.backend.auth.CurrentUser;
import com.manna.backend.common.ApiException;
import com.manna.backend.community.Community;
import com.manna.backend.community.CommunityMember;
import com.manna.backend.community.CommunityMemberRepository;
import com.manna.backend.community.CommunityRepository;
import com.manna.backend.domain.User;
import com.manna.backend.notification.NotificationService;
import com.manna.backend.notification.PushSubscriptionRepository;
import com.manna.backend.repository.UserRepository;
import com.manna.backend.sharing.Sharing;
import com.manna.backend.sharing.SharingRepository;
import com.manna.backend.prayer.PrayerService;
import java.sql.Date;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 읽기 전용 관리자(D-3625). `users.is_admin`인 사람만 — 아니면 403. 방에 속하지 않아도 전부 본다.
 *
 * 기존 API의 권한 확인(멤버만 · 같은 방 사람만)은 건드리지 않고 **따로** 둔다. 기존 응답은 "나" 기준
 * (내 역할 · 내가 오늘 기도했는지 · 내 기도마니또)이라 관리자에게는 맞지 않는다.
 *
 * ponytail: 전부 메모리에서 모으는 N+1이다. 사용자 · 방이 수십 단위일 때까지는 충분하다 — 느려지면 집계 쿼리로.
 */
@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {

    private final CurrentUser currentUser;
    private final UserRepository users;
    private final CommunityRepository communities;
    private final CommunityMemberRepository members;
    private final SharingRepository sharings;
    private final NotificationService notifications;
    private final PushSubscriptionRepository pushSubscriptions;
    private final JdbcTemplate jdbc;

    public AdminController(
            CurrentUser currentUser,
            UserRepository users,
            CommunityRepository communities,
            CommunityMemberRepository members,
            SharingRepository sharings,
            NotificationService notifications,
            PushSubscriptionRepository pushSubscriptions,
            JdbcTemplate jdbc) {
        this.jdbc = jdbc;
        this.currentUser = currentUser;
        this.users = users;
        this.communities = communities;
        this.members = members;
        this.sharings = sharings;
        this.notifications = notifications;
        this.pushSubscriptions = pushSubscriptions;
    }

    // ── 응답 ─────────────────────────────────────────────────────────────

    public record CommunityRow(
            Integer id,
            String name,
            String color,
            String leaderName,
            long memberCount,
            long pendingCount,
            OffsetDateTime createdAt) {}

    public record Person(Integer userId, String name, String profileImageUrl) {}

    public record MemberRow(
            Integer userId, String name, String profileImageUrl, String role, String status) {}

    public record SharingRow(
            Integer id, String type, String authorName, String body, OffsetDateTime createdAt) {}

    public record CommunityDetail(
            Integer id, String name, String color, List<MemberRow> members, List<SharingRow> sharings) {}

    public record UserRow(
            Integer id,
            String name,
            String profileImageUrl,
            List<String> communities,
            String latestRequest,
            OffsetDateTime createdAt) {}

    /** visibility: public | anonymous — 관리자는 익명 기도제목도 본다. */
    public record Request(Integer id, String body, String visibility, OffsetDateTime createdAt) {}

    public record UserDetail(Person user, List<String> communities, List<Request> requests) {}

    public record TestNotificationRequest(Integer userId, String message) {}
    public record TestNotificationResult(Integer notificationId, long subscriptionCount) {}

    @PostMapping("/notifications/test")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public TestNotificationResult sendTest(@AuthenticationPrincipal OidcUser principal,
            @RequestBody TestNotificationRequest request) {
        requireAdmin(principal);
        if (request == null || request.userId() == null || request.message() == null
                || request.message().trim().isEmpty() || request.message().trim().length() > 120) {
            throw ApiException.badRequest("사용자 ID와 1~120자의 메시지를 입력해 주세요.");
        }
        if (!users.existsById(request.userId())) throw ApiException.notFound("없는 사용자입니다.");
        long count = pushSubscriptions.countByUserId(request.userId());
        if (count == 0) throw ApiException.conflict("대상 사용자가 알림을 켠 기기가 없어요.");
        var notification = notifications.adminTest(request.userId(), request.message().trim());
        return new TestNotificationResult(notification.getId(), count);
    }

    // ── GET /admin/activity?date=YYYY-MM-DD ──────────────────────────────

    public record NotificationLog(
            Integer userId, String name, OffsetDateTime createdAt, OffsetDateTime readAt, String body) {}

    public record PrayerLogRow(
            Integer forUserId, String forName, Integer byUserId, String byName, OffsetDateTime createdAt) {}

    /** communityNames: 여러 방에 올린 나눔은 한 줄로 합친다. 기도제목은 방이 없어 null. */
    public record SharingLog(
            Integer id,
            Integer authorId,
            String name,
            String type,
            String communityNames,
            String body,
            OffsetDateTime createdAt) {}

    public record Activity(
            LocalDate date,
            List<NotificationLog> notifications,
            List<PrayerLogRow> prayerLogs,
            List<SharingLog> sharings) {}

    /** KST 하루치 기도 소식 알림 · 기도 로그 · 나눔. 날짜가 없으면 오늘(KST). */
    @GetMapping("/activity")
    @Transactional(readOnly = true)
    public Activity activity(
            @AuthenticationPrincipal OidcUser principal,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        requireAdmin(principal);
        LocalDate day = date != null ? date : LocalDate.now(PrayerService.KST);
        Date param = Date.valueOf(day);
        return new Activity(
            day,
            jdbc.query(
                "SELECT n.user_id, u.name, n.created_at, n.read_at, n.body"
                    + " FROM notifications n JOIN users u ON n.user_id = u.id"
                    + " WHERE n.type = 'prayed_for_you'"
                    + " AND (n.created_at AT TIME ZONE 'Asia/Seoul')::date = ?"
                    + " ORDER BY n.created_at DESC",
                (rs, i) ->
                    new NotificationLog(
                        rs.getInt(1),
                        rs.getString(2),
                        rs.getObject(3, OffsetDateTime.class),
                        rs.getObject(4, OffsetDateTime.class),
                        rs.getString(5)),
                param),
            jdbc.query(
                "SELECT pl.prayed_for_user_id, u_for.name, pl.pray_by, u_by.name, pl.created_at"
                    + " FROM prayer_logs pl"
                    + " JOIN users u_by ON pl.pray_by = u_by.id"
                    + " JOIN users u_for ON pl.prayed_for_user_id = u_for.id"
                    + " WHERE (pl.created_at AT TIME ZONE 'Asia/Seoul')::date = ?"
                    + " ORDER BY pl.created_at DESC",
                (rs, i) ->
                    new PrayerLogRow(
                        rs.getInt(1),
                        rs.getString(2),
                        rs.getInt(3),
                        rs.getString(4),
                        rs.getObject(5, OffsetDateTime.class)),
                param),
            jdbc.query(
                "SELECT sh.id, sh.author_id, u.name, sh.type,"
                    + " string_agg(c.name, ', ' ORDER BY c.name), sh.body, sh.created_at"
                    + " FROM sharings sh JOIN users u ON sh.author_id = u.id"
                    + " LEFT JOIN sharing_communities sc ON sc.sharing_id = sh.id"
                    + " LEFT JOIN communities c ON c.id = sc.community_id"
                    + " WHERE (sh.created_at AT TIME ZONE 'Asia/Seoul')::date = ?"
                    + " GROUP BY sh.id, u.name ORDER BY sh.id DESC",
                (rs, i) ->
                    new SharingLog(
                        rs.getInt(1),
                        rs.getInt(2),
                        rs.getString(3),
                        rs.getString(4),
                        rs.getString(5),
                        rs.getString(6),
                        rs.getObject(7, OffsetDateTime.class)),
                param));
    }

    // ── GET /admin/communities ───────────────────────────────────────────

    @GetMapping("/communities")
    @Transactional(readOnly = true)
    public List<CommunityRow> communities(@AuthenticationPrincipal OidcUser principal) {
        requireAdmin(principal);
        return communities.findAll(Sort.by(Sort.Direction.DESC, "createdAt")).stream()
            .map(
                c -> {
                    List<CommunityMember> all = members.findByCommunity_IdOrderByJoinedAtAsc(c.getId());
                    return new CommunityRow(
                        c.getId(),
                        c.getName(),
                        c.getColor(),
                        all.stream()
                            .filter(CommunityMember::isLeader)
                            .map(m -> m.getUser().getName())
                            .findFirst()
                            .orElse(null),
                        all.stream().filter(CommunityMember::isActive).count(),
                        all.stream().filter(m -> !m.isActive()).count(),
                        c.getCreatedAt());
                })
            .toList();
    }

    // ── GET /admin/communities/{id} ──────────────────────────────────────

    @GetMapping("/communities/{id}")
    @Transactional(readOnly = true)
    public CommunityDetail community(
            @AuthenticationPrincipal OidcUser principal, @PathVariable Integer id) {
        requireAdmin(principal);
        Community c =
            communities.findById(id).orElseThrow(() -> ApiException.notFound("없는 공동체입니다."));
        List<MemberRow> rows =
            members.findByCommunity_IdOrderByJoinedAtAsc(id).stream()
                .map(
                    m ->
                        new MemberRow(
                            m.getUser().getId(),
                            m.getUser().getName(),
                            m.getUser().getProfileImageUrl(),
                            m.getRole(),
                            m.getStatus()))
                .toList();
        List<SharingRow> posts =
            sharings.findByCommunity(id).stream()
                .map(
                    s ->
                        new SharingRow(
                            s.getId(), s.getType(), s.getAuthor().getName(), s.getBody(), s.getCreatedAt()))
                .toList();
        return new CommunityDetail(c.getId(), c.getName(), c.getColor(), rows, posts);
    }

    // ── GET /admin/users ─────────────────────────────────────────────────

    @GetMapping("/users")
    @Transactional(readOnly = true)
    public List<UserRow> users(@AuthenticationPrincipal OidcUser principal) {
        requireAdmin(principal);
        return users.findAll().stream()
            .sorted(Comparator.comparing(User::getCreatedAt).reversed())
            .map(
                u ->
                    new UserRow(
                        u.getId(),
                        u.getName(),
                        u.getProfileImageUrl(),
                        communityNames(u.getId()),
                        prayers(u.getId()).stream().findFirst().map(Sharing::getBody).orElse(null),
                        u.getCreatedAt()))
            .toList();
    }

    // ── GET /admin/users/{id} ────────────────────────────────────────────

    @GetMapping("/users/{id}")
    @Transactional(readOnly = true)
    public UserDetail user(@AuthenticationPrincipal OidcUser principal, @PathVariable Integer id) {
        requireAdmin(principal);
        User u = users.findById(id).orElseThrow(() -> ApiException.notFound("없는 사용자입니다."));
        return new UserDetail(
            new Person(u.getId(), u.getName(), u.getProfileImageUrl()),
            communityNames(id),
            prayers(id).stream()
                .map(s -> new Request(s.getId(), s.getBody(), s.getVisibility(), s.getCreatedAt()))
                .toList());
    }

    // ── 공통 ─────────────────────────────────────────────────────────────

    private void requireAdmin(OidcUser principal) {
        User me = users.findById(currentUser.id(principal)).orElseThrow(ApiException::unauthorized);
        if (!me.isAdmin()) {
            throw ApiException.forbidden("관리자만 볼 수 있습니다.");
        }
    }

    /** 최신이 맨 위. 익명 포함 전부. */
    private List<Sharing> prayers(Integer userId) {
        return sharings.findByAuthor_IdAndTypeOrderByCreatedAtDesc(userId, Sharing.PRAYER);
    }

    /** 승인 대기인 방은 이름 뒤에 표시한다. */
    private List<String> communityNames(Integer userId) {
        return members.findByUser_IdOrderByJoinedAtAsc(userId).stream()
            .map(m -> m.getCommunity().getName() + (m.isActive() ? "" : " (대기)"))
            .toList();
    }
}
