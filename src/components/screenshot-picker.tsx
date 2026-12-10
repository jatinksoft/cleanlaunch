"use client";

import { useId, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/image-compress";
import { Icon } from "@/components/icon";
import styles from "./screenshot-picker.module.css";

export const MAX_SCREENSHOTS = 6;
const BUCKET = "product-logos";
const MAX_BYTES = 1024 * 1024; // storage bucket limit

type Item = { key: string; preview: string; url?: string; path?: string; error?: string; saved?: boolean };

/**
 * Screenshots inside the submit form. Each image is compressed in the browser and uploaded
 * straight to Storage (the user's own folder, enforced by storage RLS), so the form itself
 * only carries URLs. Renders one hidden `screenshots` input per finished upload, in order.
 * `initial` = screenshots already saved on the product (edit form): removing or reordering them
 * only changes the form; the server applies it on save, so "Cancel" really cancels.
 */
export function ScreenshotPicker({ name = "screenshots", initial = [] }: { name?: string; initial?: string[] }) {
  const inputId = useId();
  const [items, setItems] = useState<Item[]>(() => initial.map((url) => ({ key: url, preview: url, url, saved: true })));
  const busy = items.some((i) => !i.url && !i.error);
  const room = MAX_SCREENSHOTS - items.filter((i) => !i.error).length;

  const update = (key: string, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  async function add(files: FileList | null) {
    if (!files?.length) return;
    const picked = Array.from(files).filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type)).slice(0, room);
    if (!picked.length) return;
    const supabase = createClient();
    const { data } = await supabase.auth.getSession(); // local read: no network round trip
    const uid = data.session?.user.id;
    const fresh = picked.map((f) => ({ key: crypto.randomUUID(), preview: URL.createObjectURL(f), file: f }));
    setItems((list) => [...list, ...fresh.map(({ key, preview }) => ({ key, preview }))]);

    // Upload in parallel; each tile updates on its own.
    await Promise.all(
      fresh.map(async ({ key, file }) => {
        if (!uid) return update(key, { error: "Please sign in again" });
        const small = await compressImage(file);
        if (small.size > MAX_BYTES) return update(key, { error: "Too large (max 1 MB after compression)" });
        const ext = small.type === "image/webp" ? "webp" : small.type === "image/png" ? "png" : "jpg";
        const path = `${uid}/media/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from(BUCKET).upload(path, small, { contentType: small.type, cacheControl: "31536000", upsert: false });
        if (error) return update(key, { error: "Upload failed" });
        update(key, { path, url: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl });
      }),
    );
  }

  function remove(item: Item) {
    setItems((list) => list.filter((i) => i.key !== item.key));
    if (item.saved) return; // deleted by the server when the form is saved
    URL.revokeObjectURL(item.preview);
    if (item.path) void createClient().storage.from(BUCKET).remove([item.path]); // tidy up: it was never attached
  }

  function move(index: number, dir: -1 | 1) {
    setItems((list) => {
      const next = [...list];
      const j = index + dir;
      if (j < 0 || j >= next.length) return list;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
  }

  return (
    <div className={styles.wrap}>
      <input type="hidden" name={`${name}_sync`} value="1" />
      <ul className={styles.grid} aria-live="polite">
        {items.map((item, i) => (
          <li key={item.key} className={styles.tile} data-state={item.error ? "error" : item.url ? "done" : "uploading"}>
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
            <img src={item.preview} alt={`Screenshot ${i + 1}`} />
            {!item.url && !item.error && <span className={styles.overlay}><span className={styles.spinner} aria-hidden="true" />Uploading…</span>}
            {item.error && <span className={styles.overlay} role="alert"><Icon name="alert" size={16} />{item.error}</span>}
            {i === 0 && item.url && <span className={styles.cover}>Cover</span>}
            <span className={styles.tools}>
              {i > 0 && <button type="button" onClick={() => move(i, -1)} aria-label="Move left"><Icon name="arrowLeft" size={14} /></button>}
              {i < items.length - 1 && <button type="button" onClick={() => move(i, 1)} aria-label="Move right"><Icon name="arrowRight" size={14} /></button>}
              <button type="button" onClick={() => remove(item)} aria-label="Remove screenshot"><Icon name="trash" size={14} /></button>
            </span>
            {item.url && <input type="hidden" name={name} value={item.url} />}
          </li>
        ))}
        {room > 0 && (
          <li>
            <input
              id={inputId}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="sr-only"
              onChange={(e) => {
                void add(e.target.files);
                e.target.value = "";
              }}
            />
            <label htmlFor={inputId} className={styles.add}>
              <Icon name="upload" size={20} />
              <strong>{items.length ? "Add more" : "Add screenshots"}</strong>
              <small>PNG, JPG or WebP · up to {room} more</small>
            </label>
          </li>
        )}
      </ul>
      <small className="muted">
        {busy ? "Uploading… you can keep filling the form." : "The first screenshot is the cover. Images are optimised automatically (16:10 works best)."}
      </small>
    </div>
  );
}
