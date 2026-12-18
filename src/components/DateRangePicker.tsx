"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { RANGE_KEYS, RANGE_LABEL, rangeText, type RangeKey } from "@/lib/date-range";

/**
 * The one date-range control used across iMor. A compact dropdown; "Custom date range" opens
 * From / To calendars with Apply and Reset. The choice lives in the URL (?range=…&from=…&to=…),
 * and every page re-reads it on the server, so filtering happens in the database.
 */
export function DateRangePicker({
  screen,
  value,
  today,
  fallback = "30d",
  label = "Reporting period",
}: {
  /** Remembers the owner's last choice for this screen */
  screen: string;
  value: { key: RangeKey; from: string; to: string; error?: string };
  today: string;
  fallback?: RangeKey;
  label?: string;
}) {
  const [loading, startLoading] = useTransition();
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [key, setKey] = useState<RangeKey>(value.key);
  const [from, setFrom] = useState(value.from);
  const [to, setTo] = useState(value.to);

  const go = (k: RangeKey, f?: string, t?: string) => {
    const qs = new URLSearchParams(sp.toString());
    qs.delete("page");
    qs.delete("from");
    qs.delete("to");
    qs.set("range", k);
    if (k === "custom" && f && t) {
      qs.set("from", f);
      qs.set("to", t);
    }
    // Remember this screen's period (a year), or forget it on Reset.
    document.cookie =
      k === fallback
        ? `ir_${screen}=; path=/; max-age=0; samesite=lax`
        : `ir_${screen}=${encodeURIComponent([k, f ?? "", t ?? ""].join("|"))}; path=/; max-age=31536000; samesite=lax`;
    const s = qs.toString();
    startLoading(() => router.push(s ? `${path}?${s}` : path, { scroll: false }));
  };

  const customReady = from && to && from <= to && to <= today;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2">
        <span className="sr-only">{label}</span>
        <select
          value={key}
          onChange={(e) => {
            const k = e.target.value as RangeKey;
            setKey(k);
            if (k !== "custom") go(k);
          }}
          className="h-10 rounded-xl border-2 border-line bg-white pl-3 pr-8 text-sm font-medium focus:border-violet focus:outline-none"
        >
          {RANGE_KEYS.map((k) => (
            <option key={k} value={k}>
              {RANGE_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
      {key === "custom" ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (customReady) go("custom", from, to);
          }}
        >
          <label className="flex flex-col text-xs text-ink-soft">
            From
            <input type="date" value={from} max={to || today} min="2020-01-01" onChange={(e) => setFrom(e.target.value)} className="h-10 rounded-xl border-2 border-line bg-white px-2 text-sm text-ink" required />
          </label>
          <label className="flex flex-col text-xs text-ink-soft">
            To
            <input type="date" value={to} min={from || "2020-01-01"} max={today} onChange={(e) => setTo(e.target.value)} className="h-10 rounded-xl border-2 border-line bg-white px-2 text-sm text-ink" required />
          </label>
          <button disabled={!customReady} className="h-10 rounded-xl bg-violet px-4 text-sm font-semibold text-white disabled:opacity-50">
            Apply
          </button>
          <button
            type="button"
            onClick={() => {
              setKey(fallback);
              go(fallback);
            }}
            className="h-10 rounded-xl px-3 text-sm text-ink-soft hover:bg-soft"
          >
            Reset
          </button>
        </form>
      ) : (
        <span className="text-sm text-ink-soft">{rangeText(value)}</span>
      )}
      {loading && (
        <span className="text-sm text-ink-soft" role="status">
          Loading…
        </span>
      )}
      {value.error && <span className="w-full text-sm text-bad">{value.error}</span>}
    </div>
  );
}
