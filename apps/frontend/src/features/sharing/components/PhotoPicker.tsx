"use client";

import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import Image from "next/image";
import { useRef } from "react";

import { apiFetch } from "@/lib/api";
import { fitImage } from "@/lib/image";
import { THUMB } from "./PhotoStrip";

export const MAX_PHOTOS = 5;

/** 고른 사진 한 장. `file`이 있으면 아직 안 올린 것이고 `src`는 미리보기 주소다. 없으면 `src`가 올린 주소다. */
export type Photo = { src: string; file?: File };

export const fromUrls = (urls: string[] = []): Photo[] => urls.map((src) => ({ src }));

/**
 * 아직 안 올린 사진만 줄여서 한 장씩 올리고, 보이는 순서 그대로 주소 목록을 돌려준다.
 * 한 장이라도 실패하면 화면에 보여 줄 문장으로 던진다 — 글은 저장하지 않는다.
 */
export async function uploadPhotos(photos: Photo[]): Promise<string[]> {
  const urls: string[] = [];
  for (const photo of photos) {
    if (!photo.file) {
      urls.push(photo.src);
      continue;
    }
    const form = new FormData();
    form.append("photo", await fitImage(photo.file), "photo.jpg");
    const res = await apiFetch("/api/v1/sharing-photo", { method: "POST", body: form });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error?.message ?? "사진을 올리지 못했어요.");
    urls.push(json.url);
  }
  return urls;
}

/**
 * 나눔 작성 · 수정의 사진 고르기(0~5장). 올리는 것은 제출할 때다(`uploadPhotos`).
 *
 * 순서는 **갤러리에서 고른 순서 그대로**다 — 선택기가 돌려준 순서를 다시 정렬하지 않고, 나중에 더
 * 고르면 뒤에 붙는다. 기기에 따라 어긋나면 ← → 로 옮긴다.
 */
export function PhotoPicker({
  photos,
  onChange,
  disabled,
}: {
  photos: Photo[];
  onChange: (photos: Photo[]) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);

  function add(files: FileList | null) {
    const picked = Array.from(files ?? [])
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, MAX_PHOTOS - photos.length)
      .map((file) => ({ src: URL.createObjectURL(file), file }));
    if (picked.length > 0) onChange([...photos, ...picked]);
  }

  function remove(i: number) {
    if (photos[i].file) URL.revokeObjectURL(photos[i].src);
    onChange(photos.filter((_, j) => j !== i));
  }

  function move(i: number, by: -1 | 1) {
    const next = [...photos];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  }

  const ARROW =
    "flex h-8 flex-1 items-center justify-center rounded-md text-foreground/60 disabled:opacity-25";

  return (
    <div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {photos.map((photo, i) => (
          <div key={photo.src} className="w-18 shrink-0">
            <div className="relative">
              <Image
                src={photo.src}
                alt={`사진 ${i + 1}`}
                width={THUMB}
                height={THUMB}
                unoptimized={!!photo.file}
                className="size-18 rounded-lg bg-muted object-cover"
              />
              <button
                type="button"
                aria-label={`사진 ${i + 1} 빼기`}
                disabled={disabled}
                onClick={() => remove(i)}
                className="absolute top-0.5 right-0.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex">
              <button
                type="button"
                aria-label={`사진 ${i + 1} 앞으로`}
                disabled={disabled || i === 0}
                onClick={() => move(i, -1)}
                className={ARROW}
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                aria-label={`사진 ${i + 1} 뒤로`}
                disabled={disabled || i === photos.length - 1}
                onClick={() => move(i, 1)}
                className={ARROW}
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button
            type="button"
            aria-label="사진 추가"
            disabled={disabled}
            onClick={() => input.current?.click()}
            className="flex size-18 shrink-0 flex-col items-center justify-center rounded-lg border border-dashed border-foreground/30 bg-white text-xs text-foreground/50"
          >
            <Plus className="size-5" />
            사진 {photos.length}/{MAX_PHOTOS}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          add(e.target.files);
          e.target.value = ""; // 같은 사진을 다시 고를 수 있게
        }}
      />
    </div>
  );
}
