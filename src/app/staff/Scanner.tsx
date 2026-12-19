"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { termsFor, type Terms } from "@/lib/terms";
import { confirmScanAction, extraStampAction, giveTreatAction, redeemAction, sendTreatAction, scanAction, undoAction, type ConfirmView, type ScanView, type StaffCardView } from "./actions";

/**
 * The staff screen. One job: point the camera at the customer's card.
 * The stamp (or points) is added the moment the code is read: no extra tap.
 * Then: big name (to check it's their card), progress, Undo, "+1" for extra purchases, and Give reward if one is ready.
 * Staff approval mode (owner setting): the scan shows the qualifying purchase first and staff tap "Confirm & add".
 */

type TreatOptions = { canSend: boolean; canCustom: boolean; presets: string[] };
type Props = {
  mode: "stamps" | "points";
  stampsRequired: number;
  pointsRequired: number;
  pointsPerVisit: number;
  stampsPerVisit?: number;
  rewardText: string;
  accent: string;
  maxPerDay: number;
  treats: TreatOptions;
  /** Shared counter device: sensitive actions ask for a personal PIN; the last scan is shown while idle. */
  shared?: boolean;
  lastScan?: { name: string; progress: string } | null;
};

type TreatInput = { preset: string } | { title: string; message: string; days: number | null };
/** A sensitive action waiting for a staff PIN (shared devices only). */
type PinAsk = { kind: "undo"; error?: string } | { kind: "send"; treat: TreatInput; error?: string } | null;

/** The treat steps that temporarily replace the bottom buttons. */
type Sheet =
  | { kind: "give"; id: string; title: string }
  | { kind: "pick" }
  | { kind: "send"; preset: string }
  | { kind: "custom" }
  | null;

const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

function errorText(r: Extract<ScanView, { ok: false }>, fallbackMax: number, t: Terms): { title: string; body: string } {
  const maxPerDay = r.maxPerDay ?? fallbackMax;
  switch (r.error) {
    case "not_found":
      return { title: "Card not found", body: "This isn't one of your shop's cards." };
    case "expired_code":
      return { title: "Code expired", body: "Ask them to open their card again. Screenshots don't work." };
    case "already_today":
      return maxPerDay === 1
        ? { title: "Already scanned today", body: t.mode === "stamps" ? "One stamp per day." : "Points once per day." }
        : { title: "Daily limit reached", body: `Up to ${maxPerDay} visits a day.` };
    case "too_soon":
      return { title: "Scanned a moment ago", body: `Next scan in ${r.minutesLeft ?? 1} min. Bought more? Tap ${t.extra}.` };
    case "no_recent_visit":
      return { title: "Scan their card first", body: `${t.extra} only works straight after a scan.` };
    default:
      return { title: "Signed out", body: "Open your staff link and enter your PIN." };
  }
}

/** Amber "hold on" rather than red "something is wrong". */
const isLimit = (r: ScanView | null) => r?.ok === false && (r.error === "already_today" || r.error === "too_soon");

