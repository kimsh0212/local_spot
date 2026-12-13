import type { SupabaseClient } from "@supabase/supabase-js";
import type { ResizedImage } from "./image";

const BUCKET = "place-photos";

export interface UploadedPhoto {
  path: string;
  width: number;
  height: number;
}

/** 브라우저에서 Storage 에 사진 업로드. 하나라도 실패하면 올린 것을 지우고 오류를 던진다 */
export async function uploadPhotos(
  supabase: SupabaseClient,
  userId: string,
  images: ResizedImage[],
): Promise<UploadedPhoto[]> {
  const uploaded: UploadedPhoto[] = [];
  try {
    for (const image of images) {
      const path = `${userId}/${crypto.randomUUID()}.${image.ext}`;
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, image.blob, { contentType: image.blob.type, upsert: false });
      if (error) throw new Error("사진 업로드에 실패했어요.");
      uploaded.push({ path, width: image.width, height: image.height });
    }
    return uploaded;
  } catch (e) {
    await removeUploads(supabase, uploaded);
    throw e;
  }
}

export async function removeUploads(supabase: SupabaseClient, photos: UploadedPhoto[]) {
  if (photos.length) await supabase.storage.from(BUCKET).remove(photos.map((p) => p.path));
}
