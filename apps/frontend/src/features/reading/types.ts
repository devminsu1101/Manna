/**
 * 성경읽기 챌린지 타입. 백엔드 Reading API(docs/03_API_SPEC.md)의 응답 모양 그대로다.
 * 날짜는 모두 KST의 `YYYY-MM-DD` 문자열이다.
 */

/** dueDays = 오늘까지 읽었어야 하는 날 수. completedDays와의 차이가 밀린 날 수다. */
export type ReadingProgress = { completedDays: number; dueDays: number; totalDays: number };

/** 로그인한 사람의 참여 상태. remindAt은 "HH:mm"(KST), 알림을 끄면 null. */
export type ReadingMine = { joined: boolean; remindAt: string | null; progress: ReadingProgress };

export type ReadingPlanSummary = {
  slug: string;
  title: string;
  description: string | null;
  /** 읽기표를 만든 곳의 안내 페이지. 없으면 null. */
  guideUrl: string | null;
  startsOn: string;
  endsOn: string;
  totalDays: number;
  /** 로그인하지 않았으면 null. */
  me: ReadingMine | null;
};

export type ReadingTrack = { track: number; title: string; rangeLabel: string };

export type ReadingPlanDetail = Omit<ReadingPlanSummary, "totalDays"> & {
  tracks: ReadingTrack[];
  /** 읽는 날 전체. 주말처럼 쉬는 날은 없다. */
  days: string[];
  completedDates: string[];
};

/** startVerse가 null이면 장의 처음부터, endVerse가 null이면 장의 끝까지. */
export type ReadingPassage = {
  book: string;
  startChapter: number;
  startVerse: number | null;
  endChapter: number;
  endVerse: number | null;
};

export type ReadingReader = { userId: number; name: string; profileImageUrl: string | null; completed: boolean };

export type ReadingDay = {
  date: string;
  tracks: { track: number; passages: ReadingPassage[] }[];
  completed: boolean;
  /** 나와 같은 공동체에 있는 참여자. 로그인하지 않았으면 빈 배열. */
  readers: ReadingReader[];
};
