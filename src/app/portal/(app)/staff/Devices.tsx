"use client";

import { useState, useTransition } from "react";
import { MIcon } from "@/components/MIcon";
import { addDeviceAction, revokeDeviceAction, setupLinkAction, unlockDeviceFromPortal, type SetupLink } from "../../device-actions";

export type DeviceRow = { id: string; name: string; setUp: boolean; locked: boolean; sub: string };

const SUGGESTIONS = ["Main Counter", "Till 1", "Reception", "Front Desk", "Shop Phone"];
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple";
const outlineBtn = `inline-flex min-h-[40px] items-center justify-center gap-s-xs rounded-st border border-light-outline-variant bg-light-surface px-s-md font-label text-label-md text-light-on-surface hover:border-light-primary ${focus}`;
const primaryBtn = `inline-flex min-h-[40px] items-center justify-center gap-s-xs rounded-st bg-light-primary px-s-md font-label text-label-md text-light-on-primary hover:bg-light-primary-hover disabled:opacity-60 ${focus}`;
const menuItem = `w-full rounded-st-sm px-s-md py-s-sm text-left font-label text-label-md text-light-on-surface hover:bg-light-background ${focus}`;

export function CopyButton({ text, label = "Copy link", className = outlineBtn }: { text: string; label?: string; className?: string }) {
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
      <MIcon name={done ? "check" : "content_copy"} size={16} />
      {done ? "Copied" : label}
    </button>
  );
}

export function StatusChip({ tone, children }: { tone: "good" | "wait" | "off"; children: React.ReactNode }) {
  const c =
    tone === "good"
      ? "bg-success-container text-on-success-container"
      : tone === "wait"
        ? "bg-warning-container text-on-warning-container"
        : "bg-light-surface-container text-light-on-surface-variant";
  return <span className={`shrink-0 rounded-full px-s-sm py-s-xs font-label text-label-sm ${c}`}>{children}</span>;
}

