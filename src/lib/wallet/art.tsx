import "server-only";
import fs from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";
import { one } from "../db";
import type { Business } from "../store";
import { fontById, nameStyleOf, sizeScale, spacingEm, stampIconOf, textOn } from "../design";
import { GiftIcon, StampIcon } from "@/components/StampIcon";

/**
 * Pictures for the Wallet passes, drawn on our server (Wallet apps can't use custom fonts or icons):
 * - the shop's name in its chosen font (Apple logo, Google wide logo)
 * - the stamp row with the chosen stamp picture (Apple strip, Google hero image)
 */

const fontCache = new Map<string, ArrayBuffer>();
function fontData(file: string) {
  let f = fontCache.get(file);
  if (!f) {
    const buf = fs.readFileSync(path.join(process.cwd(), "public", "fonts", file));
    f = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
    fontCache.set(file, f);
  }
  return f;
}

async function png(el: React.ReactElement, width: number, height: number, fonts: { name: string; file: string; weight: number }[] = []) {
  const res = new ImageResponse(el, {
    width,
    height,
    fonts: fonts.map((f) => ({ name: f.name, data: fontData(f.file), weight: f.weight as 400 | 700, style: "normal" as const })),
  });
  return Buffer.from(await res.arrayBuffer());
}

async function logoDataUri(businessId: string) {
  const row = await one<{ mime: string; data_b64: string }>("select mime, data_b64 from business_logos where business_id = $1", [businessId]);
  return row ? `data:${row.mime};base64,${row.data_b64}` : null;
}

/**
 * The shop's name, styled, on a transparent background, left-aligned.
 * With an uploaded logo, the logo sits to the left of the name (Apple has one logo slot).
 */
export async function nameImage(b: Business, width: number, height: number, opts: { withLogo?: boolean } = {}) {
  const st = nameStyleOf(b.name_style);
  const f = fontById(st.font);
  const color = st.color ?? textOn(b.brand_color);
  const logo = opts.withLogo ? await logoDataUri(b.id) : null;
  const logoSize = logo ? Math.round(height * 0.86) : 0;
  const avail = width - (logo ? logoSize + height * 0.18 : 0);
  const sp = spacingEm(st.spacing);
  // Fit on one line: start from the chosen size and shrink if the name is long.
  const wanted = height * 0.56 * sizeScale(st.size);
  const perChar = 0.6 + sp + (f.id === "bebas" || f.id === "oswald" ? -0.15 : 0);
  const fontSize = Math.max(height * 0.22, Math.min(wanted, height * 0.92, avail / Math.max(1, b.name.length * perChar)));
  return png(
    <div style={{ width, height, display: "flex", alignItems: "center" }}>
      {logo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} width={logoSize} height={logoSize} style={{ borderRadius: logoSize * 0.18, marginRight: height * 0.18, objectFit: "contain" }} alt="" />
      )}
      <div style={{ display: "flex", fontFamily: "Name", fontSize, letterSpacing: `${sp}em`, color, lineHeight: 1, whiteSpace: "nowrap" }}>{b.name}</div>
    </div>,
    width,
    height,
    [{ name: "Name", file: f.file, weight: f.weight }],
  );
}

/** The stamp card: filled stamps with the shop's picture, empty ones dashed, then a gift slot for the free one (9 paid + 10th free). */
export async function stampsImage(b: Business, filled: number, width: number, height: number, opts: { background?: string } = {}) {
  const total = b.stamps_required + 1;
  const rows = total <= 6 ? 1 : total <= 20 ? 2 : 3;
  const cols = Math.ceil(total / rows);
  const cell = Math.min(width / cols, height / rows);
  const d = Math.round(cell * 0.78);
  const fg = textOn(b.brand_color);
  const icon = stampIconOf(b);
  const iconPx = Math.round(d * 0.6);
  return png(
    <div
      style={{
        width,
        height,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: opts.background ?? "transparent",
      }}
    >
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} style={{ display: "flex", height: cell, alignItems: "center" }}>
          {Array.from({ length: cols }).map((_, c) => {
            const i = r * cols + c;
            if (i >= total) return <div key={c} style={{ width: cell }} />;
            const on = i < filled;
            return (
              <div key={c} style={{ width: cell, height: cell, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <div
                  style={{
                    width: d,
                    height: d,
                    borderRadius: d,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: on ? b.accent_color : "transparent",
                    border: on ? "none" : `${Math.max(2, Math.round(d * 0.035))}px dashed ${fg}80`,
                  }}
                >
                  {i === total - 1 ? (
                    <GiftIcon color={`${fg}c0`} size={iconPx} />
                  ) : on ? (
                    <StampIcon id={icon} color={textOn(b.accent_color)} cut={b.accent_color} size={iconPx} />
                  ) : (
                    <div style={{ display: "flex", opacity: 0.35 }}>
                      <StampIcon id={icon} color={fg} cut={b.brand_color} size={Math.round(iconPx * 0.75)} />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>,
    width,
    height,
  );
}