export function Scanner(p: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const scanner = useRef<{ start: () => Promise<void>; stop: () => void; destroy: () => void } | null>(null);
  const [result, setResult] = useState<ScanView | null>(null);
  const [card, setCard] = useState<StaffCardView | null>(null);
  const [undoId, setUndoId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [added, setAdded] = useState(0);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [sendKey, setSendKey] = useState(newKey);
  const [noticeBad, setNoticeBad] = useState(false);
  const [pinAsk, setPinAsk] = useState<PinAsk>(null);
  const [lastOk, setLastOk] = useState(p.lastScan ?? null);
  // Use the rules that came back with the card (fresh from the server), else the ones the page loaded with.
  const t = termsFor(
    card?.rules ?? { mode: p.mode, stamps_required: p.stampsRequired, points_required: p.pointsRequired, points_per_visit: p.pointsPerVisit, stamps_per_visit: p.stampsPerVisit ?? 1 },
  );
  const [typing, setTyping] = useState(false);
  const [camError, setCamError] = useState(false);
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState<ConfirmView | null>(null);
  const busy = useRef(false);

  /** Show what a scan (or a staff confirm) did. */
  const show = useCallback((r: ScanView) => {
      setConfirm(null);
      setResult(r);
      if (r.ok) setLastOk({ name: r.card.firstName, progress: termsFor(r.card.rules).progress(r.card.stamps, r.card.points) });
      setCard(r.card ?? null);
      setUndoId(r.ok ? r.eventId : (r.undoEventId ?? null));
      setNotice(
        r.ok && r.birthday
          ? `🎂 It's ${r.card.firstName}'s birthday week! ${r.birthday} is on their card.`
          : r.ok && r.surprise
          ? `🎉 Surprise! ${r.card.firstName} just won: ${r.surprise}. Give it now or next time.`
          : r.ok && r.secondVisit
            ? `👋 First visit! Their second-visit treat is on their card: ${r.secondVisit}.`
          : r.ok && r.referral
            ? `💜 Refer a friend reward: ${r.referral}`
            : r.ok && r.bonusApplied
              ? `🎁 Bonus ${t.mode === "stamps" ? "stamp" : "points"} added (their "we miss you" offer)`
              : null,
      );
      setNoticeBad(false);
      setAdded(r.ok ? 1 : 0);
  }, []);

  const handle = useCallback((raw: string) => {
    if (busy.current) return;
    busy.current = true;
    scanner.current?.stop();
    if (navigator.vibrate) navigator.vibrate(60);
    start(async () => {
      const r = await scanAction(raw);
      if (r.ok === null) {
        // Staff approval: check the purchase first.
        setResult(null);
        setConfirm(r);
        setCard(r.card);
        setUndoId(null);
        setNotice(null);
        setAdded(0);
        return;
      }
      show(r);
    });
  }, [show]);

  const doConfirm = () =>
    confirm &&
    start(async () => {
      show(await confirmScanAction(confirm.ticket));
    });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { default: QrScanner } = await import("qr-scanner");
      if (cancelled || !video.current) return;
      const s = new QrScanner(video.current, (res) => handle(res.data), {
        preferredCamera: "environment",
        highlightScanRegion: true,
        highlightCodeOutline: true,
        maxScansPerSecond: 8,
      });
      scanner.current = s;
      s.start().catch(() => setCamError(true));
    })();
    return () => {
      cancelled = true;
      scanner.current?.destroy();
    };
  }, [handle]);

  const next = useCallback(() => {
    setResult(null);
    setConfirm(null);
    setCard(null);
    setUndoId(null);
    setNotice(null);
    setAdded(0);
    setSheet(null);
    setPinAsk(null);
    busy.current = false;
    scanner.current?.start().catch(() => setCamError(true));
  }, []);

  // USB / Bluetooth barcode scanners act as a keyboard: they "type" the QR text very fast, then Enter.
  // Listen on the whole page (no input needs focus, so the iPad's on-screen keyboard never pops up).
  // A new scan on the result screen moves straight on to the next customer.
  useEffect(() => {
    let buf = "";
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      const now = Date.now();
      if (now - last > 300) buf = ""; // people type slowly; scanners don't
      last = now;
      if (e.key === "Enter" || e.key === "Tab") {
        const raw = buf.trim();
        buf = "";
        if (raw.length >= 8) {
          e.preventDefault();
          if (busy.current) next();
          handle(raw);
        }
        return;
      }
      if (e.key.length === 1) buf += e.key;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handle, next]);

  const doUndo = (pin?: string) =>
    undoId &&
    start(async () => {
      const r = await undoAction(undoId, pin);
      if (!r) return say("Signed out. Enter your PIN again.", true);
      if ("pinRequired" in r) return setPinAsk({ kind: "undo", error: r.error });
      setPinAsk(null);
      if (r.card) setCard(r.card);
      setUndoId(null);
      setNotice("Undone");
      setNoticeBad(false);
    });

  const doExtra = () =>
    card &&
    start(async () => {
      const r = await extraStampAction(card.id);
      if (r.card) setCard(r.card);
      if (r.ok) {
        setResult(r);
        setUndoId(r.eventId);
        setAdded((n) => n + 1);
        setNotice(r.rewardJustEarned ? "🎁 Reward unlocked!" : null);
        setNoticeBad(false);
      } else {
        const e = errorText(r, p.maxPerDay, t);
        setNotice(`${e.title}. ${e.body}`);
        setNoticeBad(true);
      }
    });

  const say = (text: string, bad = false) => {
    setNotice(text);
    setNoticeBad(bad);
  };

  const doGiveTreat = (id: string) =>
    start(async () => {
      const r = await giveTreatAction(id);
      setSheet(null);
      if (!r) return say("Signed out. Enter your PIN again.", true);
      if (!r.ok) return say(r.error, true);
      setCard(r.card);
      say(`Treat given: ${r.title} ✓`);
    });

  const doSendTreat = (treat: TreatInput, pin?: string) =>
    card &&
    start(async () => {
      const r = await sendTreatAction(card.id, sendKey, treat, pin);
      if (!r.ok && r.pinRequired) return setPinAsk({ kind: "send", treat, error: pin ? r.error : undefined });
      setPinAsk(null);
      if (!r.ok) return say(r.error, true);
      setSheet(null);
      setSendKey(newKey()); // the next treat is a new one; a retry of this one reuses the key
      setCard(r.card);
      say(`🎁 ${r.title} sent ✓ ${r.delivered}`);
    });

  const doRedeem = () =>
    card &&
    start(async () => {
      const r = await redeemAction(card.id);
      if (r) {
        setCard(r.card);
        setUndoId(r.eventId);
        setNotice(`Reward given: ${p.rewardText}`);
        setNoticeBad(false);
      }
    });

  const showing = result !== null || confirm !== null;
  const err = result && !result.ok ? errorText(result, p.maxPerDay, t) : null;
  const canExtra = card && (result?.ok || (result?.ok === false && result.error === "too_soon"));

  return (
    <div className="flex flex-1 flex-col">
      {/* Camera */}
      <div className={`relative overflow-hidden rounded-3xl bg-ink ${showing ? "hidden" : "flex-1"}`} style={{ minHeight: 360 }}>
        <video ref={video} className="absolute inset-0 h-full w-full object-cover" muted playsInline />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-5 text-center text-lg font-medium text-white">
          {pending ? "Checking…" : camError ? "Camera blocked. Allow camera, or type the code." : "Scan customer card"}
        </div>
      </div>

      {!showing && lastOk && (
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-good text-sm text-good" aria-hidden>
            ✓
          </span>
          <div className="min-w-0">
            <div className="font-semibold">Last scan successful</div>
            <div className="truncate text-sm text-ink-soft">
              {lastOk.name} · {lastOk.progress}
            </div>
          </div>
        </div>
      )}

      {!showing && (
        <div className="mt-3">
          {typing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const v = new FormData(e.currentTarget).get("code");
                if (v) handle(String(v));
              }}
              className="flex gap-2"
            >
              <input name="code" autoFocus placeholder="ABCD-1234" className="field flex-1 font-mono uppercase tracking-widest" />
              <button className="btn-primary">Go</button>
            </form>
          ) : (
            <button onClick={() => setTyping(true)} className="btn-ghost w-full">
              Type card number instead
            </button>
          )}
        </div>
      )}

      {/* Result */}
      {showing && (
        <div className="flex flex-1 flex-col">
          <div
            className={`rounded-3xl p-6 text-center ${confirm ? "bg-soft" : err ? (isLimit(result) ? "bg-gold/25" : "bg-bad/10") : "bg-good/10"}`}
          >
            {confirm ? (
              <>
                <div className="text-sm font-semibold uppercase tracking-[0.18em] text-violet">Check the purchase</div>
                <div className="mt-2 text-3xl font-semibold">{confirm.condition}</div>
                {confirm.terms && <div className="mt-1 text-ink-soft">{confirm.terms}</div>}
              </>
            ) : err ? (
              <>
                <div className="text-5xl">{isLimit(result) ? "✋" : "⚠️"}</div>
                <div className="mt-2 text-2xl font-semibold">{err.title}</div>
                <div className="mt-1 text-ink-soft">{err.body}</div>
              </>
            ) : (
              <>
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-good text-3xl text-white">✓</div>
                <div className="mt-3 text-2xl font-semibold">{t.added(added)}</div>
              </>
            )}
          </div>

          {card && (
            <div className="panel mt-4 text-center">
              <div className="text-sm uppercase tracking-[0.18em] text-ink-soft">Customer</div>
              <div className="font-display text-5xl font-semibold">{card.firstName}</div>
              <div className="mt-1 text-sm text-ink-soft">
                {card.visits} {card.visits === 1 ? "visit" : "visits"} · since {card.memberSince}
              </div>
              <div className="mt-4 text-2xl font-semibold">
                {t.progress(card.stamps, card.points)}
              </div>
              {card.treats.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSheet({ kind: "give", id: t.id, title: t.title })}
                  disabled={pending}
                  className="btn-gold mt-5 w-full py-5 text-xl"
                >
                  🎁 Give treat: {t.title}
                </button>
              ))}
              {card.rewards > 0 && (
                <button onClick={doRedeem} disabled={pending} className="btn-gold mt-5 w-full py-5 text-xl">
                  🎁 Give reward{card.rewards > 1 ? ` (${card.rewards} ready)` : ""}
                </button>
              )}
            </div>
          )}

          {notice && <div className={`mt-3 text-center text-lg font-medium ${noticeBad ? "text-bad" : "text-good"}`}>{notice}</div>}

          {pinAsk ? (
            <PinSheet
              title={pinAsk.kind === "undo" ? "Undo needs your staff PIN" : "Sending a treat needs your staff PIN"}
              error={pinAsk.error}
              pending={pending}
              onPin={(pin) => (pinAsk.kind === "undo" ? doUndo(pin) : doSendTreat(pinAsk.treat, pin))}
              onCancel={() => setPinAsk(null)}
            />
          ) : sheet ? (
            <TreatSheet
              sheet={sheet}
              name={card?.firstName ?? ""}
              options={p.treats}
              pending={pending}
              onPick={setSheet}
              onGive={doGiveTreat}
              onSend={doSendTreat}
              onCancel={() => setSheet(null)}
            />
          ) : confirm ? (
            <button onClick={doConfirm} disabled={pending} className="btn-primary mt-4 w-full py-5 text-xl">
              {pending ? "Adding…" : `✓ Confirm & add ${t.mode === "stamps" ? (t.perVisit === 1 ? "stamp" : "stamps") : "points"}`}
            </button>
          ) : (
            <>
              {canExtra && (
                <button onClick={doExtra} disabled={pending} className="btn-ghost mt-4 w-full py-4 text-xl">
                  {t.extra} <span className="ml-1 text-base font-normal text-ink-soft">bought more</span>
                </button>
              )}
              {card && p.treats.canSend && (
                <button onClick={() => setSheet({ kind: "pick" })} disabled={pending} className="btn-ghost mt-3 w-full py-4 text-xl">
                  🎁 Send a treat
                </button>
              )}
            </>
          )}

          <div className={`mt-auto flex gap-3 pt-5 ${sheet || pinAsk ? "hidden" : ""}`}>
            {undoId && (
              <button onClick={() => doUndo()} disabled={pending} className="btn-ghost flex-1">
                ↩ Undo
              </button>
            )}
            <button onClick={next} className={`${confirm ? "btn-ghost" : "btn-primary"} flex-[2] py-5 text-xl`}>
              {confirm ? "No purchase, skip" : "Next customer"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function TreatSheet(props: {
  sheet: NonNullable<Sheet>;
  name: string;
  options: TreatOptions;
  pending: boolean;
  onPick: (s: Sheet) => void;
  onGive: (id: string) => void;
  onSend: (t: { preset: string } | { title: string; message: string; days: number | null }) => void;
  onCancel: () => void;
}) {
  const { sheet, name, options, pending } = props;
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [days, setDays] = useState<number | null>(30);
  const cancel = (
    <button onClick={props.onCancel} disabled={pending} className="btn-ghost w-full">
      Cancel
    </button>
  );

  if (sheet.kind === "give") {
    return (
      <div className="panel mt-4 flex flex-col gap-3 text-center">
        <div className="text-xl">
          Give <b>{sheet.title}</b> to {name}?
        </div>
        <button onClick={() => props.onGive(sheet.id)} disabled={pending} className="btn-gold w-full py-5 text-xl">
          {pending ? "…" : "✓ Yes, give it"}
        </button>
        {cancel}
      </div>
    );
  }
  if (sheet.kind === "send") {
    return (
      <div className="panel mt-4 flex flex-col gap-3 text-center">
        <div className="text-xl">
          Send <b>{sheet.preset}</b> to {name}?
        </div>
        <p className="text-sm text-ink-soft">It goes on their card for next time (lasts 30 days).</p>
        <button onClick={() => props.onSend({ preset: sheet.preset })} disabled={pending} className="btn-primary w-full py-5 text-xl">
          {pending ? "Sending…" : "🎁 Send"}
        </button>
        {cancel}
      </div>
    );
  }
  if (sheet.kind === "custom") {
    return (
      <div className="panel mt-4 flex flex-col gap-3">
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Treat, e.g. Free cake" className="field" />
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={300}
          rows={2}
          placeholder={`Message (optional), e.g. Thanks for being such a lovely regular, ${name}!`}
          className="field"
        />
        <div className="flex gap-2">
          {([[7, "1 week"], [30, "1 month"], [null, "No end date"]] as const).map(([d, label]) => (
            <button key={label} type="button" onClick={() => setDays(d)} className={`btn flex-1 border-2 px-2 ${days === d ? "border-violet bg-soft" : "border-line"}`}>
              {label}
            </button>
          ))}
        </div>
        <button onClick={() => props.onSend({ title, message, days })} disabled={pending || !title.trim()} className="btn-primary w-full py-5 text-xl disabled:opacity-50">
          {pending ? "Sending…" : `🎁 Send to ${name}`}
        </button>
        {cancel}
      </div>
    );
  }
  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        {options.presets.map((t) => (
          <button key={t} onClick={() => props.onPick({ kind: "send", preset: t })} className="btn-ghost min-h-20 py-4 text-lg leading-tight">
            {t}
          </button>
        ))}
        {options.canCustom && (
          <button onClick={() => props.onPick({ kind: "custom" })} className="btn-ghost min-h-20 py-4 text-lg leading-tight">
            ✏️ Custom treat
          </button>
        )}
      </div>
      {cancel}
    </div>
  );
}

