import "server-only";

import { backendFetch } from "@/lib/backend";
import type { ReadingDay, ReadingPlanDetail, ReadingPlanSummary } from "./types";

/**
 * 성경읽기 챌린지 데이터 접근 계층. 백엔드 Reading API를 서버에서 부른다.
 *
 * 조회는 로그인 없이도 열려 있어서 `backendGet`(401이면 로그인으로 보냄)이 아니라 `backendFetch`를
 * 쓴다. 로그인하지 않았으면 응답의 `me`가 null로 온다.
 *
 * 실패(백엔드 꺼짐 · 없는 읽기표)는 null로 돌려준다. 성경 허브는 챌린지 없이도 열려야 한다.
 */
async function get<T>(path: string): Promise<T | null> {
  try {
    const res = await backendFetch(`/reading${path}`);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export async function listReadingPlans(): Promise<ReadingPlanSummary[] | null> {
  return (await get<{ plans: ReadingPlanSummary[] }>("/plans"))?.plans ?? null;
}

export function getReadingPlan(slug: string): Promise<ReadingPlanDetail | null> {
  return get<ReadingPlanDetail>(`/plans/${encodeURIComponent(slug)}`);
}

export function getReadingDay(slug: string, date: string): Promise<ReadingDay | null> {
  return get<ReadingDay>(`/plans/${encodeURIComponent(slug)}/days/${encodeURIComponent(date)}`);
}
