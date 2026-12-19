"use client";

import { ChevronLeft } from "lucide-react";
import { useLayoutEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { centerInScrollArea } from "@/features/bible/components/center-in-scroll-area";
import { cn } from "@/lib/utils";
import lordsDays from "../data/heidelberg-index.json";

/**
 * 성경 및 신앙고백서 선택 시트에서 문서를 고른 다음 단계 — 성경의 장 단계(ChapterStep)와 같은 자리다.
 * 성경 리더 · 요리문답 리더의 헤더 시트가 쓴다. 나눔의 말씀 붙이기는 범위를 고르느라 QuestionGrid만 쓴다.
 */
export function QuestionStep({
  title,
  current,
  onBack,
  onPick,
}: {
  title: string;
  /** 지금 읽는 문. 요리문답 리더에서 열었을 때만 온다. */
  current?: number;
  onBack: () => void;
  onPick: (num: number) => void;
}) {
  return (
    <>
      <SheetHeader className="flex-row items-center gap-1 border-b border-border">
        <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="목록으로">
          <ChevronLeft className="size-5" />
        </Button>
        <SheetTitle>{title}</SheetTitle>
      </SheetHeader>
      <QuestionGrid current={current} onPick={onPick} />
    </>
  );
}

/** 주일마다 한 묶음: '제5주일' 아래 12 · 13 · 14 · 15. */
export function QuestionGrid({
  current,
  range,
  onPick,
}: {
  /** 열 때 가운데 둘 문. 채운 칸으로 짚는다. */
  current?: number;
  /** 고르는 중인 범위. 양 끝은 채우고 사이는 옅게 칠한다. */
  range?: { start: number; end: number } | null;
  onPick: (num: number) => void;
}) {
  const currentRef = useRef<HTMLButtonElement>(null);
  // 시트는 열 때마다 새로 마운트되므로 마운트에 한 번이면 '열 때마다'가 된다.
  useLayoutEffect(() => centerInScrollArea(currentRef.current), []);

  return (
    <ScrollArea className="min-h-0 flex-1">
      <ol className="flex flex-col gap-4 p-4">
        {lordsDays.map((day) => (
          <li key={day.num}>
            <p className="mb-1.5 text-xs font-medium text-foreground/60">제{day.num}주일</p>
            <div className="grid grid-cols-5 gap-2">
              {day.questions.map((num) => {
                const edge = num === current || num === range?.start || num === range?.end;
                const inside = range ? num >= range.start && num <= range.end : false;
                return (
                  <Button
                    key={num}
                    ref={num === current ? currentRef : undefined}
                    // 채운 청록 — 성경 장 고르기와 같은 '지금 이것' 표시다.
                    variant={edge ? "secondary" : "outline"}
                    aria-current={num === current ? "true" : undefined}
                    aria-pressed={range ? inside : undefined}
                    onClick={() => onPick(num)}
                    className={cn("h-11 tabular-nums", inside && !edge && "bg-highlight")}
                  >
                    {num}
                  </Button>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
    </ScrollArea>
  );
}
