import type { CreedLine } from "./types";

/** 고른 문 하나. 복사할 글자는 문이 그려질 때 미리 만들어 넘긴다(본문은 서버에만 있다). */
export type SelectedQuestion = { num: number; question: string; answer: string };

/** 줄들을 한 문단으로. 각주 번호는 뺀다 — 복사한 글에서 숫자만 덩그러니 남는다. */
export function linesToText(lines: readonly CreedLine[]): string {
  return lines
    .map((line) => line.parts.filter((part) => typeof part === "string").join("").trim())
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 이어진 번호끼리 묶는다. [1,2,3,7] → [[1,3],[7,7]] */
export function questionRuns(nums: readonly number[]): [number, number][] {
  const runs: [number, number][] = [];
  for (const num of [...nums].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && last[1] + 1 === num) last[1] = num;
    else runs.push([num, num]);
  }
  return runs;
}

/**
 * 복사할 글. 문마다 머리를 단다.
 *
 * 하이델베르크 요리문답 12문
 * Q. 하나님의 의로운 심판에 의해 …
 * A. 하나님께서는 …
 *
 * 증거 구절은 넣지 않는다 — 문 하나에 스무 개가 넘기도 해서 본문을 덮는다.
 */
export function buildCreedCopyText(title: string, selected: readonly SelectedQuestion[]): string {
  return [...selected]
    .sort((a, b) => a.num - b.num)
    .map((q) => `${title} ${q.num}문\nQ. ${q.question}\nA. ${q.answer}`)
    .join("\n\n");
}
