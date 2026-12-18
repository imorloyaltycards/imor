"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { StampIcon } from "@/components/StampIcon";
import type { StampIconId } from "@/lib/design";

type Option = { id: string; label: string; hint?: string; icon: StampIconId };
type S = { error?: string };

/** Step 1 of 2: business name + type. Next stays disabled until both are filled in. */
export function SetupForm({
  options,
  action,
}: {
  options: Option[];
  action: (p: S, fd: FormData) => Promise<S>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  const [ready, setReady] = useState(false);
  const check = () => {
    const f = form.current;
    if (!f) return;
    const fd = new FormData(f);
    setReady(
      String(fd.get("business_name") ?? "").trim().length > 0 &&
        !!fd.get("kind"),
    );
  };
  // The browser may restore what was typed (back button, rotating the tablet): pick that up.
  useEffect(() => {
    const t = setTimeout(check, 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <form
      ref={form}
      action={formAction}
      onInput={check}
      onChange={check}
      className="mt-4 flex flex-col gap-4"
    >
      <div className="max-w-xl">
        <label className="mb-1.5 block font-medium" htmlFor="business_name">
          Business name
        </label>
        <input
          id="business_name"
          name="business_name"
          required
          maxLength={60}
          autoComplete="organization"
          placeholder="e.g. Larks Café"
          className="field py-3 text-base"
        />
      </div>
      <fieldset>
        <legend className="mb-2 font-medium">
          What type of business do you run?
        </legend>
        <div className="grid grid-cols-2 gap-3 min-[600px]:grid-cols-3 min-[900px]:grid-cols-4">
          {options.map((o) => (
            <label key={o.id} className="group relative cursor-pointer">
              <input
                type="radio"
                name="kind"
                value={o.id}
                required
                className="peer sr-only"
              />
              <div className="flex h-full min-h-[88px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-line bg-white px-3 py-3 min-[900px]:min-h-[84px] min-[900px]:py-2.5 text-center transition peer-checked:border-violet peer-checked:bg-[#f3edfc] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-violet">
                <StampIcon
                  id={o.icon}
                  color="#6826d4"
                  cut="#ffffff"
                  size={28}
                />
                <span className="font-semibold leading-tight">{o.label}</span>
                {o.hint && (
                  <span className="text-xs leading-snug text-ink-soft">
                    {o.hint}
                  </span>
                )}
              </div>
              <span
                aria-hidden
                className="absolute right-2.5 top-2.5 hidden h-6 w-6 items-center justify-center rounded-full bg-violet text-white peer-checked:flex"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {state.error && (
        <p className="text-center font-medium text-bad">{state.error}</p>
      )}
      <div className="sticky bottom-0 -mx-6 border-t border-line bg-white/95 px-6 py-4 backdrop-blur min-[600px]:static min-[600px]:mx-0 min-[600px]:flex min-[600px]:items-center min-[600px]:justify-center min-[600px]:gap-4 min-[600px]:border-0 min-[600px]:bg-transparent min-[600px]:p-0">
        <button
          disabled={!ready || pending}
          className="btn-primary w-full min-[600px]:w-auto min-[600px]:min-w-80"
        >
          {pending ? "One moment…" : "Next: Design my card"}
        </button>
        {!ready && (
          <p className="mt-2 text-center text-sm text-ink-soft">
            Add your business name and pick a type to carry on.
          </p>
        )}
      </div>
    </form>
  );
}
