import { getBook } from "@/features/bible/books";
import type { Passage } from "@/features/bible/copy-text";
import { formatDay } from "@/features/reading/dates";

/** 나눔 끝에 붙는 말씀 딱지 하나. 명세(docs/03_API_SPEC.md Sharing 절) 그대로다. */
export type SharingRef =
  | {
      kind: "bible";
      /** 성경 데이터의 권 코드. 예: `dt` */
      book: string;
      chapter: number;
      verseStart: number;
      /** 한 절이면 verseStart와 같다. */
      verseEnd: number;
    }
  | {
      kind: "reading_day";
      /** 읽기 챌린지 slug */
      plan: string;
      /** YYYY-MM-DD */
      date: string;
      /** 응답에만 있다. 이름표에 쓴다. */
      planTitle?: string | null;
    };

/** 한 글에 붙일 수 있는 딱지 수. 서버(SharingRefs.MAX)와 같다. */
export const MAX_REFS = 10;

/** 절 범위 표기. `6:4–9`, 한 절이면 `21:4`. */
export function verseRange(chapter: number, start: number, end: number): string {
  return `${chapter}:${start}${end > start ? `–${end}` : ""}`;
}

/** `신명기 6:4–9` · `시광 성경읽기 · 1월 4일 (월)`. 권 이름은 약칭 없이 전체로 쓴다. */
export function refLabel(ref: SharingRef): string {
  if (ref.kind === "reading_day") return `${ref.planTitle ?? "읽기 챌린지"} · ${formatDay(ref.date)}`;
  const name = getBook(ref.book)?.name ?? ref.book;
  return `${name} ${verseRange(ref.chapter, ref.verseStart, ref.verseEnd)}`;
}

/** 딱지를 누르면 가는 곳. 성경은 그 장의 첫 절로, 챌린지 날은 그 날 화면으로. */
export function refHref(ref: SharingRef): string {
  if (ref.kind === "reading_day") return `/bible/reading/${ref.plan}/${ref.date}`;
  return `/bible/${ref.book}/${ref.chapter}?v=${ref.verseStart}-${ref.verseEnd}`;
}

/** 요청 본문에 실을 모양. 응답에만 있는 planTitle을 뺀다. */
export function refInput(ref: SharingRef) {
  return ref.kind === "reading_day"
    ? { kind: ref.kind, plan: ref.plan, date: ref.date }
    : { kind: ref.kind, book: ref.book, chapter: ref.chapter, verseStart: ref.verseStart, verseEnd: ref.verseEnd };
}

/** 성경에서 칠한 덩어리를 딱지로. 덩어리 하나가 딱지 하나다(복사의 머리말 하나와 같다). */
export function passageRef(passage: Pick<Passage, "book" | "chapterNum" | "start" | "end">): SharingRef {
  return { kind: "bible", book: passage.book, chapter: passage.chapterNum, verseStart: passage.start, verseEnd: passage.end };
}

/**
 * 작성 화면 주소에 딱지를 싣는 모양. 사람이 읽을 수 있게 짧게 쓴다.
 * `dt:6:4-9,re:21:4,day:sigwang-2027:2027-01-04`
 */
export function encodeRefs(refs: readonly SharingRef[]): string {
  return refs
    .map((ref) =>
      ref.kind === "reading_day"
        ? `day:${ref.plan}:${ref.date}`
        : `${ref.book}:${ref.chapter}:${ref.verseStart}${ref.verseEnd > ref.verseStart ? `-${ref.verseEnd}` : ""}`,
    )
    .join(",");
}

/**
 * encodeRefs의 반대. 읽을 수 없는 조각은 버린다 — 서버가 마지막에 다시 검사한다.
 * 10개를 넘어도 자르지 않는다(몰래 빠지면 모른다). 작성 화면이 빼 달라고 알린다. 주소를 직접 친
 * 경우만 막으려고 넉넉한 상한을 둔다.
 */
export function decodeRefs(value: string | string[] | undefined): SharingRef[] {
  if (typeof value !== "string" || value === "") return [];
  const refs: SharingRef[] = [];
  for (const part of value.split(",")) {
    const day = /^day:([a-z0-9-]{1,60}):(\d{4}-\d{2}-\d{2})$/.exec(part);
    if (day) {
      refs.push({ kind: "reading_day", plan: day[1], date: day[2] });
      continue;
    }
    const verse = /^([a-z0-9]{1,10}):(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?$/.exec(part);
    if (!verse || !getBook(verse[1])) continue;
    const start = Number(verse[3]);
    const end = verse[4] ? Number(verse[4]) : start;
    if (end >= start) refs.push({ kind: "bible", book: verse[1], chapter: Number(verse[2]), verseStart: start, verseEnd: end });
  }
  return refs.slice(0, MAX_REFS * 5);
}

/** 딱지를 붙인 채 여는 작성 화면 주소. */
export function composeWithRefs(refs: readonly SharingRef[]): string {
  // 권 코드 · slug · 날짜는 주소에 그대로 써도 되는 글자뿐이라 인코딩하지 않는다.
  return `/sharings/new?refs=${encodeRefs(refs)}`;
}
