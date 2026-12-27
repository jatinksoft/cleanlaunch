"use client";

import { useMemo, useState } from "react";
import { Output } from "./output";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const STOP = new Set("the and for are but not you your with from that this have has was were will can our their they them its into about more than just what when where who why how all any one out get use using make made".split(" "));
const MAKER = ["buildinpublic", "startup", "indiehackers", "launch", "saas", "productlaunch", "webdev", "ai"];
const PLATFORMS = { X: 3, LinkedIn: 5, Instagram: 15 } as const;
type Platform = keyof typeof PLATFORMS;

function keywords(text: string) {
  const counts = new Map<string, number>();
  for (const w of text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []) if (!STOP.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([w]) => w);
}

export default function HashtagGenerator() {
  const [text, setText] = useState("");
  const [platform, setPlatform] = useState<Platform>("LinkedIn");
  const words = useMemo(() => keywords(text), [text]);
  const n = PLATFORMS[platform];
  const tags = [...new Set([...words.slice(0, Math.ceil(n / 2)), ...MAKER])].slice(0, n).map((w) => `#${w}`);

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Your post or product description" value={text} onChange={setText} rows={5} placeholder="We built an invoicing app that chases late payments for freelancers." hint="Your most repeated words become hashtags. It stays in your browser." />
        <div className="field">
          <span className={styles.legend} id="tag-platform">Where will you post?</span>
          <div className="chip-row" role="group" aria-labelledby="tag-platform">
            {(Object.keys(PLATFORMS) as Platform[]).map((p) => <button key={p} type="button" className={`chip ${styles.chip}`} aria-pressed={platform === p} onClick={() => setPlatform(p)}>{p}</button>)}
          </div>
        </div>
      </div>
      <Result>
        {words.length ? (
          <>
            <Output title={`${tags.length} hashtags for ${platform}`} text={tags.join(" ")} />
            <p className={styles.note}>{platform === "X" ? "Two or three tags is plenty on X." : platform === "LinkedIn" ? "Three to five tags work best on LinkedIn." : "Instagram allows up to 30 tags. Fifteen or fewer keeps it tidy."} Check each tag before you post, because some are used for unrelated things.</p>
          </>
        ) : (
          <p className={`panel ${styles.empty}`}>Write a sentence or two to get hashtags.</p>
        )}
      </Result>
    </>
  );
}
