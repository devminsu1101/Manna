"use client";

import { Check, CircleAlert, Copy, PenLine, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { composeWithRefs, MAX_REFS, questionRef } from "@/features/sharing/refs";
import { useHideOnScroll } from "@/hooks/useHideOnScroll";
import { useWakeLock } from "@/hooks/useWakeLock";
import { copyToClipboard } from "@/lib/clipboard";
import { cn } from "@/lib/utils";
import { buildCreedCopyText, questionRuns, type SelectedQuestion } from "../copy-text";
import { useQuestionSelection } from "./QuestionSelectionProvider";

const FEEDBACK_MS = 1500;
const NOTICE_MS = 2500;
const NONE: readonly SelectedQuestion[] = [];

type Status = "idle" | "copied" | "failed";
const LABEL: Record<Status, string> = { idle: "복사하기", copied: "복사했어요", failed: "복사하지 못했어요" };
const ICON: Record<Status, React.ElementType> = { idle: Copy, copied: Check, failed: CircleAlert };

/**
 * 요리문답 리더의 하단 크롬. 성경 리더(ReaderChrome + CopyVerseButton)와 같은 모양 · 같은 움직임이다.
 * 문을 고르면 가운데에 해제 · 나누기 · 복사가 뜬다. 이전 · 다음 장 버튼은 없다 — 한 문서가 한 화면이다.
 */
export function CreedReaderChrome({ slug, title, nav }: { slug: string; title: string; nav: React.ReactNode }) {
  const hidden = useHideOnScroll();
  useWakeLock();

  return (
    <>
      <CreedActions slug={slug} title={title} navHidden={hidden} />
      <div className={cn("fixed inset-x-0 bottom-0 z-30 transition-transform duration-200", hidden && "translate-y-full")}>
        {nav}
      </div>
    </>
  );
}

/** 고른 문이 있을 때만 뜬다. 결과 표시와 선택 해제의 시점은 CopyVerseButton의 주석과 같다. */
function CreedActions({ slug, title, navHidden }: { slug: string; title: string; navHidden: boolean }) {
  const router = useRouter();
  const store = useQuestionSelection();
  const selected = useSyncExternalStore(store.subscribe, store.selected, () => NONE);

  const [result, setResult] = useState<{ status: Status; of: readonly SelectedQuestion[] } | null>(null);
  const status = result?.of === selected ? result.status : "idle";
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const [notice, setNotice] = useState<{ text: string; of: readonly SelectedQuestion[] } | null>(null);
  const noticeText = notice?.of === selected ? notice.text : null;
  const noticeTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  if (selected.length === 0) return null;

  // 이어진 문끼리 딱지 하나(12–15문). 넘치면 자르지 않고 막는다.
  const handleShare = () => {
    const refs = questionRuns(selected.map((q) => q.num)).map(([start, end]) => questionRef(slug, start, end));
    if (refs.length > MAX_REFS) {
      setNotice({ text: `${MAX_REFS}군데까지 나눌 수 있어요. 고른 문을 조금 줄여 주세요`, of: selected });
      window.clearTimeout(noticeTimer.current);
      noticeTimer.current = window.setTimeout(() => setNotice(null), NOTICE_MS);
      return;
    }
    router.push(composeWithRefs(refs));
  };

  // 클립보드 호출 전에 await를 끼우지 않는다 — iOS Safari는 제스처가 끊기면 거부한다.
  const handleCopy = async () => {
    const copied = await copyToClipboard(buildCreedCopyText(title, selected));
    setResult({ status: copied ? "copied" : "failed", of: selected });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setResult(null);
      if (copied && store.selected() === selected) store.clear();
    }, FEEDBACK_MS);
  };

  const Icon = ICON[status];
  const ring = cn(
    "pointer-events-auto size-12 rounded-full shadow-lg",
    "border-1 border-secondary text-secondary",
    "hover:bg-secondary hover:text-white",
  );

  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 bottom-4 z-40 flex flex-wrap justify-center gap-2 px-4",
        "transition-transform duration-200",
        !navHidden && "-translate-y-16",
      )}
    >
      <Button variant="outline" size="icon-lg" onClick={store.clear} aria-label="선택 해제" className={ring}>
        <X className="size-5" />
      </Button>
      {noticeText && (
        <p role="alert" className="order-first w-full text-center">
          <span className="inline-block rounded-full bg-foreground/85 px-4 py-2 text-sm text-white shadow-lg">
            {noticeText}
          </span>
        </p>
      )}
      <Button variant="outline" size="icon-lg" onClick={handleShare} aria-label="이 문답으로 나누기" className={ring}>
        <PenLine className="size-5" />
      </Button>
      <Button
        variant={status === "failed" ? "destructive" : "secondary"}
        size="icon-lg"
        onClick={handleCopy}
        aria-label={LABEL[status]}
        className="pointer-events-auto size-12 rounded-full shadow-lg"
      >
        <Icon className="size-5" />
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {status === "idle" ? "" : LABEL[status]}
      </span>
    </div>
  );
}
