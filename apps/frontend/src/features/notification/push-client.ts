import { apiFetch } from "@/lib/api";

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator
    && "PushManager" in window && "Notification" in window;
}

export function needsHomeScreen(): boolean {
  const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return appleMobile && !standalone;
}

export function isAndroid(): boolean {
  return /Android/.test(navigator.userAgent);
}

/** 알림 켜기의 단계. 어디서 막혔는지 화면 문구와 코드로 남긴다. */
export type PushStep = "permission" | "key" | "worker" | "subscribe" | "register";

export class PushStepError extends Error {
  step: PushStep;
  timedOut: boolean;

  constructor(step: PushStep, timedOut: boolean) {
    super(`push ${step}${timedOut ? " timeout" : ""}`);
    this.step = step;
    this.timedOut = timedOut;
  }
}

/**
 * 한 단계를 시간 제한과 함께 실행한다. 실패와 시간 초과 모두 PushStepError로 바꾼다.
 *
 * 시간 제한이 필요한 이유: 권한 창(Notification.requestPermission)과 푸시 서버 등록
 * (pushManager.subscribe)은 브라우저가 거절도 수락도 하지 않은 채 멈출 수 있다. 그러면
 * 토글이 '처리 중…'에서 영원히 풀리지 않는다(갤럭시 S24 울트라 제보).
 */
export async function runStep<T>(step: PushStep, ms: number, run: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      run(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new PushStepError(step, true)), ms);
      }),
    ]);
  } catch (error) {
    throw error instanceof PushStepError ? error : new PushStepError(step, false);
  } finally {
    clearTimeout(timer);
  }
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return registration?.pushManager.getSubscription() ?? null;
}

export async function registerSubscription(subscription: PushSubscription): Promise<void> {
  const res = await apiFetch("/api/v1/notifications/subscriptions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
  });
  if (!res.ok) throw new Error(`기기 등록 실패 (${res.status})`);
}

export async function turnOffPush(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  const res = await apiFetch("/api/v1/notifications/subscriptions", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  });
  if (!res.ok) throw new Error(`기기 해제 실패 (${res.status})`);
  await subscription.unsubscribe();
}

export function urlBase64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = (value + "=".repeat((4 - value.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const result = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) result[i] = raw.charCodeAt(i);
  return result;
}
