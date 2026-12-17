import Link from "next/link";

/**
 * iMor wordmark. Text-only placeholder until Asif's own logo is ready:
 * swap the contents of this one component and it changes everywhere.
 */
export function Wordmark({ href = "/", tagline = true, className = "" }: { href?: string; tagline?: boolean; className?: string }) {
  return (
    <Link href={href} className={`inline-flex flex-col leading-none ${className}`} aria-label="iMor home">
      <span className="font-display text-[28px] font-semibold tracking-tight">
        i<span className="text-gold">M</span>or
      </span>
      {tagline && <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.22em] text-ink-soft">Digital loyalty cards</span>}
    </Link>
  );
}
