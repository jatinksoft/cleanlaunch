"use client";

import { useId, useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import type { CheckStatus } from "@/lib/tools/checks";
import { readAiMarks, type AiMarks, type AiVerdict } from "@/lib/tools/ai-marks";
import styles from "./tools.module.css";

const MAX_MB = 50;
const MAX_FILES = 20;

const VERDICTS: Record<AiVerdict, { title: string; text: string; icon: IconName; status?: CheckStatus }> = {
  made: { title: "Made with AI", text: "The file says so itself.", icon: "robot", status: "warn" },
  edited: { title: "Edited or combined with AI", text: "The file says AI-made content is part of it.", icon: "robot", status: "warn" },
  named: { title: "Probably AI", text: "An AI tool is named in its details, but the file doesn't declare how it was made.", icon: "robot", status: "warn" },
  captured: { title: "Declared as a camera photo", text: "We found no AI mark.", icon: "checkCircle", status: "pass" },
  credentials: { title: "Has credentials, no AI mark", text: "Its history is attached, and we found no mention of AI in it.", icon: "info" },
  none: { title: "No AI marks found", text: "This does not prove a person made it: many tools add no mark, and screenshots or chat apps remove it.", icon: "info" },
};

type Result = { name: string; marks?: AiMarks; error?: string };

async function inspect(file: File): Promise<Result> {
  if (file.size > MAX_MB * 1024 * 1024) return { name: file.name, error: `Larger than ${MAX_MB} MB.` };
  try {
    return { name: file.name, marks: readAiMarks(new Uint8Array(await file.arrayBuffer())) };
  } catch {
    return { name: file.name, error: "This file couldn't be read." };
  }
}

export default function AiFileChecker() {
  const id = useId();
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function check(list: FileList | null) {
    const files = [...(list ?? [])];
    if (!files.length || busy) return;
    setBusy(true);
    setNote(files.length > MAX_FILES ? `Checked the first ${MAX_FILES} of ${files.length} files.` : "");
    const next: Result[] = [];
    for (const file of files.slice(0, MAX_FILES)) next.push(await inspect(file)); // one at a time, to keep memory low
    setResults(next);
    setBusy(false);
  }

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <label
          htmlFor={id}
          className={styles.dropzone}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void check(e.dataTransfer.files);
          }}
        >
          <input id={id} type="file" multiple accept="image/*,video/*,audio/*,application/pdf" className="sr-only" disabled={busy} onChange={(e) => { void check(e.target.files).then(() => { e.target.value = ""; }); }} />
          <Icon name="upload" size={24} />
          <strong>{busy ? "Checking…" : "Choose files or drop them here"}</strong>
          <small>Images, video, audio or PDF, up to {MAX_MB} MB each. They stay on your device.</small>
        </label>
        {note && <p className={styles.note}>{note}</p>}
      </div>

      <div role="status">
        {results.length > 0 && (
          <section className={`panel ${styles.group}`} aria-label="Result">
            <h2>Result</h2>
            <ul>
              {results.map((r, i) => {
                const v = r.marks && VERDICTS[r.marks.verdict];
                return (
                  <li key={i} data-status={r.error ? "fail" : v?.status}>
                    <Icon name={v?.icon ?? "alert"} size={20} />
                    <div className="ugc">
                      <strong>{v?.title ?? "Not checked"}</strong>
                      <p className="muted">{r.name}</p>
                      <p>{r.error ?? v?.text}</p>
                      {r.marks?.evidence.map((e) => <p key={e} className="muted">{e}</p>)}
                      {r.marks?.credentials && <p><a href="https://contentcredentials.org/verify" target="_blank" rel="noopener noreferrer nofollow" className={styles.textLink}>Check who signed it at Content Credentials</a></p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
