"use client";

import { useId, useState } from "react";
import { Icon } from "@/components/icon";
import styles from "./tools.module.css";

const PLACES = [
  ["San Francisco", "America/Los_Angeles"],
  ["New York", "America/New_York"],
  ["London", "Europe/London"],
  ["Berlin", "Europe/Berlin"],
  ["Dubai", "Asia/Dubai"],
  ["India", "Asia/Kolkata"],
  ["Singapore", "Asia/Singapore"],
  ["Tokyo", "Asia/Tokyo"],
  ["Sydney", "Australia/Sydney"],
] as const;

export default function LaunchTimeConverter() {
  const id = useId();
  const [when, setWhen] = useState("");
  const date = when ? new Date(when) : null;
  const valid = date !== null && !Number.isNaN(date.getTime());

  const rows = valid
    ? PLACES.map(([city, zone]) => {
        const hour = Number(new Intl.DateTimeFormat("en", { hour: "numeric", hourCycle: "h23", timeZone: zone }).format(date));
        const text = new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: zone }).format(date);
        return { city, text, awake: hour >= 7 && hour < 23 };
      })
    : [];
  const utc = valid ? new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }).format(date) : "";

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <div className="field">
          <label htmlFor={id}>Launch time in your time zone</label>
          <input id={id} className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          <small>Your browser uses {Intl.DateTimeFormat().resolvedOptions().timeZone}.</small>
        </div>
      </div>
      {valid ? (
        <section className={`panel ${styles.limits}`} aria-label="Times around the world">
          <h2>{rows.filter((r) => r.awake).length} of {rows.length} places are awake</h2>
          <ul>
            {rows.map((r) => (
              <li key={r.city} data-status={r.awake ? "pass" : "fail"}>
                <Icon name={r.awake ? "checkCircle" : "xCircle"} size={18} label={r.awake ? "Awake" : "Asleep"} />
                <span>{r.city}</span>
                <small>{r.text}</small>
              </li>
            ))}
          </ul>
          <p className={styles.note}>In UTC: {utc}. Launchevo boards run Monday to Sunday in UTC. Awake means between 7 am and 11 pm.</p>
        </section>
      ) : (
        <p className={`panel ${styles.empty}`}>Pick a launch time to see it around the world.</p>
      )}
    </>
  );
}
