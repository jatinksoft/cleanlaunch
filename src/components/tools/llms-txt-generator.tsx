"use client";

import { useState } from "react";
import { toWebUrl } from "@/lib/tools/checks";
import { buildLlmsTxt } from "@/lib/tools/generators";
import { Output } from "./output";
import { Result } from "./result";
import { AddRow, Row, useRows } from "./rows";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

export default function LlmsTxtGenerator() {
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [details, setDetails] = useState("");
  const links = useRows({ title: "", url: "", note: "" });

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <TextField label="Product name" value={name} onChange={setName} placeholder="Acme" />
        <TextField label="One-sentence summary" value={summary} onChange={setSummary} placeholder="Acme sends invoices and follows up on late payments for freelancers." rows={2} />
        <TextField label="More details (optional)" value={details} onChange={setDetails} placeholder="Who it is for, what it costs, what it does not do." rows={3} />
        {links.rows.map((r, i) => (
          <Row key={r.id} title={`Page ${i + 1}`} onRemove={links.rows.length > 1 ? () => links.remove(r.id) : undefined}>
            <div className={styles.two}>
              <TextField label="Page name" value={r.value.title} onChange={(title) => links.update(r.id, { title })} placeholder="Pricing" />
              <TextField label="Address" value={r.value.url} onChange={(url) => links.update(r.id, { url })} placeholder="https://acme.com/pricing" inputMode="url" />
            </div>
            <TextField label="What is on it" value={r.value.note} onChange={(note) => links.update(r.id, { note })} placeholder="Plans and what each one includes" />
          </Row>
        ))}
        <AddRow onClick={links.add} disabled={links.full}>Add a page</AddRow>
      </div>
      <Result>
        <Output title="llms.txt" fileName="llms.txt" text={buildLlmsTxt({ name, summary, details, links: links.values.map((l) => ({ ...l, url: toWebUrl(l.url)?.toString() ?? "" })) })} />
      </Result>
    </>
  );
}
