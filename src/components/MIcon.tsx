import { MATERIAL_PATHS } from "./material-paths";

/** A Material Symbols icon from the approved Stitch designs (inline SVG, inherits the text colour). */
export function MIcon({ name, size = 24, className = "" }: { name: string; size?: number; className?: string }) {
  const d = MATERIAL_PATHS[name];
  if (!d) return null;
  return (
    <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden className={`inline-block shrink-0 ${className}`}>
      <path d={d} />
    </svg>
  );
}
