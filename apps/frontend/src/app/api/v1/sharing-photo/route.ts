import { put } from "@vercel/blob";
import type { NextRequest } from "next/server";

import { BACKEND, PREFIX, error, readPhoto, xsrfOf } from "@/lib/blob";

/**
 * POST /api/v1/sharing-photo — 나눔에 붙일 사진 한 장 올리기. multipart의 `photo`. 주소 `{ url }`를 돌려준다.
 *
 * 다른 사진 라우트와 달리 **주소를 백엔드에 저장하지 않는다**. 나눔은 여러 방에 올리면 방마다 글이
 * 생기고(D-3507) 글이 생기기 전에 사진이 먼저 필요해서, 화면이 받은 주소를 `POST · PATCH /sharings`의
 * `photoUrls`에 넣어 보낸다. 백엔드는 Blob 주소만 받는다(`ProfilePhoto.isUploaded`).
 *
 * `/api/v1/sharings/**`는 rewrite가 백엔드로 보내므로 경로를 그 밖에 둔다(`community-cover`와 같은 이유).
 * 한 장씩 받는 것은 Vercel 요청 본문 한도(4.5MB) 때문이다.
 *
 * ponytail: 글을 올리지 않고 나가거나 수정에서 뺀 사진의 Blob은 남는다. 저장 용량이 문제가 되면
 * 어느 글도 가리키지 않는 `sharings/` Blob을 치우는 작업을 둔다.
 */
export async function POST(req: NextRequest) {
  if (!xsrfOf(req)) return error(403, "다시 시도해 주세요.");

  let me: { id: number };
  try {
    const res = await fetch(`${BACKEND}/api/v1/me`, {
      headers: { cookie: req.headers.get("cookie") ?? "" },
      redirect: "manual",
      cache: "no-store",
    });
    if (!res.ok) return error(401, "로그인이 필요해요.");
    me = await res.json();
  } catch (e) {
    console.error("[sharing-photo] GET /me", e);
    return error(502, "서버에 연결하지 못했어요.");
  }

  const photo = await readPhoto(await req.formData().catch(() => null));
  if (typeof photo === "string") return error(400, photo);
  if (photo.size === 0) return error(400, "사진을 골라 주세요.");

  try {
    const blob = await put(`${PREFIX}sharings/${me.id}/photo.jpg`, photo, {
      access: "public",
      addRandomSuffix: true,
      contentType: photo.type,
    });
    return Response.json({ url: blob.url });
  } catch (e) {
    console.error("[sharing-photo] blob put", e);
    return error(502, "사진을 저장하지 못했어요.");
  }
}
