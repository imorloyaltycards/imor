import Link from "next/link";

/**
 * iMor logo (Asif's final artwork, 17 Dec 2026).
 * The "iMor" word is his PNG; "Digital Loyalty Cards" is live text stretched to
 * exactly the width of the word, so both edges line up with the "i" and the "r".
 */
const RATIO = 800 / 281; // public/brand/imor-wordmark.png

export function Wordmark({ href = "/", tagline = true, className = "", height = 30 }: { href?: string; tagline?: boolean; className?: string; height?: number }) {
  const width = Math.round(height * RATIO);
  const tagH = height * 0.3;
  return (
    <Link href={href} className={`inline-flex flex-col items-start ${className}`} aria-label="iMor: Digital Loyalty Cards">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/imor-wordmark.png" alt="iMor" width={width} height={height} style={{ width, height }} />
      {tagline && (
        <svg width={width} height={tagH * 1.25} viewBox={`0 0 ${width} ${tagH * 1.25}`} className="mt-[3px] block" aria-hidden>
          <text
            x="0"
            y={tagH}
            textLength={width}
            lengthAdjust="spacing"
            fill="#111"
            style={{ fontFamily: "var(--font-montserrat)", fontWeight: 500, fontSize: tagH }}
          >
            Digital Loyalty Cards
          </text>
        </svg>
      )}
    </Link>
  );
}
