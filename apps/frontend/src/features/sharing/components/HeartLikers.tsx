"use client";

import { Heart } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { apiFetch } from "@/lib/api";
import type { Sharing } from "../types";

/**
 * 하트 숫자. 누르면 누른 사람(사진·이름)이 하단 시트로 열린다.
 * communityId가 없으면(참여할 수 없는 글) 또는 0개면 숫자만 보여 준다.
 */
export function HeartLikers({ sharingId, communityId, count }: { sharingId: number; communityId: number | null; count: number }) {
  const [likers, setLikers] = useState<Sharing["author"][] | null>(null);
  const [failed, setFailed] = useState(false);

  if (!communityId || count === 0) return <span>{count}</span>;

  // 열 때마다 새로 받는다. 방금 누르거나 취소한 하트가 바로 반영된다.
  async function load(open: boolean) {
    if (!open) return;
    setLikers(null);
    setFailed(false);
    try {
      const res = await apiFetch(`/api/v1/sharings/${sharingId}/reactions?communityId=${communityId}`);
      if (!res.ok) throw new Error();
      setLikers(await res.json());
    } catch {
      setFailed(true);
    }
  }

  return (
    <Sheet onOpenChange={load}>
      <SheetTrigger asChild>
        <button type="button" aria-label={`하트 누른 사람 ${count}명 보기`}
          className="-mr-2 inline-flex min-h-11 items-center rounded-md pr-2 focus-visible:outline-2 focus-visible:outline-ring">
          {count}
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" aria-describedby={undefined} className="mx-auto max-h-[85dvh] min-h-[40dvh] max-w-lg rounded-t-2xl">
        <SheetHeader className="shrink-0 pr-12">
          {/* 제목은 아이콘과 숫자뿐이다. 스크린리더용 이름만 따로 준다. */}
          <SheetTitle aria-label={`하트 누른 사람 ${likers?.length ?? count}명`} className="flex items-center gap-1">
            <Heart className="size-4" aria-hidden="true" />{likers?.length ?? count}
          </SheetTitle>
        </SheetHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-base text-foreground">
          {failed && <p role="alert" className="text-sm text-destructive">불러오지 못했어요. 닫고 다시 열어 주세요.</p>}
          <ul className="space-y-3">
            {likers?.map((liker) => (
              <li key={liker.userId} className="flex min-w-0 items-center gap-2.5">
                <Image src={liker.profileImageUrl ?? "/mascot/default.png"} alt="" width={36} height={36}
                  className={`size-9 shrink-0 rounded-full ${liker.profileImageUrl ? "object-cover" : "object-contain"}`} />
                <span className="truncate">{liker.name}</span>
              </li>
            ))}
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  );
}
