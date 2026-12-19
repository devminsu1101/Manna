/**
 * 신앙고백 문서 목록. 본문 없이 이름과 문 수만 있어 클라이언트(나눔 딱지 · 고르기 시트)도 가져다 쓴다.
 * 본문은 서버에서만 읽는다(./heidelberg.ts).
 *
 * slug는 주소(`/bible/creeds/heidelberg/12`)와 나눔 딱지(`doc`)의 키다. 바꾸면 링크가 깨진다.
 * 백엔드 CreedDocs와 같아야 한다.
 */
export const CREED_DOCS = {
  heidelberg: { slug: "heidelberg", title: "하이델베르크 요리문답", questionCount: 129 },
} as const;

export type CreedSlug = keyof typeof CREED_DOCS;

export function getCreedDoc(slug: string) {
  return Object.hasOwn(CREED_DOCS, slug) ? CREED_DOCS[slug as CreedSlug] : null;
}

/** `/bible/creeds/heidelberg/12`. 1문이면 번호를 떼지 않는다 — 주소가 하나여야 읽던 자리가 같다. */
export function creedPath(slug: string, questionNum: number): string {
  return `/bible/creeds/${slug}/${questionNum}`;
}

/** `12문` · `12–15문` */
export function questionRange(start: number, end: number): string {
  return end > start ? `${start}–${end}문` : `${start}문`;
}
