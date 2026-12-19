"use client";

import { Menu } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { BookStep, ChapterStep } from "@/features/bible/components/BiblePicker";
import { useCurrentChapterStore } from "@/features/bible/components/CurrentChapterProvider";
import type { Book } from "@/features/bible/types";
import { creedPath, CREED_DOCS, type CreedSlug } from "../docs";
import { QuestionStep } from "./QuestionGrid";

/**
 * 헤더의 '하이델베르크 요리문답 12문'. 성경 리더의 BiblePicker와 같은 시트다 —
 * '성경 및 신앙고백서 선택' 목록에서 시작하고(이 문서가 '읽는 중'으로 가운데 온다),
 * 문서를 고르면 문 단계, 성경 권을 고르면 장 단계로 간다.
 */
export function CreedPicker({ slug, title }: { slug: CreedSlug; title: string }) {
  const store = useCurrentChapterStore();
  const current = useSyncExternalStore(store.subscribe, store.get, store.get);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState<Book | { creed: CreedSlug } | null>(null);

  const change = (next: boolean) => {
    setOpen(next);
    if (!next) setPicking(null);
  };
  const go = (path: string) => {
    change(false);
    router.push(path);
  };

  return (
    <Sheet open={open} onOpenChange={change}>
      {/* 제목 자리 전체가 트리거다. h1은 남긴다 — BiblePicker와 같다. */}
      <h1 className="min-w-0">
        <SheetTrigger asChild>
          <Button variant="ghost" className="h-auto min-w-0 gap-1.5 px-2 py-1" aria-label="다른 문 선택">
            <span className="truncate text-lg font-bold text-foreground">
              {title} {current}문
            </span>
            <Menu className="size-5 shrink-0 text-foreground" aria-hidden />
          </Button>
        </SheetTrigger>
      </h1>
      {/* 높이를 직접 주는 이유는 BiblePicker의 같은 자리 주석. */}
      <SheetContent side="bottom" className="gap-0 p-0 data-[side=bottom]:h-[85dvh]" showCloseButton={false}>
        {picking && "creed" in picking ? (
          <QuestionStep
            title={CREED_DOCS[picking.creed].title}
            current={picking.creed === slug ? current : undefined}
            onBack={() => setPicking(null)}
            onPick={(num) => go(creedPath(picking.creed, num))}
          />
        ) : picking ? (
          <ChapterStep book={picking} onBack={() => setPicking(null)} onPick={(abbrev, n) => go(`/bible/${abbrev}/${n}`)} />
        ) : (
          <BookStep currentCreed={slug} onPick={setPicking} onPickCreed={(creed) => setPicking({ creed })} />
        )}
      </SheetContent>
    </Sheet>
  );
}
