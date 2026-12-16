/**
 * 브라우저 크롬(매니페스트, theme-color)에 넘길 브랜드 색.
 *
 * 여기가 코드에서 hex를 직접 쓰는 유일한 곳이다. 브라우저는 매니페스트를 CSS가 아닌
 * JSON으로 읽기 때문에 var(--manna-brand)를 해석하지 못한다. CSS로는 해결할 수 없는
 * 지점이라 값을 한 곳에 모아두고, globals.css의 primitive와 짝을 맞춘다.
 *
 * globals.css의 화면 색을 바꾸면 여기의 대응하는 색도 함께 바꿀 것.
 */
/**
 * 화면별 상단바 색 = **그 화면의 status bar 색**. globals.css의 --surface-* 와 같은 값이다.
 *
 * 상태바(시계·배터리 뒤)를 칠하는 수단은 문서의 theme-color 하나뿐이다 — iOS 15+ standalone
 * PWA가 상단 safe area를, Android Chrome이 시스템 상태바를 이 값으로 칠한다. 라우트 세그먼트의
 * `viewport` export로 덮어쓴다(app/bible/layout.tsx, app/prayer/layout.tsx).
 *
 * ⚠️ **globals.css의 `--tone-surface`와 반드시 짝이어야 한다.** 한쪽만 바꾸면 상태바와 상단바 사이에
 * 색 경계선이 생긴다 — 고치려던 것이 바로 그것이다.
 *
 * `viewport-fit=cover` + `black-translucent`로 직접 칠하는 길은 반려했다. 그 모드는 상태바
 * 글자를 흰색으로 강제하는데 아래 셋이 전부 밝은 파스텔이라 시계가 안 보이게 된다.
 */
export const SURFACE_COLOR = {
  warm: "#FDFCF0", // --manna-brand-light — 홈 · 공동체 · 로그인/랜딩/404
  cool: "#F0FFFE", // --manna-second-light — 성경
  love: "#FFEFF2", // --manna-third-light — 기도
} as const;

/** 설치 앱을 처음 열 때 OS가 쓰는 배경. iOS 시작 이미지(public/startup)와 매니페스트 아이콘(app-*.png)의 배경과 같은 크림색이다. */
export const BACKGROUND_COLOR = SURFACE_COLOR.warm;

export type Tone = keyof typeof SURFACE_COLOR;

/**
 * 중보기도실 집중 모드(D-3611)의 상태바 색. globals.css `[data-focus]`의 `--background`와 같아야 한다.
 * 어두운 배경이라 iOS가 상태바 글자를 흰색으로 바꾼다 — 이 모드에서는 그게 맞다.
 */
export const FOCUS_COLOR = "#141216";

/**
 * 경로 → 화면 톤. **앱의 색 구분이 실제로 적힌 유일한 표다.**
 *
 * 세그먼트 layout의 `themeColor`와 `data-tone` 마커(→ `--tone`)가 이것과 어긋나면 상태바와
 * 상단바 사이에 색 경계선이 생긴다(D-2006). 늘어나는 화면은 여기 한 줄만 보면 된다.
 *
 * 폴백이 `warm`인 이유: 홈·공동체·나눔·로그인·랜딩·404가 전부 warm이라 그것이 앱의
 * 기본 톤이다. 예외 둘만 적으면 된다.
 *
 * 한 가지 어긋나는 자리 — `/bible/zz/1` 같은 **없는 성경 주소의 404**는 여기서 `cool`로
 * 읽히지만 404 화면은 크림이다. 주소를 손으로 쳐야 닿는 자리라 그대로 둔다.
 */
export function toneOf(pathname: string): Tone {
  if (pathname === "/") return "love";
  if (pathname.startsWith("/bible")) return "cool";
  if (pathname.startsWith("/prayer")) return "love";
  return "warm";
}
