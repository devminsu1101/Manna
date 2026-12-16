import type { MetadataRoute } from "next";
import { headers } from "next/headers";

import { BACKGROUND_COLOR, SURFACE_COLOR } from "@/lib/brand";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const isIOS = /iPhone|iPad|iPod/.test((await headers()).get("user-agent") ?? "");

  return {
    name: "만나",
    short_name: "만나",
    description: "말씀과 기도로 함께하는 공동체",
    lang: "ko",
    start_url: "/",
    id: "/",
    display: "standalone",
    background_color: BACKGROUND_COLOR,
    // **실행 직후 상태바 색이 이 값이다.** 두 OS에서 쓰임이 달라 값을 나눈다.
    // - Android: 첫 화면이 떠 있는 동안의 상태바다. 배경(크림)과 다르면 위에 띠가 생긴다.
    //   기도실이 열린 뒤에는 문서의 theme-color(분홍)를 따른다.
    // - iOS: 첫 화면은 시작 이미지가 전부 덮는다. 앱이 열린 직후의 상태바에 쓰이므로(D-2204)
    //   start_url `/`이 여는 중보기도실의 상단바 색이어야 한다.
    // ⚠️ 폰은 '홈 화면에 추가' 시점에 매니페스트를 캐시한다. 이 값을 바꿔도 이미 설치된
    //    앱에는 반영되지 않을 수 있다 — 지우고 다시 추가해야 보인다.
    theme_color: isIOS ? SURFACE_COLOR.love : BACKGROUND_COLOR,
    icons: [
      // 크림색 위에 인사하는 마스코트(public/mascot/hi.png). Android는 이 그림을 첫 화면에도 쓰므로
      // 배경이 BACKGROUND_COLOR와 같아야 네모가 보이지 않는다. iOS 홈 아이콘은 apple-touch-icon(노랑)이다.
      // **purpose: "maskable"을 넣지 않는다.** 있으면 삼성 인터넷이 첫 화면 아이콘에 흰 테두리를 두른다.
      // ⚠️ 폰은 '홈 화면에 추가' 시점에 아이콘을 캐시한다 — 이미 추가한 앱은 지우고 다시 추가해야 바뀐다.
      { src: "/icons/app-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/app-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
