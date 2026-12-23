"use client";

import { useState } from "react";
import { CampaignRunner } from "./campaign-runner";

/** "Resume" on an unfinished campaign (tab was closed mid-send): opens the runner in place. */
export function ResumeCampaign({ id, total, label = "Resume" }: { id: string; total: number; label?: string }) {
  const [open, setOpen] = useState(false);
  if (open) return <CampaignRunner id={id} total={total} />;
  return <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>{label}</button>;
}
