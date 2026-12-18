"use client";

import { useMemo, useState } from "react";
import { ukDay } from "@/lib/message-rules";

export type ListRow = {
  id: string;
  first_name: string;
  last_visit_at: string | null;
  ok: boolean;
  /** "Apple Wallet + email", "Messaged 12/12/2026", "Turned messages off"… */
  why: string;
  extra?: string;
};

type Props = {
  rows: ListRow[];
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
  /** Only one person can be ticked (message to one customer). */
  single?: boolean;
  emptyText?: string;
};

/**
 * Searchable list of customers with tick boxes. Only customers who can get the message can be ticked.
 * "Tick all" ticks everyone who can get it (among those matching the search).
 */
export function RecipientList({ rows, selected, onChange, single, emptyText }: Props) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const s = query.trim().toLowerCase();
    return s ? rows.filter((r) => r.first_name.toLowerCase().includes(s)) : rows;
  }, [rows, query]);
  const okShown = shown.filter((r) => r.ok);
  const allTicked = okShown.length > 0 && okShown.every((r) => selected.has(r.id));

  const toggle = (id: string) => {
    if (single) return onChange(new Set(selected.has(id) ? [] : [id]));
    const n = new Set(selected);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    onChange(n);
  };
  const tickAll = () => {
    const n = new Set(selected);
    for (const r of okShown) n.add(r.id);
    onChange(n);
  };
  const clear = () => {
    const n = new Set(selected);
    for (const r of shown) n.delete(r.id);
    onChange(n);
  };

  return (
    <div className="rounded-2xl border border-line bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-2.5">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Search customers</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by first name"
            aria-label="Search customers"
            className="field py-2"
          />
        </label>
        {!single && (
          <button
            type="button"
            onClick={allTicked ? clear : tickAll}
            disabled={!okShown.length}
            className="rounded-xl border-2 border-line px-3 py-2 text-sm font-medium hover:border-ink-soft disabled:opacity-50"
          >
            {allTicked ? "Untick all" : `Tick all${query ? " shown" : ""} (${okShown.length})`}
          </button>
        )}
      </div>
      <div className="max-h-72 overflow-y-auto">
        {shown.length === 0 && <p className="px-4 py-3 text-ink-soft">{query ? "Nobody with that name." : (emptyText ?? "Nobody here yet.")}</p>}
        {shown.map((r, i) => (
          <label
            key={r.id}
            className={`flex items-center gap-3 px-4 py-2.5 ${i ? "border-t border-line" : ""} ${r.ok ? "cursor-pointer" : "opacity-60"}`}
          >
            <input
              type={single ? "radio" : "checkbox"}
              name={single ? "pick-one" : undefined}
              className="h-5 w-5 shrink-0 accent-violet"
              disabled={!r.ok}
              checked={r.ok && selected.has(r.id)}
              onChange={() => toggle(r.id)}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{r.first_name}</div>
              <div className="text-sm text-ink-soft">
                {r.last_visit_at ? `Last visit ${ukDay(r.last_visit_at)}` : "No visits yet"}
                {r.extra ? ` · ${r.extra}` : ""}
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${r.ok ? "bg-[#eaf7ef] text-good" : "bg-cream text-ink-soft"}`}
            >
              {r.ok ? (r.why === "Card page only" ? "Card page only" : "Can send") : r.why}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
