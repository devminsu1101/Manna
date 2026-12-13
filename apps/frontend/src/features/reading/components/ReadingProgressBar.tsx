import { cn } from "@/lib/utils";
import type { ReadingProgress } from "../types";

/**
 * 전체 진행도 막대. 채워진 길이가 완료한 날, 회색 세로선이 오늘까지 읽었어야 하는 자리다.
 * 막대가 선에 못 미치면 밀린 것이다 — 그 사실을 글로 따로 적지 않는다.
 *
 * 선에 닿은 막대는 끝을 둥글리지 않는다. 둥글면 선과 막대 사이에 틈이 보인다.
 */
export function ReadingProgressBar({ progress, className }: { progress: ReadingProgress; className?: string }) {
  const { completedDays, dueDays, totalDays } = progress;
  const touching = dueDays > 0 && completedDays >= dueDays;
  return (
    <span
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={totalDays}
      aria-valuenow={completedDays}
      aria-valuetext={`${totalDays}일 중 ${completedDays}일 완료, 오늘까지 ${dueDays}일`}
      className={cn("relative block h-3 overflow-hidden rounded-full bg-muted", className)}
    >
      <span
        className={cn("block h-full bg-tone transition-[width] duration-700 ease-out", touching ? "rounded-l-full" : "rounded-full")}
        style={{ width: `${(completedDays / totalDays) * 100}%` }}
      />
      {dueDays > 0 && dueDays < totalDays && (
        <span aria-hidden className="absolute inset-y-0 w-0.5 bg-foreground/50" style={{ left: `${(dueDays / totalDays) * 100}%` }} />
      )}
    </span>
  );
}
