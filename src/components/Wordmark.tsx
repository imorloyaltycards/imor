import Link from "next/link";

/**
 * iMor wordmark, drawn to match the logo Asif picked (17 Dec 2026): bold "iMor" whose
 * i-dot is a purple stamp badge with a white tick, "Digital Loyalty Cards" underneath.
 * When the final logo file arrives, swap the inside of this one component.
 */
export function TickBadge({ className = "" }: { className?: string }) {
  // Scalloped "verified stamp" badge
  const points = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 2 === 0 ? 12 : 10.6;
    return `${12 + r * Math.cos(a)},${12 + r * Math.sin(a)}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <polygon points={points} fill="var(--violet)" strokeLinejoin="round" />
      <path d="M7.2 12.4l3.1 3.1 6.5-6.7" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ href = "/", tagline = true, className = "", size = "md" }: { href?: string; tagline?: boolean; className?: string; size?: "md" | "lg" }) {
  const text = size === "lg" ? "text-6xl" : "text-[34px]";
  return (
    <Link href={href} className={`inline-flex flex-col items-start leading-none ${className}`} aria-label="iMor home">
      <span className={`flex items-baseline font-brand font-extrabold tracking-[-0.03em] text-[#111] ${text}`}>
        {/* the "i": a drawn stem with the purple stamp badge as its dot */}
        <span className="relative mr-[0.06em] inline-block h-[0.53em] w-[0.17em] rounded-[0.02em] bg-[#111]" aria-hidden>
          <TickBadge className="absolute bottom-[0.6em] left-1/2 h-[0.4em] w-[0.4em] -translate-x-1/2" />
        </span>
        <span className="sr-only">i</span>
        Mor
      </span>
      {tagline && (
        <span className="mt-1.5 font-brand text-[11px] font-semibold tracking-[0.16em] text-[#555]">Digital Loyalty Cards</span>
      )}
    </Link>
  );
}
