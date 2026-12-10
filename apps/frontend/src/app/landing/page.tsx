import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BookOpen, CalendarOff, CircleUserRound, HandHeart, MessageCircleHeart, Smartphone, Users } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { isInviteCode } from "@/features/community/invite";

const TITLE = "만나 — 주중에도 이어지는 우리 조 기도와 나눔";
const DESCRIPTION = "기도제목을 올리고, 서로 기도하고, 묵상을 나누는 소그룹 공간";

// 카톡 미리보기 카드가 이 값을 쓴다. `openGraph`를 따로 적으면 app/opengraph-image.tsx의
// 카드 이미지가 빠지므로 title·description만 둔다 — og:title·og:description은 여기서 채워진다.
export const metadata: Metadata = { title: TITLE, description: DESCRIPTION };

/**
 * `shots`는 public/landing/ 아래 실제 화면 캡처(750x1624)와 그 아래 한 줄 설명이다.
 * 운영 화면을 찍은 것이라 이름(본인 포함)과 얼굴이 나온 프로필 사진은 흐리게 가린 파일만 둔다. 원본은 저장소에 넣지 않는다.
 */
const FEATURES: { icon: typeof HandHeart; tone: string; title: string; body: string; shots: [file: string, caption: string][] }[] = [
  {
    icon: HandHeart,
    tone: "bg-[var(--manna-third-light)] text-[var(--manna-third)]",
    title: "조원의 기도제목이 한곳에 모여요",
    body: "중보기도실에서 한 명씩 읽고 ‘기도했어요’를 누르면, 누군가 기도했다는 소식이 그 사람에게 전해져요.",
    shots: [
      ["prayer-room", "중보기도실"],
      ["focus-mode", "집중 모드"],
      ["my-page", "나를 위한 기도 소식"],
    ],
  },
  {
    icon: MessageCircleHeart,
    tone: "bg-muted text-[#b38f00]",
    title: "진지한 이야기를 꺼내도 묻히지 않아요",
    body: "묵상과 감사를 글과 사진으로 올리고 하트와 댓글로 답해요. 단톡방처럼 다른 대화에 밀려 올라가지 않아요.",
    shots: [
      ["sharing-list", "공동체 나눔"],
      ["sharing-post", "나눔 글"],
      ["comment-thread", "댓글과 답글"],
    ],
  },
  {
    icon: BookOpen,
    tone: "bg-[var(--manna-second-light)] text-secondary",
    title: "성경도 여기서 읽어요",
    body: "개역개정 전체가 들어 있고, 읽던 곳에서 이어 읽을 수 있어요.",
    shots: [
      ["bible-read", "성경 읽기"],
      ["bible-copy", "구절 선택과 복사"],
    ],
  },
];

const NOTES = [
  {
    icon: Smartphone,
    title: "앱스토어에 없어요",
    body: "설치하는 앱이 아니라 홈 화면에 추가해서 써요. 가입하면 내 폰에 맞는 방법을 화면에서 안내해 드려요.",
  },
  {
    icon: CircleUserRound,
    title: "Google 계정으로만 로그인해요",
    body: "카카오톡에서 연 화면에서도 로그인할 수 있어요.",
  },
  {
    icon: CalendarOff,
    title: "일정·공지·출석 기능은 없어요",
    body: "그런 이야기는 지금처럼 단톡방에서 하고, 기도와 나눔만 만나에 모아요.",
  },
];

const STEPS = [
  "조장이 Google 계정으로 로그인하고 공동체를 만들어요.",
  "초대 링크를 조 단톡방에 올려요.",
  "조원이 가입을 신청하면 조장이 승인해요.",
];

/**
 * 소개 페이지. 도입을 결정할 사람(교역자·팀장·조장)이 카톡에서 링크를 열어 읽는 자리다.
 * 로그인하지 않고 `/`에 온 사람도 여기로 온다. 조원은 초대 링크로 들어오므로 거치지 않는다.
 */
