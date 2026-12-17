"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { redeemAction, scanAction, undoAction, type ScanView, type StaffCardView } from "./actions";

/**
 * The staff screen. One job: point the camera at the customer's card.
 * The stamp is added the moment the code is read: no extra tap.
 * Then: big name (to check it's their card), progress, Undo, and Give reward if one is ready.
 */

type Props = { mode: "stamps" | "points"; stampsRequired: number; pointsRequired: number; rewardText: string; accent: string };

const ERRORS: Record<string, { title: string; body: string }> = {
  not_found: { title: "Card not found", body: "This isn't one of your shop's cards." },
  expired_code: { title: "Code expired", body: "Ask them to open their card again. Screenshots don't work." },
  already_today: { title: "Already stamped today", body: "One stamp per day." },
  signed_out: { title: "Signed out", body: "Open your staff link and enter your PIN." },
};

export function Scanner(p: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const scanner = useRef<{ start: () => Promise<void>; stop: () => void; destroy: () => void } | null>(null);
  const [result, setResult] = useState<ScanView | null>(null);
  const [card, setCard] = useState<StaffCardView | null>(null);
  const [undoId, setUndoId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [camError, setCamError] = useState(false);
  const [pending, start] = useTransition();
  const busy = useRef(false);

  const handle = useCallback((raw: string) => {
    if (busy.current) return;
    busy.current = true;
    scanner.current?.stop();
    if (navigator.vibrate) navigator.vibrate(60);
    start(async () => {
      const r = await scanAction(raw);
      setResult(r);
      setCard(r.card ?? null);
      setUndoId(r.ok ? r.eventId : null);
      setNotice(null);
    });
  }, []);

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

  const next = () => {
    setResult(null);
    setCard(null);
    setUndoId(null);
    setNotice(null);
    busy.current = false;
    scanner.current?.start().catch(() => setCamError(true));
  };

  const doUndo = () =>
    undoId &&
    start(async () => {
      const c = await undoAction(undoId);
      if (c) setCard(c);
      setUndoId(null);
      setNotice("Undone");
    });

  const doRedeem = () =>
    card &&
    start(async () => {
      const r = await redeemAction(card.id);
      if (r) {
        setCard(r.card);
        setUndoId(r.eventId);
        setNotice(`Reward given: ${p.rewardText}`);
      }
    });

  const showing = result !== null;
  const err = result && !result.ok ? ERRORS[result.error] : null;

  return (
    <div className="flex flex-1 flex-col">
      {/* Camera */}
      <div className={`relative overflow-hidden rounded-3xl bg-ink ${showing ? "hidden" : "flex-1"}`} style={{ minHeight: 360 }}>
        <video ref={video} className="absolute inset-0 h-full w-full object-cover" muted playsInline />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-5 text-center text-lg font-medium text-white">
          {pending ? "Checking…" : camError ? "Camera blocked. Allow camera, or type the code." : "Point at the customer's card"}
        </div>
      </div>

      {!showing && (
        <div className="mt-4">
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
            className={`rounded-3xl p-6 text-center ${err ? (result?.ok === false && result.error === "already_today" ? "bg-gold/25" : "bg-bad/10") : "bg-good/10"}`}
          >
            {err ? (
              <>
                <div className="text-5xl">{result?.ok === false && result.error === "already_today" ? "✋" : "⚠️"}</div>
                <div className="mt-2 text-2xl font-semibold">{err.title}</div>
                <div className="mt-1 text-ink-soft">{err.body}</div>
              </>
            ) : (
              <>
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-good text-3xl text-white">✓</div>
                <div className="mt-3 text-2xl font-semibold">Stamp added</div>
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
                {p.mode === "stamps" ? `${card.stamps} of ${p.stampsRequired}` : `${card.points} / ${p.pointsRequired} pts`}
              </div>
              {card.rewards > 0 && (
                <button onClick={doRedeem} disabled={pending} className="btn-gold mt-5 w-full py-5 text-xl">
                  🎁 Give reward{card.rewards > 1 ? ` (${card.rewards} ready)` : ""}
                </button>
              )}
            </div>
          )}

          {notice && <div className="mt-3 text-center text-lg font-medium text-good">{notice}</div>}

          <div className="mt-auto flex gap-3 pt-5">
            {undoId && (
              <button onClick={doUndo} disabled={pending} className="btn-ghost flex-1">
                ↩ Undo
              </button>
            )}
            <button onClick={next} className="btn-primary flex-[2] py-5 text-xl">
              Next customer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
