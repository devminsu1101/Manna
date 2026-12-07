const toJpeg =(canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", quality),
  );

/**
 * 자르지 않고 긴 변을 `max`px로 줄인 JPEG — 나눔 사진용. 원래 더 작으면 키우지 않는다.
 * 업로드 한도(1MB, `lib/blob.ts`)를 넘으면 화질을 낮춰 다시 만든다.
 */
export async function fitImage(file: File, max = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let blob = await toJpeg(canvas, 0.85);
  for (const quality of [0.7, 0.5]) {
    if (blob.size <= 1024 * 1024) break;
    blob = await toJpeg(canvas, quality);
  }
  return blob;
}

/**
 * 올리기 전에 브라우저에서 사진을 줄인다 — 휴대폰 사진(수 MB)을 그대로 올리지 않는다(D-3618).
 * 가운데를 `width:height` 비율로 잘라 그 크기의 JPEG로 만든다. 브라우저가 못 읽는 형식이면
 * createImageBitmap이 던진다.
 */
export async function shrinkImage(file: File, width: number, height: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(bitmap.width / width, bitmap.height / height);
  const sw = width * scale;
  const sh = height * scale;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas
    .getContext("2d")!
    .drawImage(bitmap, (bitmap.width - sw) / 2, (bitmap.height - sh) / 2, sw, sh, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", 0.85),
  );
}
