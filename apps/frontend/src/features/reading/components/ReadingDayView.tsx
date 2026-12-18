"use client";

import { Check, ChevronLeft, ChevronRight, Settings, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CopyVerseButton } from "@/features/bible/components/CopyVerseButton";
import { useVerseSelectionStore } from "@/features/bible/components/VerseSelectionProvider";
import { groupPassages } from "@/features/bible/copy-text";
import { composeWithRefs, passageRef, type SharingRef } from "@/features/sharing/refs";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatDay, formatFullDate } from "../dates";
import type { ReadingMine, ReadingProgress, ReadingReader } from "../types";
import { ReadingJoinSheet } from "./ReadingJoinSheet";
import { ReadingReaders } from "./ReadingReaders";
import { ReadingDayStrip } from "./ReadingDayStrip";

/** 날짜를 넘긴 방향을 다음 화면에 전한다. 새 화면이 그쪽에서 밀려 들어온다. */
const SLIDE_KEY = "manna:reading-slide";
/** 스와이프로 치는 최소 가로 이동(px). 세로 스크롤 중의 흔들림과 구분한다. */
const SWIPE_DISTANCE = 64;
/** 화면 왼쪽 끝에서 시작한 손짓은 iOS의 뒤로 가기라 건드리지 않는다. */
const EDGE_GUARD = 24;
/** 칼럼 하나가 채워지는 간격(ms). */
const FILL_STEP = 520;

type Props = {
  plan: { slug: string; title: string; startsOn: string };
  date: string;
  dateLabel: string;
  prevDate: string | null;
  nextDate: string | null;
  today: string;
  trackCount: number;
  loggedIn: boolean;
  initialJoined: boolean;
  initialRemindAt: string | null;
  initialCompleted: boolean;
  readers: ReadingReader[];
  /** 오늘까지의 읽는 날 중 아직 완료하지 않은 날(지금 보는 날 제외). */
  pendingDates: string[];
  /** 읽는 날 전체와, 화면을 열 때까지 내가 읽은 날. 결과 시트의 칸 진행도에 쓴다. */
  days: string[];
  completedDates: string[];
  /** 서버가 그린 본문. 칼럼마다 `data-reading-track`을 단 section이다. */
  children: React.ReactNode;
};

/**
 * 읽기 챌린지 하루 화면의 움직이는 부분.
 *
 * - 좌우 스와이프(와 상단 화살표)로 앞뒤 읽는 날로 넘긴다. 주말은 목록에 없어 저절로 건너뛴다.
 * - 아래 고정 바는 오늘 분량의 진행도다. 칼럼 끝까지 스크롤하면 그 칼럼이 옅게 표시되고,
 *   '다 읽었어요'를 누르면 ①부터 차례로 채워진다.
 * - 채워진 뒤 전체 진행도와 밀린 날 수를 알려 주고 성경 대문으로 돌아간다.
 *
 * 날짜 이동은 push가 아니라 replace다. 여러 날을 넘겨 본 뒤 뒤로 가기 한 번에 대문으로 나간다.
 */
