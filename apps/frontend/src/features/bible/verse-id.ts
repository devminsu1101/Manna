import { getBook } from "./books";

/**
 * 절의 전역 식별자.
 *
 * 여러 장이 한 화면에 이어 붙으므로 verseNum만으로는 3장 9절과 4장 9절이 충돌한다.
 * 객체 대신 문자열인 이유: Set은 객체를 참조 동일성으로 다루므로 객체를 키로 쓰려면
 * 어차피 파생 문자열이 필요하다. 그럴 바엔 처음부터 문자열로 둔다.
 */
export type VerseId = string;

/** 예: toVerseId("gn", 3, 9) → "gn:3:9" */
export function toVerseId(book: string, chapterNum: number, verseNum: number): VerseId {
  return `${book}:${chapterNum}:${verseNum}`;
}

export function parseVerseId(id: VerseId): {
  book: string;
  chapterNum: number;
  verseNum: number;
} {
  const [book, chapterNum, verseNum] = id.split(":");
  return { book, chapterNum: Number(chapterNum), verseNum: Number(verseNum) };
}

/** 선택한 절을 읽기 순서로 정렬한다. 나눔 텍스트("창세기 3:9-10")를 만들 때 쓴다. */
export function compareVerseIds(a: VerseId, b: VerseId): number {
  const left = parseVerseId(a);
  const right = parseVerseId(b);
  // 성경 리더는 한 권만 보여 주지만, 챌린지 하루 화면은 여러 권을 한 화면에 이어 붙인다.
  const byBook = left.book === right.book ? 0 : (getBook(left.book)?.order ?? 0) - (getBook(right.book)?.order ?? 0);
  return byBook || left.chapterNum - right.chapterNum || left.verseNum - right.verseNum;
}

/** 절 줄의 DOM id. 딱지로 들어올 때(`?v=`) 그 절로 스크롤하는 데 쓴다. */
export function verseElementId(id: VerseId): string {
  return `v-${id}`;
}

/**
 * 주소의 `?v=` 값. `4-9`는 4~9절, `16`은 16절 하나. 틀린 값이면 null이다 — 그냥 장의 처음으로 간다.
 */
export function parseVerseRange(value: string | string[] | undefined): { start: number; end: number } | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(value);
  if (!match) return null;
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : start;
  return start >= 1 && end >= start ? { start, end } : null;
}
