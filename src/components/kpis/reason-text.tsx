"use client";

import { useState } from "react";

import { reasonPreview } from "@/server/lib/scoreReasons";

export function ReasonText({ reason }: { reason: string | null | undefined }) {
  const [open, setOpen] = useState(false);
  if (!reason) {
    return null;
  }
  const preview = reasonPreview(reason);
  if (!preview.truncated) {
    return <span>{reason}</span>;
  }
  return (
    <span>
      {open ? reason : preview.text}{" "}
      <button
        type="button"
        className="font-medium text-brand-text underline-offset-4 hover:underline"
        onClick={() => setOpen((current) => !current)}
      >
        {open ? "Show less" : "Read more"}
      </button>
    </span>
  );
}
