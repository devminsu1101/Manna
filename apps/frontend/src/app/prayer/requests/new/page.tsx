import type { Metadata } from "next";
import Link from "next/link";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { MainTopBar } from "@/features/home/MainTopBar";
import { NewPrayerRequestForm } from "@/features/prayer/components/NewPrayerRequestForm";

export const metadata: Metadata = { title: "기도제목 작성 | 만나" };

/**
 * 기도제목 작성 화면. 중보기도실 내 칸의 "새로 작성하기"와 이전 기도제목 목록의 ＋가 온다.
 *
 * 한때 공동체 나눔과 한 화면에서 골라 쓰게 합쳤다가(D-3610) 하단 네비의 ＋가 없어지면서 다시 나눴다 —
 * 들어온 곳이 이미 무엇을 쓸지 정한다.
 */
export default function NewPrayerRequestPage() {
  return (
    <AppShell
      topBar={<MainTopBar icon="/mascot/warm.png" title="중보기도실" />}
      className="flex flex-col space-y-6"
    >
      <NewPrayerRequestForm />

      {/* standalone PWA엔 브라우저 뒤로가기가 없다(D-1505). `u=me` — 기도실의 내 칸으로 돌아간다. */}
      <Button asChild variant="ghost" size="block">
        <Link href="/prayer?u=me">취소</Link>
      </Button>
    </AppShell>
  );
}