/** Stitch setup panel: single-use link (copy), QR for the counter device, or open it on this device. */
function SetupPanel({ link, onClose }: { link: SetupLink; onClose: () => void }) {
  return (
    <div className="flex flex-col gap-s-sm rounded-st-md bg-light-surface-container p-s-md">
      <div className="flex flex-col gap-s-xs">
        <span className="font-label text-label-md text-light-on-primary-container">Set up {link.name}</span>
        <span className="break-all font-mono text-body-sm text-light-on-primary-container">{link.url.replace(/^https?:\/\//, "")}</span>
      </div>
      <p className="font-body text-body-sm text-light-on-surface-variant">
        On the counter phone or tablet, scan this with the camera. The code works once and runs out in {link.minutes} minutes.
      </p>
      <div className="mx-auto w-[160px] rounded-st bg-white p-s-sm" dangerouslySetInnerHTML={{ __html: link.qr }} />
      <div className="grid grid-cols-2 gap-s-sm">
        <CopyButton text={link.url} />
        <a href={link.url} className={outlineBtn}>
          <MIcon name="open_in_new" size={16} />
          This device
        </a>
      </div>
      <button type="button" onClick={onClose} className={`min-h-[36px] rounded-st font-label text-label-md text-light-on-surface-variant hover:bg-light-surface ${focus}`}>
        Done
      </button>
    </div>
  );
}

/** The Shared devices card of the Stitch "Staff & Devices" screen. `footer` = the quick staff switching setting. */
export function Devices({ devices, footer }: { devices: DeviceRow[]; footer?: React.ReactNode }) {
  const [adding, setAdding] = useState(false);
  const [choice, setChoice] = useState(SUGGESTIONS.find((s) => !devices.some((d) => d.name.toLowerCase() === s.toLowerCase())) ?? "other");
  const [other, setOther] = useState("");
  const [link, setLink] = useState<SetupLink | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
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
      setMenu(null);
      const l = await setupLinkAction(id);
      if (l) setLink(l);
    });

  return (
    <article className="flex flex-col justify-between gap-s-lg rounded-st-lg border border-light-outline-variant bg-light-surface p-s-lg sm:p-s-xl">
      <div className="flex flex-col gap-s-md">
        <div className="flex items-start justify-between gap-s-md">
          <div className="flex flex-col gap-s-xs">
            <div className="flex items-center gap-s-sm">
              <MIcon name="tablet_mac" size={22} className="hidden text-light-primary lg:block" />
              <h2 className="font-title text-title-lg text-light-on-surface">Shared devices</h2>
            </div>
            <p className="hidden font-body text-body-md text-light-on-surface-variant lg:block">One phone or tablet shared by your team. No PIN needed for everyday scans.</p>
          </div>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className={`inline-flex min-h-[40px] shrink-0 items-center gap-s-xs rounded-st border border-light-primary bg-light-surface px-s-md font-label text-label-md text-light-primary hover:bg-light-surface-container ${focus}`}
          >
            <MIcon name="add_to_home_screen" size={18} className="hidden lg:block" />
            Add shared device
          </button>
        </div>
        <p className="font-body text-body-sm text-light-on-surface-variant lg:hidden">One phone or tablet shared by your team. No PIN needed for everyday scans.</p>

        {adding && (
          <div className="flex flex-col gap-s-sm rounded-st-md border border-light-outline-variant bg-light-background p-s-md">
            <p className="font-title text-title-md text-light-on-surface">What would you like to call this device?</p>
            <div className="grid grid-cols-2 gap-s-xs" role="radiogroup">
              {[...SUGGESTIONS, "other"].map((s) => (
                <label
                  key={s}
                  className={`flex min-h-[40px] cursor-pointer items-center gap-s-sm rounded-st border px-s-sm font-label text-label-md ${choice === s ? "border-light-primary bg-light-surface-container text-light-on-primary-container" : "border-light-outline-variant bg-light-surface text-light-on-surface"}`}
                >
                  <input type="radio" name="device_name" checked={choice === s} onChange={() => setChoice(s)} className="accent-[#6826d4]" />
                  <span>{s === "other" ? "Other name" : s}</span>
                </label>
              ))}
            </div>
            {choice === "other" && (
              <label className="flex flex-col gap-s-xs">
                <span className="font-label text-label-md text-light-on-surface">Device name</span>
                <input
                  value={other}
                  onChange={(e) => setOther(e.target.value)}
                  maxLength={30}
                  autoFocus
                  placeholder="e.g. Upstairs till"
                  className="min-h-[44px] rounded-st border border-light-outline bg-light-surface px-s-md font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-brand-purple/20"
                />
              </label>
            )}
            {error && <p role="alert" className="font-body text-body-sm text-light-error">{error}</p>}
            <div className="flex gap-s-sm">
              <button type="button" disabled={pending || !name} onClick={add} className={`${primaryBtn} flex-[2]`}>
                {pending ? "One moment…" : `Add ${name || "device"}`}
              </button>
              <button type="button" onClick={() => setAdding(false)} className={`${outlineBtn} flex-1`}>
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="divide-y divide-light-outline-variant border-t border-light-outline-variant">
          {devices.length === 0 && <p className="py-s-md font-body text-body-sm text-light-on-surface-variant">No shared devices yet.</p>}
          {devices.map((d) => (
            <div key={d.id} className="flex flex-col gap-s-sm py-s-md">
              <div className="flex items-center justify-between gap-s-md">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-title text-title-md text-light-on-surface">{d.name}</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">{d.sub}</span>
                </div>
                <div className="relative flex items-center gap-s-xs">
                  <StatusChip tone={d.locked || !d.setUp ? "wait" : "good"}>{d.locked ? "Locked" : d.setUp ? "Active" : "Pending"}</StatusChip>
                  <button
                    type="button"
                    aria-label={`${d.name} actions`}
                    aria-expanded={menu === d.id}
                    onClick={() => {
                      setMenu(menu === d.id ? null : d.id);
                      setConfirmRemove(null);
                    }}
                    className={`flex h-[36px] w-[36px] items-center justify-center rounded-st text-light-on-surface-variant hover:bg-light-background ${focus}`}
                  >
                    <MIcon name="more_vert" size={20} />
                  </button>
                  {menu === d.id && (
                    <div className="absolute right-0 top-[40px] z-30 flex w-[220px] flex-col rounded-st-md border border-light-outline-variant bg-light-surface p-s-xs shadow-md">
                      <button type="button" disabled={pending} onClick={() => setup(d.id)} className={menuItem}>
                        {d.setUp ? "Set up on a new phone" : "Show setup QR & link"}
                      </button>
                      {d.locked && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => {
                            setMenu(null);
                            start(() => unlockDeviceFromPortal(d.id));
                          }}
                          className={menuItem}
                        >
                          Unlock
                        </button>
                      )}
                      {confirmRemove === d.id ? (
                        <div className="flex flex-col gap-s-xs p-s-sm">
                          <p className="font-body text-body-sm text-light-on-surface-variant">It stops scanning straight away. Its past activity is kept.</p>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => start(() => revokeDeviceAction(d.id))}
                            className={`min-h-[36px] rounded-st bg-light-error px-s-sm font-label text-label-md text-light-on-error ${focus}`}
                          >
                            Yes, remove access
                          </button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setConfirmRemove(d.id)} className={`${menuItem} text-light-error`}>
                          Remove
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
              {link?.deviceId === d.id && <SetupPanel link={link} onClose={() => setLink(null)} />}
            </div>
          ))}
        </div>
        {link && !devices.some((d) => d.id === link.deviceId) && <SetupPanel link={link} onClose={() => setLink(null)} />}
        <p className="flex items-center gap-s-xs font-body text-body-sm text-light-on-surface-variant">
          <MIcon name="lock" size={16} className="text-light-primary" />
          <span>Shared scanners cannot access your owner dashboard without your sign-in.</span>
        </p>
      </div>
      {footer}
    </article>
  );
}
