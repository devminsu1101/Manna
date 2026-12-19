import { Fragment } from "react";

import type { CatechismQuestion, CreedLine } from "../types";
import { QuestionRow } from "./QuestionRow";

/**
 * 한 문. 서버 컴포넌트다 — 본문은 여기서 그리고, 누르기(고르기)만 QuestionRow가 맡는다.
 *
 * 12문
 * 하나님의 의로운 심판에 의해 …        ← 질문은 굵게
 * 하나님께서는 …                      ← 답. 머리 없이, 줄을 이어 한 문단으로, 각주 번호 없이
 *
 * 증거 구절은 데이터(q.proofs)에만 있고 화면에 내지 않는다(사용자 결정 2026-12-19 — 각주 번호 없이
 * 묶음과 쌍반점으로 늘어놓으니 지저분했다). 다시 낼 때 모양부터 새로 정한다.
 */
export function CreedQuestion({ q }: { q: CatechismQuestion }) {
  return (
    <article id={`q${q.num}`} data-question={q.num} aria-labelledby={`q${q.num}-title`}>
      <QuestionRow num={q.num}>
        <span id={`q${q.num}-title`} className="mb-1 block text-sm font-bold text-secondary tabular-nums">
          {q.num}문
        </span>
        <span data-copy="question" className="block font-semibold text-foreground">
          <Lines lines={q.question} />
        </span>
        {/* '답' 머리를 달지 않는다(사용자 결정). 질문은 굵고 답은 보통 굵기라 그것으로 갈린다. */}
        <span data-copy="answer" className="mt-2 block text-foreground">
          <Lines lines={q.answer} />
        </span>
      </QuestionRow>

    </article>
  );
}

/**
 * 줄을 이어 한 문단으로 흘린다. 원본 사이트는 낭독용으로 뜻 단위 줄바꿈과 들여쓰기를 하는데,
 * 좁은 화면에서는 긴 줄이 한 번 더 접혀 들쭉날쭉해진다(사용자 결정 — 성경 본문처럼 흘린다).
 * 줄 구분(span)은 남긴다. 복사할 때 QuestionRow가 줄마다 글자를 읽는다.
 *
 * 각주 번호도 찍지 않는다(사용자 결정 — 문단 사이의 숫자가 거슬린다). 어느 대목의 근거인지는
 * 증거 구절 목록이 대목 글자로 보여 준다.
 */
function Lines({ lines }: { lines: CreedLine[] }) {
  return lines.map((line, index) => (
    <Fragment key={index}>
      {index > 0 && " "}
      <span>
        {line.parts.filter((part) => typeof part === "string")}
      </span>
    </Fragment>
  ));
}
