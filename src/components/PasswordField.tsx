"use client";

import { useState } from "react";
import { MIcon } from "./MIcon";

/** Password box with a permanent label and a show/hide button. */
export function PasswordField({
  label = "Password",
  name = "password",
  autoComplete = "current-password",
  minLength,
  hint,
  stitch,
  labelAside,
  placeholder,
}: {
  label?: string;
  name?: string;
  autoComplete?: string;
  minLength?: number;
  hint?: string;
  /** Approved Stitch styling (auth pages). */
  stitch?: boolean;
  /** Shown at the right of the label row, e.g. a "Forgot password?" link. */
  labelAside?: React.ReactNode;
  placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  const id = `f-${name}`;
  if (stitch)
    return (
      <div className="flex w-full flex-col gap-s-xs">
        <div className="flex items-center justify-between gap-s-sm">
          <label htmlFor={id} className="font-label text-label-md text-light-on-surface">
            {label}
          </label>
          {labelAside}
        </div>
        <div className="relative flex items-center">
          <input
            id={id}
            name={name}
            type={show ? "text" : "password"}
            required
            minLength={minLength}
            autoComplete={autoComplete}
            placeholder={placeholder}
            className="min-h-[44px] w-full rounded-st border border-light-outline bg-light-surface py-s-sm pr-s-3xl pl-s-lg font-body text-body-lg text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-brand-purple/20"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
            className="absolute right-s-xs inline-flex h-[36px] w-[36px] items-center justify-center rounded-st text-light-on-surface-variant hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple"
          >
            <MIcon name={show ? "visibility_off" : "visibility"} size={20} />
          </button>
        </div>
        {hint && <p className="font-body text-body-sm text-light-on-surface-variant">{hint}</p>}
      </div>
    );
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={show ? "text" : "password"}
          required
          minLength={minLength}
          autoComplete={autoComplete}
          className="field pr-14"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          className="absolute inset-y-0 right-1 my-auto flex h-11 w-11 items-center justify-center rounded-xl text-ink-soft hover:bg-soft hover:text-ink"
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </div>
      {hint && <p className="mt-1 text-sm text-ink-soft">{hint}</p>}
    </div>
  );
}

const Eye = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const EyeOff = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </svg>
);
