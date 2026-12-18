"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Premium: compare with the period before, or the same dates last year. */
export function CompareSelect({ value }: { value: "previous" | "last_year" }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  return (
    <label className="flex items-center gap-2 text-sm text-ink-soft">
      Compare with
      <select
        value={value}
        onChange={(e) => {
          const qs = new URLSearchParams(sp.toString());
          if (e.target.value === "previous") qs.delete("cmp");
          else qs.set("cmp", e.target.value);
          router.push(`${path}?${qs.toString()}`, { scroll: false });
        }}
        className="h-10 rounded-xl border-2 border-line bg-white px-2 text-sm font-medium text-ink"
      >
        <option value="previous">the period before</option>
        <option value="last_year">same dates last year</option>
      </select>
    </label>
  );
}
