import "server-only";

import { getChapter } from "@/features/bible/api";
import type { Verse } from "@/features/bible/types";
import type { ReadingPassage } from "./types";

/** 한 구간의 본문. 장 단위로 나눠 둔다 — 화면이 장마다 작은 제목을 단다. */
export type LoadedPassage = {
  /** 예: `에스라 6–7장`, `마태복음 13:24–58`, `시편 78:40–79:13` */
  label: string;
  /** 권 코드. 절 선택(VerseList)이 절 식별자를 만드는 데 쓴다. */
  book: string;
  bookName: string;
  chapters: { chapterNum: number; verses: Verse[] }[];
};

/**
 * 읽기표의 구간(권 · 장 · 절 범위)을 로컬 성경 본문에서 잘라 온다. 없는 권·장이면 null.
 *
 * 묶인 절(신 6:18-19처럼 한 단락인 곳)은 시작 번호로 판단한다 — 범위가 그 중간에서 끊기는
 * 읽기표는 없다(build-reading-plans.mjs가 절 범위를 검증한다).
 */
export async function loadPassage(passage: ReadingPassage): Promise<LoadedPassage | null> {
  const chapters: LoadedPassage["chapters"] = [];
  let bookName = "";
  for (let chapterNum = passage.startChapter; chapterNum <= passage.endChapter; chapterNum++) {
    const chapter = await getChapter(passage.book, chapterNum);
    if (!chapter) return null;
    bookName = chapter.book.name;
    const from = chapterNum === passage.startChapter ? passage.startVerse ?? 1 : 1;
    const to = chapterNum === passage.endChapter ? passage.endVerse ?? Infinity : Infinity;
    chapters.push({
      chapterNum,
      verses: chapter.verses.filter((verse) => verse.verseNum >= from && verse.verseNum <= to),
    });
  }
  return { label: `${bookName} ${rangeLabel(passage, chapters)}`, book: passage.book, bookName, chapters };
}

function rangeLabel(passage: ReadingPassage, chapters: LoadedPassage["chapters"]): string {
  const { startChapter, startVerse, endChapter, endVerse } = passage;
  if (startVerse === null && endVerse === null) {
    return startChapter === endChapter ? `${startChapter}장` : `${startChapter}–${endChapter}장`;
  }
  // 절이 하나라도 적혀 있으면 양 끝을 모두 절까지 적는다. 비어 있는 끝은 실제 본문에서 읽는다.
  const lastVerses = chapters[chapters.length - 1].verses;
  const last = lastVerses[lastVerses.length - 1];
  const from = startVerse ?? 1;
  const to = endVerse ?? last.endVerseNum ?? last.verseNum;
  return startChapter === endChapter
    ? `${startChapter}:${from}–${to}`
    : `${startChapter}:${from}–${endChapter}:${to}`;
}
