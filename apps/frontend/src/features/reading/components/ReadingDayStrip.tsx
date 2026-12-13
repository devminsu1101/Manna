import { cn } from "@/lib/utils";

/** 이 날 수를 넘으면 칸 사이 틈을 없앤다. 1년(261일)은 칸이 1px 남짓이라 틈을 두면 색이 안 보인다. */
const GAP_LIMIT = 40;

/**
 * 날짜가 정해진 챌린지의 진행도. 막대 전체가 챌린지 기간이고 칸 하나가 읽는 날 하루다.
 * 읽은 날은 그 날짜 자리에 색이 찬다. 지났는데 읽지 않은 날(빠진 날 · 늦게 참여하기 전의 날)은
 * 진한 회색, 아직 오지 않은 날은 연한 회색이다. 빨강은 쓰지 않는다 — 경고가 아니라 빈자리다.
 * 세로선은 오늘까지의 자리다.
 */
export function ReadingDayStrip({
  days, completedDates, today, className,
}: {
  days: string[];
  completedDates: string[];
  today: string;
  className?: string;
}) {
  const done = new Set(completedDates);
  const due = days.filter((day) => day <= today).length;
  return (
    <span
      role="img"
      aria-label={`읽는 날 ${days.length}일 중 ${done.size}일 읽음`}
      className={cn("relative flex h-3 overflow-hidden rounded-full bg-muted", days.length <= GAP_LIMIT && "gap-px bg-background", className)}
    >
      {days.map((day) => (
        <span key={day} className={cn("h-full min-w-0 flex-1", done.has(day) ? "bg-tone" : day <= today ? "bg-foreground/25" : "bg-muted")} />
      ))}
      {due > 0 && due < days.length && (
        <span aria-hidden className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground/50" style={{ left: `${(due / days.length) * 100}%` }} />
      )}
    </span>
  );
}
