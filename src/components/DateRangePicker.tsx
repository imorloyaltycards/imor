"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { MIcon } from "./MIcon";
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
  compact = false,
  showDates = true,
}: {
  /** Remembers the owner's last choice for this screen */
  screen: string;
  value: { key: RangeKey; from: string; to: string; error?: string };
  today: string;
  fallback?: RangeKey;
  label?: string;
  /** Phones: just the dropdown (the page shows the dates itself). */
  compact?: boolean;
  /** false when the page already shows the dates elsewhere */
  showDates?: boolean;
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
    <div className={`flex flex-wrap items-center gap-s-sm ${compact ? "justify-end" : ""}`}>
      <label className="flex items-center gap-s-sm">
        <MIcon name="calendar_today" size={18} className={`text-light-on-surface-variant ${compact ? "hidden sm:block" : ""}`} />
        <span className="sr-only">{label}</span>
        <select
          value={key}
          onChange={(e) => {
            const k = e.target.value as RangeKey;
            setKey(k);
            if (k !== "custom") go(k);
          }}
          className="min-h-[36px] cursor-pointer rounded-st border border-light-outline-variant bg-light-surface py-s-xs pr-s-2xl pl-s-md font-label text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple"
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
          className="flex flex-wrap items-center gap-s-xs rounded-st border border-light-outline-variant bg-light-background p-s-xs"
          onSubmit={(e) => {
            e.preventDefault();
            if (customReady) go("custom", from, to);
          }}
        >
          <label className="flex items-center gap-s-xs font-label text-label-sm text-light-on-surface-variant">
            From
            <input type="date" value={from} max={to || today} min="2020-01-01" onChange={(e) => setFrom(e.target.value)} className="min-h-[32px] rounded-st border border-light-outline-variant bg-light-surface px-s-sm font-body text-body-sm tabular-nums text-light-on-surface" required />
          </label>
          <label className="flex items-center gap-s-xs font-label text-label-sm text-light-on-surface-variant">
            To
            <input type="date" value={to} min={from || "2020-01-01"} max={today} onChange={(e) => setTo(e.target.value)} className="min-h-[32px] rounded-st border border-light-outline-variant bg-light-surface px-s-sm font-body text-body-sm tabular-nums text-light-on-surface" required />
          </label>
          <button disabled={!customReady} className="min-h-[32px] cursor-pointer rounded-st bg-light-primary px-s-sm font-label text-label-sm text-light-on-primary disabled:opacity-50">
            Apply
          </button>
          <button
            type="button"
            onClick={() => {
              setKey(fallback);
              go(fallback);
            }}
            className="min-h-[32px] cursor-pointer rounded-st px-s-sm font-label text-label-sm text-light-on-surface-variant hover:bg-light-surface"
          >
            Reset
          </button>
        </form>
      ) : !showDates ? null : (
        <span className={`font-label text-label-sm tabular-nums text-light-on-surface-variant ${compact ? "hidden basis-full text-right sm:inline" : ""}`}>{rangeText(value)}</span>
      )}
      {loading && (
        <span className="font-label text-label-sm text-light-on-surface-variant" role="status">
          Loading…
        </span>
      )}
      {value.error && <span className="w-full font-body text-body-sm text-light-error">{value.error}</span>}
    </div>
  );
}
