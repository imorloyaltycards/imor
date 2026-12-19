import { learnAppUrl } from "@/lib/url";
import Link from "next/link";
import QRCode from "qrcode";
import { requireBusiness } from "@/lib/owner";
import { LoyaltyCard, textOn } from "@/components/LoyaltyCard";
import { PrintButton } from "./PrintButton";

export const metadata = { title: "QR poster" };

/** Printable counter poster (A4/A5). The QR opens the shop's join page. */
export default async function PosterPage() {
  const b = await requireBusiness();
  const url = `${await learnAppUrl()}/${b.slug}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, color: { dark: b.brand_color, light: "#00000000" } });
  const fg = textOn(b.brand_color);

  return (
    <div className="flex flex-1 flex-col items-center bg-cream px-4 py-8 print:p-0">
      <div className="mb-6 flex gap-3 print:hidden">
        <Link href="/portal" className="btn-ghost">
          ← Back
        </Link>
        <PrintButton />
      </div>

      <div
        className="flex aspect-[1/1.414] w-full max-w-[560px] flex-col items-center justify-between overflow-hidden rounded-[32px] p-10 text-center shadow-2xl print:max-w-none print:rounded-none print:shadow-none"
        style={{ background: b.brand_color, color: fg }}
      >
        <div>
          <div className="text-sm uppercase tracking-[0.3em] opacity-70">{b.name}</div>
          <h1 className="mt-3 font-display text-5xl font-semibold leading-[1.05]">
            Get your free
            <br />
            loyalty card
          </h1>
          <p className="mt-3 text-xl opacity-85">
            {b.mode === "stamps" ? `${b.stamps_required} visits, then ${b.reward_text.toLowerCase()}` : `${b.reward_text} at ${b.points_required} points`}
          </p>
        </div>

        <div className="rounded-[28px] bg-white p-6 shadow-lg">
          <div className="h-56 w-56" dangerouslySetInnerHTML={{ __html: qr }} />
        </div>

        <div>
          <div className="flex items-center justify-center gap-4 text-lg font-medium">
            <span>① Scan</span>
            <span className="opacity-40">·</span>
            <span>② Your name</span>
            <span className="opacity-40">·</span>
            <span>③ Done</span>
          </div>
          <p className="mt-2 text-sm opacity-70">No app needed. Saves to Apple Wallet or Google Wallet.</p>
        </div>
      </div>

      <div className="mt-10 print:hidden">
        <p className="mb-3 text-center text-ink-soft">What customers get:</p>
        <div className="w-[300px]">
          <LoyaltyCard look={b} firstName="Sam" stamps={3} points={30} size="sm" />
        </div>
      </div>
    </div>
  );
}
