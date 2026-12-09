export const INSTALL_GUIDE_RECHECK = "manna:install-guide-recheck";
export const INSTALL_GUIDE_OPEN = "manna:install-guide-open";

const SNOOZED_DATE_KEY = "manna:install-guide-snoozed-date";
const INSTALLED_KEY = "manna:install-guide-installed";

export type InstallPlatform = "ios-kakao" | "ios-safari" | "android-kakao" | "android-samsung" | "android-chrome" | "other";

export function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function detectInstallPlatform(): InstallPlatform {
  const ua = navigator.userAgent;
  const kakao = /KAKAOTALK/i.test(ua);
  if (/iPhone|iPad|iPod/i.test(ua)) return kakao ? "ios-kakao" : "ios-safari";
  if (/Android/i.test(ua)) {
    if (kakao) return "android-kakao";
    return /SamsungBrowser/i.test(ua) ? "android-samsung" : "android-chrome";
  }
  return "other";
}

export function kstDate(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

function stored(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function save(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* 저장할 수 없으면 다음 방문에 다시 안내한다. */ }
}

export function isKakao(platform: InstallPlatform): boolean {
  return platform === "ios-kakao" || platform === "android-kakao";
}

/** 카카오톡 안의 안내는 설치가 아니라 밖으로 나가는 안내라 ‘이미 설치했어요’ 기록을 보지 않는다. */
export function mayAutoOpen(kakao = false): boolean {
  return !isStandalone() && (kakao || stored(INSTALLED_KEY) !== "true") && stored(SNOOZED_DATE_KEY) !== kstDate();
}

/** 카카오톡 내부 브라우저에서 주소를 기본 브라우저(iPhone은 Safari)로 여는 카카오톡 스킴. */
export function kakaoExternalUrl(href: string): string {
  return `kakaotalk://web/openExternal?url=${encodeURIComponent(href)}`;
}

export function snoozeToday(): void { save(SNOOZED_DATE_KEY, kstDate()); }
export function markInstalled(): void { save(INSTALLED_KEY, "true"); }

export function isInstallGuideRoute(pathname: string, kakao = false): boolean {
  if (pathname.startsWith("/dev") || pathname.startsWith("/admin")) return false;
  if (pathname.endsWith("/new") || pathname.endsWith("/edit")) return false;
  if (pathname === "/prayer" && new URLSearchParams(window.location.search).get("focus") === "1") return false;
  // 카카오톡 안에서는 로그인 전 화면(소개·로그인·초대)에서도 먼저 밖으로 내보낸다.
  if (kakao) return true;
  if (pathname === "/login" || pathname === "/landing") return false;
  if (pathname.startsWith("/bible")) return false;
  if (pathname.startsWith("/invite/")) return document.querySelector("[data-invite-pending]") !== null;
  return pathname === "/" || pathname.startsWith("/communities")
    || pathname.startsWith("/prayer") || pathname.startsWith("/mypage") || pathname.startsWith("/sharings/");
}
