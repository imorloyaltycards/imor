"use client";

import { useState } from "react";

export type Bar = { label: string; value: number; tip: string };

/**
 * Simple one-colour bar chart. Thin bars with rounded tops, a baseline and two faint guide lines.
 * Tap or hover a bar for its exact number. Only the bars in `labelled` get a number above them.
 * A hidden table carries the same numbers for screen readers.
 */
export function BarChart({ bars, labelled = [], title, valueName }: { bars: Bar[]; labelled?: number[]; title: string; valueName: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 320;
  const H = 150;
  const top = 18;
  const base = H - 22;
  const max = Math.max(1, ...bars.map((b) => b.value));
  const nice = niceMax(max);
  const slot = W / bars.length;
  const bw = Math.min(28, slot * 0.55);
  const y = (v: number) => base - ((base - top) * v) / nice;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
        {[nice / 2, nice].map((g) => (
          <g key={g}>
            <line x1={0} x2={W} y1={y(g)} y2={y(g)} className="stroke-line" strokeWidth={1} strokeDasharray="2 4" />
            <text x={0} y={y(g) - 4} className="fill-ink-soft" fontSize={10}>
              {g}
            </text>
          </g>
        ))}
        <line x1={0} x2={W} y1={base} y2={base} className="stroke-line" strokeWidth={1} />
        {bars.map((b, i) => {
          const cx = slot * i + slot / 2;
          const h = Math.max(0, base - y(b.value));
          const r = Math.min(4, h);
          const x = cx - bw / 2;
          const yt = base - h;
          return (
            <g key={b.label}>
              {h > 0 && (
                <path
                  d={`M${x},${base} V${yt + r} Q${x},${yt} ${x + r},${yt} H${x + bw - r} Q${x + bw},${yt} ${x + bw},${yt + r} V${base} Z`}
                  className="fill-violet"
                  opacity={hover == null || hover === i ? 1 : 0.45}
                />
              )}
              {labelled.includes(i) && (
                <text x={cx} y={yt - 5} textAnchor="middle" fontSize={11} fontWeight={600} className="fill-ink">
                  {b.value}
                </text>
              )}
              <text x={cx} y={H - 6} textAnchor="middle" fontSize={11} className="fill-ink-soft">
                {b.label}
              </text>
              {/* Bigger invisible target than the bar, for fingers. */}
              <rect
                x={slot * i}
                y={0}
                width={slot}
                height={H}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(hover === i ? null : i)}
              />
            </g>
          );
        })}
      </svg>
      {hover != null && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 rounded-xl bg-ink px-3 py-1.5 text-center text-xs text-white shadow-lg"
          style={{ left: `${((slot * hover + slot / 2) / W) * 100}%`, top: 0 }}
        >
          {bars[hover].tip}
        </div>
      )}
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {bars.map((b) => (
            <tr key={b.label}>
              <th scope="row">{b.label}</th>
              <td>
                {b.value} {valueName}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return Math.ceil((m * p) / 2) * 2;
  return v;
}
