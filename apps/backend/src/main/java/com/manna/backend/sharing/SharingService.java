package com.manna.backend.sharing;

import com.manna.backend.auth.ProfilePhoto;
import com.manna.backend.common.ApiException;
import com.manna.backend.community.CommunityService;
import com.manna.backend.domain.User;
import com.manna.backend.notification.Notification;
import com.manna.backend.notification.NotificationService;
import com.manna.backend.prayer.PrayerService;
import com.manna.backend.repository.UserRepository;
import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 나눔 API의 규칙. 응답 모양은 docs/03_API_SPEC.md의 Sharing 절 그대로다.
 *
 * <p>나눔은 방에 거는 글이다 — 공동체 없이는 올릴 수 없다(D-3501). 기도제목(D-3401)과 반대다.
 * 여러 방을 고르면 방마다 글이 하나씩 생긴다(D-3507).
 * 보는 규칙은 "이 나눔이 걸린 방 중 하나에라도 내가 active"이고, 작성자는 언제나 자기 글을 본다.
 * type='prayer'는 이 경로에 없는 것으로 친다(404) — 기도제목은 /pray 아래다.
 */
@Service
public class SharingService {

    private final SharingRepository sharings;
    private final SharingDiscussionService discussions;
    private final CommunityService communities;
    private final UserRepository users;
    private final NotificationService notifications;
    private final SharingRefs refs;

    public SharingService(
            SharingRepository sharings,
            CommunityService communities,
            UserRepository users,
            NotificationService notifications, SharingDiscussionService discussions, SharingRefs refs) {
        this.refs = refs;
        this.discussions = discussions;
        this.sharings = sharings;
        this.communities = communities;
        this.users = users;
        this.notifications = notifications;
    }

    // ── 응답 ─────────────────────────────────────────────────────────────

    public record Author(Integer userId, String name, String profileImageUrl) {}

    /**
     * communityId: 이 글이 걸린 방. 상세의 "공동체로"가 간다. 방이 지워졌으면 null.
     * refs: 글 끝에 붙는 말씀 딱지. 보이는 순서다. 없으면 빈 목록.
     */
    public record Item(
            Integer id,
            String type,
            String body,
            List<String> photoUrls,
            List<SharingRefs.Ref> refs,
            Author author,
            OffsetDateTime createdAt,
            boolean mine,
            Integer communityId, long commentCount, long reactionCount, boolean canInteract, boolean hearted) {}

    public record ListResponse(List<Item> sharings) {}

    public record Created(Integer id) {}

    // ── POST /sharings ───────────────────────────────────────────────────

    @Transactional
    public Created create(
            Integer userId, String type, String body, List<Integer> communityIds, List<String> photoUrls,
            List<SharingRefs.Input> refInputs) {
        if (!Sharing.DAILY.equals(type) && !Sharing.SCRIPTURE.equals(type)) {
            throw ApiException.badRequest("나눔 종류는 daily 또는 scripture입니다.");
        }
        List<String> photos = photoUrls == null ? List.of() : requireUploaded(photoUrls);
        List<SharingRefs.Input> attached = refInputs == null ? List.of() : refs.validate(refInputs);
        Set<Integer> ids = new LinkedHashSet<>(communityIds);
        // 같은 규칙으로 막는다: 없는 방·pending 404, 비멤버 403.
        Map<Integer, String> names = new LinkedHashMap<>();
        ids.forEach(id -> names.put(id, communities.requireActiveMember(id, userId).getCommunity().getName()));
        User author = users.findById(userId).orElseThrow();

        // 방마다 글을 따로 만든다(D-3507) — 수정 · 삭제 · 댓글이 그 방 안에서만 일어난다.
        // 알림도 방마다 그 방 글로 보낸다. 여러 방에 겹치는 사람은 처음 겹친 방 하나만 받는다(D-3627).
        Integer first = null;
        Set<Integer> notified = new HashSet<>(Set.of(userId));
        for (Integer id : ids) {
            // 사진은 방마다 같은 주소를 각자의 목록으로 가진다 — 한 방에서 고쳐도 다른 방은 그대로다.
            Sharing draft = new Sharing(author, type, Sharing.PUBLIC, body.strip());
            draft.updatePhotos(photos);
            Sharing s = sharings.save(draft);
            sharings.shareTo(s.getId(), id);
            // 딱지도 사진처럼 방마다 따로 가진다.
            refs.replace(s.getId(), attached);
            if (first == null) {
                first = s.getId();
            }
            notifications.notify(
                communities.activeMemberIds(id).stream().filter(notified::add).toList(),
                Notification.NEW_SHARING,
                author.getName() + "님이 " + names.get(id) + "에 나눔을 올렸어요",
                "/sharings/" + s.getId());
        }
        return new Created(first);
    }

    // ── GET /sharings?communityId= ───────────────────────────────────────

    // ponytail: 페이징 없음(D-3505). 한 방의 나눔이 수백 건을 넘으면 커서 페이징을 붙인다.
    @Transactional(readOnly = true)
    public ListResponse list(Integer userId, Integer communityId) {
        communities.requireActiveMember(communityId, userId);
        List<Sharing> found = sharings.findByCommunity(communityId);
        // 작성자를 한 번에 올려 둔다 — 아래 getAuthor()가 줄마다 쿼리하지 않게.
        users.findAllById(found.stream().map(s -> s.getAuthor().getId()).distinct().toList());
        var counts = discussions.counts(communityId, userId);
        var refsById = refs.load(found.stream().map(Sharing::getId).toList());
        return new ListResponse(found.stream().map(s -> toItem(s, refsById.getOrDefault(s.getId(), List.of()), userId, communityId,
            counts.getOrDefault(s.getId(), new SharingDiscussionService.Counts(0, 0, false)), true)).toList());
    }

