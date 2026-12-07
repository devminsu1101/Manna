"use client";

import { X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/** 썸네일 한 변(px). 작성 화면의 `PhotoPicker`도 같은 크기를 쓴다. */
export const THUMB = 72;

/**
 * 나눔에 붙은 사진. 글을 밀어내지 않게 **작은 썸네일 한 줄**로만 놓고(넘치면 좌우로 민다),
 * 상세에서는 누르면 화면 전체로 본다. 목록 미리보기(`href`)에서는 누르면 상세로 간다.
 * 사진이 없으면 아무것도 그리지 않는다.
 *
 * 크게 보기는 네이티브 `<dialog>`다 — Esc · 뒤로가기 제스처(지원 브라우저)로 닫히고 포커스를 가둔다.
 * 큰 사진은 열 때만 받는다. 썸네일은 next/image가 줄인 본, 큰 화면은 올린 원본(긴 변 1600px)이다.
 */
export function PhotoStrip({
  urls = [],
  href,
  className,
}: {
  urls?: string[];
  /** 있으면 썸네일이 그 주소로 가는 링크가 된다(목록 미리보기 → 상세). 크게 보기는 상세에서만 한다. */
  href?: string;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const slides = useRef<HTMLDivElement>(null);
  /** 열 때 누른 사진. 닫혀 있으면 null. */
  const [opened, setOpened] = useState<number | null>(null);
  /** 지금 보고 있는 사진(넘기면 바뀐다). */
  const [at, setAt] = useState(0);

  useEffect(() => {
    if (opened === null || !dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    // 누른 사진부터 보이게 그 자리로 옮긴다.
    slides.current?.scrollTo({ left: slides.current.clientWidth * opened });
  }, [opened]);

  if (urls.length === 0) return null;

  const THUMB_CLASS =
    "shrink-0 overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-ring";
  const thumb = (url: string) => (
    <Image src={url} alt="" width={THUMB} height={THUMB} className="size-18 bg-muted object-cover" />
  );

  if (href) {
    return (
      <div className={`flex gap-2 overflow-x-auto ${className ?? ""}`}>
        {urls.map((url, i) => (
          <Link key={url + i} href={href} aria-label={`사진 ${i + 1} — 나눔 보기`} className={THUMB_CLASS}>
            {thumb(url)}
          </Link>
        ))}
      </div>
    );
  }

  return (
    <>
      <div className={`flex gap-2 overflow-x-auto ${className ?? ""}`}>
        {urls.map((url, i) => (
          <button
            key={url + i}
            type="button"
            aria-label={`사진 ${i + 1} 크게 보기`}
            onClick={() => {
              setAt(i);
              setOpened(i);
            }}
            className={THUMB_CLASS}
          >
            {thumb(url)}
          </button>
        ))}
      </div>

      <dialog
        ref={dialog}
        onClose={() => setOpened(null)}
        className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 backdrop:bg-black"
      >
        {opened !== null && (
          <>
            <div
              ref={slides}
              onScroll={(e) =>
                setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))
              }
              className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-contain"
            >
              {urls.map((url, i) => (
                <div key={url + i} className="relative h-full w-full shrink-0 snap-center">
                  <Image src={url} alt={`사진 ${i + 1}`} fill unoptimized sizes="100vw" className="object-contain" />
                </div>
              ))}
            </div>
            <p className="pointer-events-none absolute inset-x-0 top-[max(1rem,env(safe-area-inset-top))] text-center text-sm text-white/80">
              {at + 1} / {urls.length}
            </p>
            <button
              type="button"
              aria-label="닫기"
              onClick={() => dialog.current?.close()}
              className="absolute top-[max(0.5rem,env(safe-area-inset-top))] right-2 flex size-11 items-center justify-center rounded-full text-white focus-visible:outline-2 focus-visible:outline-white"
            >
              <X className="size-6" />
            </button>
          </>
        )}
      </dialog>
    </>
  );
}
