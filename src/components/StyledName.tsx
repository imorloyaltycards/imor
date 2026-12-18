import { fontById, sizeScale, spacingEm, textOn, type NameStyle } from "@/lib/design";

/** The shop's name in the owner's chosen font, size, colour and letter spacing (web card, join page, till). */
export function StyledName({ name, style, background, basePx = 18, className = "" }: { name: string; style: NameStyle; background: string; basePx?: number; className?: string }) {
  const f = fontById(style.font);
  return (
    <span
      className={`block truncate leading-tight ${className}`}
      style={{
        fontFamily: `"imor-${f.id}", system-ui, sans-serif`,
        fontWeight: f.weight,
        fontSize: Math.round(basePx * sizeScale(style.size)),
        letterSpacing: `${spacingEm(style.spacing)}em`,
        color: style.color ?? textOn(background),
      }}
    >
      {name}
    </span>
  );
}
