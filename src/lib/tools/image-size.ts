/** Width and height from the first bytes of a PNG, JPEG, GIF or WebP. Undefined for anything else, or when the start isn't enough. */
export function imageSize(b: Uint8Array): { width: number; height: number } | undefined {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const text = (at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
  const size = (width: number, height: number) => (width && height ? { width, height } : undefined);
  if (b.length < 30) return undefined;
  if (text(1, 3) === "PNG" && b[0] === 0x89) return size(v.getUint32(16), v.getUint32(20));
  if (text(0, 4) === "GIF8") return size(v.getUint16(6, true), v.getUint16(8, true));
  if (text(0, 4) === "RIFF" && text(8, 4) === "WEBP") {
    const kind = text(12, 4);
    if (kind === "VP8X") return size(1 + b[24] + (b[25] << 8) + (b[26] << 16), 1 + b[27] + (b[28] << 8) + (b[29] << 16));
    if (kind === "VP8 ") return size(v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff);
    if (kind === "VP8L") return size(1 + (v.getUint16(21, true) & 0x3fff), 1 + ((v.getUint32(21, true) >> 14) & 0x3fff));
    return undefined;
  }
  if (b[0] !== 0xff || b[1] !== 0xd8) return undefined;
  // JPEG: hop from segment to segment until the one that holds the size.
  for (let at = 2; at + 9 < b.length; ) {
    if (b[at] !== 0xff) return undefined;
    const marker = b[at + 1];
    if (marker === 0xff) { at += 1; continue; } // padding
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return size(v.getUint16(at + 7), v.getUint16(at + 5));
    const length = v.getUint16(at + 2);
    if (length < 2) return undefined;
    at += 2 + length;
  }
  return undefined;
}
