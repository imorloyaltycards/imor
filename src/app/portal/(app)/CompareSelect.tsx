"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Premium: compare with the period before, or the same dates last year. */
export function CompareSelect({ value, short = false }: { value: "previous" | "last_year"; short?: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  return (
    <label className="flex items-center gap-s-sm font-label text-label-sm text-light-on-surface-variant">
      {short ? "vs" : "Compare with"}
      <select
        value={value}
        onChange={(e) => {
          const qs = new URLSearchParams(sp.toString());
          if (e.target.value === "previous") qs.delete("cmp");
          else qs.set("cmp", e.target.value);
          router.push(`${path}?${qs.toString()}`, { scroll: false });
        }}
        className="min-h-[36px] cursor-pointer rounded-st border border-light-outline-variant bg-light-surface px-s-md py-s-xs font-label text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple"
      >
        <option value="previous">the period before</option>
        <option value="last_year">same dates last year</option>
      </select>
    </label>
  );
}
