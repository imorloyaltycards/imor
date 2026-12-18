import Link from "next/link";

/** Previous / Next for long history lists (server-side paging, keeps the other query values). */
export function Pager({ page, more, sp, path }: { page: number; more: boolean; sp: Record<string, string | string[] | undefined>; path: string }) {
  if (page <= 1 && !more) return null;
  const href = (n: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "page") qs.set(k, v);
    if (n > 1) qs.set("page", String(n));
    const s = qs.toString();
    return s ? `${path}?${s}` : path;
  };
  return (
    <nav className="mt-3 flex items-center justify-between gap-3" aria-label="Pages">
      {page > 1 ? (
        <Link href={href(page - 1)} className="btn-ghost py-2" scroll={false}>
          ← Newer
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm text-ink-soft">Page {page}</span>
      {more ? (
        <Link href={href(page + 1)} className="btn-ghost py-2" scroll={false}>
          Older →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
