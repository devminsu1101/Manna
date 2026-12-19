/**
 * ScrollArea 안에서 el이 세로 가운데 오도록 스크롤한다. 열릴 때 한 번만 부른다.
 *
 * `scrollIntoView`를 쓰지 않는 이유가 둘이다.
 *  1. 시트 진입 애니메이션이 translate 키프레임이다. 움직이는 요소에 scrollIntoView를 걸면
 *     조상까지 스크롤시켜 **뒤에 있는 성경 본문이 딸려 움직인다.**
 *  2. 스크롤 노드는 Radix Viewport인데, 그 안의 컨텐츠 div가 `display:table`이라 offsetTop
 *     계산이 통상적으로 동작하지 않는다.
 *
 * 그래서 rect 차분으로 직접 잰다. 두 rect가 같은 translate를 받으므로 애니메이션 중에도
 * 차분은 정확하다. scrollTop은 브라우저가 알아서 클램프하므로 범위 검사도 필요 없다.
 *
 * 스크롤 노드를 **대상에서 위로 찾아 올라가** 잡는다. ScrollArea에 ref를 걸어 내려가는 길도
 * 있지만, 그건 우리 래퍼가 `{...props}`로 흘리는 ref가 Radix Root까지, 거기서 다시 DOM까지
 * 닿는다는 두 단계 가정 위에 선다. 어긋나면 예외 없이 **조용히 아무 일도 안 일어난다**.
 * closest는 대상이 뷰포트 안에 있다는 사실 하나만 쓴다.
 *
 * **두 번 시도하는 이유 — 마운트 직후엔 뷰포트가 아직 스크롤되지 않는다.**
 * Radix는 Viewport에 `overflowY: scrollbarYEnabled ? "scroll" : "hidden"`을 준다. 그리고
 * 그 플래그를 켜는 건 `ScrollAreaScrollbar`의 **passive `useEffect`** 다
 * (`@radix-ui/react-scroll-area` index.mjs:150). 순서가 이렇게 된다:
 *
 *   첫 렌더(overflow:hidden) → layout effect(여기) → passive effect(플래그 on) → 재렌더(overflow:scroll)
 *
 * 즉 layout effect 시점에는 아직 `overflow:hidden`이고, **스크롤 불가한 요소의 scrollTop은
 * 0으로 조용히 클램프된다.** 예외도 경고도 없이 "가운데 정렬만 안 되는" 상태가 된다.
 * 그래서 다음 프레임에 한 번 더 건다 — 그때는 재렌더가 끝나 있다.
 *
 * 보정이 **상대값**이라 두 번 불러도 안전하다. 첫 번째가 성공했으면 두 번째는 차분이 0이라
 * 아무것도 하지 않는다. 목록 맨 앞/뒤라 가운데로 못 가는 경우도 마찬가지로 클램프될 뿐이다.
 */
export function centerInScrollArea(el: HTMLElement | null): () => void {
  const viewport = el?.closest<HTMLElement>("[data-radix-scroll-area-viewport]");
  if (!el || !viewport) return () => {};

  const apply = () => {
    const view = viewport.getBoundingClientRect();
    const target = el.getBoundingClientRect();
    viewport.scrollTop += target.top - view.top - (view.height - target.height) / 2;
  };

  apply();
  const raf = requestAnimationFrame(apply);
  return () => cancelAnimationFrame(raf);
}
