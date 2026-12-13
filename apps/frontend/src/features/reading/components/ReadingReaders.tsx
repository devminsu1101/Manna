import { Check, Users } from "lucide-react";
import Image from "next/image";

import { cn } from "@/lib/utils";
import type { ReadingReader } from "../types";

/**
 * 같은 공동체에서 이 챌린지에 함께 참여하는 사람. 제목 옆에 사람 아이콘과 '읽은 사람 / 참여한 사람'을 두고,
 * 아래에 프로필 사진과 이름을 늘어놓는다. 이 날 분량을 읽은 사람은 체크가 붙고 또렷하며,
 * 아직 안 읽은 사람은 흐리다. 목록은 읽은 사람이 먼저 온다(서버가 그렇게 준다).
 *
 * 이름은 사진 너비(44px)를 넘지 않는다. 길면 끝이 …으로 잘린다.
 */
export function ReadingReaders({ readers }: { readers: ReadingReader[] }) {
  const read = readers.filter((reader) => reader.completed).length;
  return (
    <section aria-labelledby="reading-readers">
      <h2 id="reading-readers" className="flex items-center gap-2 text-sm font-bold text-foreground">
        함께 읽는 사람
        <span className="flex items-center gap-1 font-medium text-foreground/60" aria-label={`${readers.length}명 중 ${read}명이 읽음`}>
          <Users className="size-4 shrink-0" aria-hidden="true" />
          {read} / {readers.length}
        </span>
      </h2>
      {readers.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-3">
          {readers.map((reader) => (
            <li key={reader.userId} className={cn("flex w-11 flex-col items-center gap-1", !reader.completed && "opacity-40")}>
              <span className="relative">
                <Image src={reader.profileImageUrl ?? "/mascot/default.png"} alt="" width={44} height={44}
                  className={cn("size-11 rounded-full", reader.profileImageUrl ? "object-cover" : "object-contain")} />
                {reader.completed && (
                  <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border-2 border-background bg-tone text-foreground">
                    <Check aria-label="읽음" className="size-3" />
                  </span>
                )}
              </span>
              <span className="w-full truncate text-center text-xs text-foreground">{reader.name}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
