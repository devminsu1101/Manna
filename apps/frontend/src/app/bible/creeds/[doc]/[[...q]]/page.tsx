import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BottomNav } from "@/components/BottomNav";
import { CurrentChapterProvider } from "@/features/bible/components/CurrentChapterProvider";
import { linesToText } from "@/features/creeds/copy-text";
import { CreedFeedTracker } from "@/features/creeds/components/CreedFeedTracker";
import { CreedPicker } from "@/features/creeds/components/CreedPicker";
import { CreedQuestion } from "@/features/creeds/components/CreedQuestion";
import { CreedReaderChrome } from "@/features/creeds/components/CreedReaderChrome";
import { QuestionSelectionProvider } from "@/features/creeds/components/QuestionSelectionProvider";
import { getQuestion, heidelberg, partStartingAt } from "@/features/creeds/heidelberg";
import { MainTopBar } from "@/features/home/MainTopBar";

type PageProps = {
  params: Promise<{ doc: string; q?: string[] }>;
  /** `q`: 나눔의 딱지로 들어올 때 칠해 둘 문 범위. `12-15` 또는 `12`. */
  searchParams: Promise<{ q?: string | string[] }>;
};

/**
 * /bible/creeds/heidelberg/12 — 요리문답 리더.
 *
 * 129문 전체를 한 화면에 이어 그리고 주소의 문으로 스크롤한다. 주일 하나가 한 논증이라
 * (5주일 12–15문: 형벌 → 스스로? → 피조물이? → 어떤 중보자?) 문 하나만 떼어 보이지 않는다.
 * 대신 주소 · 인용 · 나눔 딱지 · 마지막에 읽던 자리는 문 단위다.
 *
 * 성경 탭 아래(/bible/…)에 두는 이유: 탭 색(layout.tsx)과 하단 탭의 '성경' 표시를 그대로 받는다.
 * 지금 문서는 heidelberg 하나다. 다른 문서가 오면 [doc]으로 고른다.
 */
async function resolve({ params }: PageProps) {
  const { doc, q } = await params;
  if (doc !== heidelberg.slug || (q && q.length > 1)) return null;
  const num = q ? Number(q[0]) : 1;
  return getQuestion(num) ? num : null;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const num = await resolve(props);
  if (num === null) return { title: "만나" };
  return { title: `${heidelberg.title} ${num}문 | 만나` };
}

/** `12-15` · `12` → 칠해 둘 문 번호들. 못 읽거나 범위 밖이면 없음. */
function parseRange(value: string | string[] | undefined): number[] {
  const m = typeof value === "string" ? /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(value) : null;
  if (!m) return [];
  const start = Number(m[1]);
  const end = m[2] ? Number(m[2]) : start;
  if (start < 1 || end < start || end > heidelberg.questions.length) return [];
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

export default async function CreedReaderPage(props: PageProps) {
  const num = await resolve(props);
  if (num === null) notFound();

  const initial = parseRange((await props.searchParams).q).map((n) => {
    const q = heidelberg.questions[n - 1];
    return { num: n, question: linesToText(q.question), answer: linesToText(q.answer) };
  });

  return (
    // key: 같은 화면에서 다른 딱지로 옮겨 와도 선택을 새로 잡는다.
    <QuestionSelectionProvider key={initial.map((q) => q.num).join("-") || "none"} initial={initial}>
      <CurrentChapterProvider initialChapterNum={num}>
        <MainTopBar
          icon="/mascot/doctrine.png"
          className="header-bleed sticky top-0 z-30"
          title={<CreedPicker slug="heidelberg" title={heidelberg.title} />}
        />

        <main className="flex-1 pb-32">
          {heidelberg.lordsDays.map((day) => {
            const part = partStartingAt(day.num);
            return (
              <section key={day.num} aria-label={part ? `${part.title} · ${day.title}` : day.title}>
                {/* 부가 시작하는 주일(1 · 5 · 32주일)은 같은 띠 안에서 부 제목이 주일 위에 온다(사용자 결정).
                    따로 머리를 세우면 129문 사이에서 띠가 두 겹이 된다. */}
                <div className="mt-4 border-y border-border bg-tone-surface px-4 py-2">
                  {part && <h2 className="text-xs font-medium text-foreground/60">{part.title}</h2>}
                  <h3 className="text-sm font-semibold text-foreground/70">{day.title}</h3>
                </div>
                {day.questions.map((n) => (
                  <CreedQuestion key={n} q={heidelberg.questions[n - 1]} />
                ))}
              </section>
            );
          })}
          <p className="px-4 pt-8 text-xs text-foreground/50">
            번역: <a href={heidelberg.source.url} className="underline underline-offset-2">heidelberg-catechism.com</a>
          </p>
        </main>

        <CreedFeedTracker slug={heidelberg.slug} focus={num} />
        <CreedReaderChrome slug={heidelberg.slug} title={heidelberg.title} nav={<BottomNav />} />
      </CurrentChapterProvider>
    </QuestionSelectionProvider>
  );
}
