"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

/** Sign-in photo panel (Stitch Batch 9): one independent UK business at a time, crossfading every 5 s, with a caption. */
export const AUTH_PHOTOS = [
  { src: "/brand/stitch/cafe.jpg", alt: "Independent UK café owner behind the counter", caption: "Independent cafés & coffee shops across the UK" },
  { src: "/brand/auth/carwash.jpg", alt: "Independent UK hand car wash", caption: "Car washes & detailing centres across the UK" },
  { src: "/brand/auth/nails.jpg", alt: "Independent UK nail bar technician", caption: "Nail bars & beauty studios across the UK" },
  { src: "/brand/auth/drycleaner.jpg", alt: "Independent UK dry cleaner", caption: "Dry cleaners & tailoring shops across the UK" },
  { src: "/brand/auth/cafe-owner.jpg", alt: "Independent UK bistro owner", caption: "Restaurants & local hospitality across the UK" },
  { src: "/brand/stitch/barber.jpg", alt: "Independent UK barber shop owner", caption: "Barbers & hair salons across the UK" },
];

export function AuthRotator({ start = 0, sizes }: { start?: number; sizes: string }) {
  const [i, setI] = useState(start);
  const [loaded, setLoaded] = useState<number[]>([start, (start + 1) % AUTH_PHOTOS.length]);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      setI((n) => {
        const next = (n + 1) % AUTH_PHOTOS.length;
        const after = (next + 1) % AUTH_PHOTOS.length;
        setLoaded((l) => (l.includes(after) ? l : [...l, after]));
        return next;
      });
    }, 5000);
    return () => clearInterval(t);
  }, []);
  return (
    <figure className="flex flex-col gap-s-xs lg:gap-s-sm">
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-st-md border border-soft-lavender/20 bg-deep-plum lg:rounded-st-lg">
        {loaded.map((k) => (
          <Image
            key={AUTH_PHOTOS[k].src}
            src={AUTH_PHOTOS[k].src}
            alt={k === i ? AUTH_PHOTOS[k].alt : ""}
            aria-hidden={k !== i}
            fill
            sizes={sizes}
            className={`object-cover transition-opacity duration-[600ms] ease-in-out motion-reduce:transition-none ${k === i ? "opacity-100" : "opacity-0"}`}
          />
        ))}
      </div>
      <figcaption className="font-body text-body-sm text-soft-lavender" aria-live="polite">
        {AUTH_PHOTOS[i].caption}
      </figcaption>
    </figure>
  );
}
