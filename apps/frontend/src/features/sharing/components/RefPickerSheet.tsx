"use client";

import { ChevronLeft } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { BookStep, ChapterStep } from "@/features/bible/components/BiblePicker";
import { fetchChapter } from "@/features/bible/client";
import type { Book, Verse } from "@/features/bible/types";
import { QuestionGrid } from "@/features/creeds/components/QuestionGrid";
import { CREED_DOCS } from "@/features/creeds/docs";
import { cn } from "@/lib/utils";
import { questionRef, refLabel, type SharingRef } from "../refs";

type Step =
  | { book: null }
  | { book: Book; chapter: null }
  | { book: Book; chapter: number }
  | { catechism: true };

/**
 * 나눔에 말씀을 붙이는 시트. 성경 리더의 장 선택 시트와 같은 권 → 장 단계에 절 단계를 잇는다.
 * 절은 달력에서 기간을 고르듯 시작 절과 끝 절을 차례로 누른다. 한 장 안에서만 고른다.
 * 첫 단계 목록의 요한계시록 아래에서 요리문답을 고르면 문을 같은 방식(시작 · 끝)으로 고른다.
 */
export function RefPickerSheet({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (ref: SharingRef) => void;
}) {
  const [step, setStep] = useState<Step>({ book: null });

  const change = (next: boolean) => {
    onOpenChange(next);
    if (!next) setStep({ book: null });
  };

  return (
    <Sheet open={open} onOpenChange={change}>
      {/* 높이를 직접 준다 — 이유는 BiblePicker의 같은 자리 주석. */}
      <SheetContent side="bottom" className="gap-0 p-0 data-[side=bottom]:h-[85dvh]" showCloseButton={false}>
        {"catechism" in step ? (
          <CatechismStep
            onBack={() => setStep({ book: null })}
            onAdd={(ref) => {
              onAdd(ref);
              change(false);
            }}
          />
        ) : step.book === null ? (
          <BookStep onPick={(book) => setStep({ book, chapter: null })} onPickCreed={() => setStep({ catechism: true })} />
        ) : step.chapter === null ? (
          <ChapterStep
            book={step.book}
            onBack={() => setStep({ book: null })}
            onPick={(_, chapter) => setStep({ book: step.book, chapter })}
          />
        ) : (
          <VerseStep
            book={step.book}
            chapter={step.chapter}
            onBack={() => setStep({ book: step.book, chapter: null })}
            onAdd={(ref) => {
              onAdd(ref);
              change(false);
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

/**
 * 3단계: 절 그리드. 장마다 절 수가 달라 그 장을 한 번 불러온다(브라우저 캐시가 걸린다).
 *
 * 첫 탭이 시작, 다음 탭이 끝이다. 시작보다 앞을 누르면 그게 새 시작이 된다. 범위가 정해진 뒤 다시
 * 누르면 처음부터 고른다. 한 절이면 한 번만 누르고 붙인다.
 */
function VerseStep({
  book,
  chapter,
  onBack,
  onAdd,
}: {
  book: Book;
  chapter: number;
  onBack: () => void;
  onAdd: (ref: SharingRef) => void;
}) {
  const [verses, setVerses] = useState<Verse[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [range, setRange] = useState<{ start: number; end: number | null } | null>(null);

  useEffect(() => {
    let alive = true;
    fetchChapter(book.abbrev, chapter)
      .then((found) => {
        if (!alive) return;
        if (found) setVerses(found.verses);
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [book.abbrev, chapter]);

  // 묶인 절(신 6:18-19)은 한 칸이다. 그 칸을 고르면 시작은 앞 번호, 끝은 뒤 번호다.
  const tap = (verse: Verse) => {
    const first = verse.verseNum;
    const last = verse.endVerseNum ?? verse.verseNum;
    if (!range || range.end !== null || first < range.start) {
      setRange({ start: first, end: null });
      return;
    }
    setRange({ start: range.start, end: last });
  };

  const startVerse = verses?.find((verse) => verse.verseNum === range?.start);
  const end = range ? (range.end ?? startVerse?.endVerseNum ?? range.start) : null;
  const ref: SharingRef | null =
    range && end !== null
      ? { kind: "bible", book: book.abbrev, chapter, verseStart: range.start, verseEnd: end }
      : null;
  const inRange = (verse: Verse) =>
    range !== null && end !== null && verse.verseNum >= range.start && verse.verseNum <= end;

  return (
    <>
      <SheetHeader className="flex-row items-center gap-1 border-b border-border">
        <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="장 목록으로">
          <ChevronLeft className="size-5" />
        </Button>
        <SheetTitle>
          {book.name} {chapter}장
        </SheetTitle>
      </SheetHeader>

      <ScrollArea className="min-h-0 flex-1">
        <p className="px-4 pt-4 text-sm text-foreground/60">시작 절과 끝 절을 차례로 눌러 주세요.</p>
        {failed ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">절을 불러오지 못했어요.</p>
        ) : !verses ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">불러오는 중…</p>
        ) : (
          <div className="grid grid-cols-5 gap-2 p-4">
            {verses.map((verse) => {
              const edge = verse.verseNum === range?.start || (verse.endVerseNum ?? verse.verseNum) === end;
              return (
                <Button
                  key={verse.verseNum}
                  variant={edge ? "secondary" : "outline"}
                  aria-pressed={inRange(verse)}
                  onClick={() => tap(verse)}
                  className={cn("h-11 tabular-nums", inRange(verse) && !edge && "bg-highlight")}
                >
                  {verse.endVerseNum ? `${verse.verseNum}-${verse.endVerseNum}` : verse.verseNum}
                </Button>
              );
            })}
          </div>
        )}
      </ScrollArea>

      <div className="border-t border-border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {/* 성경 색(cool). 나눔 화면 위에 떠도 성경에서 고르는 단계라 리더 · 챌린지와 같은 색을 쓴다. */}
        <Button variant="cool" size="block" disabled={!ref} onClick={() => ref && onAdd(ref)}>
          {ref ? `${refLabel(ref)} 붙이기` : "절을 골라 주세요"}
        </Button>
      </div>
    </>
  );
}

/**
 * 요리문답의 문 고르기. 절 고르기(VerseStep)와 같다 — 첫 탭이 시작, 다음 탭이 끝이다.
 * 주일을 넘어 골라도 된다(1–2문, 12–15문처럼 주일 하나를 통째로 붙이는 일이 많다).
 */
function CatechismStep({ onBack, onAdd }: { onBack: () => void; onAdd: (ref: SharingRef) => void }) {
  const doc = CREED_DOCS.heidelberg;
  const [range, setRange] = useState<{ start: number; end: number | null } | null>(null);

  const tap = (num: number) => {
    if (!range || range.end !== null || num < range.start) setRange({ start: num, end: null });
    else setRange({ start: range.start, end: num });
  };
  const end = range ? (range.end ?? range.start) : null;
  const ref = range && end !== null ? questionRef(doc.slug, range.start, end) : null;

  return (
    <>
      <SheetHeader className="flex-row items-center gap-1 border-b border-border">
        <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="목록으로">
          <ChevronLeft className="size-5" />
        </Button>
        <SheetTitle>{doc.title}</SheetTitle>
      </SheetHeader>
      <p className="px-4 pt-4 text-sm text-foreground/60">시작 문과 끝 문을 차례로 눌러 주세요.</p>
      <QuestionGrid range={range && end !== null ? { start: range.start, end } : null} onPick={tap} />
      <div className="border-t border-border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Button variant="cool" size="block" disabled={!ref} onClick={() => ref && onAdd(ref)}>
          {ref ? `${refLabel(ref)} 붙이기` : "문을 골라 주세요"}
        </Button>
      </div>
    </>
  );
}
