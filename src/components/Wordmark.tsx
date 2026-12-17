import Link from "next/link";
import Image from "next/image";

/**
 * iMor logo (Asif's new artwork, 17 Dec 2026: the "o" is the purple stamp badge,
 * "DIGITAL LOYALTY CARDS" underneath). Size with a font-size class; the logo is 2.85em wide.
 */
export function Wordmark({ href = "/", className = "text-[30px]" }: { href?: string; tagline?: boolean; className?: string }) {
  return (
    <Link href={href} className={`inline-block shrink-0 leading-none ${className}`} style={{ width: "2.85em" }} aria-label="iMor: Digital Loyalty Cards">
      <Image src="/brand/imor-redesign/i.webp" alt="iMor Digital Loyalty Cards" width={1476} height={652} className="block h-auto w-full" />
    </Link>
  );
}