    // ── GET /sharings/feed ───────────────────────────────────────────────

    /** 홈 소식 한 줄. id로 나눔 상세에 간다. */
    public record FeedItem(
            Integer id, Integer userId, String name, String firstLine, OffsetDateTime createdAt) {}

    public record Feed(List<FeedItem> items) {}

    private static final int FEED_SIZE = 3;

    /** 홈 "지금 공동체에서는"(D-3604). 글 목록이 아니라 "누가 무엇을 했는지"다 — 내 것은 없다. */
    @Transactional(readOnly = true)
    public Feed feed(Integer userId) {
        List<Sharing> found = sharings.findFeed(userId, FEED_SIZE);
        users.findAllById(found.stream().map(s -> s.getAuthor().getId()).distinct().toList());
        return new Feed(
            found.stream()
                .map(
                    s ->
                        new FeedItem(
                            s.getId(),
                            s.getAuthor().getId(),
                            s.getAuthor().getName(),
                            s.getBody().split("\n", 2)[0],
                            s.getCreatedAt().atZoneSameInstant(PrayerService.KST).toOffsetDateTime()))
                .toList());
    }

    // ── GET /sharings/{id} ───────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Item detail(Integer userId, Integer sharingId, Integer requestedCommunity) {
        Sharing s = find(sharingId);
        if (!isMine(s, userId) && !sharings.isVisibleTo(sharingId, userId)) {
            throw notFound();
        }
        Integer room = requestedCommunity != null ? requestedCommunity : sharings.findCommunityOf(sharingId, userId);
        boolean active = discussions.canParticipate(userId, sharingId, room);
        if (requestedCommunity != null && !active) throw notFound();
        var counts = active ? discussions.counts(room, userId).getOrDefault(sharingId, new SharingDiscussionService.Counts(0, 0, false))
            : new SharingDiscussionService.Counts(0, 0, false);
        return toItem(s, refs.load(sharingId), userId, room, counts, active);
    }

    // ── PATCH /sharings/{id} ─────────────────────────────────────────────

    @Transactional
    public void update(
            Integer userId, Integer sharingId, String body, List<String> photoUrls, List<SharingRefs.Input> refInputs) {
        Sharing s = requireMine(userId, sharingId);
        if (refInputs != null) {
            refs.replace(sharingId, refs.validate(refInputs));
        }
        s.updateBody(body.strip());
        if (photoUrls != null) {
            // ponytail: 빠진 사진의 Blob은 지우지 않는다 — 다른 방의 글이 같은 주소를 가리킬 수 있다.
            // 저장 용량이 문제가 되면 어느 글도 가리키지 않는 Blob을 치우는 작업을 따로 둔다.
            s.updatePhotos(requireUploaded(photoUrls));
        }
    }

    // ── DELETE /sharings/{id} ────────────────────────────────────────────

    @Transactional
    public void delete(Integer userId, Integer sharingId) {
        // 글은 방 하나에만 걸려 있다(D-3507) — 이 방의 글만 지운다. 연결은 ON DELETE CASCADE.
        sharings.delete(requireMine(userId, sharingId));
    }

    // ── 권한 ─────────────────────────────────────────────────────────────

    private Sharing find(Integer sharingId) {
        return sharings
            .findById(sharingId)
            .filter(s -> !Sharing.PRAYER.equals(s.getType()))
            .orElseThrow(SharingService::notFound);
    }

    /** 작성자만. 못 보는 글이면 404(존재를 알리지 않는다), 보이는 남의 글이면 403. */
    private Sharing requireMine(Integer userId, Integer sharingId) {
        Sharing s = find(sharingId);
        if (isMine(s, userId)) {
            return s;
        }
        if (sharings.isVisibleTo(sharingId, userId)) {
            throw ApiException.forbidden("작성자만 할 수 있습니다.");
        }
        throw notFound();
    }

    /** 우리가 올린 사진 주소만 받는다 — 아무 주소나 저장하면 남의 화면에 임의 이미지를 띄울 수 있다. */
    private static List<String> requireUploaded(List<String> urls) {
        if (!urls.stream().allMatch(ProfilePhoto::isUploaded)) {
            throw ApiException.badRequest("사진 주소를 확인해 주세요.");
        }
        return urls;
    }

    private static boolean isMine(Sharing s, Integer userId) {
        return s.getAuthor().getId().equals(userId);
    }

    private static ApiException notFound() {
        return ApiException.notFound("없는 나눔입니다.");
    }

    private static Item toItem(Sharing s, List<SharingRefs.Ref> refs, Integer userId, Integer communityId, SharingDiscussionService.Counts counts, boolean active) {
        User a = s.getAuthor();
        return new Item(
            s.getId(),
            s.getType(),
            s.getBody(),
            s.getPhotoUrls(),
            refs,
            new Author(a.getId(), a.getName(), a.getProfileImageUrl()),
            // 응답 시각은 +09:00(D-3402) — 화면이 앞 10자를 날짜로 쓴다.
            s.getCreatedAt().atZoneSameInstant(PrayerService.KST).toOffsetDateTime(),
            isMine(s, userId),
            communityId, counts.comments(), counts.reactions(), active, counts.hearted());
    }
}
