import { BookOpen, CalendarCheck, ScrollText } from "lucide-react";

import type { SharingRef } from "../refs";

/** 딱지 종류마다의 아이콘. 성경 구절 · 챌린지 날 · 요리문답. */
export function refIcon(ref: SharingRef) {
  if (ref.kind === "reading_day") return CalendarCheck;
  if (ref.kind === "catechism") return ScrollText;
  return BookOpen;
}
