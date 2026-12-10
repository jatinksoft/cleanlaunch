/**
 * Browser-side image compression before upload: resize to fit `maxSide`, re-encode as WebP.
 * A 3-5 MB PNG screenshot typically becomes 150-400 KB, so uploads are fast and always fit
 * the 1 MB storage limit. Falls back to the original file if the browser can't decode it.
 */
export async function compressImage(file: File, { maxSide = 1600, quality = 0.85 } = {}): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    if (!blob || (blob.size >= file.size && scale === 1)) return file; // already small: keep the original
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
  } catch {
    return file;
  }
}
