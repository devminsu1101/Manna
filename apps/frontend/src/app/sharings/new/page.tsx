import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { listMyCommunities } from "@/features/community/api";
import { composeHref } from "@/features/compose/href";
import { MainTopBar } from "@/features/home/MainTopBar";
import { NewSharingForm } from "@/features/sharing/components/NewSharingForm";

export const metadata: Metadata = { title: "작성하기 | 만나" };

/**
 * 공동체 나눔 작성 화면. 대문 자료실의 ＋(`?communityId=`)가 그 방을 미리 골라 보낸다.
 *
 * 한때 기도제목과 한 화면에서 골라 쓰게 했다가(D-3610) 다시 나눴다 — 기도제목은 `/prayer/requests/new`.
 * 옛 주소 `?kind=prayer`는 그쪽으로 보낸다.
 *
 * 톤은 warm이다 — `toneOf`의 폴백이라 이 세그먼트에는 layout이 필요 없다.
 */
export default async function ComposePage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; communityId?: string }>;
}) {
  const params = await searchParams;
  if (params.kind === "prayer") redirect(composeHref({ kind: "prayer" }));

  // 승인 대기 중인 방에는 나눔을 올릴 수 없다 — pending은 방 내용을 하나도 못 본다(D-1707).
  const communities = (await listMyCommunities()).filter((c) => c.myStatus === "active");
  // 대문 자료실의 ＋로 왔으면 그 방을 미리 골라 둔다. 내 active 방이 아니면 무시한다.
  const from = Number(params.communityId);
  const preselected = communities.some((c) => c.id === from) ? [from] : [];

  // 취소는 들어온 곳으로 — standalone PWA에는 브라우저 뒤로가기가 없다(D-1505).
  const back = preselected.length > 0 ? `/communities/${from}` : "/";

  return (
    <AppShell
      topBar={<MainTopBar icon="/mascot/together.png" title="작성하기" />}
      className="flex flex-col space-y-6"
    >
      <NewSharingForm communities={communities} preselected={preselected} />

      <Button asChild variant="ghost" size="block">
        <Link href={back}>취소</Link>
      </Button>
    </AppShell>
  );
}
