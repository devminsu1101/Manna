"use client";

import Image from "next/image";
import { Heart, MessageCircle, Pencil, Trash2, Check, X, Reply, Send } from "lucide-react";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import type { SharingComment, SharingDiscussion as Discussion, SharingReaction } from "../types";
import { HeartLikers } from "./HeartLikers";



export function SharingDiscussion({ id, communityId, initial }: { id: number; communityId: number; initial: Discussion }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [body, setBody] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editBody, setEditBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // 답글 대상. @이름은 본문 글자가 아니라 이 상태로 따로 들고 보낸다.
  const [replyTo, setReplyTo] = useState<SharingComment | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const locked = useRef(false);
  const requestId = useRef<string | null>(null);
  const base = `/api/v1/sharings/${id}`;
  const query = `?communityId=${communityId}`;

  async function perform(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : "요청을 처리하지 못했어요. 다시 시도해 주세요.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  async function checked(url: string, init?: RequestInit) {
    const res = await apiFetch(url, init);
    if (!res.ok) throw new Error(res.status === 403 || res.status === 404
      ? "이 공동체의 댓글에 접근할 수 없어요. 공동체 가입 상태를 확인해 주세요."
      : "요청을 처리하지 못했어요. 다시 시도해 주세요.");
    return res;
  }
  function react(reaction: SharingReaction) {
    void perform(async () => {
      const res = await checked(`${base}/reaction${query}`, {
        method: reaction.mine ? "DELETE" : "PUT",
        headers: { "Content-Type": "application/json" },
        ...(reaction.mine ? {} : { body: JSON.stringify({ key: reaction.key }) }),
      });
      const reactions: SharingReaction[] = await res.json();
      setData((old) => ({ ...old, reactions }));
      router.refresh();
    });
  }
  function submit() {
    if (!body.trim()) return;
    void perform(async () => {
      requestId.current ??= crypto.randomUUID();
      const res = await checked(`${base}/comments${query}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: body.trim(), requestId: requestId.current, replyToCommentId: replyTo?.id }),
      });
      const comment: SharingComment = await res.json();
      setData((old) => {
        if (old.comments.some((item) => item.id === comment.id)) return old;
        // 답글은 자기 묶음의 맨 끝에, 일반 댓글은 목록 맨 끝에 붙인다.
        const end = comment.parentId === null ? -1
          : old.comments.findLastIndex((item) => item.id === comment.parentId || item.parentId === comment.parentId);
        const comments = end < 0 ? [...old.comments, comment]
          : [...old.comments.slice(0, end + 1), comment, ...old.comments.slice(end + 1)];
        return { ...old, comments, commentCount: old.commentCount + 1 };
      });
      setBody("");
      setReplyTo(null);
      requestId.current = null;
      router.refresh();
    });
  }
  function saveEdit(comment: SharingComment) {
    if (!editBody.trim()) return;
    void perform(async () => {
      const res = await checked(`${base}/comments/${comment.id}${query}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: editBody.trim() }),
      });
      const updated: SharingComment = await res.json();
      setData((old) => ({ ...old, comments: old.comments.map((item) => item.id === updated.id ? updated : item) }));
      setEditingId(null);
      router.refresh();
    });
  }
  function remove(comment: SharingComment) {
    if (!window.confirm("이 댓글을 삭제할까요?")) return;
    void perform(async () => {
      await checked(`${base}/comments/${comment.id}${query}`, { method: "DELETE" });
      setData((old) => {
        const commentCount = Math.max(0, old.commentCount - 1);
        // 답글이 달린 원 댓글은 자리만 남는다(서버와 같은 규칙).
        if (old.comments.some((item) => item.parentId === comment.id)) {
          return { ...old, commentCount, comments: old.comments.map((item) => item.id === comment.id
            ? { ...item, deleted: true, mine: false, edited: false, author: null, body: "삭제된 댓글입니다" } : item) };
        }
        let comments = old.comments.filter((item) => item.id !== comment.id);
        // 마지막 답글이 지워지면 자리만 남아 있던 원 댓글도 사라진다.
        if (comment.parentId !== null && !comments.some((item) => item.parentId === comment.parentId)) {
          comments = comments.filter((item) => !(item.id === comment.parentId && item.deleted));
        }
        return { ...old, commentCount, comments };
      });
      router.refresh();
    });
  }
  function startReply(comment: SharingComment) {
    setReplyTo(comment);
    requestId.current = null;
    input.current?.focus();
  }
  function cancelReply() {
    setReplyTo(null);
    requestId.current = null;
    input.current?.focus();
  }
  function older() {
    void perform(async () => {
      const res = await checked(`${base}/discussion${query}&before=${data.comments[0].id}`);
      const previous: Discussion = await res.json();
      setData((old) => ({ ...previous, comments: [...previous.comments, ...old.comments] }));
    });
  }

  return (
    <section id="comments" aria-label="나눔 하트와 댓글" className="mx-4 scroll-mt-24 border-t border-border/60 py-5">
      <div className="mb-3 flex items-center gap-3 text-xs text-foreground/60">
      {/* 아이콘은 하트를 남기고, 숫자는 누른 사람을 연다. */}
      <span className={`inline-flex min-h-11 min-w-11 items-center gap-2 ${data.reactions[0].mine ? "text-rose-500" : "text-foreground/60"}`}>
        <button type="button" disabled={busy} aria-pressed={data.reactions[0].mine}
          aria-label={`하트 ${data.reactions[0].count}개, ${data.reactions[0].mine ? "취소" : "남기기"}`}
          onClick={() => react(data.reactions[0])}
          className="-ml-2 inline-flex min-h-11 items-center rounded-md pl-2 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50">
          <Heart className="size-4" fill={data.reactions[0].mine ? "currentColor" : "none"} aria-hidden="true" />
        </button>
        <HeartLikers sharingId={id} communityId={communityId} count={data.reactions[0].count} />
      </span>
      <span className="inline-flex min-h-11 min-w-11 items-center gap-2" aria-label={`댓글 ${data.commentCount}개`}>
        <MessageCircle className="size-4" aria-hidden="true" />
        {data.commentCount}
      </span>
      </div>
      {data.hasMore && <Button variant="ghost" className="mb-3 w-full" disabled={busy} onClick={older}>이전 댓글 보기</Button>}
      {data.comments.length === 0 && <p className="py-4 text-sm text-foreground/60">첫 댓글로 마음을 나눠 주세요.</p>}
      <ol className="space-y-5">
        {data.comments.map((comment) => (
          // 답글은 한 칸만 들여쓴다. 답글의 답글도 같은 깊이다.
          <li key={comment.id} className={comment.parentId === null ? "" : "ml-11"}>
            {comment.author === null ? <p className="p-2 text-sm text-foreground/50">{comment.body}</p> : <>
            <div className="flex items-center gap-2.5">
              <Image src={comment.author.profileImageUrl ?? "/mascot/default.png"} alt="" width={36} height={36}
                className={`size-9 shrink-0 rounded-full ${comment.author.profileImageUrl ? "object-cover" : "object-contain"}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{comment.author.name}</p>
                <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-foreground/50">
                  <time dateTime={comment.createdAt}>{comment.createdAt.slice(0, 16).replace("T", " ")}</time>
                  {comment.edited && <span>수정됨</span>}
                </div>
              </div>
              {!comment.mine && (
                <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0 text-foreground/60" disabled={busy}
                  aria-label={`${comment.author.name}님에게 답글`} title="답글" onClick={() => startReply(comment)}>
                  <Reply className="size-4" aria-hidden="true" />
                </Button>
              )}
              {comment.mine && editingId !== comment.id && (
                <div className="flex shrink-0 items-center">
                  <Button type="button" variant="ghost" size="icon" className="size-11 text-foreground/60" disabled={busy}
                    aria-label="내 댓글 수정" title="수정하기"
                    onClick={() => { setEditingId(comment.id); setEditBody(comment.body); setError(""); }}>
                    <Pencil className="size-4" aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="size-11 text-foreground/60" disabled={busy}
                    aria-label="내 댓글 삭제" title="삭제하기" onClick={() => remove(comment)}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
            {editingId === comment.id ? (
              <form className="mt-1 p-2" onSubmit={(event) => { event.preventDefault(); saveEdit(comment); }}>
                <textarea aria-label="댓글 수정" autoFocus value={editBody} maxLength={1000} rows={3} disabled={busy}
                  onChange={(event) => setEditBody(event.target.value)}
                  className="w-full resize-y rounded-xl border border-border bg-background p-3 text-base focus-visible:outline-2 focus-visible:outline-ring" />
                <div className="flex justify-end">
                  <Button type="button" variant="ghost" size="icon" className="size-11" disabled={busy}
                    aria-label="댓글 수정 취소" title="취소" onClick={() => setEditingId(null)}>
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                  <Button type="submit" variant="ghost" size="icon" className="size-11" disabled={busy || !editBody.trim()}
                    aria-label="댓글 수정 저장" title="저장">
                    <Check className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </form>
            ) : (
              <p className="mt-1 whitespace-pre-wrap break-words p-2 text-sm leading-relaxed">
                {comment.replyToName && <span className="mr-1 font-bold text-foreground/60">@{comment.replyToName}</span>}
                {comment.body}
              </p>
            )}
            </>}
          </li>
        ))}
      </ol>
      <form className="mt-5 flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <div className="flex min-w-0 flex-1 items-start gap-1.5 rounded-xl border border-border bg-background p-3 focus-within:outline-2 focus-within:outline-ring">
          {/* @이름은 본문이 아니다. 맨 앞에서 백스페이스를 누르거나 직접 누르면 지워지고 일반 댓글이 된다. */}
          {replyTo?.author && (
            <button type="button" disabled={busy} onClick={cancelReply}
              aria-label={`${replyTo.author.name}님에게 답글 취소`} title="눌러서 답글 취소"
              className="max-w-[40%] shrink-0 truncate rounded text-base font-bold text-foreground/60 focus-visible:outline-2 focus-visible:outline-ring">
              @{replyTo.author.name}
            </button>
          )}
          <textarea id="sharing-comment" aria-label="댓글 남기기" ref={input} value={body} maxLength={1000} rows={3} disabled={busy}
            placeholder={replyTo ? "답글을 남겨 주세요." : "나눔을 읽고 전하고 싶은 마음을 남겨 주세요."}
            onChange={(event) => { setBody(event.target.value); requestId.current = null; }}
            onKeyDown={(event) => {
              if (replyTo && event.key === "Backspace" && !event.nativeEvent.isComposing
                && event.currentTarget.selectionStart === 0 && event.currentTarget.selectionEnd === 0) {
                event.preventDefault();
                cancelReply();
              }
            }}
            className="block min-w-0 flex-1 resize-y bg-transparent text-base outline-none" />
        </div>
        <Button type="submit" size="icon" className="size-11 shrink-0 text-white" disabled={busy || !body.trim()}
          aria-label={replyTo ? "답글 남기기" : "댓글 남기기"} title="남기기">
          <Send className="size-4" aria-hidden="true" />
        </Button>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    </section>
  );
}
