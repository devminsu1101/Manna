import { notFound, redirect } from "next/navigation";

import { getReadingPlan } from "@/features/reading/api";
import { kstToday, landingDay } from "@/features/reading/dates";

/**
 * /bible/reading/{slug} — 화면이 없다. 그 읽기표에서 오늘 볼 날로 보낸다.
 * 오늘이 읽는 날이면 오늘, 주말이면 가장 가까운 지난 읽는 날, 시작 전이면 첫날이다.
 */
export default async function ReadingPlanIndexPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const plan = await getReadingPlan(slug);
  if (!plan || plan.days.length === 0) notFound();
  redirect(`/bible/reading/${plan.slug}/${landingDay(plan.days, kstToday())}`);
}
