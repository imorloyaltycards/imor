"use client";

import { useState, useTransition } from "react";
import { addDeviceAction, revokeDeviceAction, setupLinkAction, unlockDeviceFromPortal, type SetupLink } from "../../device-actions";

export type DeviceRow = { id: string; name: string; setUp: boolean; locked: boolean; lastSeen: string | null };

const SUGGESTIONS = ["Main Counter", "Till 1", "Reception", "Front Desk", "Shop Phone"];

export function CopyButton({ text, label = "Copy link", className = "btn-ghost py-2.5" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          window.prompt("Copy this link", text);
        }
      }}
    >
      {done ? "Copied ✓" : label}
    </button>
  );
}

export function DeviceIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 24" fill="none" className={className} aria-hidden>
      <rect x="2" y="1.5" width="16" height="21" rx="3" stroke="currentColor" strokeWidth="2" />
      <circle cx="10" cy="18" r="1.3" fill="currentColor" />
    </svg>
  );
}

function SetupPanel({ link, onClose }: { link: SetupLink; onClose: () => void }) {
  return (
    <div className="rounded-2xl border-2 border-violet bg-[#f6f1fd] p-4">
      <div className="font-semibold">Set up {link.name}</div>
      <p className="mt-1 text-sm text-ink-soft">
        On the counter phone or tablet, scan this with the camera. The code works once and runs out in {link.minutes} minutes.
      </p>
      <div className="mx-auto mt-3 w-40 rounded-xl bg-white p-3" dangerouslySetInnerHTML={{ __html: link.qr }} />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <CopyButton text={link.url} />
        <a href={link.url} className="btn-ghost py-2.5 text-center">
          This device
        </a>
      </div>
      <button type="button" onClick={onClose} className="mt-2 w-full rounded-xl py-2 text-sm text-ink-soft hover:bg-white">
        Done
      </button>
    </div>
  );
}

export function Devices({ devices }: { devices: DeviceRow[] }) {
  const [adding, setAdding] = useState(false);
  const [choice, setChoice] = useState(SUGGESTIONS.find((s) => !devices.some((d) => d.name.toLowerCase() === s.toLowerCase())) ?? "other");
  const [other, setOther] = useState("");
  const [link, setLink] = useState<SetupLink | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const name = choice === "other" ? other.trim() : choice;

  const add = () =>
    start(async () => {
      setError(null);
      const r = await addDeviceAction(name);
      if ("error" in r) return setError(r.error);
      setAdding(false);
      setOther("");
      setLink(r.link);
    });
  const setup = (id: string) =>
    start(async () => {
      const l = await setupLinkAction(id);
      if (l) setLink(l);
    });

  return (
    <div className="flex flex-col gap-2">
      {devices.length === 0 && !adding && <p className="text-sm text-ink-soft">No shared devices yet.</p>}
      {devices.map((d) => (
        <div key={d.id} className="rounded-2xl border border-line px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <DeviceIcon className="h-5 w-5 shrink-0 text-violet" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{d.name}</div>
              {d.lastSeen && <div className="text-xs text-ink-soft">Last used {d.lastSeen}</div>}
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-sm font-medium ${d.locked ? "bg-gold/25 text-ink" : d.setUp ? "bg-good/15 text-good" : "bg-soft text-ink-soft"}`}
            >
              {d.locked ? "Locked" : d.setUp ? "Active" : "Not set up"}
            </span>
          </div>
          {link?.deviceId !== d.id && (
            <div className="mt-2 flex flex-wrap gap-x-1 text-sm">
              <button type="button" disabled={pending} onClick={() => setup(d.id)} className="rounded-lg px-2 py-1 font-medium text-violet hover:bg-soft">
                {d.setUp ? "Set up on a new phone" : "Set up device"}
              </button>
              {d.locked && (
                <button type="button" disabled={pending} onClick={() => start(() => unlockDeviceFromPortal(d.id))} className="rounded-lg px-2 py-1 font-medium text-violet hover:bg-soft">
                  Unlock
                </button>
              )}
              {confirmRemove === d.id ? (
                <span className="flex items-center gap-1">
                  <button type="button" disabled={pending} onClick={() => start(() => revokeDeviceAction(d.id))} className="rounded-lg bg-bad/10 px-2 py-1 font-medium text-bad">
                    Yes, remove access
                  </button>
                  <button type="button" onClick={() => setConfirmRemove(null)} className="rounded-lg px-2 py-1 text-ink-soft">
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirmRemove(d.id)} className="rounded-lg px-2 py-1 text-ink-soft hover:bg-soft">
                  Remove
                </button>
              )}
            </div>
          )}
          {link?.deviceId === d.id && (
            <div className="mt-2">
              <SetupPanel link={link} onClose={() => setLink(null)} />
            </div>
          )}
        </div>
      ))}

      {adding ? (
        <div className="rounded-2xl border border-line p-3">
          <div className="font-semibold">What would you like to call this device?</div>
          <div className="mt-2 grid grid-cols-2 gap-1.5" role="radiogroup">
            {[...SUGGESTIONS, "other"].map((s) => (
              <label key={s} className={`flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 ${choice === s ? "border-violet bg-[#f3edfc]" : "border-line"}`}>
                <input type="radio" name="device_name" checked={choice === s} onChange={() => setChoice(s)} className="accent-[#6826d4]" />
                <span>{s === "other" ? "Other name" : s}</span>
              </label>
            ))}
          </div>
          {choice === "other" && (
            <label className="mt-2 block">
              <span className="label">Device name</span>
              <input value={other} onChange={(e) => setOther(e.target.value)} maxLength={30} autoFocus className="field" placeholder="e.g. Upstairs till" />
            </label>
          )}
          {error && <p className="mt-2 text-bad">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={pending || !name} onClick={add} className="btn-primary flex-[2] py-3">
              {pending ? "One moment…" : `Add ${name || "device"}`}
            </button>
            <button type="button" onClick={() => setAdding(false)} className="btn-ghost flex-1 py-3">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="btn-primary mt-1 w-full py-3">
          + Add shared device
        </button>
      )}
      {link && !devices.some((d) => d.id === link.deviceId) && <SetupPanel link={link} onClose={() => setLink(null)} />}
    </div>
  );
}
