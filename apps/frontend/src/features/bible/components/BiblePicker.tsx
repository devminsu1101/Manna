"use client";

import { ChevronLeft, Menu, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { QuestionStep } from "@/features/creeds/components/QuestionGrid";
import { creedPath, CREED_DOCS, type CreedSlug } from "@/features/creeds/docs";
import { books, LAST_OLD_TESTAMENT_ORDER } from "../books";
import { pushJump } from "../jump-history";
import type { Book } from "../types";
import { centerInScrollArea } from "./center-in-scroll-area";
import { useCurrentChapterStore } from "./CurrentChapterProvider";

/**
 * 헤더의 "시편 43장"을 눌러 여는 권/장 선택 시트.
 *
 * 시트 전체(트리거 + 내용)를 여기서 소유한다. 트리거가 현재 장을 보여줘야 하는데 그건
 * 스토어에만 있고, 트리거와 내용은 같은 Sheet 안에 있어야 하기 때문이다. 그래서 헤더의
 * 스토어 구독이 이쪽으로 넘어왔다 — MainTopBar는 배치만 한다.
 *
 * 절은 고르지 않는다. 장까지만 고르고 라우팅한다.
 *
 * bookAbbrev를 따로 받는 이유: 지금 읽는 권을 목록에서 짚어 주려면 라우트 키가 필요하다.
 * 이름으로 맞춰도 되지만(66개가 유일하다) 라우트에 쓰는 값과 다른 걸로 판정할 이유가 없다.
 */
export function BiblePicker({ bookName, bookAbbrev }: { bookName: string; bookAbbrev: string }) {
  const store = useCurrentChapterStore();
  const chapterNum = useSyncExternalStore(store.subscribe, store.get, store.get);

  const router = useRouter();
  const [open, setOpen] = useState(false);
  // 어느 권의 장을 고르는 중인가. null이면 권 목록 단계다. 신앙고백서를 고르면 그 문서의 문 단계다.
  const [picking, setPicking] = useState<Book | { creed: CreedSlug } | null>(null);

  // 시트를 닫을 때 단계를 초기화한다. 열어 둔 채로 되돌리면 다음에 열었을 때
  // 엉뚱하게 장 그리드부터 보인다.
  const change = (next: boolean) => {
    setOpen(next);
    if (!next) setPicking(null);
  };

  /**
   * 장을 골라 떠나기 직전. **여기가 이동 기록의 유일한 지점이다.**
   *
   * 출발지로 넘기는 값은 라우트 파라미터가 아니라 스토어의 `chapterNum` — 그때 화면에
   * 보이던 장이다. /bible/ps/13으로 들어와 15장까지 읽었으면 돌아갈 곳은 13이 아니라 15다.
   */
  const pick = (destAbbrev: string, destChapter: number) => {
    // 제자리를 다시 고른 경우는 pushJump가 알아서 걸러낸다.
    pushJump(bookAbbrev, chapterNum, destAbbrev, destChapter);
    change(false);
    // Link가 아니라 router.push인 이유: 이동과 동시에 시트를 닫아야 한다. Link만 두면
    // 라우팅은 되는데 시트가 그대로 열려 있다.
    router.push(`/bible/${destAbbrev}/${destChapter}`);
  };

  return (
    <Sheet open={open} onOpenChange={change}>
      {/* 제목 구역 전체가 트리거다. h1을 유지하되 그 안을 버튼으로 채운다 —
          랜드마크(문서 제목)와 조작(시트 열기)이 둘 다 필요하다. */}
      <h1 className="min-w-0">
        <SheetTrigger asChild>
          {/* hover·열림 색은 ghost가 화면 톤(bg-tone/20)으로 정한다. */}
          <Button variant="ghost" className="h-auto gap-1.5 px-2 py-1" aria-label="다른 장 선택">
            <span className="truncate text-lg font-bold text-foreground">
              {bookName} {chapterNum}장
            </span>
            <Menu className="size-5 text-foreground" aria-hidden />
          </Button>
        </SheetTrigger>
      </h1>

      {/* 높이를 직접 준다. side="bottom"의 기본이 h-auto라, 안 주면 시트가 내용만큼 자란다 —
          시편 150장 그리드에서 1,646px이 되어 bottom-0에 붙은 채 헤더가 화면 위로 밀려났다.

          `data-[side=bottom]:` 접두사가 필수다. 그냥 h-[85dvh]로 주면 베이스의
          `data-[side=bottom]:h-auto`가 속성 선택자라 특이도에서 이기고, tailwind-merge도
          변형이 다르면 중복 제거를 못 해 조용히 무시된다.

          dvh인 이유: iOS Safari는 주소창이 접히며 vh가 실제 화면과 어긋난다. */}
      <SheetContent
        side="bottom"
        className="gap-0 p-0 data-[side=bottom]:h-[85dvh]"
        showCloseButton={false}
      >
        {picking && "creed" in picking ? (
          <QuestionStep
            title={CREED_DOCS[picking.creed].title}
            onBack={() => setPicking(null)}
            onPick={(num) => {
              change(false);
              router.push(creedPath(picking.creed, num));
            }}
          />
        ) : picking ? (
          <ChapterStep
            book={picking}
            // 다른 권을 고르는 중이면 짚어 줄 "현재 장"이 없다.
            currentChapterNum={picking.abbrev === bookAbbrev ? chapterNum : undefined}
            onBack={() => setPicking(null)}
            onPick={pick}
          />
        ) : (
          <BookStep currentAbbrev={bookAbbrev} onPick={setPicking} onPickCreed={(creed) => setPicking({ creed })} />
        )}
      </SheetContent>
    </Sheet>
  );
}

/**
 * 1단계: 검색 + 66권 목록.
 *
 * 열면 **지금 읽는 권**이 화면 가운데 온다. 늘 창세기부터 시작하면 예레미야를 보다가
 * 시트를 열 때마다 매번 검색을 쳐야 했다. 앞뒤 권으로 조금씩 옮겨 가는 것도 목록에서
 * 바로 된다.
 *
 * 검색 input은 손대지 않았다. autofocus가 없어서 누르기 전엔 키보드가 안 뜬다 —
 * "목록으로 훑다가 필요하면 검색"이라는 흐름이 이미 성립해 있었고, 빠졌던 건 시작 위치뿐이다.
 */
export function BookStep({
  currentAbbrev,
  currentCreed,
  onPick,
  onPickCreed,
}: {
  /** 지금 읽는 권. 나눔의 말씀 붙이기처럼 읽는 권이 없는 곳에서는 비운다. */
  currentAbbrev?: string;
  /** 지금 읽는 신앙고백 문서(요리문답 리더에서 열었을 때). */
  currentCreed?: CreedSlug;
  onPick: (book: Book) => void;
  onPickCreed: (creed: CreedSlug) => void;
}) {
  const [query, setQuery] = useState("");
  // 66개뿐이라 디바운스도 메모도 필요 없다. 매 입력마다 훑어도 공짜다.
  const q = query.trim();
  const matched = q ? books.filter((b) => b.name.includes(q)) : books;
  // 신앙고백 문서는 요한계시록 아래에 따로 묶는다(사용자 결정). 검색에도 걸린다.
  const creeds = Object.values(CREED_DOCS).filter((doc) => !q || doc.title.includes(q));

  const currentRef = useRef<HTMLButtonElement>(null);

  // 빈 deps로 마운트에 한 번만. 시트는 열 때마다 새로 마운트되므로(forceMount 없음) 이걸로
  // "열 때마다 현재 권으로"가 성립한다.
  //
  // q를 의존성에 넣으면 안 된다. 키를 칠 때마다 목록이 다시 걸러지고, 그때마다 스크롤을
  // 잡아채면 검색 결과를 훑을 수가 없다.
  useLayoutEffect(() => centerInScrollArea(currentRef.current), []);

  return (
    <>
      <SheetHeader className="border-b border-border">
        <SheetTitle>성경 및 신앙고백서 선택</SheetTitle>
        <div className="relative mt-2">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="이름 검색"
            aria-label="권 · 문서 이름 검색"
            className={cn(
              "h-10 w-full rounded-lg border border-border bg-background ps-9 pe-3 text-base",
              "placeholder:text-muted-foreground/60",
              "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
            )}
          />
        </div>
      </SheetHeader>

      <ScrollArea className="min-h-0 flex-1">
        {matched.length === 0 && creeds.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            {q}에 해당하는 권이 없습니다.
          </p>
        ) : (
          <ul className="flex flex-col p-2">
            {matched.map((book, i) => (
              <li key={book.abbrev}>
                {/* 구약과 신약 사이에만 띠를 넣는다. Book에 신·구약 필드가 없어 order로 가른다.
                    검색 중이면 걸러진 목록이라 경계가 의미 없으므로 넣지 않는다. */}
                {!q &&
                  book.order === LAST_OLD_TESTAMENT_ORDER + 1 &&
                  matched[i - 1]?.order === LAST_OLD_TESTAMENT_ORDER && (
                    <p className="px-3 pt-4 pb-1 text-xs font-bold text-muted-foreground/70">
                      신약
                    </p>
                  )}
                {!q && book.order === 1 && (
                  <p className="px-3 pt-1 pb-1 text-xs font-bold text-muted-foreground/70">구약</p>
                )}
                {/* ref는 li가 아니라 button에 건다. li에는 구약/신약 머리글이 같이 들어 있어
                    rect가 그만큼 커지고, 가운데 정렬이 그만큼 어긋난다.

                    bg-highlight는 원래 "선택/hover된 절의 배경"이지만 값도 뜻도 여기 맞는다 —
                    지금 짚고 있는 항목이다. hover와 같은 bg-muted를 쓰면 둘이 구분되지 않는다. */}
                <button
                  ref={book.abbrev === currentAbbrev ? currentRef : undefined}
                  type="button"
                  onClick={() => onPick(book)}
                  aria-current={book.abbrev === currentAbbrev ? "true" : undefined}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-start",
                    "hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    book.abbrev === currentAbbrev && "bg-highlight",
                  )}
                >
                  <span
                    className={cn(
                      "text-base text-foreground",
                      book.abbrev === currentAbbrev && "font-bold",
                    )}
                  >
                    {book.name}
                  </span>
                  <span className="flex items-center gap-2">
                    {book.abbrev === currentAbbrev && (
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
                        읽는 중
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground">{book.totalChapters}장</span>
                  </span>
                </button>
              </li>
            ))}
            {creeds.map((doc, i) => {
              const current = doc.slug === currentCreed;
              return (
                <li key={doc.slug}>
                  {/* 묶는 말은 대문 카드와 같다 — '신앙고백서'는 웨스트민스터 문서의 이름과 겹친다. */}
                  {!q && i === 0 && (
                    <p className="px-3 pt-4 pb-1 text-xs font-bold text-muted-foreground/70">신앙고백과 요리문답</p>
                  )}
                  <button
                    ref={current ? currentRef : undefined}
                    type="button"
                    onClick={() => onPickCreed(doc.slug)}
                    aria-current={current ? "true" : undefined}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-start",
                      "hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      current && "bg-highlight",
                    )}
                  >
                    <span className={cn("text-base text-foreground", current && "font-bold")}>{doc.title}</span>
                    <span className="flex items-center gap-2">
                      {current && (
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
                          읽는 중
                        </span>
                      )}
                      <span className="text-xs text-muted-foreground">{doc.questionCount}문</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </ScrollArea>
    </>
  );
}

/**
 * 2단계: 장 그리드. totalChapters가 books.json에 있어 본문 없이 그린다.
 *
 * 지금 읽는 권을 골랐으면 현재 장을 가운데로 올리고 채워서 짚는다. 시편 150장 그리드에서
 * 지금 어디쯤인지 안 보이는 건 권 목록과 같은 문제였다.
 */
export function ChapterStep({
  book,
  currentChapterNum,
  onBack,
  onPick,
}: {
  book: Book;
  /** 이 권이 지금 읽는 권일 때만 들어온다. */
  currentChapterNum?: number;
  onBack: () => void;
  /**
   * 목적지를 넘긴다 — 리더는 시트를 닫으면서 점프를 기록하고 그 장으로 가고,
   * 나눔의 말씀 붙이기는 절 단계로 넘어간다. 이동은 부르는 쪽이 정한다.
   */
  onPick: (abbrev: string, chapterNum: number) => void;
}) {
  const currentRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => centerInScrollArea(currentRef.current), []);

  const go = (n: number) => onPick(book.abbrev, n);

  return (
    <>
      <SheetHeader className="flex-row items-center gap-1 border-b border-border">
        <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="권 목록으로">
          <ChevronLeft className="size-5" />
        </Button>
        <SheetTitle>{book.name}</SheetTitle>
      </SheetHeader>

      <ScrollArea className="min-h-0 flex-1">
        <div className="grid grid-cols-5 gap-2 p-4">
          {Array.from({ length: book.totalChapters }, (_, i) => i + 1).map((n) => (
            <Button
              key={n}
              ref={n === currentChapterNum ? currentRef : undefined}
              // 채운 청록. 리더의 복사 버튼과 같은 "지금 이것" 표시다.
              variant={n === currentChapterNum ? "secondary" : "outline"}
              aria-current={n === currentChapterNum ? "true" : undefined}
              onClick={() => go(n)}
              className="h-11 tabular-nums"
            >
              {n}
            </Button>
          ))}
        </div>
      </ScrollArea>
    </>
  );
}
