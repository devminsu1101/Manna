import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getReadingDay, getReadingPlan } from "@/features/reading/api";
import { ReadingDayView } from "@/features/reading/components/ReadingDayView";
import { formatDay, kstToday } from "@/features/reading/dates";
import { loadPassage } from "@/features/reading/passages";

// Next 16에서 params는 Promise다. 반드시 await 해야 한다.
type PageProps = { params: Promise<{ slug: string; date: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, date } = await params;
  const plan = await getReadingPlan(slug);
  return { title: plan && plan.days.includes(date) ? `${formatDay(date)} · ${plan.title} | 만나` : "만나" };
}

/**
 * 읽기 챌린지의 하루. 그날의 모든 칼럼을 위에서 아래로 이어 붙여 한 화면에서 읽는다.
 *
 * 본문은 서버에서 잘라 그린다 — 하루 평균 150절이라 한 번에 내려도 가볍고, 클라이언트는
 * 스와이프 · 진행도 · 완료 버튼만 맡는다(ReadingDayView). 읽는 날이 아니면(주말) 404다.
 * 그런 날짜로 올 길은 주소를 직접 치는 것뿐이고, 대문은 항상 읽는 날로 보낸다.
 */
export default async function ReadingDayPage({ params }: PageProps) {
  const { slug, date } = await params;
  const [plan, day] = await Promise.all([getReadingPlan(slug), getReadingDay(slug, date)]);
  if (!plan || !day) notFound();

  const tracks = await Promise.all(day.tracks.map(async ({ track, passages }) => {
    const loaded = await Promise.all(passages.map(loadPassage));
    return { track, meta: plan.tracks.find((one) => one.track === track), passages: loaded.filter((one) => one !== null) };
  }));

  const today = kstToday();
  const index = plan.days.indexOf(day.date);
  // 밀린 날 = 오늘까지의 읽는 날 중 아직 완료하지 않은 날(지금 보는 날 제외).
  const pendingDates = plan.days.filter((one) => one <= today && one !== day.date && !plan.completedDates.includes(one));

  return (
    <ReadingDayView
      plan={{ slug: plan.slug, title: plan.title, startsOn: plan.startsOn }}
      date={day.date}
      dateLabel={formatDay(day.date)}
      prevDate={plan.days[index - 1] ?? null}
      nextDate={plan.days[index + 1] ?? null}
      today={today}
      trackCount={tracks.length}
      loggedIn={plan.me !== null}
      initialJoined={plan.me?.joined ?? false}
      initialRemindAt={plan.me?.remindAt ?? null}
      initialCompleted={day.completed}
      readers={day.readers}
      pendingDates={pendingDates}
      days={plan.days}
      completedDates={plan.completedDates}
    >
      {tracks.map(({ track, meta, passages }) => (
        <section key={track} data-reading-track={track} className="mt-8 scroll-mt-20 border-t border-border pt-6 first:mt-0 first:border-t-0">
          {/* 칼럼 머리: 아래 진행도와 같은 동그라미 번호 + 칼럼 이름. 작은 한 줄이었을 때는 바로 아래
              장 제목보다 약해서 칼럼이 바뀌는 자리가 안 보였다. 분량은 장 제목이 크게 되풀이하므로
              이름 아래에 작게만 둔다. 성경 리더의 sticky 띠는 장을 뜻하므로 칼럼에는 쓰지 않는다. */}
          <h2 className="flex items-center gap-3 px-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-tone bg-tone/20 text-sm font-bold text-foreground">
              {track}
            </span>
            <span className="min-w-0">
              <span className="block text-base font-bold text-foreground">{meta?.title}</span>
              <span className="block text-xs text-foreground/60">{passages.map((passage) => passage.label).join(" · ")}</span>
            </span>
          </h2>
          {passages.flatMap((passage) => passage.chapters.map((chapter) => (
            <div key={`${passage.bookName}-${chapter.chapterNum}`}>
              <h3 className="mt-6 mb-2 px-4 text-sm font-semibold text-foreground/60">
                {passage.bookName} {chapter.chapterNum}장
              </h3>
              <ol className="flex flex-col gap-1 text-base leading-relaxed">
                {chapter.verses.map((verse) => (
                  <li key={verse.verseNum} className="flex gap-3 px-4 py-1">
                    <span className="min-w-6 shrink-0 pt-1 text-xs tabular-nums text-foreground">
                      {verse.endVerseNum ? `${verse.verseNum}-${verse.endVerseNum}` : verse.verseNum}
                    </span>
                    <span className="flex-1 text-foreground">{verse.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          )))}
        </section>
      ))}
    </ReadingDayView>
  );
}
