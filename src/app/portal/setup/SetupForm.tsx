"use client";

import { startTransition, useActionState, useState } from "react";
import { MIcon } from "@/components/MIcon";

type Option = { id: string; label: string };
type S = { error?: string };

/** Approved Stitch onboarding (Batch 9): icon + description per business type, per screen size. */
const TILE: Record<string, { icon: string; desktop: string; tablet: string }> = {
  cafe: { icon: "local_cafe", desktop: "Coffee, bakery & desserts", tablet: "Coffee & bakery" },
  restaurant: { icon: "restaurant", desktop: "Dine-in & takeaway", tablet: "Dine-in & takeaway" },
  barber: { icon: "content_cut", desktop: "Barbers & hair salons", tablet: "Barbers & salons" },
  nails: { icon: "brush", desktop: "Manicures & gel nails", tablet: "Manicures & gel" },
  beauty: { icon: "face_retouching_natural", desktop: "Brows, lashes & skincare", tablet: "Brows & skincare" },
  massage: { icon: "spa", desktop: "Therapies & wellness", tablet: "Wellness & spa" },
  drycleaner: { icon: "checkroom", desktop: "Laundry & alterations", tablet: "Laundry & repairs" },
  carwash: { icon: "local_car_wash", desktop: "Hand wash & valeting", tablet: "Wash & valeting" },
  retail: { icon: "storefront", desktop: "Independent shops", tablet: "Independent retail" },
  fitness: { icon: "fitness_center", desktop: "Studios, gyms & clubs", tablet: "Gyms & clubs" },
  other: { icon: "category", desktop: "Custom local service", tablet: "Custom service" },
};

/** Step 1 of 2: business name + type. Like the Stitch design, Next is always enabled and explains what's missing. */
export function SetupForm({ options, action }: { options: Option[]; action: (p: S, fd: FormData) => Promise<S> }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [kind, setKind] = useState("");
  const [nameErr, setNameErr] = useState(false);
  const [kindErr, setKindErr] = useState(false);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const noName = !String(fd.get("business_name") ?? "").trim();
        const noKind = !fd.get("kind");
        setNameErr(noName);
        setKindErr(noKind);
        if (noName) (e.currentTarget.elements.namedItem("business_name") as HTMLInputElement | null)?.focus();
        if (noName || noKind) return;
        startTransition(() => formAction(fd));
      }}
      className="flex flex-col gap-s-lg sm:rounded-st-lg sm:border sm:border-light-outline-variant sm:bg-light-surface sm:p-s-xl lg:gap-s-xl"
    >
      <div className="flex flex-col gap-s-xs sm:max-w-md">
        <label htmlFor="business_name" className="font-label text-label-md text-light-on-surface">
          Business name
        </label>
        <input
          id="business_name"
          name="business_name"
          maxLength={60}
          autoComplete="organization"
          placeholder="e.g. Larks Café"
          aria-invalid={nameErr || undefined}
          aria-describedby={nameErr ? "name-error" : undefined}
          onInput={(e) => e.currentTarget.value.trim() && setNameErr(false)}
          className="min-h-[44px] w-full rounded-st border border-light-outline bg-light-surface px-s-lg py-s-sm font-body text-body-lg text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-brand-purple/20"
        />
        {nameErr && (
          <p id="name-error" className="font-body text-body-sm text-light-error">
            Please enter your business name.
          </p>
        )}
      </div>

      <fieldset className="flex flex-col gap-s-sm sm:gap-s-md" aria-describedby={kindErr ? "kind-error" : undefined}>
        <div className="flex flex-col gap-s-sm sm:flex-row sm:items-center sm:justify-between sm:gap-s-md">
          <legend className="font-title text-title-md text-light-on-surface">What type of business do you run?</legend>
          {kindErr && (
            <span id="kind-error" className="font-body text-body-sm text-light-error">
              Please select a business type.
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-s-sm sm:grid-cols-3 lg:grid-cols-4 lg:gap-s-md">
          {options.map((o) => {
            const t = TILE[o.id] ?? TILE.other;
            const on = kind === o.id;
            const wide = o.id === "other";
            return (
              <label
                key={o.id}
                className={`relative flex cursor-pointer rounded-st-md border p-s-md transition-colors duration-100 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-purple sm:hover:border-light-primary ${
                  on ? "border-light-primary bg-light-surface-container" : "border-light-outline-variant bg-light-surface"
                } ${wide ? "col-span-2 min-h-[72px] items-center sm:col-span-1 sm:min-h-[84px] sm:items-stretch lg:min-h-[88px]" : "min-h-[84px] lg:min-h-[88px]"}`}
              >
                <input
                  type="radio"
                  name="kind"
                  value={o.id}
                  checked={on}
                  onChange={() => {
                    setKind(o.id);
                    setKindErr(false);
                  }}
                  className="sr-only"
                />
                <span className={`flex w-full gap-s-xs ${wide ? "items-center justify-between sm:flex-col sm:items-stretch sm:justify-between" : "flex-col justify-between"}`}>
                  <span className={`flex items-center ${wide ? "gap-s-sm sm:w-full sm:justify-between" : "w-full justify-between"}`}>
                    <MIcon name={t.icon} size={20} className="text-light-primary lg:size-[22px]" />
                    {wide && <span className="font-title text-title-md text-light-on-surface sm:hidden">{o.label}</span>}
                    {on && (
                      <span aria-hidden className={`h-[20px] w-[20px] items-center justify-center rounded-full bg-light-primary text-light-on-primary ${wide ? "hidden sm:flex" : "flex"}`}>
                        <MIcon name="check" size={14} />
                      </span>
                    )}
                  </span>
                  {wide && on && (
                    <span aria-hidden className="flex h-[20px] w-[20px] items-center justify-center rounded-full bg-light-primary text-light-on-primary sm:hidden">
                      <MIcon name="check" size={14} />
                    </span>
                  )}
                  <span className={wide ? "hidden sm:block" : "block"}>
                    <span className="block font-title text-title-md text-light-on-surface">{o.label}</span>
                    <span className="hidden font-body text-body-sm text-light-on-surface-variant sm:block lg:hidden">{t.tablet}</span>
                    <span className="hidden font-body text-body-sm text-light-on-surface-variant lg:block">{t.desktop}</span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {state.error && (
        <p role="alert" className="font-body text-body-md text-light-error">
          {state.error}
        </p>
      )}

      <div className="pt-s-sm sm:flex sm:items-center sm:justify-between sm:gap-s-md sm:border-t sm:border-light-outline-variant sm:pt-s-md">
        <p className="hidden font-body text-body-sm text-light-on-surface-variant sm:block">
          Step 1 of 2<span className="hidden lg:inline"> · Takes less than a minute</span>
        </p>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-s-sm rounded-st bg-light-primary px-s-xl py-s-md text-light-on-primary transition-colors duration-100 hover:bg-light-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple focus-visible:ring-offset-2 disabled:opacity-70 sm:w-auto sm:py-s-sm"
        >
          <span className="font-label text-label-lg">{pending ? "One moment…" : "Next: Design my card"}</span>
          <MIcon name="arrow_forward" size={18} />
        </button>
      </div>
    </form>
  );
}
