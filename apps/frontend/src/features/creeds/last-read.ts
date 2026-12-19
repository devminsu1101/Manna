import { creedPath, getCreedDoc } from "./docs";

/**
 * 마지막에 읽던 신앙고백 문서와 문. 성경 대문의 '신앙고백과 요리문답' 카드가 거기로 간다.
 * 쿠키인 이유와 httpOnly가 아닌 이유는 성경과 같다(features/bible/last-read.ts).
 * 값은 `heidelberg/12`다.
 */
export const LAST_CREED_COOKIE = "manna_last_creed";

const MAX_AGE = 60 * 60 * 24 * 365;

/** 클라이언트 전용. 화면에 들어온 문이 바뀔 때마다 부른다. */
export function rememberLastCreed(slug: string, questionNum: number): void {
  document.cookie = `${LAST_CREED_COOKIE}=${slug}/${questionNum}; path=/; max-age=${MAX_AGE}; samesite=lax`;
}

/**
 * 쿠키 값 → 경로와 이름표. 못 믿을 값이면 null.
 * 쿠키는 고칠 수 있는 입력이고 링크 주소로 들어가므로, 있는 문서인지 · 문이 범위 안인지까지 본다.
 */
export function lastCreedLocation(
  value: string | undefined,
): { path: string; title: string; questionNum: number } | null {
  const m = value ? /^([a-z]{1,20})\/([1-9][0-9]{0,2})$/.exec(value) : null;
  const doc = m ? getCreedDoc(m[1]) : null;
  if (!m || !doc) return null;
  const questionNum = Number(m[2]);
  if (questionNum > doc.questionCount) return null;
  return { path: creedPath(doc.slug, questionNum), title: doc.title, questionNum };
}
