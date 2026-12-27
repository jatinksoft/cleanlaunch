"use client";

import { buildFaqSchema } from "@/lib/tools/generators";
import { Output } from "./output";
import { Result } from "./result";
import { AddRow, Row, useRows } from "./rows";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

export default function FaqSchemaGenerator() {
  const faq = useRows({ q: "", a: "" });
  return (
    <>
      <div className={`panel ${styles.form}`}>
        {faq.rows.map((r, i) => (
          <Row key={r.id} title={`Question ${i + 1}`} onRemove={faq.rows.length > 1 ? () => faq.remove(r.id) : undefined}>
            <TextField label="Question" value={r.value.q} onChange={(q) => faq.update(r.id, { q })} placeholder="Is there a free plan?" />
            <TextField label="Answer" value={r.value.a} onChange={(a) => faq.update(r.id, { a })} placeholder="Yes. You can send five invoices a month for free." rows={3} />
          </Row>
        ))}
        <AddRow onClick={faq.add} disabled={faq.full}>Add a question</AddRow>
      </div>
      <Result>
        {faq.values.some((v) => v.q.trim() && v.a.trim()) ? (
          <Output title="FAQ schema" text={buildFaqSchema(faq.values)} />
        ) : (
          <p className={`panel ${styles.empty}`}>Write one question and its answer to get your code.</p>
        )}
      </Result>
    </>
  );
}
