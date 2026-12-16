"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { chromeIntentUrl, isStandalone } from "@/features/install/install-guide";
import { cn } from "@/lib/utils";
import {
  currentSubscription, isAndroid, needsHomeScreen, pushSupported, PushStepError, registerSubscription,
  runStep, turnOffPush, urlBase64ToBytes, type PushStep,
} from "./push-client";

type Status = "loading" | "on" | "off" | "unsupported" | "install" | "denied";

const STEP_MESSAGE: Record<PushStep, string> = {
  permission: "알림 허용 창이 뜨지 않았어요. 휴대폰 설정에서 이 브라우저의 알림을 허용한 뒤 다시 시도해 주세요.",
  key: "서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.",
  worker: "알림 준비에 실패했어요. 앱을 닫았다 다시 열어 주세요.",
  subscribe: "이 기기를 알림 서버에 연결하지 못했어요. VPN이나 광고 차단을 끄고 다시 시도해 주세요.",
  register: "서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.",
};

/** 끝의 코드는 사용자가 화면을 캡처해 보냈을 때 막힌 단계를 알기 위한 것이다. */
function turnOnFailure(error: unknown): string {
  if (!(error instanceof PushStepError)) return "알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.";
  // 권한 상태와 브라우저까지 찍어야 캡처 한 장으로 어느 층(사이트 권한·브라우저)에서 막혔는지 알 수 있다.
  // 버전과 app/tab도 찍는다. 삼성 인터넷으로 설치한 앱에서만 권한 요청이 멈춘다는 제보가 있어
  // (07_HISTORY 2026-12-16), 같은 갤럭시인데 되는 사람과 안 되는 사람의 차이를 캡처로 가르기 위해서다.
  const ua = navigator.userAgent;
  const samsung = ua.match(/SamsungBrowser\/([\d.]+)/);
  const chrome = ua.match(/Chrome\/(\d+)/);
  const browser = samsung ? `samsung ${samsung[1]}` : chrome ? `chrome ${chrome[1]}` : "other";
  const where = isStandalone() ? "app" : "tab";
  return `${STEP_MESSAGE[error.step]} (코드: ${error.step}${error.timedOut ? " · 시간 초과" : ""} · ${Notification.permission} · ${browser} · ${where})`;
}

/**
 * 최근 갤럭시의 삼성 인터넷은 알림이 기본으로 차단돼 있고, 만나 안에서 풀 길이 없다(바로 차단으로 답하거나
 * 답 없이 멈춘다). 같은 폰의 Chrome은 된다(07_HISTORY 2026-12-16). 그래서 삼성 인터넷에서 권한이 막히면
 * 설정 경로 대신 Chrome 재설치를 안내한다.
 */
function isSamsungInternet(): boolean {
  return /SamsungBrowser/.test(navigator.userAgent);
}

