"use client";

import { useEffect, useLayoutEffect } from "react";

import { useCurrentChapterStore } from "@/features/bible/components/CurrentChapterProvider";
import { rememberLastCreed } from "../last-read";

/** 들어온 문과 헤더 사이의 여백(px). 성경 리더(ChapterFeed)와 같다. */
const FOCUS_GAP = 12;

/**
 * 읽는 자리를 따라간다. 화면에 그리는 것은 없다.
 *  - 들어오면 주소의 문으로 스크롤한다(1문이면 맨 위 그대로).
 *  - 헤더 바로 아래를 지나는 문을 '지금 읽는 문'으로 삼아 헤더 숫자와 쿠키를 바꾼다.
 *
 * 숫자 스토어는 성경의 CurrentChapterProvider를 그대로 쓴다 — 장 번호든 문 번호든 숫자 하나다.
 */
export function CreedFeedTracker({ slug, focus }: { slug: string; focus: number }) {
  const store = useCurrentChapterStore();

  // 그리기 전에 옮겨야 맨 위가 한 번 비쳤다가 튀지 않는다.
  useLayoutEffect(() => {
    rememberLastCreed(slug, focus);
    if (focus <= 1) return;
    const el = document.getElementById(`q${focus}`);
    const header = document.querySelector("header");
    if (!el) return;
    const offset = (header?.getBoundingClientRect().height ?? 0) + FOCUS_GAP;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset });
  }, [slug, focus]);

  useEffect(() => {
    const header = document.querySelector("header");
    const top = Math.round(header?.getBoundingClientRect().height ?? 0);
    // 헤더 바로 아래의 얇은 띠. 거기 걸린 문이 지금 읽는 문이다(ChapterFeed의 띠와 같은 생각).
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const num = Number((entry.target as HTMLElement).dataset.question);
          if (!num || num === store.get()) continue;
          store.set(num);
          rememberLastCreed(slug, num);
        }
      },
      { rootMargin: `-${top}px 0px -80% 0px` },
    );
    for (const el of document.querySelectorAll("[data-question]")) observer.observe(el);
    return () => observer.disconnect();
  }, [slug, store]);

  return null;
}
