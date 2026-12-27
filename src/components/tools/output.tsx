"use client";

import { CopyButton } from "@/components/copy-button";
import { Icon } from "@/components/icon";
import styles from "./tools.module.css";

/** Generated text with copy and, when it is a file, download. */
export function Output({ title, text, fileName, large }: { title: string; text: string; fileName?: string; /** For a short result that people read. */ large?: boolean }) {
  function download(name: string) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section className={`panel ${styles.output}`} aria-label={title}>
      <header>
        <h2>{title}</h2>
        <div>
          {fileName && <button type="button" className="btn btn-ghost btn-sm" onClick={() => download(fileName)}><Icon name="upload" size={14} style={{ rotate: "180deg" }} />Download</button>}
          <CopyButton text={text} />
        </div>
      </header>
      <pre tabIndex={0} data-large={large || undefined}><code>{text}</code></pre>
    </section>
  );
}
