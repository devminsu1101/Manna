import type { Metadata } from "next";
import Link from "next/link";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { getAdminActivity } from "@/features/admin/api";
import { DateJump } from "@/features/admin/DateJump";
import { Paged } from "@/features/admin/Paged";
import { CommunitySection, EmptyRow } from "@/features/community/components/CommunitySection";
import { MainTopBar } from "@/features/home/MainTopBar";

export const metadata: Metadata = { title: "일별 활동 | 만나" };

const TYPE_LABEL = { daily: "나눔", scripture: "말씀", prayer: "기도제목" } as const;
const ROW = "rounded-xl bg-white px-4 py-3 text-sm";
/** 줄 머리: 왼쪽에 이름, 오른쪽 끝에 만든 시각. */
const HEAD = "flex items-baseline justify-between gap-3 text-foreground";
const SUB = "shrink-0 text-xs font-normal text-foreground/50";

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
        <DateJump key={date} date={date} />
        <Button asChild variant="outline"><Link href={`/admin/activity?date=${shift(date, 1)}`}>다음</Link></Button>
      </div>

      <CommunitySection icon="/mascot/hi.png" title={`기도 소식 알림 ${notifications.length}`} surface="cool">
        {notifications.length === 0 && <EmptyRow>이 날 만든 알림이 없어요.</EmptyRow>}
        <Paged key={date}>{notifications.map((n, i) => (
          <div key={i} className={ROW}>
            <p className={HEAD}>
              <b className="min-w-0 truncate">{n.name} ({n.userId})</b>
              {/* 만든 시각은 늘 자정이라 뺐다. 읽은 시각만 보여 준다. */}
              <span className={SUB}>{n.readAt ? `${time(n.readAt)} 읽음` : "읽지 않음"}</span>
            </p>
            <p className="break-words text-foreground/80">{n.body}</p>
          </div>
        ))}</Paged>
      </CommunitySection>

      <CommunitySection icon="/mascot/warm.png" title={`기도 ${prayerLogs.length}`} surface="love">
        {prayerLogs.length === 0 && <EmptyRow>이 날 기도 기록이 없어요.</EmptyRow>}
        <Paged key={date}>{prayerLogs.map((p, i) => (
          <div key={i} className={ROW}>
            <p className={HEAD}>
              <span className="min-w-0 truncate">
                <b>{p.byName}</b> → <b>{p.forName}</b>
              </span>
              <span className={SUB}>{time(p.createdAt)}</span>
            </p>
          </div>
        ))}</Paged>
      </CommunitySection>

      <CommunitySection icon="/mascot/together.png" title={`나눔 ${sharings.length}`} surface="warm">
        {sharings.length === 0 && <EmptyRow>이 날 올라온 나눔이 없어요.</EmptyRow>}
        <Paged key={date}>{sharings.map((s) => {
          const kind =
            TYPE_LABEL[s.type] + (s.type !== "prayer" && s.communityNames ? ` · ${s.communityNames}` : "");
          return (
            // 줄을 누르면 하단 시트로 전문을 본다. button 안이라 줄은 p 대신 block span.
            <Sheet key={s.id}>
              <SheetTrigger asChild>
                <button type="button" className={`${ROW} block w-full text-left`}>
                  <span className={HEAD}>
                    <span className="min-w-0 truncate">
                      <b>{s.name} ({s.authorId})</b> <span className={SUB}>{kind}</span>
                    </span>
                    <span className={SUB}>{time(s.createdAt)}</span>
                  </span>
                  <span className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-foreground/80">
                    {s.body}
                  </span>
                </button>
              </SheetTrigger>
              <SheetContent side="bottom" className="mx-auto max-h-[85dvh] max-w-lg rounded-t-2xl">
                <SheetHeader className="shrink-0 pr-12">
                  <SheetTitle>{s.name} ({s.authorId})</SheetTitle>
                  <SheetDescription>{kind} · {time(s.createdAt)}</SheetDescription>
                </SheetHeader>
                <p className="min-h-0 overflow-y-auto overscroll-contain whitespace-pre-wrap break-words px-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-base text-foreground">
                  {s.body}
                </p>
              </SheetContent>
            </Sheet>
          );
        })}</Paged>
      </CommunitySection>

      <Button asChild variant="ghost" size="block"><Link href="/admin">관리자로</Link></Button>
    </AppShell>
  );
}
