import "server-only";

import data from "./data/heidelberg.json";
import type { Catechism, CatechismQuestion } from "./types";

/**
 * 하이델베르크 요리문답 본문. 서버 전용이다 — 129문 전부(약 250KB)가 클라이언트 번들로 가지 않게
 * 화면은 서버 컴포넌트가 그리고, 클라이언트에는 필요한 글자만 넘긴다.
 *
 * 데이터는 `npm run creeds:build`가 만든다(scripts/build-heidelberg.mjs). 손으로 고치지 않는다.
 */
export const heidelberg = data as Catechism;

export function getQuestion(num: number): CatechismQuestion | null {
  return Number.isInteger(num) ? (heidelberg.questions[num - 1] ?? null) : null;
}

/** 주일 머리 위에 부 제목이 오는지. 그 주일에서 부가 시작하면 그 부를 준다. */
export function partStartingAt(lordsDay: number) {
  return heidelberg.parts.find((part) => part.fromLordsDay === lordsDay) ?? null;
}
