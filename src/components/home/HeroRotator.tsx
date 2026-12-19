"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

/** Hero photo that cross-fades through independent UK businesses every 5 s (still for reduced motion). Stitch Batch 9. */
const SLIDES = [
  { src: "/brand/stitch/cafe.jpg", alt: "Independent UK café owner smiling behind the counter", caption: "Independent cafés & coffee shops" },
  { src: "/brand/auth/carwash.jpg", alt: "Independent UK hand car wash", caption: "Car washes & detailing centres" },
  { src: "/brand/auth/nails.jpg", alt: "Independent UK nail bar technician", caption: "Nail bars & beauty studios" },
  { src: "/brand/auth/drycleaner.jpg", alt: "Independent UK dry cleaner at the counter", caption: "Dry cleaners & tailoring shops" },
  { src: "/brand/auth/cafe-owner.jpg", alt: "Independent UK restaurant host at the door", caption: "Restaurants & local hospitality" },
  { src: "/brand/stitch/barber.jpg", alt: "Independent UK barber shop owner", caption: "Barbers & hair salons" },
];

export function HeroRotator() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % SLIDES.length), 5000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex flex-col overflow-hidden rounded-st-lg border border-light-outline-variant bg-light-surface sm:col-span-7">
      <div className="relative h-[240px] flex-1 sm:h-[300px]">
        {SLIDES.map((s, k) => (
          <Image
            key={s.src}
            src={s.src}
            alt={k === i ? s.alt : ""}
            aria-hidden={k !== i}
            fill
            priority={k === 0}
            sizes="(min-width: 1024px) 340px, (min-width: 640px) 55vw, 100vw"
            className={`object-cover transition-opacity duration-[600ms] ease-in-out ${k === i ? "opacity-100" : "opacity-0"}`}
          />
        ))}
      </div>
      <div className="border-t border-light-outline-variant bg-light-surface px-s-md py-s-sm">
        <p className="font-label text-label-sm text-light-on-surface-variant" aria-live="polite">
          {SLIDES[i].caption}
        </p>
      </div>
    </div>
  );
}