/** Four-digit PIN for a sensitive action on a shared device. Submits on the 4th digit. */
function PinSheet(props: { title: string; error?: string; pending: boolean; onPin: (pin: string) => void; onCancel: () => void }) {
  const [pin, setPin] = useState("");
  const press = (d: string) => {
    const nextPin = (pin + d).slice(0, 4);
    setPin(nextPin);
    if (nextPin.length === 4) {
      props.onPin(nextPin);
      setPin("");
    }
  };
  return (
    <div className="mt-4 rounded-3xl border border-line bg-white p-4" role="dialog" aria-label={props.title}>
      <div className="text-center font-semibold">{props.title}</div>
      <div className="mt-3 flex justify-center gap-3" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`h-4 w-4 rounded-full border-2 border-violet ${i < pin.length ? "bg-violet" : ""}`} />
        ))}
      </div>
      <div className="h-6 text-center text-bad">{props.error && !props.pending ? props.error : ""}</div>
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((d, i) =>
          d === "" ? (
            <div key={i} />
          ) : (
            <button
              type="button"
              key={i}
              aria-label={d === "⌫" ? "Delete" : d}
              disabled={props.pending}
              onClick={() => (d === "⌫" ? setPin((x) => x.slice(0, -1)) : press(d))}
              className="btn-ghost h-14 text-2xl"
            >
              {d}
            </button>
          ),
        )}
      </div>
      <button onClick={props.onCancel} disabled={props.pending} className="btn-ghost mt-3 w-full">
        Cancel
      </button>
    </div>
  );
}
