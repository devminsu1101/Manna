/**
 * 작성 화면으로 가는 링크는 전부 여기서 만든다(D-3610).
 *
 * 무엇을 쓸지는 **들어온 곳이 정한다** — 대문 자료실 ＋는 공동체 나눔 + 그 방(`/sharings/new`),
 * 중보기도실 '나'의 "새로 작성하기"와 이전 기도제목 ＋는 기도제목(`/prayer/requests/new`).
 * 링크를 손으로 쓰면 진입점마다 주소가 어긋난다.
 */

export type ComposeKind = "sharing" | "prayer";

export function composeHref({
  kind = "sharing",
  communityId,
}: { kind?: ComposeKind; communityId?: number } = {}): string {
  if (kind === "prayer") return "/prayer/requests/new";
  return communityId === undefined ? "/sharings/new" : `/sharings/new?communityId=${communityId}`;
}
