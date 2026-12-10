"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { setAvatar } from "@/app/settings/actions";
import { MakerAvatar } from "@/components/maker-avatar";
import { Icon } from "@/components/icon";
import styles from "./avatar-field.module.css";

const SIZE = 512; // stored square; displayed at 24-96px, sharp on 3x screens
const MAX_INPUT = 15 * 1024 * 1024;

/** Center-crops to a square and re-encodes as WebP in the browser (~20-60 KB). */
async function squareWebp(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const out = Math.min(SIZE, side);
  const canvas = document.createElement("canvas");
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, out, out);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
  if (!blob) throw new Error("encode");
  return blob;
}

/**
 * Profile photo: pick, crop, upload straight to Storage, then save. Takes effect immediately,
 * independent of the rest of the profile form.
 */
export function AvatarField({ name, initial }: { name: string; initial: string | null }) {
  const inputId = useId();
  const router = useRouter();
  const [src, setSrc] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [, startTransition] = useTransition();

  async function upload(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return setMsg({ tone: "error", text: "Use a PNG, JPG or WebP image." });
    if (file.size > MAX_INPUT) return setMsg({ tone: "error", text: "That image is too large (max 15 MB)." });
    setBusy(true);
    setMsg(null);
    const preview = URL.createObjectURL(file);
    setSrc(preview);
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getSession(); // local read, no round trip
      const uid = data.session?.user.id;
      if (!uid) throw new Error("Please sign in again.");
      const blob = await squareWebp(file);
      const path = `${uid}/avatar/${crypto.randomUUID()}.webp`;
      const { error } = await supabase.storage.from("product-logos").upload(path, blob, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
      if (error) throw new Error("Upload failed. Please try again.");
      const url = supabase.storage.from("product-logos").getPublicUrl(path).data.publicUrl;
      const res = await setAvatar(url);
      if (!res.ok) {
        void supabase.storage.from("product-logos").remove([path]);
        throw new Error(res.error ?? "Could not save your photo.");
      }
      setSrc(url);
      setMsg({ tone: "ok", text: "Photo updated" });
      startTransition(() => router.refresh());
    } catch (e) {
      setSrc(initial);
      setMsg({ tone: "error", text: e instanceof Error && e.message.length < 80 ? e.message : "Could not update your photo." });
    } finally {
      URL.revokeObjectURL(preview);
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setMsg(null);
    const res = await setAvatar(null);
    setBusy(false);
    if (!res.ok) return setMsg({ tone: "error", text: res.error ?? "Could not remove your photo." });
    setSrc(null);
    setMsg({ tone: "ok", text: "Photo removed" });
    startTransition(() => router.refresh());
  }

  return (
    <div className={styles.row}>
      <div className={styles.photo} data-busy={busy || undefined}>
        <MakerAvatar name={name} src={src} size={72} />
        {busy && <span className={styles.spinner} aria-hidden="true" />}
      </div>
      <div className={styles.body}>
        <strong>Profile photo</strong>
        <small className="muted">Square works best. We crop and optimise it for you.</small>
        <div className={styles.actions}>
          <input
            id={inputId}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <label htmlFor={inputId} className="btn btn-ghost btn-sm" aria-disabled={busy || undefined}>
            <Icon name="upload" size={14} />{src ? "Change photo" : "Upload photo"}
          </label>
          {src && !busy && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void remove()}>
              <Icon name="trash" size={14} />Remove
            </button>
          )}
        </div>
        <span aria-live="polite" className={styles.status} data-tone={msg?.tone}>{msg?.text}</span>
      </div>
    </div>
  );
}
