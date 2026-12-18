import { BookOpen, CalendarCheck, ChevronRight } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";
import { refHref, refLabel, type SharingRef } from "../refs";

/**
 * 나눔 끝의 말씀 딱지. 책 끝의 참고처럼 본문보다 작고 연하게, 한 줄에 하나씩 둔다.
 * 줄 전체가 링크다 — 보기에는 가볍고 누르기는 넓다. 상세에서만 보인다(피드 · 목록은 숨긴다).
 * 색은 성경 색(secondary) — 누르면 성경으로 간다는 표시다. 화살표만 연하게 둔다.
 */
export function SharingRefList({ refs, className }: { refs: SharingRef[]; className?: string }) {
  if (refs.length === 0) return null;
  return (
    <ul aria-label="붙인 말씀" className={cn("flex flex-col", className)}>
      {refs.map((ref, index) => {
        const Icon = ref.kind === "reading_day" ? CalendarCheck : BookOpen;
        return (
          <li key={index}>
            <Link
              href={refHref(ref)}
              className="flex min-h-10 items-center gap-2 rounded-md text-sm text-secondary hover:text-secondary/80 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Icon aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{refLabel(ref)}</span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-secondary/50" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
