import "server-only";
import { cookies } from "next/headers";
import { parseRange, ukToday, type DateRange, type RangeKey } from "./date-range";

/**
 * Read the range for a screen: from the URL if given, otherwise the owner's last choice on that
 * screen (cookie set by the picker), otherwise the screen's default. Always validated.
 */
export async function rangeFor(
  screen: string,
  sp: Record<string, string | string[] | undefined>,
  opts: { fallback?: Exclude<RangeKey, "custom">; earliest?: string | Date } = {},
): Promise<DateRange & { today: string }> {
  const today = ukToday();
  const earliest = opts.earliest instanceof Date ? ukToday(opts.earliest) : opts.earliest;
  let source = sp;
  if (!sp.range) {
    const saved = (await cookies()).get(`ir_${screen}`)?.value;
    if (saved) {
      const [range, from, to] = decodeURIComponent(saved).split("|");
      source = { range, from, to };
    }
  }
  return { ...parseRange(source, { fallback: opts.fallback, earliest, today }), today };
}
