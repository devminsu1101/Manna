import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { CommunitySection } from "@/features/community/components/CommunitySection";
import { composeHref } from "@/features/compose/href";
import { MainTopBar } from "@/features/home/MainTopBar";
import { getMyPrayerRequests } from "@/features/prayer/api";
import { MyPrayerHistory } from "@/features/prayer/components/MyPrayerHistory";

export const metadata: Metadata = { title: "이전 기도제목 | 만나" };

/**
 * 중보기도실 내 칸의 "이전 기도제목"이 오는 곳 — 내 기도제목 전부, 최신순. 페이징은 없다.
 * 한때 마이페이지로 합쳤다가(D-3609) 마이페이지에서 목록이 빠지면서 다시 여기로 돌아왔다.
 *
 * `requests`가 정적 세그먼트라 `[userId]`보다 먼저 매칭된다 — 지우면 이 주소가 사용자 상세로 빠진다.
 */
export default async function MyPrayerRequestsPage() {
  const requests = await getMyPrayerRequests();

  return (
    <AppShell topBar={<MainTopBar icon="/mascot/warm.png" title="중보기도실" />} className="space-y-6">
      <CommunitySection
        icon="/mascot/tears.png"
        title="이전 기도제목"
        surface="love"
        action={
          <Button asChild variant="ghost" size="icon" className="size-11" aria-label="기도제목 쓰기">
            <Link href={composeHref({ kind: "prayer" })}>
              <Plus className="size-5" />
            </Link>
          </Button>
        }
      >
        <MyPrayerHistory requests={requests} />
      </CommunitySection>

      {/* standalone PWA엔 브라우저 뒤로가기가 없다(D-1505). `u=me` — 기도실의 내 칸으로 돌아간다. */}
      <Button asChild variant="ghost" size="block">
        <Link href="/prayer?u=me">중보기도실로</Link>
      </Button>
    </AppShell>
  );
}
