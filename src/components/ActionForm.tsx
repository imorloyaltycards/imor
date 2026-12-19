"use client";

import { startTransition, useActionState } from "react";

type S = { error?: string; ok?: string };

/** A form wired to a server action, showing its error or success message underneath. */
export function ActionForm({
  action,
  children,
  submit,
  className = "flex flex-col gap-4",
  submitClass = "btn-primary w-full",
}: {
  action: (prev: S, fd: FormData) => Promise<S>;
  children: React.ReactNode;
  submit: string;
  className?: string;
  submitClass?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form
      action={formAction}
      // Submit without React's automatic form reset, so a wrong password doesn't also wipe the email the person typed.
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
      className={className}
    >
      {children}
      {state.error && <p role="alert" className="text-center text-bad">{state.error}</p>}
      {state.ok && <p className="text-center font-medium text-good">✓ {state.ok}</p>}
      <button disabled={pending} className={submitClass}>
        {pending ? "One moment…" : submit}
      </button>
    </form>
  );
}
