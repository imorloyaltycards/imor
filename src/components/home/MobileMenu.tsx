"use client";

import Link from "next/link";
import { useState } from "react";
import { MIcon } from "@/components/MIcon";

/** Phone header: Sign in + menu button that opens the section links (Stitch Batch 9, smartphone). */
export function MobileMenu({ links }: { links: [string, string][] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex items-center gap-s-xs">
        <Link href="/portal/login" className="inline-flex min-h-[44px] items-center justify-center rounded-st px-s-md text-light-primary hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple">
          <span className="font-label text-label-md">Sign in</span>
        </Link>
        <button
          type="button"
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={open}
          aria-controls="mobile-nav-drawer"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-st border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple"
        >
          <MIcon name={open ? "close" : "menu"} size={22} />
        </button>
      </div>
      {open && (
        <nav id="mobile-nav-drawer" aria-label="Mobile navigation" className="absolute inset-x-0 top-full flex flex-col gap-s-xs border-y border-light-outline-variant bg-light-surface px-s-lg py-s-md">
          {links.map(([href, label]) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-[44px] items-center rounded-st px-s-sm font-label text-label-lg text-light-on-surface hover:bg-light-surface-container">
              {label}
            </a>
          ))}
          <Link href="/portal/login?new=1" className="mt-s-xs inline-flex min-h-[44px] w-full items-center justify-center rounded-st bg-light-primary px-s-xl py-s-sm font-label text-label-lg text-light-on-primary">
            Start your free trial
          </Link>
        </nav>
      )}
    </>
  );
}
