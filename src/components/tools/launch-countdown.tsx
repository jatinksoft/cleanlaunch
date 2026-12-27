"use client";

import { useEffect, useId, useState } from "react";
import { Output } from "./output";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const pad = (n: number) => String(n).padStart(2, "0");

export default function LaunchCountdown() {
  const id = useId();
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [now, setNow] = useState(0);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearTimeout(first); clearInterval(tick); };
  }, []);

  const target = when ? new Date(when) : null;
  const valid = target && !Number.isNaN(target.getTime());
  const diff = valid && now ? target.getTime() - now : null;
  const left = diff === null ? 0 : Math.max(0, Math.floor(diff / 1000));
  const parts = [["Days", Math.floor(left / 86400)], ["Hours", Math.floor((left % 86400) / 3600)], ["Minutes", Math.floor((left % 3600) / 60)], ["Seconds", left % 60]] as const;
  const name = title.trim() || "launch";

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="What is launching?" value={title} onChange={setTitle} placeholder="Acme" />
        <div className="field">
          <label htmlFor={id}>Launch date and time</label>
          <input id={id} className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          <small>In your own time zone.</small>
        </div>
      </div>
      <Result>
        {valid && diff !== null ? (
          <>
            <section className={`panel ${styles.form}`} aria-label="Countdown">
              <h2 style={{ fontSize: "var(--text-xl)", fontWeight: 800 }}>{diff <= 0 ? `${name} is live` : `Until ${name} launches`}</h2>
              <dl className={styles.stats}>
                {parts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd style={{ fontSize: "var(--text-2xl)" }}>{pad(value)}</dd></div>)}
              </dl>
              <p className={styles.note}>{target.toLocaleString("en", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</p>
            </section>
            {diff > 0 && <Output title="Countdown post" text={`${parts[0][1]} ${parts[0][1] === 1 ? "day" : "days"} until ${name} launches. ${target.toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" })}. Follow along!`} />}
          </>
        ) : (
          <p className={`panel ${styles.empty}`}>Pick a date and time to start the countdown.</p>
        )}
      </Result>
    </>
  );
}
