import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import { cookies } from "next/headers";
import Image from "next/image";
import Link from "next/link";

import { AppShell } from "@/components/AppShell";
import { LAST_READ_COOKIE, lastReadLocation } from "@/features/bible/last-read";
import { creedPath, CREED_DOCS } from "@/features/creeds/docs";
import { LAST_CREED_COOKIE, lastCreedLocation } from "@/features/creeds/last-read";
import { MainTopBar } from "@/features/home/MainTopBar";
import { getReadingPlan, listReadingPlans } from "@/features/reading/api";
import { NewChallengeButton } from "@/features/reading/components/NewChallengeButton";
import { kstToday } from "@/features/reading/dates";
import { ReadingPlanCard } from "@/features/reading/components/ReadingPlanCard";

export const metadata: Metadata = { title: "성경 | 만나" };

/**
 * /bible — 성경 탭의 대문. 위에 읽을거리(성경 · 신앙고백과 요리문답), 그 아래 읽기 챌린지가 온다.
 *
 * 원래는 화면 없이 마지막에 읽던 장으로 바로 보냈다. 읽기 챌린지가 생기면서 들어갈 문이
 * 여럿이 됐고, 그래서 대문을 둔다. 본문 읽기가 한 번 더 눌러야 하는 일이 되지 않게
 * 맨 위 카드가 마지막에 읽던 장으로 바로 간다.
 *
 * 챌린지 목록은 백엔드에서 온다. 백엔드가 꺼져 있어도 성경은 읽을 수 있어야 하므로
 * 못 받아 오면 그 구획만 비운다.
 */
export default async function BibleHubPage() {
  const jar = await cookies();
  const lastRead = lastReadLocation(jar.get(LAST_READ_COOKIE)?.value);
  const lastCreed = lastCreedLocation(jar.get(LAST_CREED_COOKIE)?.value);
  const plans = await listReadingPlans();
  // 칸 진행도는 읽는 날과 읽은 날의 날짜가 필요하다. 목록에는 날 수만 있어 읽기표마다 한 번 더 받는다.
  const details = await Promise.all((plans ?? []).map((plan) => (plan.me?.joined ? getReadingPlan(plan.slug) : null)));
  const items = (plans ?? []).map((plan, index) => ({ plan, detail: details[index] }))
    .sort((left, right) => Number(Boolean(right.plan.me?.joined)) - Number(Boolean(left.plan.me?.joined)));
  const today = kstToday();

  return (
    <AppShell topBar={<MainTopBar icon="/mascot/bible.png" title="성경" />} className="flex flex-col gap-7">
      {/* 읽을거리 두 가지가 같은 모양으로 나란히 온다. 둘 다 마지막에 읽던 자리로 바로 간다. */}
      <div className="flex flex-col gap-3">
        <Link
          href={lastRead?.path ?? "/bible/gn/1"}
          className="flex items-center gap-4 rounded-2xl bg-tone-surface p-5 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Image src="/mascot/bible.png" alt="" width={96} height={96} className="size-12 shrink-0 object-contain" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-foreground/60">성경</span>
            <span className="block truncate text-lg font-bold text-foreground">
              {lastRead ? `${lastRead.bookName} ${lastRead.chapterNum}장` : "창세기 1장"}
            </span>
          </span>
          <ChevronRight aria-hidden className="size-5 shrink-0 text-foreground/40" />
        </Link>

        {/* 신앙고백 문서들(하이델베르크 요리문답 · 도르트 신조 · 웨스트민스터 신앙고백서 …)은 이 카드 하나로
            들어간다. 성경 카드처럼 마지막에 읽던 문서와 자리를 보여 주고 그리로 간다. 아이콘은 성경
            마스코트의 표지만 남색으로 바꾼 것이다. 지금 문서는 하이델베르크 요리문답 하나다. */}
        <Link
          href={lastCreed?.path ?? creedPath(CREED_DOCS.heidelberg.slug, 1)}
          className="flex items-center gap-4 rounded-2xl bg-tone-surface p-5 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Image src="/mascot/doctrine.png" alt="" width={96} height={96} className="size-12 shrink-0 object-contain" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-foreground/60">신앙고백과 요리문답</span>
            <span className="block truncate text-lg font-bold text-foreground">
              {lastCreed ? `${lastCreed.title} ${lastCreed.questionNum}문` : `${CREED_DOCS.heidelberg.title} 1문`}
            </span>
          </span>
          <ChevronRight aria-hidden className="size-5 shrink-0 text-foreground/40" />
        </Link>
      </div>

      <section aria-labelledby="hub-challenge">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="hub-challenge" className="text-base font-bold text-foreground">챌린지</h2>
          <NewChallengeButton />
        </div>
        <div className="flex flex-col gap-3">
          {/* 참여한 챌린지가 먼저 온다. 구분은 글이 아니라 카드 모양이 한다(ReadingPlanCard). */}
          {items.map(({ plan, detail }) => (
            <ReadingPlanCard key={plan.slug} plan={plan} today={today}
              days={detail?.days ?? []} completedDates={detail?.completedDates ?? []} />
          ))}
          {plans === null && (
            <p className="rounded-2xl border border-border p-5 text-sm text-foreground/60">
              챌린지를 불러오지 못했어요. 잠시 후 다시 열어 주세요.
            </p>
          )}
        </div>
      </section>
    </AppShell>
  );
}

