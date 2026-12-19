"use client";

import Image from "next/image";
import { useState } from "react";

/** "Built for independent UK businesses": pick a type, see an example setup (Stitch Batch 9). */
const TYPES = [
  { key: "cafe", label: "Café", title: "Café & coffee shop", mode: "Automatic scan", photo: "/brand/stitch/cafe.jpg", alt: "Independent UK café owner behind the counter",
    example: "Example reward: “Buy 9 regular hot drinks, get your 10th free.” Optional second-visit treat: complimentary cookie within 7 days." },
  { key: "barber", label: "Barber", title: "Barber & hair salon", mode: "Automatic scan", photo: "/brand/stitch/barber.jpg", alt: "Independent UK barber shop owner",
    example: "Example reward: “Collect 6 haircut stamps, get your 7th cut or beard trim on us.”" },
  { key: "nail", label: "Nail bar", title: "Nail bar & beauty", mode: "Automatic scan", photo: "/brand/auth/nails.jpg", alt: "Independent UK nail bar technician",
    example: "Example reward: “Collect 5 manicure stamps, enjoy a complimentary gel upgrade on visit 6.”" },
  { key: "restaurant", label: "Restaurant", title: "Restaurant & takeaway", mode: "Automatic scan", photo: "/brand/auth/cafe-owner.jpg", alt: "Independent UK restaurant host",
    example: "Example reward: “Collect 8 visits, enjoy a complimentary dessert or soft drink.”" },
  { key: "carwash", label: "Car wash", title: "Car wash & detailing", mode: "Staff approval", photo: "/brand/auth/carwash.jpg", alt: "Independent UK hand car wash",
    example: "Example reward: “Buy 3 premium washes, get your 4th premium wash free.” Staff confirm qualifying wash with one tap." },
  { key: "drycleaner", label: "Dry cleaner", title: "Dry cleaner", mode: "Staff approval", photo: "/brand/auth/drycleaner.jpg", alt: "Independent UK dry cleaner",
    example: "Example reward: “Collect 5 cleaning visits, get a free shirt clean on your next order.”" },
  { key: "beauty", label: "Beauty", title: "Beauty & spa", mode: "Automatic scan", photo: "/brand/auth/nails.jpg", alt: "Independent UK beauty studio",
    example: "Example reward: “Collect 100 points across treatments to unlock a £10 loyalty treat.”" },
  { key: "retail", label: "Retail", title: "Independent retail", mode: "Automatic scan", photo: "/brand/stitch/barber.jpg", alt: "Independent UK shop owner",
    example: "Example reward: “Spend £5 or more per visit—collect 6 stamps for a £5 voucher.”" },
];

export function BusinessPicker() {
  const [key, setKey] = useState("barber");
  const t = TYPES.find((x) => x.key === key)!;
  return (
    <div className="grid grid-cols-1 items-center gap-s-2xl lg:grid-cols-12">
      <div className="flex flex-col gap-s-lg lg:col-span-7">
        <div className="flex flex-col gap-s-xs">
          <h2 className="font-headline text-headline-md text-light-on-surface lg:text-headline-lg">Built for independent UK businesses</h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Select a business type to see an example loyalty setup. You choose your own stamps or points, qualifying purchases, and reward.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-s-sm sm:grid-cols-4" role="tablist" aria-label="Business categories">
          {TYPES.map((x) => (
            <button
              key={x.key}
              type="button"
              role="tab"
              aria-selected={x.key === key}
              onClick={() => setKey(x.key)}
              className={`min-h-[44px] cursor-pointer rounded-st border px-s-md py-s-sm text-left font-label text-label-md transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple ${
                x.key === key
                  ? "border-light-primary bg-light-surface-container text-light-on-primary-container"
                  : "border-light-outline-variant bg-light-surface text-light-on-surface hover:border-light-primary"
              }`}
            >
              {x.label}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-s-sm rounded-st-md border border-light-outline-variant bg-light-surface p-s-xl" role="tabpanel">
          <div className="flex flex-wrap items-center justify-between gap-s-md">
            <h3 className="font-title text-title-lg text-light-on-surface">{t.title}</h3>
            <span className="rounded-full bg-light-surface-container px-s-md py-s-xs font-label text-label-sm text-light-on-primary-container">Default: {t.mode}</span>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant">{t.example}</p>
        </div>
      </div>
      <div className="lg:col-span-5">
        <div className="relative h-[260px] overflow-hidden rounded-st-lg border border-light-outline-variant bg-light-surface lg:h-[300px]">
          <Image src={t.photo} alt={t.alt} fill sizes="(min-width: 1024px) 460px, 100vw" className="object-cover" />
        </div>
      </div>
    </div>
  );
}

/** Tablet and phone version: the same 8 business types as chips; the phone also shows the chosen type's photo. */
export function CompactBusinessPicker() {
  const [key, setKey] = useState("barber");
  const t = TYPES.find((x) => x.key === key)!;
  const chip = (on: boolean) =>
    `min-h-[40px] rounded-st border px-s-md py-s-sm text-center font-label text-label-md transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple ${
      on ? "border-light-primary bg-light-surface-container text-light-on-primary-container" : "border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container-low"
    }`;
  return (
    <>
      <div className="relative aspect-[16/10] overflow-hidden rounded-st-md border border-light-outline-variant bg-light-surface md:hidden">
        <Image src={t.photo} alt={t.alt} fill sizes="100vw" className="object-cover" />
      </div>
      <div role="tablist" aria-label="Business type" className="grid grid-cols-2 gap-s-sm md:grid-cols-4">
        {TYPES.map((x) => (
          <button key={x.key} type="button" role="tab" aria-selected={x.key === key} onClick={() => setKey(x.key)} className={chip(x.key === key)}>
            {x.label}
          </button>
        ))}
      </div>
      <p role="tabpanel" aria-live="polite" className="font-body text-body-sm text-light-on-surface-variant">
        <span className="font-label text-label-md text-light-on-surface">{t.title}</span> · Default: {t.mode}. {t.example}
      </p>
    </>
  );
}