export function ReadingDayView({
  plan, date, dateLabel, prevDate, nextDate, today, trackCount, loggedIn,
  initialJoined, initialRemindAt, initialCompleted, readers, pendingDates, days, completedDates, children,
}: Props) {
  const router = useRouter();
  const selection = useVerseSelectionStore();
  const content = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const [joined, setJoined] = useState(initialJoined);
  const [remindAt, setRemindAt] = useState(initialRemindAt);
  const [completed, setCompleted] = useState(initialCompleted);
  /** 색이 채워진 칼럼 수. 완료한 날은 처음부터 전부 채워져 있다. */
  const [filled, setFilled] = useState(initialCompleted ? trackCount : 0);
  /** 끝까지 스크롤해 지나간 칼럼 수. */
  const [reached, setReached] = useState(0);
  const [progress, setProgress] = useState<ReadingProgress | null>(null);
  const [resultOpen, setResultOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const future = date > today;
  const notStarted = today < plan.startsOn;
  const base = `/api/v1/reading/plans/${plan.slug}`;

  // ── 날짜 이동 ──────────────────────────────────────────────────────────

  const go = useCallback((target: string | null, direction: "left" | "right") => {
    if (!target) return;
    try { sessionStorage.setItem(SLIDE_KEY, direction); } catch { /* 저장이 막혀 있으면 애니메이션 없이 넘어간다. */ }
    router.replace(`/bible/reading/${plan.slug}/${target}`);
  }, [router, plan.slug]);

  // 넘어온 방향에서 밀려 들어온다. 서버가 그린 HTML과 어긋나지 않게 클래스는 여기서 직접 붙인다.
  useLayoutEffect(() => {
    let direction: string | null = null;
    try {
      direction = sessionStorage.getItem(SLIDE_KEY);
      sessionStorage.removeItem(SLIDE_KEY);
    } catch { /* 위와 같다. */ }
    if (!direction || !content.current) return;
    content.current.classList.add("animate-in", "fade-in", "duration-200",
      direction === "left" ? "slide-in-from-right-10" : "slide-in-from-left-10");
  }, []);

  function onTouchStart(event: React.TouchEvent) {
    const point = event.touches[0];
    touch.current = event.touches.length === 1 && point.clientX > EDGE_GUARD ? { x: point.clientX, y: point.clientY } : null;
  }

  function onTouchEnd(event: React.TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start || joinOpen || resultOpen) return;
    const point = event.changedTouches[0];
    const dx = point.clientX - start.x;
    const dy = point.clientY - start.y;
    // 가로가 세로의 두 배는 넘어야 넘긴다. 읽으며 내리는 손짓이 날짜를 바꾸면 안 된다.
    if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy) * 2) return;
    if (dx < 0) go(nextDate, "left");
    else go(prevDate, "right");
  }

  // ── 오늘 진행도(스크롤) ────────────────────────────────────────────────

  useEffect(() => {
    let frame = 0;
    function measure() {
      frame = 0;
      const sections = content.current?.querySelectorAll<HTMLElement>("[data-reading-track]") ?? [];
      // 아래 고정 바에 가려지는 만큼은 화면 밖으로 친다.
      const line = window.innerHeight - 96;
      let count = 0;
      for (const section of sections) {
        if (section.getBoundingClientRect().bottom > line) break;
        count++;
      }
      setReached(count);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  function scrollToTrack(track: number) {
    content.current?.querySelector(`[data-reading-track="${track}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ── 다 읽었어요 ────────────────────────────────────────────────────────

  async function complete() {
    setBusy(true);
    setError("");
    try {
      const res = await apiFetch(`${base}/days/${date}/completion`, { method: "PUT" });
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as ReadingProgress;
      setProgress(next);
      setCompleted(true);
      // ①부터 차례로 채운 뒤 결과를 띄운다: ① → 선 → ② → 선 → ③ → 선 → ④.
      // '움직임 줄이기'를 켠 기기에서도 차례는 지킨다 — 한 번에 채우면 네 칸이 동시에 출발해 차례가 안 보인다.
      // 화면을 가로지르는 큰 움직임이 아니라 색이 차는 정도라 줄일 것이 없다.
      for (let count = 1; count <= trackCount; count++) {
        window.setTimeout(() => setFilled(count), FILL_STEP * (count - 1) + 150);
      }
      window.setTimeout(() => setResultOpen(true), FILL_STEP * trackCount + 400);
    } catch {
      setError("기록하지 못했어요. 잠시 후 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    setBusy(true);
    setError("");
    try {
      const res = await apiFetch(`${base}/days/${date}/completion`, { method: "DELETE" });
      if (!res.ok) throw new Error(String(res.status));
      setCompleted(false);
      setFilled(0);
      router.refresh();
    } catch {
      setError("취소하지 못했어요. 잠시 후 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  }

  function onJoined(mine: ReadingMine) {
    setJoined(mine.joined);
    setRemindAt(mine.remindAt);
    router.refresh();
  }

  function leaveResult(target: string) {
    setResultOpen(false);
    router.push(target);
    router.refresh();
  }

  /**
   * 완료 시트의 나누기. 이 날 딱지를 맨 앞에 두고, 읽으며 칠해 둔 절을 덩어리마다 딱지로 잇는다.
   * 10개를 넘겨도 여기서 자르지 않는다 — 작성 화면이 몇 개를 빼야 하는지 알려 준다.
   */
  function share() {
    const refs: SharingRef[] = [
      { kind: "reading_day", plan: plan.slug, date },
      ...groupPassages(selection.verses()).map(passageRef),
    ];
    leaveResult(composeWithRefs(refs));
  }

  const behind = progress ? progress.dueDays - progress.completedDays : 0;
  const stillPending = pendingDates.filter((one) => one !== date);

  return (
    <div className="flex min-h-dvh flex-col bg-background" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <header className="header-bleed sticky top-0 z-30 flex items-center gap-1 border-b border-border bg-tone-surface px-2 py-2">
        <Button asChild variant="ghost" size="icon-lg" aria-label="성경으로 돌아가기">
          <Link href="/bible"><X className="size-5" /></Link>
        </Button>
        <div className="min-w-0 flex-1 px-1">
          <p className="truncate text-xs font-medium text-foreground/60">{plan.title}</p>
          <h1 className="truncate text-base font-bold text-foreground">
            {dateLabel}{date === today && <span className="ml-1.5 text-xs font-semibold text-foreground/60">오늘</span>}
          </h1>
        </div>
        <Button variant="ghost" size="icon-lg" aria-label="이전 읽는 날" disabled={!prevDate} onClick={() => go(prevDate, "right")}>
          <ChevronLeft className="size-5" />
        </Button>
        <Button variant="ghost" size="icon-lg" aria-label="다음 읽는 날" disabled={!nextDate} onClick={() => go(nextDate, "left")}>
          <ChevronRight className="size-5" />
        </Button>
        {joined && (
          <Button variant="ghost" size="icon-lg" aria-label="챌린지 설정" onClick={() => setJoinOpen(true)}>
            <Settings className="size-5" />
          </Button>
        )}
      </header>

      <div ref={content} className="flex-1 pb-36">
        {notStarted && (
          <p className="mx-4 mt-4 rounded-xl bg-tone-surface px-4 py-3 text-sm leading-relaxed text-foreground">
            {formatFullDate(plan.startsOn)}에 시작해요. 미리 참여해 두면 시작하는 날부터 알려 드려요.
          </p>
        )}

        {children}

        <div className="mt-10 px-4">
          {completed ? (
            <>
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-tone-surface px-5 py-4">
                <span className="flex items-center gap-2 text-base font-bold text-foreground">
                  <Check aria-hidden className="size-5" /> 이 날 분량을 다 읽었어요
                </span>
                <Button variant="ghost" size="sm" disabled={busy} onClick={undo}>취소</Button>
              </div>
              {/* 다 읽은 날은 팝업을 닫은 뒤에도, 나중에 다시 와서도 바로 나눌 수 있다. */}
              <Button variant="cool" size="block" className="mt-3" onClick={share}>이 날 말씀 나누기</Button>
            </>
          ) : !loggedIn ? (
            <Button asChild variant="cool" size="block">
              <Link href="/login">로그인하고 챌린지 참여하기</Link>
            </Button>
          ) : !joined ? (
            <Button variant="cool" size="block" onClick={() => setJoinOpen(true)}>챌린지 참여하기</Button>
          ) : future ? (
            <Button variant="cool" size="block" disabled>{formatDay(date)}에 누를 수 있어요</Button>
          ) : (
            <Button variant="cool" size="block" disabled={busy} onClick={complete}>다 읽었어요</Button>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}

          {loggedIn && joined && (
            <div className="mt-6">
              <ReadingReaders readers={readers} />
            </div>
          )}
        </div>
      </div>

      {/* 절을 칠하면 진행도 바로 위에 해제 · 복사가 뜬다(navHidden=false의 높이가 진행도 바와 맞는다).
          '다 읽었어요'는 본문 끝의 버튼이라 겹치지 않는다. */}
      <CopyVerseButton navHidden={false} />

      {/* 오늘 진행도. 본문 위에 떠 있고, 번호를 누르면 그 칼럼으로 간다. */}
      <nav aria-label="오늘 진행도" className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background px-6 pt-3 pb-6">
        <ol className="mx-auto flex max-w-md items-center">
          {Array.from({ length: trackCount }, (_, index) => {
            const number = index + 1;
            const done = filled >= number;
            const passed = reached >= number;
            return (
              <li key={number} className={cn("flex items-center", index > 0 && "flex-1")}>
                {index > 0 && (
                  <span aria-hidden className="relative mx-1 h-1 flex-1 overflow-hidden rounded-full bg-muted">
                    <span className={cn("absolute inset-y-0 left-0 rounded-full bg-tone transition-[width] duration-300 ease-out", done ? "w-full" : "w-0")} />
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => scrollToTrack(number)}
                  aria-label={`${number}번째 부분으로 이동${done ? " (읽음)" : ""}`}
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-ring",
                    // 앞의 선이 다 찬 다음에 동그라미가 찬다. ①은 앞에 선이 없어 바로 찬다.
                    done && index > 0 && "delay-300",
                    done ? "scale-110 border-tone bg-tone text-foreground"
                      : passed ? "border-tone bg-tone/20 text-foreground"
                        : "border-border bg-background text-foreground/40",
                  )}
                >
                  {done ? <Check aria-hidden className="size-5" /> : number}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <ReadingJoinSheet
        key={`${joined}-${remindAt}`}
        open={joinOpen}
        onOpenChange={setJoinOpen}
        slug={plan.slug}
        title={plan.title}
        joined={joined}
        remindAt={remindAt}
        onSaved={onJoined}
        onLeft={() => { setJoined(false); setRemindAt(null); router.refresh(); }}
      />

      {/* 닫는 길은 모두 성경 대문으로 이어진다 — 하루 분량을 마치면 챌린지에서 나간다. */}
      <Sheet open={resultOpen} onOpenChange={(open) => { if (!open) leaveResult("/bible"); }}>
        <SheetContent side="bottom" showCloseButton={false} className="gap-0 rounded-t-3xl px-5 pt-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center sm:mx-auto sm:max-w-md">
          <Image src="/mascot/hi.png" alt="" width={96} height={96} className="mx-auto size-20 object-contain" />
          <SheetHeader className="mt-3 p-0">
            <SheetTitle className="text-xl font-bold">{dateLabel} 분량을 다 읽었어요</SheetTitle>
            <SheetDescription>
              {behind > 0 ? `아직 ${behind}일치가 밀려 있어요. 토요일에 채워도 좋아요.` : "오늘까지의 분량을 모두 읽었어요. 계획대로 가고 있어요."}
            </SheetDescription>
          </SheetHeader>
          {progress && (
            <div className="mt-6 text-left">
              <p className="text-sm font-bold text-foreground">{progress.completedDays} / {progress.totalDays}일</p>
              <ReadingDayStrip days={days} completedDates={[...completedDates, date]} today={today} className="mt-2" />
            </div>
          )}
          {/* 다 읽은 직후가 나눔으로 이어지기 가장 좋은 때라 나누기가 주 버튼이다. 돌아가기는 그 아래. */}
          <Button variant="cool" size="block" className="mt-6" onClick={share}>이 날 말씀 나누기</Button>
          <Button variant="outline" size="block" className="mt-2" onClick={() => leaveResult("/bible")}>성경으로 돌아가기</Button>
          {stillPending.length > 0 && (
            <Button variant="ghost" size="block" className="mt-2" onClick={() => leaveResult(`/bible/reading/${plan.slug}/${stillPending[0]}`)}>
              밀린 날 읽기 · {formatDay(stillPending[0])}
            </Button>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
