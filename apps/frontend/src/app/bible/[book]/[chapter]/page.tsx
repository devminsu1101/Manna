import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BottomNav } from "@/components/BottomNav";
import { getChapter, getNextBook, getPrevBook } from "@/features/bible/api";
import { BiblePicker } from "@/features/bible/components/BiblePicker";
import { ChapterFeed } from "@/features/bible/components/ChapterFeed";
import { CurrentChapterProvider } from "@/features/bible/components/CurrentChapterProvider";
import { ReaderChrome } from "@/features/bible/components/ReaderChrome";
import { VerseSelectionProvider } from "@/features/bible/components/VerseSelectionProvider";
import { MainTopBar } from "@/features/home/MainTopBar";
import { parseVerseRange, toVerseId } from "@/features/bible/verse-id";

// Next 16에서 params는 Promise다. 반드시 await 해야 한다.
type PageProps = {
  params: Promise<{ book: string; chapter: string }>;
  /** `v`: 나눔의 말씀 딱지로 들어올 때의 절 범위. `4-9` 또는 `16`. */
  searchParams: Promise<{ v?: string | string[] }>;
};

async function resolveChapter({ params }: PageProps) {
  const { book, chapter } = await params;
  return getChapter(book, Number(chapter));
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const chapter = await resolveChapter(props);
  if (!chapter) return { title: "만나" };
  // 스크롤로 장이 넘어가면 ChapterFeed가 document.title을 갱신한다.
  return { title: `${chapter.book.name} ${chapter.chapterNum}장 | 만나` };
}

export default async function BibleChapterPage(props: PageProps) {
  const chapter = await resolveChapter(props);
  if (!chapter) notFound();

  // 딱지로 들어오면 그 범위를 칠한 채 첫 절로 간다. 범위에 걸리는 절이 없으면(없는 절) 장의 처음이다.
  const range = parseVerseRange((await props.searchParams).v);
  const focused = range
    ? chapter.verses.filter((verse) => verse.verseNum <= range.end && (verse.endVerseNum ?? verse.verseNum) >= range.start)
    : [];
  const initialSelection = focused.map((verse) => ({
    id: toVerseId(chapter.book.abbrev, chapter.chapterNum, verse.verseNum),
    text: verse.text,
    endVerseNum: verse.endVerseNum,
  }));

  const nextBook = getNextBook(chapter.book.abbrev);
  const prevBook = getPrevBook(chapter.book.abbrev);

  return (
    // key: 같은 장의 다른 딱지로 옮겨 와도 선택과 스크롤을 새로 잡는다.
    <VerseSelectionProvider key={range ? `${range.start}-${range.end}` : "none"} initial={initialSelection}>
      {/* 헤더가 장 숫자를 읽고 ChapterFeed가 그걸 쓴다. 둘 다 감싸야 한다. */}
      <CurrentChapterProvider initialChapterNum={chapter.chapterNum}>
        {/* sticky라 흐름에 남으므로 main보다 앞, 흐름상 최상단에 와야 한다.
            책 경계를 넘지 않으므로 권 이름은 피드 내내 고정이고, 장 숫자만 스크롤에 따라 바뀐다. */}
        <MainTopBar
          icon="/mascot/bible.png"
          className="header-bleed sticky top-0 z-30"
          title={<BiblePicker bookName={chapter.book.name} bookAbbrev={chapter.book.abbrev} />}
        />

        {/* px-4를 주지 않는다 — 선택 하이라이트가 화면 끝까지 닿아야 한다. 여백은 절이 갖는다.
            pb-32는 고정된 네비와 나눔 버튼에 가리지 않기 위한 것.
            overflow-anchor:none — 이전 장을 앞에 붙일 때 ChapterFeed가 직접 스크롤을
            보정한다. Chrome의 native scroll anchoring을 끄지 않으면 둘이 겹쳐 튄다. */}
        <main className="flex-1 pb-32 [overflow-anchor:none]">
          <ChapterFeed
            initialChapter={chapter}
            focusVerse={focused[0]?.verseNum}
            nextBook={nextBook}
            prevBook={prevBook}
          />
        </main>

        <ReaderChrome nav={<BottomNav />} />
      </CurrentChapterProvider>
    </VerseSelectionProvider>
  );
}
