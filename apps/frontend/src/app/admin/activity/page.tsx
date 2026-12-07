import type { Metadata } from "next";
import Link from "next/link";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { getAdminActivity } from "@/features/admin/api";
import { Paged } from "@/features/admin/Paged";
import { CommunitySection, EmptyRow } from "@/features/community/components/CommunitySection";
import { MainTopBar } from "@/features/home/MainTopBar";

export const metadata: Metadata = { title: "일별 활동 | 만나" };

const TYPE_LABEL = { daily: "일상", scripture: "말씀", prayer: "기도제목" } as const;
const ROW = "rounded-xl bg-white px-4 py-3 text-sm";

/** 서버가 어느 타임존이든 KST 시:분으로 보여 준다. */
const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

/** YYYY-MM-DD에 하루를 더하거나 뺀다. UTC로만 계산해 타임존에 흔들리지 않는다. */
const shift = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * KST 하루치 기도 소식 알림 · 기도 로그 · 나눔. Railway에서 돌리던 SQL 세 개를 대신한다.
 * 관리자가 아니면 404(`features/admin/api.ts`).
 */
export default async function AdminActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const requested = (await searchParams).date;
  // 형식이 틀린 값은 버리고 오늘로 — 백엔드 400을 화면 오류로 만들지 않는다.
  const { date, notifications, prayerLogs, sharings } = await getAdminActivity(
    requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : undefined,
  );

  return (
    <AppShell topBar={<MainTopBar title="일별 활동" />} className="space-y-6">
      <div className="flex items-center gap-2">
        <Button asChild variant="outline"><Link href={`/admin/activity?date=${shift(date, -1)}`}>이전</Link></Button>
        <form method="get" className="flex min-w-0 flex-1 gap-2">
          <input
            type="date"
            name="date"
            defaultValue={date}
            key={date}
            aria-label="날짜"
            className="min-w-0 flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm"
          />
          <Button type="submit" variant="outline">보기</Button>
        </form>
        <Button asChild variant="outline"><Link href={`/admin/activity?date=${shift(date, 1)}`}>다음</Link></Button>
      </div>

      <CommunitySection icon="/mascot/hi.png" title={`기도 소식 알림 ${notifications.length}`} surface="cool">
        {notifications.length === 0 && <EmptyRow>이 날 만든 알림이 없어요.</EmptyRow>}
        <Paged key={date}>{notifications.map((n, i) => (
          <div key={i} className={ROW}>
            <p className="font-bold text-foreground">
              {n.name} <span className="font-normal text-foreground/50">ID {n.userId}</span>
            </p>
            <p className="break-words text-foreground/80">{n.body}</p>
            <p className="text-xs text-foreground/50">
              {time(n.createdAt)} · {n.readAt ? `읽음 ${time(n.readAt)}` : "안 읽음"}
            </p>
          </div>
        ))}</Paged>
      </CommunitySection>

      <CommunitySection icon="/mascot/warm.png" title={`기도 ${prayerLogs.length}`} surface="love">
        {prayerLogs.length === 0 && <EmptyRow>이 날 기도 기록이 없어요.</EmptyRow>}
        <Paged key={date}>{prayerLogs.map((p, i) => (
          <div key={i} className={ROW}>
            <p className="text-foreground">
              <b>{p.byName}</b> → <b>{p.forName}</b>
            </p>
            <p className="text-xs text-foreground/50">
              {time(p.createdAt)} · ID {p.byUserId} → {p.forUserId}
            </p>
          </div>
        ))}</Paged>
      </CommunitySection>

      <CommunitySection icon="/mascot/together.png" title={`나눔 ${sharings.length}`} surface="warm">
        {sharings.length === 0 && <EmptyRow>이 날 올라온 나눔이 없어요.</EmptyRow>}
        <Paged key={date}>{sharings.map((s) => (
          <div key={s.id} className={ROW}>
            <p className="font-bold text-foreground">
              {s.name} <span className="font-normal text-foreground/50">ID {s.authorId}</span>
            </p>
            <p className="text-xs text-foreground/50">
              {time(s.createdAt)} · {TYPE_LABEL[s.type]} · {s.communityNames ?? "공동체 없음"}
            </p>
            <p className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-foreground/80">{s.body}</p>
          </div>
        ))}</Paged>
      </CommunitySection>

      <Button asChild variant="ghost" size="block"><Link href="/admin">관리자로</Link></Button>
    </AppShell>
  );
}
