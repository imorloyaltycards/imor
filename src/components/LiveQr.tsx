"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** Shows the card's QR. For Google cards the code changes every 30 seconds, so we refresh it. */
export function LiveQr({ cardId, rotating }: { cardId: string; rotating: boolean }) {
  const [src, setSrc] = useState<string | null>(null);
  const [code, setCode] = useState("");

  useEffect(() => {
    let stop = false;
    const load = async () => {
      const r = await fetch(`/api/card/${cardId}/qr`, { cache: "no-store" });
      if (!r.ok) return;
      const j = (await r.json()) as { value: string; code: string };
      if (stop) return;
      setCode(j.code);
      setSrc(await QRCode.toDataURL(j.value, { margin: 1, width: 480, color: { dark: "#2b1d14", light: "#ffffff" } }));
    };
    load();
    const t = rotating ? setInterval(load, 15_000) : undefined;
    return () => {
      stop = true;
      if (t) clearInterval(t);
    };
  }, [cardId, rotating]);

  return (
    <div className="flex flex-col items-center">
      <div className="rounded-3xl bg-white p-4 shadow-sm">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="Your card QR code" className="h-56 w-56" />
        ) : (
          <div className="h-56 w-56 animate-pulse rounded-xl bg-cream" />
        )}
      </div>
      <div className="mt-3 font-mono text-lg tracking-widest text-ink-soft">{code}</div>
    </div>
  );
}
