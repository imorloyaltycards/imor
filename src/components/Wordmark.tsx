import Link from "next/link";
import Image from "next/image";

/**
 * iMor logo (Asif's artwork, 17 Dec 2026: the "o" is the purple stamp badge, "DIGITAL LOYALTY CARDS" underneath),
 * on a transparent background. `white` is for dark panels. Size with a font-size class; the logo is 2.85em wide.
 */
export function Wordmark({ href = "/", className = "text-[30px]", white = false }: { href?: string; tagline?: boolean; className?: string; white?: boolean }) {
  return (
    <Link href={href} className={`inline-block shrink-0 leading-none ${className}`} style={{ width: "2.85em" }} aria-label="iMor: Digital Loyalty Cards">
      <Image
        src={white ? "/brand/imor-logo-white.png" : "/brand/imor-logo-transparent.png"}
        alt="iMor Digital Loyalty Cards"
        width={1200}
        height={530}
        priority
        className="block h-auto w-full"
      />
    </Link>
  );
}
