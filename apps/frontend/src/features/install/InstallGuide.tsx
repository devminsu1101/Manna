"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { InstallGuideSheet } from "./InstallGuideSheet";
import {
  detectInstallPlatform, INSTALL_GUIDE_OPEN, INSTALL_GUIDE_RECHECK,
  isInstallGuideRoute, isKakao, isStandalone, markInstalled, mayAutoOpen, snoozeToday,
  type InstallPlatform,
} from "./install-guide";

type DeferredInstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/**
 * 브라우저 전역의 설치 이벤트를 보관하고 두 단계로 나눠 안내한다.
 * - 카카오톡 안: 로그인 여부와 무관하게 Safari·기본 인터넷 앱으로 나가는 안내만 한다.
 * - 그 밖의 브라우저: 로그인한 사람에게 홈 화면 추가를 안내한다.
 */
export function InstallGuide() {
  const pathname = usePathname();
  const promptEvent = useRef<DeferredInstallPrompt | null>(null);
  const dismissedPath = useRef<string | null>(null);
  const [canPrompt, setCanPrompt] = useState(false);
  const [openPath, setOpenPath] = useState<string | null>(null);
  const platform: InstallPlatform = typeof navigator === "undefined" ? "other" : detectInstallPlatform();
  const kakao = isKakao(platform);
  const open = openPath === pathname && isInstallGuideRoute(pathname, kakao);

  useEffect(() => { dismissedPath.current = null; }, [pathname]);

  useEffect(() => {
    function beforeInstall(event: Event) {
      event.preventDefault();
      promptEvent.current = event as DeferredInstallPrompt;
      setCanPrompt(true);
    }
    function installed() {
      markInstalled();
      promptEvent.current = null;
      setCanPrompt(false);
      setOpenPath(null);
    }
    window.addEventListener("beforeinstallprompt", beforeInstall);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", beforeInstall);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  const checkEligibility = useCallback(async () => {
    if (dismissedPath.current === pathname || platform === "other" || !isInstallGuideRoute(pathname, kakao) || !mayAutoOpen(kakao)) return;
    if (kakao) { setOpenPath(pathname); return; }
    if (pathname === "/" && !document.querySelector("[data-app-shell]")) return;
    try {
      const me = await fetch("/api/v1/me", { credentials: "include" });
      if (me.ok && dismissedPath.current !== window.location.pathname
        && isInstallGuideRoute(window.location.pathname) && mayAutoOpen()) setOpenPath(window.location.pathname);
    } catch { /* 오프라인·서버 오류일 때는 다음 화면에서 다시 확인한다. */ }
  }, [pathname, platform, kakao]);

  useEffect(() => {
    if (!isInstallGuideRoute(pathname, kakao)) return;
    const frame = requestAnimationFrame(() => void checkEligibility());
    // `/`는 시작 화면이 먼저 그려진다. 로그인 직후 셸이 붙으면 그때 다시 확인한다.
    const observer = new MutationObserver(() => {
      if (!document.querySelector("[data-app-shell]")) return;
      observer.disconnect();
      void checkEligibility();
    });
    if (pathname === "/" && !document.querySelector("[data-app-shell]")) observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener(INSTALL_GUIDE_RECHECK, checkEligibility);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener(INSTALL_GUIDE_RECHECK, checkEligibility);
    };
  }, [pathname, kakao, checkEligibility]);

  useEffect(() => {
    function openManually() {
      setOpenPath(window.location.pathname);
    }
    window.addEventListener(INSTALL_GUIDE_OPEN, openManually);
    return () => window.removeEventListener(INSTALL_GUIDE_OPEN, openManually);
  }, []);

  function close() {
    dismissedPath.current = pathname;
    setOpenPath(null);
  }

  function snooze() {
    snoozeToday();
    close();
  }

  async function promptInstall() {
    const event = promptEvent.current;
    if (!event) return;
    promptEvent.current = null;
    setCanPrompt(false);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === "accepted") markInstalled();
    } catch { /* 설치 요청이 소멸한 경우 수동 안내를 유지한다. */ }
    snooze();
  }

  return <InstallGuideSheet open={open} platform={platform} canPrompt={canPrompt && !isStandalone()}
    onClose={close} onSnooze={snooze} onInstalled={() => { markInstalled(); setOpenPath(null); }} onPrompt={promptInstall} />;
}
