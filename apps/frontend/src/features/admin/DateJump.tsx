"use client";

import { useRouter } from "next/navigation";

/** 날짜를 고르면 바로 그 날로 간다. 지우면(빈 값) 그대로 둔다. */
export function DateJump({ date }: { date: string }) {
  const router = useRouter();
  return (
    <input
      type="date"
      defaultValue={date}
      aria-label="날짜"
      onChange={(e) => e.target.value && router.push(`/admin/activity?date=${e.target.value}`)}
      className="min-w-0 flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm"
    />
  );
}
