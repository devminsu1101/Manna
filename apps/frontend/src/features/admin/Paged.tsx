"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Children, useState } from "react";

import { Button } from "@/components/ui/button";

/**
 * 줄을 `size`개씩 끊어 < > 로 넘긴다. 한 쪽에 다 들어가면 버튼을 그리지 않는다.
 *
 * ponytail: 서버는 하루치를 전부 내려주고 여기서 자르기만 한다. 하루 수천 건이 되면
 * 백엔드에 limit/offset을 넣는다.
 */
export function Paged({ size = 10, children }: { size?: number; children: React.ReactNode }) {
  const rows = Children.toArray(children);
  const [page, setPage] = useState(0);
  const last = Math.max(0, Math.ceil(rows.length / size) - 1);
  const start = Math.min(page, last) * size;

  return (
    <>
      {rows.slice(start, start + size)}
      {last > 0 && (
        <div className="flex items-center justify-between pt-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="이전 쪽"
            disabled={start === 0}
            onClick={() => setPage(start / size - 1)}
          >
            <ChevronLeft className="size-5" />
          </Button>
          <span className="text-xs text-foreground/60">
            {start + 1}–{Math.min(start + size, rows.length)} / {rows.length}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="다음 쪽"
            disabled={start / size >= last}
            onClick={() => setPage(start / size + 1)}
          >
            <ChevronRight className="size-5" />
          </Button>
        </div>
      )}
    </>
  );
}
