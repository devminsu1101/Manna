"use client";

import { ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { readingCover } from "../covers";
import type { ReadingPlanSummary } from "../types";
import { ReadingDayStrip } from "./ReadingDayStrip";
import { ReadingJoinSheet } from "./ReadingJoinSheet";
import { ReadingProgressBar } from "./ReadingProgressBar";

const CARD = "flex w-full items-center gap-4 rounded-2xl p-4 text-left focus-visible:outline-2 focus-visible:outline-ring";
// 챌린지 카드는 노란색이다(사용자 결정) — 읽을거리(성경 · 신앙고백, 민트)와 갈라 보이게 한다.
// 카드 안에서만 tone을 노랑으로 바꿔 진행도 칸도 같은 색으로 찬다.
// 참여한 챌린지는 색이 찬 카드에 화살표, 참여하지 않은 챌린지는 같은 색을 더 연하게 —
// 위의 성경 카드와 준비 중인 신앙고백 카드의 관계와 같다. 구분을 글로 적지 않는다.
const WARM = "[--tone:var(--manna-brand)] [--tone-surface:var(--surface-warm)]";
const JOINED = `${CARD} ${WARM} bg-tone-surface`;
const OPEN = `${CARD} ${WARM} bg-tone-surface/60`;

/**
 * 성경 대문의 챌린지 카드. 대표 사진 · 제목 · (참여했다면) 진행도만 보여 준다.
 *
 * - 참여한 챌린지는 누르면 바로 오늘 분량으로 간다.
 * - 아직 참여하지 않은 챌린지는 누르면 설명과 참여하기가 담긴 시트가 뜬다. 참여하면 카드가
 *   진행도를 가진 모양으로 바뀐다.
 */
export function ReadingPlanCard({
  plan, days, completedDates, today,
}: {
  plan: ReadingPlanSummary;
  /** 읽는 날 전체와 내가 읽은 날. 참여한 챌린지에만 채워져 온다. */
  days: string[];
  completedDates: string[];
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const cover = readingCover(plan.slug);
  const joined = plan.me?.joined ?? false;
  const href = `/bible/reading/${plan.slug}`;

  // 사진은 가로로 긴 읽기표라 정사각 칸에 통째로 넣으면 알아볼 수 없다. 표지가 있는 왼쪽 절반만 쓴다 —
  // 그림을 칸 너비의 두 배로 키워 왼쪽에 붙이면 오른쪽 절반이 칸 밖으로 잘린다. 위아래는 가운데를 쓴다.
  const picture = cover.photo ? (
    <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-white">
      <Image src={cover.src} alt="" width={256} height={192}
        className="absolute top-1/2 left-0 h-auto w-[200%] max-w-none -translate-y-1/2" />
    </span>
  ) : (
    <Image src={cover.src} alt="" width={64} height={64} className="size-16 shrink-0 rounded-xl bg-tone-surface object-contain p-2" />
  );

  if (joined && plan.me) {
    const { progress } = plan.me;
    return (
      <Link href={href} className={JOINED}>
        {picture}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-bold text-foreground">{plan.title}</span>
          {days.length > 0
            ? <ReadingDayStrip days={days} completedDates={completedDates} today={today} className="mt-3" />
            : <ReadingProgressBar progress={progress} className="mt-3" />}
          <span className="mt-1.5 block text-xs font-medium text-foreground/60">{progress.completedDays} / {progress.totalDays}일</span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-foreground/40" />
      </Link>
    );
  }

  return (
    <>
      <button type="button" className={OPEN} onClick={() => setOpen(true)}>
        {/* 준비 중인 신앙고백 카드처럼 사진과 글씨까지 연하다. 참여하면 진해진다. 누를 수는 있다. */}
        <span className="flex shrink-0 opacity-50">{picture}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-bold text-foreground/50">{plan.title}</span>
          <span className="mt-1 block text-xs font-semibold text-foreground/50">참여하기</span>
        </span>
      </button>
      <ReadingJoinSheet
        open={open}
        onOpenChange={setOpen}
        slug={plan.slug}
        title={plan.title}
        joined={false}
        remindAt={null}
        intro={{ cover, description: plan.description, guideUrl: plan.guideUrl ?? null, startsOn: plan.startsOn, endsOn: plan.endsOn, totalDays: plan.totalDays, previewHref: href }}
        loggedIn={plan.me !== null}
        onSaved={() => router.refresh()}
        onLeft={() => router.refresh()}
      />
    </>
  );
}
