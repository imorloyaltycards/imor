"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MIcon } from "@/components/MIcon";
import { SUPPORT_EMAIL } from "@/lib/support";


/**
 * "iMor Help & Support" panel from the Stitch dashboard. Live chat isn't built yet, so "Send" opens an email to
 * iMor support with the question filled in (nothing is sent without the owner pressing Send in their email app).
 */
export function HelpDrawer({ open, onClose, firstName }: { open: boolean; onClose: () => void; firstName?: string }) {
  const [q, setQ] = useState("");
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <aside
      aria-label="iMor Support"
      className="fixed inset-x-s-md bottom-s-md z-50 flex flex-col overflow-hidden rounded-st-lg border border-light-outline-variant bg-light-surface shadow-xl sm:inset-x-auto sm:right-s-lg sm:bottom-s-lg sm:w-[360px]"
    >
      <div className="flex items-center justify-between bg-deep-plum px-s-lg py-s-md text-white">
        <div className="flex items-center gap-s-sm">
          <MIcon name="support_agent" size={20} />
          <span className="font-title text-title-md">iMor Help &amp; Support</span>
        </div>
        <button type="button" aria-label="Close help" onClick={onClose} className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-st hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-soft-lavender">
          <MIcon name="close" size={20} />
        </button>
      </div>
      <div className="flex flex-col gap-s-xs border-b border-light-outline-variant bg-light-background p-s-md">
        <span className="font-label text-label-sm text-light-on-surface-variant">Quick help</span>
        <Link href="/portal/poster" className="font-label text-label-md text-light-primary hover:underline">
          How to print and place your QR poster
        </Link>
        <Link href="/portal/staff" className="font-label text-label-md text-light-primary hover:underline">
          Setting up a shared counter tablet
        </Link>
      </div>
      <div className="flex flex-col gap-s-sm p-s-md">
        <div className="flex flex-col gap-s-xs rounded-st-md bg-light-surface-container p-s-sm">
          <p className="font-body text-body-sm text-light-on-primary-container">
            Hi{firstName ? ` ${firstName}` : ""}, we&apos;re here if you need a hand with your card or scanner. Write your question below and
            we&apos;ll reply by email.
          </p>
        </div>
      </div>
      <form
        className="flex items-center gap-s-sm border-t border-light-outline-variant p-s-md"
        onSubmit={(e) => {
          e.preventDefault();
          const body = q.trim();
          window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("iMor help")}&body=${encodeURIComponent(body)}`;
        }}
      >
        <label htmlFor="help-input" className="sr-only">
          Your question
        </label>
        <input
          id="help-input"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ask us anything..."
          className="min-h-[40px] flex-1 rounded-st border border-light-outline bg-light-surface px-s-md font-body text-body-sm focus:border-light-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple"
        />
        <button type="submit" className="min-h-[40px] cursor-pointer rounded-st bg-light-primary px-s-md font-label text-label-md text-light-on-primary hover:bg-light-primary-hover">
          Send
        </button>
      </form>
    </aside>
  );
}
