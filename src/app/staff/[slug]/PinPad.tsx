"use client";

import { useActionState, useEffect, useRef, useState } from "react";

/** Big number pad. Submits automatically after the 4th digit. */
export function PinPad({ action }: { action: (prev: { error?: string }, fd: FormData) => Promise<{ error?: string }> }) {
  const [pin, setPin] = useState("");
  const [state, formAction, pending] = useActionState(async (prev: { error?: string }, fd: FormData) => {
    const r = await action(prev, fd);
    if (r?.error) setPin("");
    return r;
  }, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (pin.length === 4) formRef.current?.requestSubmit();
  }, [pin]);

  const press = (d: string) => setPin((p) => (p.length < 4 ? p + d : p));

  return (
    <form ref={formRef} action={formAction} className="mt-8 w-full">
      <input type="hidden" name="pin" value={pin} />
      <div className="mb-6 flex justify-center gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`h-5 w-5 rounded-full border-2 border-violet ${i < pin.length ? "bg-violet" : ""}`} />
        ))}
      </div>
      <div className="h-6 text-center text-bad">{state.error && !pending ? state.error : ""}</div>
      <div className="mt-2 grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button type="button" key={d} onClick={() => press(d)} disabled={pending} className="btn-ghost h-20 text-3xl">
            {d}
          </button>
        ))}
        <div />
        <button type="button" onClick={() => press("0")} disabled={pending} className="btn-ghost h-20 text-3xl">
          0
        </button>
        <button type="button" onClick={() => setPin((p) => p.slice(0, -1))} className="btn h-20 text-2xl text-ink-soft" aria-label="Delete">
          ⌫
        </button>
      </div>
    </form>
  );
}
