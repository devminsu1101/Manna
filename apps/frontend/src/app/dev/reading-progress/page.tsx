import { notFound } from "next/navigation";

import { ReadingDayStrip } from "@/features/reading/components/ReadingDayStrip";
import { ReadingProgressBar } from "@/features/reading/components/ReadingProgressBar";

/** from~to의 평일. 읽기표의 읽는 날과 같은 규칙이다. */
function weekdays(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

const PILOT = weekdays("2026-12-14", "2026-12-31");
const YEAR = weekdays("2027-01-01", "2027-12-31");

/** 화면마다 같은 그림이 나오도록 날짜에서 정해지는 가짜 난수. */
function skips(day: string, oneIn: number): boolean {
  return [...day].reduce((sum, char) => sum * 31 + char.charCodeAt(0), 7) % oneIn === 0;
}

const SAMPLES: { title: string; days: string[]; today: string; completed: string[] }[] = [
  { title: "14일 · 하루도 안 빠짐", days: PILOT, today: "2026-12-23", completed: PILOT.filter((d) => d <= "2026-12-23") },
  { title: "14일 · 이틀 빠짐", days: PILOT, today: "2026-12-23", completed: PILOT.filter((d) => d <= "2026-12-23" && d !== "2026-12-16" && d !== "2026-12-21") },
  { title: "14일 · 12/18에 참여", days: PILOT, today: "2026-12-23", completed: PILOT.filter((d) => d >= "2026-12-18" && d <= "2026-12-23") },
  { title: "1년 · 9월까지 꾸준히", days: YEAR, today: "2027-09-15", completed: YEAR.filter((d) => d <= "2027-09-15") },
  { title: "1년 · 가끔 빠짐(열흘에 하루꼴)", days: YEAR, today: "2027-09-15", completed: YEAR.filter((d) => d <= "2027-09-15" && !skips(d, 10)) },
  { title: "1년 · 자주 빠짐(사흘에 하루꼴)", days: YEAR, today: "2027-09-15", completed: YEAR.filter((d) => d <= "2027-09-15" && !skips(d, 3)) },
  { title: "1년 · 4월에 참여", days: YEAR, today: "2027-09-15", completed: YEAR.filter((d) => d >= "2027-04-05" && d <= "2027-09-15" && !skips(d, 12)) },
  { title: "1년 · 여름에 한 달 쉼", days: YEAR, today: "2027-09-15", completed: YEAR.filter((d) => d <= "2027-09-15" && !(d >= "2027-07-05" && d <= "2027-08-06")) },
];

/** 진행도 막대 두 가지(칸 · 이어진 막대)를 같은 데이터로 나란히 본다. 운영 환경에서는 404. */
export default function ReadingProgressPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-8">
      <h1 className="text-lg font-bold text-foreground">읽기 진행도 미리보기</h1>
      <p className="text-sm leading-relaxed text-foreground/60">위는 칸 방식(읽은 날이 그 날짜 자리에 찬다), 아래는 이어진 막대(읽은 날 수만큼 찬다)다. 폭은 카드 안의 실제 폭과 같다.</p>
      {SAMPLES.map((sample) => (
        <section key={sample.title} className="rounded-2xl border border-border p-4">
          <h2 className="text-sm font-bold text-foreground">{sample.title}</h2>
          <p className="mt-0.5 text-xs text-foreground/60">읽은 날 {sample.completed.length}일 / {sample.days.length}일</p>
          {/* 카드에서는 사진(64px)과 간격만큼 좁아진다. 그 폭으로 본다. */}
          <div className="mt-3 pl-20">
            <ReadingDayStrip days={sample.days} completedDates={sample.completed} today={sample.today} />
            <ReadingProgressBar className="mt-3" progress={{
              completedDays: sample.completed.length,
              dueDays: sample.days.filter((d) => d <= sample.today).length,
              totalDays: sample.days.length,
            }} />
          </div>
        </section>
      ))}
    </main>
  );
}
