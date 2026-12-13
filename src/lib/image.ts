/** 업로드 전에 브라우저에서 사진을 줄이고 WebP(미지원 브라우저는 JPEG)로 변환한다. */

export interface ResizedImage {
  blob: Blob;
  width: number;
  height: number;
  ext: "webp" | "jpg";
}

const MAX_SIDE = 1200;
const QUALITY = 0.82;

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

export async function resizeImage(file: File): Promise<ResizedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("이미지를 처리할 수 없는 브라우저입니다.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  // 일부 Safari 는 WebP 인코딩을 지원하지 않아 PNG 를 돌려준다 → JPEG 로 대체
  const webp = await toBlob(canvas, "image/webp");
  if (webp?.type === "image/webp") return { blob: webp, width, height, ext: "webp" };

  const jpeg = await toBlob(canvas, "image/jpeg");
  if (!jpeg) throw new Error("이미지 변환에 실패했습니다.");
  return { blob: jpeg, width, height, ext: "jpg" };
}
