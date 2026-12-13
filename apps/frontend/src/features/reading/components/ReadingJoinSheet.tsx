"use client";

import { ExternalLink } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { currentSubscription } from "@/features/notification/push-client";
import { PushSettings } from "@/features/notification/PushSettings";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatFullDate } from "../dates";
import type { ReadingMine } from "../types";

const DEFAULT_TIME = "07:00";

/** 00:00 ~ 23:30, 30분 단위. 백엔드도 30분 단위만 받는다. */
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

function timeLabel(value: string): string {
  const [hour, minute] = value.split(":").map(Number);
  const half = hour < 12 ? "오전" : "오후";
  return `${half} ${hour % 12 === 0 ? 12 : hour % 12}시${minute ? " 30분" : ""}`;
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  title: string;
  joined: boolean;
  remindAt: string | null;
  /** 성경 대문에서 열 때의 챌린지 소개. 있으면 맨 위에 사진 · 기간 · 설명을 보여 준다. */
  intro?: {
    cover: { src: string; photo: boolean };
    description: string | null;
    guideUrl: string | null;
    startsOn: string;
    endsOn: string;
    totalDays: number;
    previewHref: string;
  };
  /** 로그인하지 않았으면 참여 대신 로그인으로 보낸다. 기본은 로그인한 것으로 본다. */
  loggedIn?: boolean;
  onSaved: (mine: ReadingMine) => void;
  onLeft: () => void;
};

/**
 * 챌린지 참여와 알림 시각. 참여할 때 반드시 거치고, 참여한 뒤에는 시각을 바꾸는 데 쓴다.
 *
 * 알림은 기본으로 켜져 있고 시각을 고른다. 서버가 보내는 알림이 휴대폰에 뜨려면 이 기기의
 * 푸시도 켜져 있어야 해서, 같은 시트 안에 기기 알림 스위치(PushSettings)를 함께 둔다.
 *
 * 성경 대문의 카드에서 열면(`intro`) 챌린지 소개가 위에 붙는다 — 카드에는 제목만 있어서
 * 무엇을 하는 챌린지인지는 여기서 읽는다.
 */
export function ReadingJoinSheet({ open, onOpenChange, slug, title, joined, remindAt, intro, loggedIn = true, onSaved, onLeft }: Props) {
  const [remind, setRemind] = useState(joined ? remindAt !== null : true);
  const [time, setTime] = useState(remindAt ?? DEFAULT_TIME);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);
  /** 이 기기의 푸시가 이미 켜져 있는가. 확인 전에는 null — 그동안은 스위치를 그리지 않는다. */
  const [deviceOn, setDeviceOn] = useState<boolean | null>(null);

  // 시트를 열 때 한 번만 본다. 여기서 켠 직후에 스위치가 사라지면 눌린 건지 알 수 없다.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    currentSubscription()
      .then((subscription) => { if (alive) setDeviceOn(subscription !== null && Notification.permission === "granted"); })
      .catch(() => { if (alive) setDeviceOn(false); });
    return () => { alive = false; };
  }, [open]);
  const base = `/api/v1/reading/plans/${slug}/participation`;

  async function save() {
    setBusy(true);
    setError("");
    try {
      const res = await apiFetch(base, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ remindAt: remind ? time : null }),
      });
      if (!res.ok) throw new Error(String(res.status));
      onSaved((await res.json()) as ReadingMine);
      onOpenChange(false);
    } catch {
      setError("저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    if (!confirmLeave) return setConfirmLeave(true);
    setBusy(true);
    setError("");
    try {
      const res = await apiFetch(base, { method: "DELETE" });
      if (!res.ok) throw new Error(String(res.status));
      onLeft();
      onOpenChange(false);
    } catch {
      setError("처리하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
      setConfirmLeave(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) setConfirmLeave(false); onOpenChange(next); }}>
      <SheetContent side="bottom" className="max-h-[90dvh] gap-0 overflow-y-auto rounded-t-3xl px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:mx-auto sm:max-w-md">
        {/* 닫기(X)가 사진 위에 겹치지 않게 X의 줄을 비우고 그 아래에서 사진을 시작한다. */}
        {intro && (
          <Image src={intro.cover.src} alt="" width={640} height={360}
            className={cn("mt-8 mb-4 w-full rounded-2xl bg-tone-surface", intro.cover.photo ? "aspect-video object-cover" : "h-32 object-contain p-4")} />
        )}
        <SheetHeader className={cn("p-0", !intro && "pr-8")}>
          <SheetTitle className="text-lg font-bold">{joined ? "챌린지 설정" : intro ? title : `${title} 참여하기`}</SheetTitle>
          <SheetDescription>
            {joined ? "알림을 받을 시각을 바꿀 수 있어요."
              : intro ? `${formatFullDate(intro.startsOn)} ~ ${formatFullDate(intro.endsOn)} · 읽는 날 ${intro.totalDays}일`
                : "읽는 날마다 정한 시각에 오늘 분량을 알려 드려요. 이미 읽은 날은 알리지 않아요."}
          </SheetDescription>
        </SheetHeader>
        {/* 설명은 빈 줄로 문단을 나눠 적는다(시드). pre-line이 그 줄바꿈을 살린다. */}
        {intro?.description && <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-foreground">{intro.description}</p>}
        {intro?.guideUrl && (
          <a href={intro.guideUrl} target="_blank" rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-foreground underline underline-offset-4">
            읽기표 안내 보기 <ExternalLink aria-hidden className="size-3.5" />
          </a>
        )}

        {!loggedIn ? (
          <>
            <Button asChild variant="cool" size="block" className="mt-6">
              <Link href="/login">로그인하고 참여하기</Link>
            </Button>
            {intro && (
              <Button asChild variant="ghost" size="block" className="mt-2">
                <Link href={intro.previewHref}>분량 먼저 보기</Link>
              </Button>
            )}
          </>
        ) : (
          <>

        <button
          type="button"
          role="switch"
          aria-checked={remind}
          onClick={() => setRemind((value) => !value)}
          className="mt-5 flex min-h-13 w-full items-center justify-between gap-3 rounded-sm py-3 text-left focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="text-sm font-medium text-foreground">읽을 시간에 알림 받기</span>
          <span aria-hidden className={cn("flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors", remind ? "justify-end bg-primary" : "justify-start bg-foreground/20")}>
            <span className="size-6 rounded-full bg-white shadow-sm" />
          </span>
        </button>

        {remind && (
          <>
            <label className="flex min-h-13 items-center justify-between gap-3 border-t border-border py-3">
              <span className="text-sm font-medium text-foreground">알림 시각</span>
              <select
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {TIMES.map((value) => <option key={value} value={value}>{timeLabel(value)}</option>)}
              </select>
            </label>
            {/* 서버가 알림을 만들어도 이 기기의 푸시가 꺼져 있으면 휴대폰에는 뜨지 않는다. 그런 사람에게만
                기기 알림 스위치를 보인다 — 이미 켠 사람에게 보이면 만나 알림 전체를 끌 길만 하나 더 생긴다. */}
            {deviceOn === false && (
              <div className="border-t border-border">
                <PushSettings />
              </div>
            )}
          </>
        )}

        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}

        <Button variant="cool" size="block" className="mt-5" disabled={busy} onClick={save}>
          {joined ? "저장" : "참여하기"}
        </Button>
        {joined && (
          <Button variant="ghost" size="block" className="mt-2 text-foreground/60" disabled={busy} onClick={leave}>
            {confirmLeave ? "한 번 더 누르면 그만둬요 (읽은 기록은 남아요)" : "챌린지 그만두기"}
          </Button>
        )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
