"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

/**
 * 챌린지 구획의 + 버튼. 공동체가 직접 챌린지를 만드는 기능은 아직 없어서, 누르면 준비 중이라고만 알린다.
 * 기능이 생기면 이 버튼이 만들기 화면으로 가는 문이 된다.
 */
export function NewChallengeButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="icon-lg" aria-label="챌린지 만들기" onClick={() => setOpen(true)}>
        <Plus className="size-5" />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" showCloseButton={false} className="gap-0 rounded-t-3xl px-5 pt-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center sm:mx-auto sm:max-w-md">
          <SheetHeader className="p-0">
            <SheetTitle className="text-lg font-bold">준비 중이에요</SheetTitle>
            <SheetDescription>원하는 챌린지를 만드는 기능은 준비 중이에요.</SheetDescription>
          </SheetHeader>
          <Button variant="cool" size="block" className="mt-6" onClick={() => setOpen(false)}>확인</Button>
        </SheetContent>
      </Sheet>
    </>
  );
}
