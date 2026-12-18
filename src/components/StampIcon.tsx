/**
 * Stamp icons, drawn as plain SVG so the same artwork works on the web card,
 * the till, and the Wallet pictures (rendered server-side). 24x24 grid.
 * `color` is the icon, `cut` is used for small details cut out of it (usually the stamp's background).
 */
import type { StampIconId } from "@/lib/design";

/** Scalloped "stamp" badge, like the iMor logo. */
function scallop(cx: number, cy: number, r: number, bumps = 14, depth = 1.1) {
  const pts: string[] = [];
  const steps = bumps * 8;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rr = r + depth * Math.cos(a * bumps);
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}
const BADGE = scallop(12, 12, 9.6);

export function StampIcon({ id, color, cut, size = 24 }: { id: StampIconId; color: string; cut: string; size?: number }) {
  const s = { width: size, height: size, viewBox: "0 0 24 24", xmlns: "http://www.w3.org/2000/svg" };
  const stroke = { fill: "none", stroke: color, strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (id) {
    case "imor":
      return (
        <svg {...s}>
          <path d={BADGE} fill={color} />
          <path d="M8 12.3l2.7 2.7L16.2 9.4" fill="none" stroke={cut} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "check":
      return (
        <svg {...s}>
          <path d="M5 12.5l4.5 4.5L19 7.5" {...stroke} strokeWidth={3} />
        </svg>
      );
    case "cup":
      return (
        <svg {...s}>
          <path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill={color} />
          <path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H15.5" {...stroke} />
          <path d="M8 3.5c-.8 1 .8 1.8 0 3M12 3.5c-.8 1 .8 1.8 0 3" {...stroke} strokeWidth={1.6} />
          <path d="M3 21h15" {...stroke} />
        </svg>
      );
    case "bean":
      return (
        <svg {...s}>
          <ellipse cx="12" cy="12" rx="6.8" ry="9.4" transform="rotate(35 12 12)" fill={color} />
          <path d="M7.6 17.4c2.5-1.6 2-4.2 4.4-5.4s2.2-3.8 4.4-5.4" fill="none" stroke={cut} strokeWidth={1.8} strokeLinecap="round" />
        </svg>
      );
    case "cake":
      return (
        <svg {...s}>
          <path d="M6.5 13h11l-1.6 8h-7.8z" fill={color} />
          <path d="M5 13a7 6 0 0 1 14 0z" fill={color} />
          <path d="M9.5 15v4M12 15v4M14.5 15v4" stroke={cut} strokeWidth={1.2} strokeLinecap="round" />
          <circle cx="12" cy="5" r="1.8" fill={color} />
        </svg>
      );
    case "dish":
      return (
        <svg {...s}>
          <path d="M3 16a9 9 0 0 1 18 0z" fill={color} />
          <path d="M2 18.5h20" {...stroke} />
          <circle cx="12" cy="5.5" r="1.6" fill={color} />
        </svg>
      );
    case "scissors":
      return (
        <svg {...s}>
          <circle cx="6.5" cy="17.5" r="3" {...stroke} />
          <circle cx="17.5" cy="17.5" r="3" {...stroke} />
          <path d="M8.6 15.4L18 3M15.4 15.4L6 3" {...stroke} strokeWidth={2.2} />
        </svg>
      );
    case "clippers":
      return (
        <svg {...s}>
          <rect x="7" y="7" width="10" height="15" rx="3.5" fill={color} />
          <path d="M6 3h12v3H6z" fill={color} />
          <path d="M7.5 3v-1.5M10 3v-1.5M12 3v-1.5M14 3v-1.5M16.5 3v-1.5" stroke={color} strokeWidth={1.2} strokeLinecap="round" />
          <rect x="10.5" y="11" width="3" height="5" rx="1.5" fill={cut} />
        </svg>
      );
    case "nail":
      return (
        <svg {...s}>
          <rect x="9.5" y="1.5" width="5" height="8" rx="1.2" fill={color} />
          <path d="M7 11.5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2V20a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 20z" fill={color} />
          <path d="M9.5 13.5v5" stroke={cut} strokeWidth={1.4} strokeLinecap="round" />
        </svg>
      );
    case "lotus":
      return (
        <svg {...s}>
          <path d="M12 4c2.6 2.4 3.6 5.4 3.6 8.2S14.3 17.6 12 19c-2.3-1.4-3.6-4-3.6-6.8S9.4 6.4 12 4z" fill={color} />
          <path d="M3 10.5c3.2-.2 6.2 1.6 7.6 4.4.6 1.2.9 2.6.9 4.1-3.8.3-7-1.6-8.2-4.8C2.8 13 2.8 11.7 3 10.5z" fill={color} />
          <path d="M21 10.5c.2 1.2.2 2.5-.3 3.7-1.2 3.2-4.4 5.1-8.2 4.8 0-1.5.3-2.9.9-4.1 1.4-2.8 4.4-4.6 7.6-4.4z" fill={color} />
        </svg>
      );
    case "suit":
      return (
        <svg {...s}>
          <path d="M8 2.5l4 3 4-3 5 3.5-2 13.5H5L3 6z" fill={color} />
          <path d="M10.6 6.2h2.8l-.6 2 1.4 8-2.2 2.4-2.2-2.4 1.4-8z" fill={cut} />
          <path d="M8 2.5l4 3.7M16 2.5l-4 3.7" stroke={cut} strokeWidth={1.2} />
        </svg>
      );
    case "car":
      return (
        <svg {...s}>
          <path d="M2 16.5v-4l2.6-1 2.2-4.3A2 2 0 0 1 8.6 6h6.8a2 2 0 0 1 1.8 1.2l2.2 4.3 2.6 1v4z" fill={color} />
          <path d="M8 11l1.4-3h5.2L16 11z" fill={cut} />
          <circle cx="7" cy="17" r="2.6" fill={color} stroke={cut} strokeWidth={1.4} />
          <circle cx="17" cy="17" r="2.6" fill={color} stroke={cut} strokeWidth={1.4} />
        </svg>
      );
    case "star":
      return (
        <svg {...s}>
          <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill={color} />
        </svg>
      );
    case "bag":
      return (
        <svg {...s}>
          <path d="M8 9.5V7a4 4 0 0 1 8 0v2.5" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <path d="M4.5 9h15l-1.2 12H5.7z" fill={color} />
          <circle cx="9" cy="12.5" r="1" fill={cut} />
          <circle cx="15" cy="12.5" r="1" fill={cut} />
        </svg>
      );
    case "dumbbell":
      return (
        <svg {...s}>
          <rect x="2" y="9" width="3" height="6" rx="1" fill={color} />
          <rect x="5" y="6.5" width="3.5" height="11" rx="1.2" fill={color} />
          <rect x="8.5" y="10.8" width="7" height="2.4" fill={color} />
          <rect x="15.5" y="6.5" width="3.5" height="11" rx="1.2" fill={color} />
          <rect x="19" y="9" width="3" height="6" rx="1" fill={color} />
        </svg>
      );
    case "heart":
      return (
        <svg {...s}>
          <path d="M12 21s-8.5-5.2-8.5-11.2A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 8.5 3.2C20.5 15.8 12 21 12 21z" fill={color} />
        </svg>
      );
  }
}

/** Small gift box for the reward slot (drawn, so it matches the icons and works in Wallet pictures). */
export function GiftIcon({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 11h16v10H4zM3 7h18v4H3z" fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      <path d="M12 7v14M12 7c-1.5-3.5-5.5-3.5-5.2-1.2.2 1.3 2.7 1.2 5.2 1.2zM12 7c1.5-3.5 5.5-3.5 5.2-1.2-.2 1.3-2.7 1.2-5.2 1.2z" fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    </svg>
  );
}
