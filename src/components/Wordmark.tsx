import Link from "next/link";

/**
 * iMor logo (Asif's final artwork, 17 Dec 2026).
 * The "iMor" word is his PNG; "Digital Loyalty Cards" is live text stretched to
 * exactly the width of the word, so both edges line up with the "i" and the "r".
 * Size is set with a font-size class (1em = height of the word), so it can be
 * responsive, e.g. "text-[40px] sm:text-[52px]".
 */
const RATIO = 800 / 281; // public/brand/imor-wordmark.png
const VB_W = 1000; // tagline viewBox width (= word width)
const TAG = (VB_W / RATIO) * 0.3; // tagline size: 30% of the word's height

export function Wordmark({ href = "/", tagline = true, className = "text-[30px]" }: { href?: string; tagline?: boolean; className?: string }) {
  return (
    <Link href={href} className={`inline-flex shrink-0 flex-col items-start leading-none ${className}`} style={{ width: `${RATIO}em` }} aria-label="iMor: Digital Loyalty Cards">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/imor-wordmark.png" alt="iMor" width={800} height={281} className="block h-[1em] w-full" />
      {tagline && (
        <svg viewBox={`0 0 ${VB_W} ${TAG * 1.25}`} className="mt-[0.1em] block w-full" aria-hidden>
          <text x="0" y={TAG} textLength={VB_W} lengthAdjust="spacing" fill="#111" style={{ fontFamily: "var(--font-montserrat)", fontWeight: 500, fontSize: TAG }}>
            Digital Loyalty Cards
          </text>
        </svg>
      )}
    </Link>
  );
}
