"use client";

import { useState } from "react";

/** Phone share sheet where there is one, otherwise copy the link. */
export function ShareInvite({ url, text }: { url: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: text, text, url });
        return;
      } catch {
        // cancelled: fall through to copy
      }
    }
    await navigator.clipboard?.writeText(url);
    setCopied(true);
  };
  return (
    <div className="mt-4 flex flex-col gap-2">
      <button type="button" onClick={share} className="btn-primary py-4 text-lg">
        Share my invite link
      </button>
      <p className="break-all text-xs text-ink-soft">{copied ? "✓ Link copied" : url}</p>
    </div>
  );
}
