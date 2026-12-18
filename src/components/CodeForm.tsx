"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import type { CodeState } from "@/app/c/[id]/actions";

/** Two-step email + 6-digit code form, used for "protect your stamps" and for recovery. */
export function CodeForm({
  action,
  doneText,
  redirectOnDone,
  cta = "Send me a code",
  consentLabel,
}: {
  action: (prev: CodeState, fd: FormData) => Promise<CodeState>;
  doneText: string;
  redirectOnDone?: boolean;
  cta?: string;
  /** Optional, unticked marketing consent box (protect-your-stamps only). */
  consentLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(action, { step: "email" } as CodeState);
  const router = useRouter();

  useEffect(() => {
    if (state.step === "done" && redirectOnDone && state.cardId) router.push(`/c/${state.cardId}`);
  }, [state, redirectOnDone, router]);

  if (state.step === "done") {
    return <div className="rounded-2xl bg-good/10 px-5 py-4 text-center text-lg font-medium text-good">✓ {doneText}</div>;
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {state.step === "email" ? (
        <>
          <input name="email" type="email" required autoComplete="email" placeholder="Your email" className="field" />
          {consentLabel && (
            <label className="flex items-start gap-3 text-left text-ink-soft">
              <input type="checkbox" name="marketing" value="1" className="mt-1 h-5 w-5 shrink-0 accent-violet" />
              <span>{consentLabel}</span>
            </label>
          )}
        </>
      ) : (
        <>
          <p className="text-center text-ink-soft">
            We sent a 6-digit code to <span className="font-medium text-ink">{state.email}</span>
          </p>
          <input
            name="code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoComplete="one-time-code"
            placeholder="123456"
            className="field text-center text-2xl tracking-[0.4em]"
          />
        </>
      )}
      {state.error && <p className="text-center text-bad">{state.error}</p>}
      <button disabled={pending} className="btn-primary w-full">
        {pending ? "…" : state.step === "email" ? cta : "Confirm"}
      </button>
    </form>
  );
}