export default async function LandingPage({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  // 초대 화면의 '만나는 어떤 서비스인가요?'로 온 사람은 로그인이 아니라 초대 화면으로 돌려보낸다.
  // 여기서 바로 로그인하면 가입 신청 없이 기도실에 도착하기 때문이다.
  const { invite } = await searchParams;
  const start = isInviteCode(invite)
    ? { href: `/invite/${invite}`, label: "초대받은 공동체로 돌아가기" }
    : { href: "/login", label: "우리 조 시작하기" };

  return (
    <AppShell className="bg-background px-6 py-6">
      <div className="mx-auto flex max-w-sm flex-col gap-16 pb-10"> 
        <Link href={start.href} className="self-end text-sm text-foreground/60 underline underline-offset-4">
          {start.href === "/login" ? "로그인" : "돌아가기"}
        </Link>

        <section className="flex flex-col items-center text-center">
          <Image src="/mascot/hi.png" alt="인사하는 만나 마스코트" width={160} height={160} priority className="size-28 object-contain" />
          <h1 className="mt-6 text-2xl leading-snug font-bold break-keep">
            공동체가 새로 짜여도,
            <br />
            서로를 향한 기도는 이어져요.
          </h1>
          <p className="mt-3 leading-relaxed break-keep text-foreground/70">
            {/* 브랜드 노랑은 흰 바탕 글자색으로는 안 읽혀서, 굵은 글자 아래 형광펜 줄로 쓴다. */}
            <strong className="bg-[linear-gradient(transparent_60%,var(--manna-brand)_60%)] px-0.5 font-bold text-foreground">
              만나
            </strong>
            는, 해가 바뀌어 조가 달라져도
            <br />
            은혜를 나누고 서로 기도하는 끈을
            <br />
            놓지 않도록 돕는 공간이에요.
          </p>
          <StartButton {...start} />
        </section>

        <section className="rounded-3xl bg-muted p-6">
          <Users className="size-7 text-[#b38f00]" aria-hidden />
          <h2 className="mt-3 text-xl leading-snug font-bold text-balance">
            5~15명, 계속 이어지고 싶은
            <br />
            소그룹을 위해 만들었어요
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-foreground/70">
            조·순·셀·목장, 그리고 조장 모임처럼 서로를 위해 기도하는 작은 모임에 잘 어울려요. 조 단톡방에서 흘러가
            버리던 기도제목과 나눔이 여기에는 남아요.
          </p>
        </section>

        <section className="flex flex-col gap-12">
          <h2 className="text-lg font-bold">이런 일이 생겨요</h2>
          {FEATURES.map(({ icon: Icon, tone, title, body, shots }) => (
            <div key={title}>
              <span className={`flex size-11 items-center justify-center rounded-2xl ${tone}`}>
                <Icon className="size-6" aria-hidden />
              </span>
              <h3 className="mt-3 text-base font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-foreground/70">{body}</p>
              {/* 옆으로 넘겨 보는 줄. 본문 여백(px-6)을 뚫고 화면 끝까지 흐르게 한다. */}
              <div className="-mx-6 mt-5 flex snap-x gap-3 overflow-x-auto px-6 pb-4">
                {shots.map(([file, caption]) => (
                  <figure key={file} className="w-44 shrink-0 snap-center">
                    <Image
                      src={`/landing/${file}.webp`}
                      alt={`${caption} 화면`}
                      width={750}
                      height={1624}
                      sizes="176px"
                      className="h-auto w-full rounded-2xl border border-foreground/10 shadow-md"
                    />
                    <figcaption className="mt-2 text-center text-xs text-foreground/60">{caption}</figcaption>
                  </figure>
                ))}
              </div>
            </div>
          ))}
        </section>

        <section>
          <h2 className="text-lg font-bold">미리 알아두세요</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {NOTES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-3 rounded-2xl border border-foreground/10 p-4">
                <Icon className="mt-0.5 size-5 shrink-0 text-foreground/50" aria-hidden />
                <div>
                  <p className="text-sm font-semibold">{title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-foreground/70">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-bold">시작은 이렇게</h2>
          <ol className="mt-4 flex flex-col gap-3">
            {STEPS.map((s, i) => (
              <li key={s} className="flex items-start gap-3 text-sm leading-relaxed text-foreground/80">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold">
                  {i + 1}
                </span>
                {s}
              </li>
            ))}
          </ol>
          <StartButton {...start} />
        </section>
      </div>
    </AppShell>
  );
}

function StartButton({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild variant="warm" size="block" className="mt-8 text-base font-bold">
      <Link href={href}>{label}</Link>
    </Button>
  );
}
