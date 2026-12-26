/**
 * Looks for the marks AI tools leave inside a file: Content Credentials (C2PA), the IPTC "digital source
 * type", and generator settings. Runs in the browser on the file's own bytes; nothing is uploaded.
 * It reads what a file says about itself. It cannot tell from the picture alone, and marks can be removed.
 */

export type AiVerdict = "made" | "edited" | "named" | "captured" | "credentials" | "none";
export type AiMarks = { verdict: AiVerdict; credentials: boolean; tool?: string; evidence: string[] };

const latin = new TextDecoder("latin1");
const ascii = (b: Uint8Array, from: number, length: number) => latin.decode(b.subarray(from, from + length));

/** Metadata parts of a JPEG, PNG or WebP, without the picture data. Null for any other format. */
function metadataOf(b: Uint8Array): string | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const parts: string[] = [];

  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 4 <= b.length && b[i] === 0xff; ) {
      const marker = b[i + 1];
      if (marker === 0xff) { i += 1; continue; } // fill byte
      if (marker === 0xda || marker === 0xd9) break; // picture data starts, or end of file
      const length = view.getUint16(i + 2);
      if (length < 2) break;
      const from = i + 4;
      const to = Math.min(i + 2 + length, b.length);
      if (marker === 0xfe || (marker >= 0xe0 && marker <= 0xef)) {
        // Content Credentials are split over APP11 segments; drop the repeated 16-byte header so no word is cut in two.
        const continued = marker === 0xeb && to - from > 16 && ascii(b, from, 2) === "JP" && view.getUint32(from + 4) > 1;
        parts.push(continued ? "" : "\n", latin.decode(b.subarray(continued ? from + 16 : from, to)));
      }
      i += 2 + length;
    }
    return parts.join("");
  }
  if (b.length > 8 && b[0] === 0x89 && ascii(b, 1, 3) === "PNG") {
    for (let i = 8; i + 8 <= b.length; ) {
      const length = view.getUint32(i);
      const type = ascii(b, i + 4, 4);
      if (type !== "IDAT" && type !== "fdAT") parts.push(latin.decode(b.subarray(i + 8, Math.min(i + 8 + length, b.length))));
      i += 12 + length;
    }
    return parts.join("\n");
  }
  if (b.length > 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") {
    for (let i = 12; i + 8 <= b.length; ) {
      const length = view.getUint32(i + 4, true);
      if (!/^(VP8.|ALPH|ANMF)$/.test(ascii(b, i, 4))) parts.push(latin.decode(b.subarray(i + 8, Math.min(i + 8 + length, b.length))));
      i += 8 + length + (length % 2);
    }
    return parts.join("\n");
  }
  return null;
}

/** Names worth reporting when they appear in metadata. Not used on whole files, where a text may simply mention them. */
const TOOLS = /Midjourney|DALL[·. -]?E|Adobe Firefly|Stable Diffusion|ComfyUI|NovelAI|InvokeAI|Leonardo\.Ai|Ideogram|Black Forest Labs|ChatGPT|GPT-4o|OpenAI|Made with Google AI|Google Generative AI|Runway(?:ML)?\b/i;

export function readAiMarks(bytes: Uint8Array): AiMarks {
  const metadata = metadataOf(bytes);
  // Some EXIF text is UTF-16: without its zero bytes it reads like plain text.
  const text = (metadata ?? latin.decode(bytes)).replaceAll("\0", "");
  const evidence: string[] = [];

  const credentials = text.includes("jumb") && text.includes("c2pa");
  if (credentials) evidence.push("Content Credentials (C2PA) are attached.");

  const declared = (name: string) => new RegExp(`digitalsourcetype/${name}`, "i").test(text);
  const edited = declared("compositeWithTrainedAlgorithmicMedia") || declared("compositeSynthetic");
  const made = declared("trainedAlgorithmicMedia");
  const captured = declared("digitalCapture") || declared("computationalCapture");
  if (edited) evidence.push("Its source type says: combined with AI-made content.");
  if (made) evidence.push(edited ? "Part of it is declared as made by a trained AI model." : "Its source type says: made by a trained AI model.");
  if (captured) evidence.push("Its source type says: taken with a camera.");

  const settings = metadata !== null && (/Steps: \d+, Sampler: /.test(text) || /"class_type"\s*:/.test(text));
  if (settings) evidence.push("Image generator settings (prompt, steps, sampler or workflow) are stored in it.");
  const tool = metadata === null ? undefined : TOOLS.exec(text)?.[0];
  if (tool) evidence.push(`Its metadata names ${tool}.`);

  const verdict: AiVerdict = edited ? "edited" : made || settings ? "made" : tool ? "named" : captured ? "captured" : credentials ? "credentials" : "none";
  return { verdict, credentials, tool, evidence };
}
