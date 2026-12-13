package com.manna.backend.reading;

import com.manna.backend.auth.CurrentUser;
import com.manna.backend.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 성경읽기 챌린지 API. 명세는 docs/03_API_SPEC.md의 Reading 절.
 *
 * <p>GET은 로그인 없이도 열려 있다(SecurityConfig) — 읽기표와 본문은 누구나 보고, 참여와 완료만
 * 로그인이 필요하다. 로그인하지 않았으면 응답의 {@code me}가 null이다.
 */
@RestController
@RequestMapping("/api/v1/reading")
public class ReadingController {

    private final ReadingService service;
    private final CurrentUser currentUser;

    public ReadingController(ReadingService service, CurrentUser currentUser) {
        this.service = service;
        this.currentUser = currentUser;
    }

    /** remindAt은 "HH:mm"(KST, 30분 단위). null이면 알림을 받지 않는다. */
    public record ParticipationRequest(String remindAt) {}

    @GetMapping("/plans")
    public ReadingService.PlanList plans(@AuthenticationPrincipal OidcUser principal) {
        return service.plans(optionalId(principal));
    }

    @GetMapping("/plans/{slug}")                                // 읽는 날 목록과 내 완료 날짜
    public ReadingService.PlanDetail plan(
            @AuthenticationPrincipal OidcUser principal, @PathVariable String slug) {
        return service.plan(slug, optionalId(principal));
    }

    @GetMapping("/plans/{slug}/days/{date}")                    // 그날 분량과 읽은 사람
    public ReadingService.Day day(
            @AuthenticationPrincipal OidcUser principal, @PathVariable String slug, @PathVariable String date) {
        return service.day(slug, ReadingService.parseDate(date), optionalId(principal));
    }

    @PutMapping("/plans/{slug}/participation")                  // 참여 · 알림 시각 변경 — 멱등
    public ReadingService.Mine participate(
            @AuthenticationPrincipal OidcUser principal,
            @PathVariable String slug,
            @RequestBody ParticipationRequest req) {
        return service.participate(slug, currentUser.id(principal), req.remindAt());
    }

    @DeleteMapping("/plans/{slug}/participation")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(@AuthenticationPrincipal OidcUser principal, @PathVariable String slug) {
        service.leave(slug, currentUser.id(principal));
    }

    @PutMapping("/plans/{slug}/days/{date}/completion")         // 다 읽었어요 — 멱등
    public ReadingService.Progress complete(
            @AuthenticationPrincipal OidcUser principal, @PathVariable String slug, @PathVariable String date) {
        return service.complete(slug, ReadingService.parseDate(date), currentUser.id(principal));
    }

    @DeleteMapping("/plans/{slug}/days/{date}/completion")
    public ReadingService.Progress uncomplete(
            @AuthenticationPrincipal OidcUser principal, @PathVariable String slug, @PathVariable String date) {
        return service.uncomplete(slug, ReadingService.parseDate(date), currentUser.id(principal));
    }

    /** 공개 조회용. 로그인하지 않았거나 우리 사용자로 이어지지 않으면 null. */
    private Integer optionalId(OidcUser principal) {
        if (principal == null) {
            return null;
        }
        try {
            return currentUser.id(principal);
        } catch (ApiException e) {
            return null;
        }
    }
}
