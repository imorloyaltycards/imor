/**
 * Card designer choices: how the shop's name is written, and what each stamp looks like.
 * Pure data, shared by the owner's editor, the web card, and the Wallet image renderer.
 * Fonts are free (SIL Open Font License) and served from /public/fonts.
 */

export const FONTS = [
  { id: "inter", label: "Clean", family: "Inter", file: "inter-700.woff", weight: 700 },
  { id: "montserrat", label: "Bold", family: "Montserrat", file: "montserrat-800.woff", weight: 800 },
  { id: "poppins", label: "Friendly", family: "Poppins", file: "poppins-700.woff", weight: 700 },
  { id: "playfair", label: "Classic", family: "Playfair Display", file: "playfair-display-700.woff", weight: 700 },
  { id: "lora", label: "Bookish", family: "Lora", file: "lora-700.woff", weight: 700 },
  { id: "cinzel", label: "Luxury", family: "Cinzel", file: "cinzel-700.woff", weight: 700 },
  { id: "abril", label: "Fashion", family: "Abril Fatface", file: "abril-fatface-400.woff", weight: 400 },
  { id: "bebas", label: "Tall", family: "Bebas Neue", file: "bebas-neue-400.woff", weight: 400 },
  { id: "oswald", label: "Strong", family: "Oswald", file: "oswald-600.woff", weight: 600 },
  { id: "righteous", label: "Retro", family: "Righteous", file: "righteous-400.woff", weight: 400 },
  { id: "pacifico", label: "Surf", family: "Pacifico", file: "pacifico-400.woff", weight: 400 },
  { id: "dancing", label: "Script", family: "Dancing Script", file: "dancing-script-700.woff", weight: 700 },
  { id: "caveat", label: "Handwritten", family: "Caveat", file: "caveat-700.woff", weight: 700 },
] as const;

export type FontId = (typeof FONTS)[number]["id"];
export const fontById = (id: string | undefined) => FONTS.find((f) => f.id === id) ?? FONTS[0];

export const NAME_SIZES = [
  { id: "s", label: "S", scale: 0.8 },
  { id: "m", label: "M", scale: 1 },
  { id: "l", label: "L", scale: 1.25 },
  { id: "xl", label: "XL", scale: 1.5 },
] as const;

export const SPACINGS = [
  { id: "tight", label: "Tight", em: -0.02 },
  { id: "normal", label: "Normal", em: 0 },
  { id: "wide", label: "Wide", em: 0.08 },
  { id: "wider", label: "Extra wide", em: 0.2 },
] as const;

export type NameStyle = {
  font: string;
  size: string;
  /** null = automatic (white on dark cards, dark on light cards) */
  color: string | null;
  spacing: string;
};

export const DEFAULT_NAME_STYLE: NameStyle = { font: "inter", size: "m", color: null, spacing: "normal" };

export function nameStyleOf(raw: unknown): NameStyle {
  let v = raw as Partial<NameStyle> | string | null | undefined;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v) as Partial<NameStyle>;
    } catch {
      v = null;
    }
  }
  const s = { ...DEFAULT_NAME_STYLE, ...(v ?? {}) };
  return {
    font: fontById(s.font).id,
    size: NAME_SIZES.some((x) => x.id === s.size) ? s.size : "m",
    color: s.color && /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : null,
    spacing: SPACINGS.some((x) => x.id === s.spacing) ? s.spacing : "normal",
  };
}

export const sizeScale = (id: string) => NAME_SIZES.find((x) => x.id === id)?.scale ?? 1;
export const spacingEm = (id: string) => SPACINGS.find((x) => x.id === id)?.em ?? 0;

export const STAMP_ICONS = [
  { id: "imor", label: "iMor stamp" },
  { id: "check", label: "Tick" },
  { id: "cup", label: "Coffee cup" },
  { id: "bean", label: "Coffee bean" },
  { id: "cake", label: "Cupcake" },
  { id: "dish", label: "Dinner" },
  { id: "scissors", label: "Scissors" },
  { id: "clippers", label: "Clippers" },
  { id: "nail", label: "Nail polish" },
  { id: "lotus", label: "Spa" },
  { id: "suit", label: "Suit & tie" },
  { id: "car", label: "Car" },
  { id: "star", label: "Star" },
  { id: "heart", label: "Heart" },
  { id: "bag", label: "Shopping bag" },
  { id: "dumbbell", label: "Dumbbell" },
] as const;

export type StampIconId = (typeof STAMP_ICONS)[number]["id"];

/** What each kind of shop starts with (owners can change it). */
export const DEFAULT_STAMP_ICON: Record<string, StampIconId> = {
  cafe: "cup",
  restaurant: "dish",
  barber: "scissors",
  nails: "nail",
  beauty: "heart",
  massage: "lotus",
  drycleaner: "suit",
  carwash: "car",
  retail: "bag",
  fitness: "dumbbell",
  other: "imor",
};

export function stampIconOf(b: { stamp_icon?: string | null; kind?: string }): StampIconId {
  const id = b.stamp_icon ?? DEFAULT_STAMP_ICON[b.kind ?? "other"] ?? "imor";
  return STAMP_ICONS.some((s) => s.id === id) ? (id as StampIconId) : "imor";
}

/** Readable text colour on a background (same rule everywhere). */
export function textOn(hex: string) {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 150 ? "#1a1a1a" : "#ffffff";
}