export function PushSettings() {
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // 권한 창을 기다리는 동안은 문구를 달리해, 캡처만으로 권한 단계에서 멈춘 것을 알 수 있게 한다.
  const [asking, setAsking] = useState(false);
  // 삼성 인터넷에서 권한이 막혔을 때만 Chrome 재설치를 안내한다(isSamsungInternet 주석).
  const [needsChrome, setNeedsChrome] = useState(false);

  useEffect(() => {
    let alive = true;
    async function check() {
      if (needsHomeScreen()) return setStatus("install");
      if (!pushSupported()) return setStatus("unsupported");
      if (Notification.permission === "denied") {
        setNeedsChrome(isSamsungInternet());
        return setStatus("denied");
      }
      try {
        const subscription = await currentSubscription();
        if (alive) setStatus(subscription ? "on" : "off");
      } catch {
        if (alive) {
          setStatus("off");
          setError("알림 상태를 확인하지 못했어요. 다시 시도해 주세요.");
        }
      }
    }
    check();
    return () => { alive = false; };
  }, []);

  async function turnOn() {
    setError("");
    setNeedsChrome(false);
    setBusy(true);
    try {
      // iPhone은 사용자의 탭에 직접 연결된 권한 요청만 허용한다.
      // 이미 허용된 기기는 바로 넘어가고, 창이 뜬 기기는 15초 안에 고르지 못해도 다시 누르면 된다.
      setAsking(true);
      const permission = await runStep("permission", 15_000, () => Notification.requestPermission())
        .finally(() => setAsking(false));
      if (permission !== "granted") {
        setNeedsChrome(permission === "denied" && isSamsungInternet());
        setStatus(permission === "denied" ? "denied" : "off");
        return;
      }
      const publicKey = await runStep("key", 10_000, async () => {
        const res = await fetch("/api/v1/notifications/push-key", { credentials: "include" });
        if (!res.ok) throw new Error("key");
        return (await res.json() as { publicKey: string }).publicKey;
      });
      const ready = await runStep("worker", 10_000, async () => {
        await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        return navigator.serviceWorker.ready;
      });
      const subscription = await runStep("subscribe", 10_000, async () =>
        await ready.pushManager.getSubscription()
          ?? await ready.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToBytes(publicKey) }));
      await runStep("register", 10_000, () => registerSubscription(subscription));
      setStatus("on");
    } catch (error) {
      setError(turnOnFailure(error));
      setNeedsChrome(error instanceof PushStepError && error.step === "permission" && error.timedOut
        && isSamsungInternet());
      setStatus("off");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setError("");
    try {
      await turnOffPush();
      setStatus("off");
    } catch {
      setError("알림을 끄지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  const canToggle = status === "on" || status === "off";
  const on = status === "on";

  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="이 기기에서 알림 받기"
        disabled={!canToggle || busy}
        onClick={on ? turnOff : turnOn}
        className="flex min-h-13 w-full items-center justify-between gap-3 rounded-sm py-3 text-left focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default"
      >
        <span>
          <span className="block text-sm font-medium text-foreground">이 기기에서 알림 받기</span>
          {(busy || status === "loading") && <span className="text-xs text-foreground/60">{asking ? "알림 허용 창을 기다리는 중…" : busy ? "처리 중…" : "확인 중…"}</span>}
        </span>
        <span
          aria-hidden
          className={cn(
            "flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors",
            on ? "justify-end bg-primary" : "justify-start bg-foreground/20",
          )}
        >
          <span className="size-6 rounded-full bg-white shadow-sm" />
        </span>
      </button>
      {status === "install" && <p className="mt-3 text-sm text-foreground/70">iPhone Safari의 공유 버튼에서 ‘홈 화면에 추가’한 뒤, 홈 화면 아이콘으로 열어 주세요.</p>}
      {status === "unsupported" && <p className="mt-3 text-sm text-foreground/70">이 브라우저에서는 휴대폰 알림을 사용할 수 없어요.</p>}
      {status === "denied" && !needsChrome && (
        <p className="mt-3 text-sm text-foreground/70">
          {isAndroid()
            ? "휴대폰 설정 → 애플리케이션 → 사용 중인 브라우저(Chrome · 삼성 인터넷) → 알림을 켜고, 브라우저의 사이트 설정에서 만나 알림을 허용해 주세요."
            : "iPhone 설정 → 알림 → 만나에서 알림을 허용해 주세요."}
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {needsChrome && (
        <div className="mt-3 rounded-xl bg-muted p-3 text-sm leading-6 text-foreground/70">
          <p>삼성 인터넷에서는 만나 알림을 받을 수 없어요. Chrome으로 설치해 주세요.</p>
          <ol className="mt-1 list-decimal pl-5">
            <li>아래 버튼으로 Chrome에서 만나를 열고 로그인해요.</li>
            <li>Chrome 메뉴(⋮)에서 ‘앱 설치’를 눌러요.</li>
            <li>새로 설치한 만나에서 알림을 켜고, 홈 화면에 삼성 인터넷으로 설치한 만나가 있으면 지워요.</li>
          </ol>
          <Button asChild variant="warm" size="block" className="mt-3">
            <a href={chromeIntentUrl(`${window.location.origin}/mypage`)}>Chrome으로 열기</a>
          </Button>
        </div>
      )}
    </div>
  );
}
