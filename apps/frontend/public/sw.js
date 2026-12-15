const IS_ANDROID = /Android/.test(self.navigator.userAgent);
const IS_SAMSUNG_INTERNET = /SamsungBrowser/.test(self.navigator.userAgent);

self.addEventListener("push", (event) => {
  let payload = { title: "만나", body: "새 알림이 도착했어요", linkPath: "/" };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    // 잘못된 페이로드여도 사용자가 볼 수 있는 기본 알림을 표시한다.
  }
  const path = typeof payload.linkPath === "string" && payload.linkPath.startsWith("/")
    && !payload.linkPath.startsWith("//") ? payload.linkPath : "/";
  event.waitUntil(self.registration.showNotification(payload.title || "만나", {
    body: payload.body || "새 알림이 도착했어요",
    // 갤럭시 알림창에서는 노란 네모가 혼자 튄다. Android만 배경 없는 마스코트를 쓴다.
    icon: IS_ANDROID ? "/icons/notification-192.png" : "/icons/icon-192.png",
    // Android 상태바의 작은 아이콘. 시스템이 색을 입히므로 투명 배경에 흰색 한 가지로만 그린 그림이어야 한다.
    // 삼성 인터넷은 단색 그림을 자기 색(보라)으로 칠하고 컬러 그림은 그대로 보여 준다. 그래서 여기만 컬러를 쓴다.
    badge: IS_SAMSUNG_INTERNET ? "/icons/badge-color-96.png" : "/icons/badge-96.png",
    data: { linkPath: path },
  }));
});

// 새 워커가 기존 탭이 모두 닫히길 기다리지 않게 한다. 캐시를 쓰지 않으므로 바로 교체해도 안전하다.
self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", (event) => { event.waitUntil(self.clients.claim()); });

const NAVIGATE_TIMEOUT_MS = 3000;

function within(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => { setTimeout(() => reject(new Error("timeout")), ms); }),
  ]);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.linkPath || "/";
  const target = new URL(path, self.location.origin).href;
  event.waitUntil((async () => {
    const windows = (await self.clients.matchAll({ type: "window", includeUncontrolled: true }))
      .filter((client) => client.url.startsWith(self.location.origin) && "focus" in client);
    // Android는 브라우저 탭과 홈 화면 앱이 같은 목록에 섞여 나오고, 워커는 둘을 구분할 수 없다.
    // 뒤에 깔린 브라우저 탭을 잡으면 앱이 아니라 그 탭이 움직이거나 아무 일도 일어나지 않는다.
    // 그래서 지금 화면에 보이는 창만 다시 쓰고, 없으면 openWindow에 맡긴다 — 설치된 앱이 있으면 앱으로 열린다.
    const reusable = IS_ANDROID ? windows.filter((client) => client.visibilityState === "visible") : windows;
    for (const client of reusable) {
      try {
        // 멈춘 창은 navigate가 끝나지 않을 수 있다. 기다리다 openWindow 기회를 놓치지 않게 제한을 둔다.
        const moved = await within(client.navigate(target), NAVIGATE_TIMEOUT_MS);
        return await (moved ?? client).focus();
      } catch {
        // 열린 창을 다시 쓸 수 없다면 새 창으로 이동한다.
      }
    }
    return self.clients.openWindow(target);
  })());
});
