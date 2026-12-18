"use client";

import { useState } from "react";

type Props = {
  count: number;
  wallet: number;
  email: number;
  pageOnly: number;
  pending: boolean;
  disabled?: boolean;
  /** e.g. "Schedule" instead of "Send" */
  verb?: string;
  when?: string;
};

const people = (n: number) => `${n} ${n === 1 ? "customer" : "customers"}`;

/** Send button with a confirm step that shows the final number of people and how it reaches them. */
export function ConfirmSend({ count, wallet, email, pageOnly, pending, disabled, verb = "Send", when }: Props) {
  const [asking, setAsking] = useState(false);
  if (!asking || pending)
    return (
      <button
        type="button"
        disabled={pending || disabled || count === 0}
        onClick={() => setAsking(true)}
        className="btn-primary w-full py-4 text-lg disabled:opacity-50"
      >
        {pending ? "Sending…" : count ? `💌 ${verb} to ${people(count)}` : "Nobody to send to"}
      </button>
    );
  return (
    <div role="alertdialog" aria-label="Confirm" className="rounded-2xl border-2 border-violet bg-white p-4">
      <div className="font-semibold">
        {verb} to {people(count)}
        {when ? ` ${when}` : ""}?
      </div>
      <ul className="mt-1 text-sm text-ink-soft">
        {wallet > 0 && <li>{wallet} on their Wallet card</li>}
        {email > 0 && <li>{email} by email too</li>}
        {pageOnly > 0 && <li>{pageOnly} on their card page only</li>}
        <li>Each person gets their own copy. Nobody sees who else got it.</li>
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setAsking(false)} className="btn-ghost py-3">
          Back
        </button>
        <button type="submit" onClick={() => setTimeout(() => setAsking(false), 0)} className="btn-primary py-3">
          Yes, {verb.toLowerCase()}
        </button>
      </div>
    </div>
  );
}
