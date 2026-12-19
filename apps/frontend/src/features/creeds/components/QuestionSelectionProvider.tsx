"use client";

import { createContext, useContext, useState } from "react";

import type { SelectedQuestion } from "../copy-text";

/**
 * 고른 문들을 외부 스토어로 들고 있다. 성경의 VerseSelectionProvider와 같은 이유다 —
 * 값을 context에 담으면 한 문을 누를 때마다 129문이 다 다시 그려진다.
 * 문마다 자기 boolean만 구독한다.
 */
export type QuestionSelectionStore = {
  subscribe: (onChange: () => void) => () => void;
  has: (num: number) => boolean;
  /** 번호 순서로 정렬된 선택. 선택이 바뀔 때만 새 배열이다. */
  selected: () => readonly SelectedQuestion[];
  toggle: (question: SelectedQuestion) => void;
  clear: () => void;
};

function createStore(initial: readonly SelectedQuestion[]): QuestionSelectionStore {
  const selected = new Map(initial.map((q) => [q.num, q]));
  const listeners = new Set<() => void>();
  const sorted = () => [...selected.values()].sort((a, b) => a.num - b.num);
  let snapshot: readonly SelectedQuestion[] = sorted();

  const emit = () => {
    snapshot = sorted();
    for (const listener of listeners) listener();
  };

  return {
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    has: (num) => selected.has(num),
    selected: () => snapshot,
    toggle(question) {
      if (!selected.delete(question.num)) selected.set(question.num, question);
      emit();
    },
    clear() {
      if (selected.size === 0) return;
      selected.clear();
      emit();
    },
  };
}

const Context = createContext<QuestionSelectionStore | null>(null);

export function QuestionSelectionProvider({
  children,
  initial = [],
}: {
  children: React.ReactNode;
  /** 나눔 딱지로 들어오면(`?q=12-15`) 그 문들이 칠해진 채 열린다. */
  initial?: readonly SelectedQuestion[];
}) {
  const [store] = useState(() => createStore(initial));
  return <Context.Provider value={store}>{children}</Context.Provider>;
}

export function useQuestionSelection(): QuestionSelectionStore {
  const store = useContext(Context);
  if (!store) throw new Error("useQuestionSelection은 QuestionSelectionProvider 안에서만 쓸 수 있습니다.");
  return store;
}
