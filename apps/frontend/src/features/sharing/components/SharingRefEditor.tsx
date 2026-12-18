"use client";

import { BookOpen, CalendarCheck, Plus, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { MAX_REFS, refLabel, type SharingRef } from "../refs";
import { RefPickerSheet } from "./RefPickerSheet";

/**
 * 작성 · 수정 화면의 말씀 딱지. 붙인 딱지를 한 줄씩 보여 주고 X로 뺀다. 아래 "＋ 말씀 붙이기"가
 * 권 → 장 → 절 시트를 연다. 10개가 차면 버튼이 꺼지고 그 이유를 아래에 적는다.
 */
export function SharingRefEditor({
  refs,
  onChange,
  disabled = false,
}: {
  refs: SharingRef[];
  onChange: (refs: SharingRef[]) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const full = refs.length >= MAX_REFS;

  return (
    <div className="space-y-2">
      {refs.length > 0 && (
        <ul aria-label="붙인 말씀" className="flex flex-col gap-1">
          {refs.map((ref, index) => {
            const Icon = ref.kind === "reading_day" ? CalendarCheck : BookOpen;
            return (
              <li key={index} className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-white pl-4 pr-1 text-sm">
                <Icon aria-hidden className="size-4 shrink-0 text-foreground/60" />
                <span className="min-w-0 flex-1 truncate">{refLabel(ref)}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={disabled}
                  onClick={() => onChange(refs.filter((_, i) => i !== index))}
                  aria-label={`${refLabel(ref)} 빼기`}
                >
                  <X className="size-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <Button type="button" variant="outline" size="block" disabled={disabled || full} onClick={() => setOpen(true)}>
        <Plus aria-hidden className="size-4" /> 말씀 붙이기
      </Button>
      {refs.length > MAX_REFS ? (
        <p role="alert" className="text-center text-sm text-destructive">
          말씀은 {MAX_REFS}개까지 붙일 수 있어요. {refs.length - MAX_REFS}개를 빼 주세요
        </p>
      ) : full && <p className="text-center text-sm text-foreground/60">말씀은 {MAX_REFS}개까지 붙일 수 있어요</p>}
      <RefPickerSheet open={open} onOpenChange={setOpen} onAdd={(ref) => onChange([...refs, ref])} />
    </div>
  );
}
