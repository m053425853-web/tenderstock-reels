"use client";
import { db } from "./supabase";

export const MAX_BYTES = 50 * 1024 * 1024;

export async function compress(file: File, max = 1600): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const encode = (type: string) => new Promise<Blob | null>((r) => c.toBlob(r, type, 0.82));
  let blob = await encode("image/webp");
  if (blob?.type !== "image/webp") blob = await encode("image/jpeg"); // Safari cannot write WebP and would return a large PNG
  if (!blob) throw new Error("image encoding failed");
  return blob;
}

export async function upload(blob: Blob, userId: string): Promise<string> {
  const type = blob.type.split(";")[0];
  const ext = ({ "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg", "video/mp4": "mp4", "video/webm": "webm" } as Record<string, string>)[type];
  if (!ext) throw new Error("unsupported file type");
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await db().storage.from("listing-media").upload(path, blob, { contentType: type, cacheControl: "31536000" });
  if (error) throw error;
  return db().storage.from("listing-media").getPublicUrl(path).data.publicUrl;
}
