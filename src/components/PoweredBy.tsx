import Image from "next/image";

/** Small "Powered by iMor" lockup for customer screens (the shop's brand stays first). */
export function PoweredBy({ className = "" }: { className?: string }) {
  return <Image src="/brand/imor-redesign/iMor.webp" alt="Powered by iMor" width={1099} height={223} className={`mx-auto h-auto w-28 mix-blend-multiply ${className}`} />;
}
