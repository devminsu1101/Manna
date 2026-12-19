"use client";

import { useRef, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";
import { useQuestionSelection } from "./QuestionSelectionProvider";

/**
 * 문답 한 칸(질문 + 답). 누르면 고르고 다시 누르면 놓는다 — 성경의 절 한 줄(VerseRow)과 같다.
 * 본문은 서버가 그려 children으로 넘긴다. 증거 구절은 링크라 이 버튼 안에 둘 수 없어 버튼 밖, 아래에 온다.
 *
 * 복사할 글자는 누를 때 그려진 줄(`data-copy`)에서 읽는다. props로 따로 받으면 129문의 본문이
 * 화면 데이터에 한 번 더 실린다(약 60KB). 각주 번호(sup)는 빼고 글자만 모은다.
 */
export function QuestionRow({ num, children }: { num: number; children: React.ReactNode }) {
  const store = useQuestionSelection();
  const isSelected = useSyncExternalStore(store.subscribe, () => store.has(num), () => store.has(num));
  const ref = useRef<HTMLButtonElement>(null);

  const read = (part: "question" | "answer") =>
    [...(ref.current?.querySelectorAll(`[data-copy="${part}"] > span`) ?? [])]
      .map((line) =>
        [...line.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent)
          .join("")
          .trim(),
      )
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

  return (
    <button
      ref={ref}
      type="button"
      onClick={() => store.toggle({ num, question: read("question"), answer: read("answer") })}
      aria-pressed={isSelected}
      className={cn(
        "block w-full px-4 py-3 text-left transition-colors",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        "hover:bg-highlight",
        isSelected && "bg-highlight",
      )}
    >
      {children}
    </button>
  );
}
