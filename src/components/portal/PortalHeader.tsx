"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MIcon } from "@/components/MIcon";
import { HelpDrawer } from "./HelpDrawer";

/** Merchant portal header from the approved Stitch screens: desktop nav + More menu, tablet nav + More bar, phone menu drawer. */
const MAIN = [
  { href: "/portal", label: "Home" },
  { href: "/portal/card", label: "My card" },
  { href: "/portal/staff", label: "Staff & Devices" },
  { href: "/portal/customers", label: "Customers" },
  { href: "/portal/winback", label: "We miss you" },
  { href: "/portal/rewards", label: "Rewards" },
];
const MORE = [
  { href: "/portal/report", label: "Reports", icon: "bar_chart" },
  { href: "/portal/subscription", label: "Subscription", icon: "credit_card" },
  { href: "/portal/settings", label: "Settings", icon: "settings" },
];

export function PortalHeader({ ownerFirstName, isAdmin, logout }: { ownerFirstName?: string; isAdmin: boolean; logout: () => Promise<void> }) {
  const path = usePathname();
  const on = (href: string) => (href === "/portal" ? path === "/portal" : path.startsWith(href));
  const [more, setMore] = useState(false);
  const [tabletMore, setTabletMore] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [help, setHelp] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  // Close menus on navigation and on outside click / Escape.
  useEffect(() => {
    const t = setTimeout(() => {
      setMore(false);
      setTabletMore(false);
      setDrawer(false);
    }, 0);
    return () => clearTimeout(t);
  }, [path]);
  useEffect(() => {
    if (!more) return;
    const click = (e: MouseEvent) => !moreRef.current?.contains(e.target as Node) && setMore(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setMore(false);
    document.addEventListener("click", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("click", click);
      document.removeEventListener("keydown", key);
    };
  }, [more]);

  const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple";
  const navLink = (active: boolean, small = false) =>
    `rounded-st font-label ${small ? "px-s-sm py-s-xs text-label-sm" : "px-s-md py-s-sm text-label-md"} ${
      active ? "bg-light-surface-container text-light-on-primary-container" : "text-light-on-surface-variant hover:bg-light-background hover:text-light-on-surface"
    } ${focus}`;
  const extra = (cls: string) => (
    <>
      {isAdmin && (
        <Link href="/admin" className={cls}>
          Admin
        </Link>
      )}
      <form action={logout} className="contents">
        <button className={`${cls} cursor-pointer text-left`}>Log out</button>
      </form>
    </>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-light-outline-variant bg-light-surface">
      <div className="mx-auto flex items-center justify-between gap-s-sm px-s-lg py-s-sm sm:max-w-[768px] sm:flex-wrap sm:gap-s-md sm:px-s-xl lg:max-w-[1200px]">
        <div className="flex min-w-0 items-center gap-s-md lg:gap-s-lg">
          <Link href="/portal" aria-label="iMor Merchant Home" className={`inline-flex shrink-0 items-center rounded-st-sm ${focus}`}>
            <Image src="/brand/imor-logo-transparent.png" alt="iMor Digital Loyalty Cards" width={300} height={130} priority className="h-[40px] w-auto lg:h-[46px]" />
          </Link>

          {/* Desktop */}
          <nav aria-label="Merchant navigation" className="hidden flex-wrap items-center gap-s-xs lg:flex">
            {MAIN.map((l) => (
              <Link key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined} className={navLink(on(l.href))}>
                {l.label}
              </Link>
            ))}
            <div className="relative" ref={moreRef}>
              <button
                type="button"
                aria-expanded={more}
                aria-controls="more-nav-menu"
                onClick={() => setMore((v) => !v)}
                className={`inline-flex cursor-pointer items-center gap-s-xs ${navLink(MORE.some((m) => on(m.href)))}`}
              >
                <span>More</span>
                <MIcon name="expand_more" size={18} />
              </button>
              {more && (
                <div id="more-nav-menu" className="absolute left-0 z-40 mt-s-xs w-[180px] rounded-st-md border border-light-outline-variant bg-light-surface py-s-xs shadow-md">
                  {MORE.map((m) => (
                    <Link key={m.href} href={m.href} className="flex items-center gap-s-sm px-s-md py-s-sm font-label text-label-md text-light-on-surface hover:bg-light-background">
                      <MIcon name={m.icon} size={18} className="text-light-on-surface-variant" />
                      <span>{m.label}</span>
                    </Link>
                  ))}
                  <div className="my-s-xs border-t border-light-outline-variant" />
                  {extra("flex w-full items-center gap-s-sm px-s-md py-s-sm font-label text-label-md text-light-on-surface-variant hover:bg-light-background")}
                </div>
              )}
            </div>
          </nav>

          {/* Tablet */}
          <nav aria-label="Merchant navigation" className="hidden flex-wrap items-center gap-s-xs sm:flex lg:hidden">
            {MAIN.slice(0, 4).map((l) => (
              <Link key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined} className={navLink(on(l.href), true)}>
                {l.label}
              </Link>
            ))}
            <button
              type="button"
              aria-expanded={tabletMore}
              aria-controls="tablet-more-bar"
              onClick={() => setTabletMore((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-s-xs ${navLink([...MAIN.slice(4), ...MORE].some((m) => on(m.href)), true)}`}
            >
              <span>More</span>
              <MIcon name="expand_more" size={16} />
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-s-xs sm:gap-s-sm">
          <button
            type="button"
            aria-label="Help"
            aria-expanded={help}
            onClick={() => setHelp((v) => !v)}
            className={`inline-flex h-[40px] w-[40px] cursor-pointer items-center justify-center gap-s-xs rounded-st border border-light-outline-variant bg-light-surface font-label text-label-sm text-light-on-surface hover:border-light-primary sm:w-auto sm:px-s-md lg:text-label-md ${focus}`}
          >
            <MIcon name="help" size={18} className="text-light-primary" />
            <span className="hidden sm:inline">Help</span>
          </button>
          <Link
            href="/staff"
            className={`hidden min-h-[40px] items-center gap-s-xs rounded-st bg-light-primary px-s-md py-s-xs font-label text-label-sm text-light-on-primary hover:bg-light-primary-hover sm:inline-flex lg:px-s-lg lg:text-label-md ${focus}`}
          >
            <MIcon name="qr_code_scanner" size={18} />
            <span className="lg:hidden">Scan</span>
            <span className="hidden lg:inline">Scan customer card</span>
          </Link>
          <button
            type="button"
            aria-label={drawer ? "Close menu" : "Open menu"}
            aria-expanded={drawer}
            aria-controls="mobile-nav-drawer"
            onClick={() => setDrawer((v) => !v)}
            className={`flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-st border border-light-outline-variant bg-light-surface text-light-on-surface sm:hidden ${focus}`}
          >
            <MIcon name={drawer ? "close" : "menu"} size={22} />
          </button>
        </div>
      </div>

      {tabletMore && (
        <div id="tablet-more-bar" className="mx-auto hidden max-w-[768px] flex-wrap items-center gap-s-md border-t border-light-outline-variant bg-light-background px-s-xl py-s-sm sm:flex lg:hidden">
          {[...MAIN.slice(4), ...MORE].map((m) => (
            <Link key={m.href} href={m.href} aria-current={on(m.href) ? "page" : undefined} className={`font-label text-label-sm hover:text-light-primary ${on(m.href) ? "text-light-primary" : "text-light-on-surface"}`}>
              {m.label}
            </Link>
          ))}
          {extra("font-label text-label-sm text-light-on-surface-variant hover:text-light-primary")}
        </div>
      )}

      {drawer && (
        <nav id="mobile-nav-drawer" aria-label="Mobile merchant navigation" className="flex flex-col gap-s-xs border-t border-light-outline-variant bg-light-surface px-s-lg py-s-md sm:hidden">
          <Link href="/staff" className="mb-s-xs inline-flex min-h-[44px] items-center justify-center gap-s-xs rounded-st bg-light-primary px-s-md font-label text-label-md text-light-on-primary">
            <MIcon name="qr_code_scanner" size={18} />
            Scan customer card
          </Link>
          {[...MAIN, ...MORE].map((m) => (
            <Link
              key={m.href}
              href={m.href}
              aria-current={on(m.href) ? "page" : undefined}
              className={`rounded-st px-s-md py-s-sm font-label text-label-md ${on(m.href) ? "bg-light-surface-container text-light-on-primary-container" : "text-light-on-surface"}`}
            >
              {m.label}
            </Link>
          ))}
          <div className="my-s-xs border-t border-light-outline-variant" />
          {extra("rounded-st px-s-md py-s-sm font-label text-label-md text-light-on-surface-variant")}
        </nav>
      )}

      <HelpDrawer open={help} onClose={() => setHelp(false)} firstName={ownerFirstName} />
    </header>
  );
}
