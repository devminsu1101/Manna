"use client";

import { useEffect, useState } from "react";

/**
 * 첫 진입에서 인증·기도 데이터가 준비되는 동안 덮는 크림색 배경.
 *
 * 캐릭터는 넣지 않는다. 설치한 앱은 OS가 캐릭터가 있는 첫 화면을 먼저 띄우므로(없앨 수 없다)
 * 여기에도 그리면 시작 화면이 두 번 뜨는 것처럼 보인다.
 *
 * `fixed`가 아니라 `absolute`다. iOS 26은 상단에 고정된(fixed) 요소의 배경색을 상태바에 쓴다는 보고가
 * 있고, 이 화면이 사라진 뒤에도 상태바가 크림색으로 남았다. 기도실이 열리기 전에는 스크롤이 없어 똑같이 덮는다.
 */
export function LaunchScreen() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new MutationObserver(() => {
      if (!document.querySelector("[data-app-shell]")) return;
      observer.disconnect();
      // 완성된 화면이 DOM에 붙은 뒤에도 시작 화면을 한 번은 그릴 시간을 둔다.
      timer = setTimeout(() => setVisible(false), 400);
    });

    observer.observe(document.body, { childList: true, subtree: true });
    if (document.querySelector("[data-app-shell]")) {
      observer.disconnect();
      timer = setTimeout(() => setVisible(false), 400);
    }

    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div data-launch-screen className="absolute inset-0 z-50 bg-muted" role="status" aria-label="만나를 여는 중" />
  );
}
