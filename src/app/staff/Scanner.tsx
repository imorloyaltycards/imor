"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { termsFor, type Terms } from "@/lib/terms";
import { MIcon } from "@/components/MIcon";
import { confirmScanAction, lookupAction, type LookupMatch, type ScanReply, extraStampAction, giveTreatAction, redeemAction, sendTreatAction, scanAction, undoAction, type ConfirmView, type ScanView, type StaffCardView } from "./actions";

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
  /** "Larks Café · Main Counter" (or the staff member / owner) for the result card's top line. */
  context: string;
  approval: "auto" | "staff";
};

type TreatInput = { preset: string } | { title: string; message: string; days: number | null };
/** A sensitive action waiting for a staff PIN (shared devices only). */
type PinAsk = { kind: "undo"; error?: string } | { kind: "lookup"; raw: string; error?: string } | { kind: "send"; treat: TreatInput; error?: string } | null;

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
      return { title: "Card not found", body: "This card isn't from this business." };
    case "expired_code":
      return { title: "Code expired", body: "Ask them to open their card again. Screenshots don't work." };
    case "already_today":
      return maxPerDay === 1
        ? { title: "Already scanned today", body: t.mode === "stamps" ? "One stamp per day." : "Points once per day." }
        : { title: "Daily limit reached", body: `Up to ${maxPerDay} visits a day.` };
    case "too_soon":
      return { title: "Scanned a moment ago", body: `Next scan in ${r.minutesLeft ?? 1} min. Bought more? Tap "${t.extra}".` };
    case "no_recent_visit":
      return { title: "Scan their card first", body: `"${t.extra}" only works straight after a scan.` };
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
  const [code, setCode] = useState("");
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [matches, setMatches] = useState<LookupMatch[] | null>(null);
  const [live, setLive] = useState(false);
  /** How a card was found without a scan ("Found by mobile number" / "Card code typed in"); such finds always need Confirm. */
  const [via, setVia] = useState<string | null>(null);
  const [saveReward, setSaveReward] = useState(false);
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

  const handle = useCallback((raw: string, typed = false) => {
    if (busy.current) return;
    busy.current = true;
    scanner.current?.stop();
    if (navigator.vibrate) navigator.vibrate(60);
    start(async () => {
      const r = await scanAction(raw, typed);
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
      s.start().then(() => setLive(true)).catch(() => setCamError(true));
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
    setMatches(null);
    setVia(null);
    setSaveReward(false);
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

  const doLookup = (raw: string, pin?: string) =>
    start(async () => {
      const r = await lookupAction(raw, pin);
      if ("pinRequired" in r) return setPinAsk({ kind: "lookup", raw, error: pin ? r.error : undefined });
      setPinAsk(null);
      if (!r.ok) return setLookupMsg(r.error);
      setLookupMsg(null);
      setCode("");
      if (r.matches.length === 1) return openReply(r.matches[0].reply);
      setMatches(r.matches);
    });

  /** A lookup result opens like a scan in staff approval: nothing is added until staff confirm. */
  const openReply = (r: ScanReply) => {
    busy.current = true;
    scanner.current?.stop();
    setMatches(null);
    setVia("Found by mobile number");
    if (r.ok === null) {
      setResult(null);
      setConfirm(r);
      setCard(r.card);
      setUndoId(null);
      setNotice(null);
      setAdded(0);
    } else show(r);
  };

  const submitCode = (raw: string) => {
    const v = raw.trim();
    if (!v) return;
    setLookupMsg(null);
    // A mobile number looks the customer up; anything else is the code printed under their QR.
    if (/^[+\d\s()-]{10,}$/.test(v) && /\d{10}/.test(v.replace(/\D/g, ""))) doLookup(v);
    else {
      setCode("");
      setVia("Card code typed in");
      handle(v, true);
    }
  };

  const showing = result !== null || confirm !== null;
  const err = result && !result.ok ? errorText(result, p.maxPerDay, t) : null;
  const canExtra = card && (result?.ok || (result?.ok === false && result.error === "too_soon"));
  const unitWord = t.mode === "stamps" ? (t.perVisit === 1 ? "stamp" : "stamps") : "points";
  const meta = `${p.context} · ${via ? via : confirm || p.approval === "staff" ? "Staff approval" : "Automatic"}`;
  const tone = confirm ? "border-light-primary" : err ? (isLimit(result) ? "border-warning/50" : "border-light-error/40") : "border-success/40";

  return (
    <div className="grid flex-1 content-start gap-s-md sm:grid-cols-2 sm:items-start sm:gap-s-lg">
      {/* Camera + manual entry */}
      <section
        className={`flex-col gap-s-md rounded-st-lg border border-light-outline-variant bg-light-surface p-s-md sm:p-s-lg ${showing || matches ? "hidden sm:flex" : "flex"}`}
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-st-lg bg-deep-plum text-on-deep-plum">
          <video ref={video} className="absolute inset-0 h-full w-full object-cover" muted playsInline />
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-s-sm p-s-md text-center">
            <div className="flex h-[104px] w-[104px] items-center justify-center rounded-st-lg border-2 border-soft-lavender/70 lg:h-[140px] lg:w-[140px]">
              {!live && <MIcon name="qr_code_scanner" size={36} className="text-soft-lavender" />}
            </div>
            <p className="rounded-st bg-deep-plum/60 px-s-sm font-body text-label-sm text-soft-lavender sm:text-body-md" aria-live="polite">
              {pending ? "Checking…" : camError ? "Camera blocked. Allow the camera, or find them by mobile number." : "Point at the customer's loyalty card"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setCamError(false);
            scanner.current?.start().then(() => setLive(true)).catch(() => setCamError(true));
          }}
          className={`${PRIMARY} min-h-[52px]`}
        >
          <MIcon name="qr_code_scanner" size={22} />
          Scan customer card
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitCode(code);
          }}
          className="flex items-center gap-s-xs border-t border-light-outline-variant pt-s-md"
        >
          <input
            name="code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="text"
            autoComplete="off"
            aria-label="Mobile number or card code"
            placeholder="Find by mobile number…"
            className="min-h-[44px] min-w-0 flex-1 rounded-st border border-light-outline bg-light-background px-s-sm font-body text-body-md"
          />
          <button disabled={pending || !code.trim()} className="min-h-[44px] rounded-st border border-light-outline-variant bg-light-surface px-s-md font-label text-label-md hover:border-light-primary disabled:opacity-60">
            Look up
          </button>
        </form>
        {lookupMsg && <p className="-mt-s-xs font-body text-body-sm text-light-error">{lookupMsg}</p>}
        {pinAsk?.kind === "lookup" && (
          <PinSheet title="Looking up a customer needs your staff PIN" error={pinAsk.error} pending={pending} onPin={(pin) => doLookup(pinAsk.raw, pin)} onCancel={() => setPinAsk(null)} />
        )}
      </section>

      {/* Several cards share this number: pick by first name */}
      {matches && (
        <section className="flex flex-col gap-s-sm rounded-st-lg border border-light-primary bg-light-surface p-s-md sm:p-s-lg">
          <h2 className="font-title text-title-md">Which customer?</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">Ask their first name. Nothing is added until you confirm.</p>
          {matches.map((m, i) => (
            <button key={i} onClick={() => openReply(m.reply)} className={`${SECONDARY} min-h-[52px] justify-between`}>
              <span className="font-title text-title-md">{m.firstName}</span>
              <span className="text-light-on-surface-variant">mobile ending {m.last4}</span>
            </button>
          ))}
          <button onClick={next} className="min-h-[44px] font-label text-label-md text-light-on-surface-variant">
            Cancel
          </button>
        </section>
      )}

      {/* Idle: the last successful scan, so staff can glance back at it */}
      {!showing && !matches && lastOk && (
        <section className="flex flex-col gap-s-sm rounded-st-lg border border-success/40 bg-light-surface p-s-md sm:p-s-lg">
          <span className="font-label text-label-sm text-light-on-surface-variant">{meta}</span>
          <div className="flex items-center gap-s-sm">
            <MIcon name="check_circle" size={24} className="text-success" />
            <div className="min-w-0">
              <div className="font-title text-title-md">Last scan successful</div>
              <div className="truncate font-body text-label-sm text-light-on-surface-variant">
                {lastOk.name} · {lastOk.progress}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Result */}
      {showing && (
        <section className={`flex flex-col gap-s-md rounded-st-lg border bg-light-surface p-s-md sm:p-s-lg ${tone}`} aria-live="polite">
          <div className="flex items-start justify-between gap-s-sm">
            <span className={`font-label text-label-sm ${confirm ? "text-light-primary" : "text-light-on-surface-variant"}`}>{meta}</span>
            {result?.ok && added > 0 && (
              <span className="shrink-0 rounded-full bg-success-container px-s-sm py-s-xs font-label text-label-sm text-on-success-container tabular-nums">
                +{added * t.perVisit} {t.mode === "stamps" ? (added * t.perVisit === 1 ? "stamp" : "stamps") : "pts"}
              </span>
            )}
          </div>

          {confirm ? (
            <>
              <div className="flex items-center justify-between gap-s-sm">
                <h2 className="font-headline text-headline-md">{confirm.card.firstName}</h2>
                <span className="rounded-full bg-light-surface-container px-s-md py-s-xs font-label text-label-sm text-light-on-primary-container tabular-nums">
                  {t.progress(confirm.card.stamps, confirm.card.points)}
                </span>
              </div>
              <div className="flex gap-s-sm rounded-st bg-light-primary-container p-s-md">
                <MIcon name="info" size={20} className="mt-0.5 text-light-primary" />
                <div>
                  <div className="font-label text-label-sm text-light-primary">Check the purchase</div>
                  <p className="font-body text-body-md text-light-on-primary-container">Qualifying purchase: {confirm.condition}.</p>
                  {confirm.terms && <p className="font-body text-body-sm text-light-on-surface-variant">{confirm.terms}</p>}
                </div>
              </div>
            </>
          ) : err ? (
            <div className="flex items-center gap-s-md">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${isLimit(result) ? "bg-warning-container text-warning" : "bg-light-error-container text-light-error"}`}>
                <MIcon name={isLimit(result) ? "schedule" : "warning"} size={24} />
              </span>
              <div className="min-w-0">
                <h2 className="font-headline text-headline-sm">{err.title}</h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {card ? <b className="font-semibold text-light-on-surface">{card.firstName} · </b> : null}
                  {err.body}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-s-md">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-success-container text-success">
                <MIcon name="check_circle" size={26} />
              </span>
              <div className="min-w-0">
                <h2 className="font-headline text-headline-sm sm:text-headline-md">{t.added(added)}</h2>
                {card && (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    <b className="font-semibold text-light-on-surface">{card.firstName}</b> · {t.progress(card.stamps, card.points)}
                  </p>
                )}
              </div>
            </div>
          )}

          {card && (
            <p className="-mt-s-xs font-body text-label-sm text-light-on-surface-variant">
              {card.visits} {card.visits === 1 ? "visit" : "visits"} · member since {card.memberSince}
            </p>
          )}

          {notice && (
            <p className={`rounded-st px-s-md py-s-sm font-body text-body-md ${noticeBad ? "bg-light-error-container text-light-on-error-container" : "bg-success-container text-on-success-container"}`}>
              {notice}
            </p>
          )}

          {/* Rewards and treats ready to hand over: one tap, no PIN (PINs are only for corrections and discretionary actions) */}
          {card && !confirm && !sheet && !pinAsk && !saveReward && (card.rewards > 0 || card.treats.length > 0) && (
            <div className="flex flex-col gap-s-sm rounded-st border border-light-primary bg-light-primary-container/50 p-s-md">
              <div className="flex items-center gap-s-sm">
                <MIcon name="redeem" size={22} className="text-light-primary" />
                <span className="font-label text-label-md text-light-primary">
                  {card.rewards > 0 ? `Reward ready · ${card.firstName}` : `Treat ready · ${card.firstName}`}
                </span>
              </div>
              {card.rewards > 0 && (
                <button onClick={doRedeem} disabled={pending} className={`${PRIMARY} min-h-[52px]`}>
                  Give reward{card.rewards > 1 ? ` (${card.rewards} ready)` : ""}: {p.rewardText}
                </button>
              )}
              {card.treats.map((tr) => (
                <button key={tr.id} onClick={() => setSheet({ kind: "give", id: tr.id, title: tr.title })} disabled={pending} className={`${SECONDARY} min-h-[48px]`}>
                  Give treat: {tr.title}
                </button>
              ))}
              <button onClick={() => setSaveReward(true)} className="min-h-[40px] font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface">
                Save for next visit
              </button>
            </div>
          )}

          {pinAsk && pinAsk.kind !== "lookup" ? (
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
            <>
              <button onClick={doConfirm} disabled={pending} className={`${PRIMARY} min-h-[56px]`}>
                {pending ? "Adding…" : `Confirm & add ${unitWord}`}
              </button>
              <button onClick={next} className="min-h-[44px] font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface">
                Cancel scan
              </button>
            </>
          ) : (
            <>
              <button onClick={next} className={`${PRIMARY} min-h-[56px]`}>
                Scan next customer
              </button>
              {(canExtra || (card && p.treats.canSend) || undoId) && (
                <div className="flex flex-wrap gap-s-sm">
                  {canExtra && (
                    <button onClick={doExtra} disabled={pending} className={`${SECONDARY} min-h-[48px] flex-1 basis-[45%] whitespace-nowrap`}>
                      <MIcon name="add" size={20} />
                      {t.extra}
                    </button>
                  )}
                  {card && p.treats.canSend && (
                    <button onClick={() => setSheet({ kind: "pick" })} disabled={pending} className={`${SECONDARY} min-h-[48px] flex-1 basis-[45%] whitespace-nowrap`}>
                      <MIcon name="card_giftcard" size={20} />
                      Send a treat
                    </button>
                  )}
                  {undoId && (
                    <button onClick={() => doUndo()} disabled={pending} className={`${SECONDARY} min-h-[48px] flex-1 basis-[45%] whitespace-nowrap`}>
                      <MIcon name="history" size={20} />
                      Undo
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

const PRIMARY =
  "inline-flex w-full items-center justify-center gap-s-sm rounded-st bg-light-primary px-s-lg font-label text-label-lg text-light-on-primary hover:bg-light-primary-hover disabled:opacity-60";
const SECONDARY =
  "inline-flex w-full items-center justify-center gap-s-sm rounded-st border border-light-outline-variant bg-light-surface px-s-md font-label text-label-md text-light-on-surface hover:border-light-primary disabled:opacity-60";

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
