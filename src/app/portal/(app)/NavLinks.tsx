"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/portal", label: "Home", icon: "🏠" },
  { href: "/portal/card", label: "My card", icon: "🎨" },
  { href: "/portal/staff", label: "Staff & Devices", icon: "👥" },
  { href: "/portal/customers", label: "Customers", icon: "⭐" },
  { href: "/portal/winback", label: "We miss you", icon: "💌" },
  { href: "/portal/rewards", label: "Rewards", icon: "🎁" },
  { href: "/portal/settings", label: "Settings", icon: "⚙️" },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3 pb-2">
      {LINKS.map((l) => {
        const active = l.href === "/portal" ? path === "/portal" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 font-medium transition ${active ? "bg-violet text-white" : "text-ink-soft hover:bg-soft hover:text-violet"}`}
          >
            <span aria-hidden>{l.icon}</span>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
