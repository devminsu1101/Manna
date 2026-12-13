/** 읽기표의 "오늘"은 KST다. 서버(Vercel은 UTC)와 브라우저 어디서 불러도 같은 날짜가 나온다. */
export function kstToday(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** `2026-12-14` → `12월 14일 (월)`. 날짜 문자열을 UTC 자정으로 읽어 시간대에 흔들리지 않게 한다. */
export function formatDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WEEKDAYS[d.getUTCDay()]})`;
}

/** `2027-01-01` → `2027년 1월 1일`. */
export function formatFullDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${year}년 ${month}월 ${day}일`;
}

/**
 * 읽기표를 열었을 때 보여 줄 날. 오늘이 읽는 날이면 오늘, 주말이면 가장 가까운 지난 읽는 날,
 * 아직 시작 전이면 첫날이다.
 */
export function landingDay(days: string[], today: string): string {
  const past = days.filter((day) => day <= today);
  return past.length > 0 ? past[past.length - 1] : days[0];
}
