import { MIcon } from "@/components/MIcon";

/** A small (i) button that opens a short explanation in place. No script needed (details/summary). */
export function InfoTip({ label, children, align = "left" }: { label: string; children: React.ReactNode; align?: "left" | "right" }) {
  return (
    <details className="group relative inline-block">
      <summary
        aria-label={label}
        title={label}
        className="flex h-[28px] w-[28px] cursor-pointer list-none items-center justify-center rounded-full text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple [&::-webkit-details-marker]:hidden"
      >
        <MIcon name="info" size={18} />
      </summary>
      <div
        className={`absolute top-full z-20 mt-s-xs w-[min(300px,calc(100vw-48px))] rounded-st-md border border-light-outline-variant bg-light-surface p-s-md font-body text-body-sm text-light-on-surface shadow-lg ${align === "right" ? "right-0" : "left-0"}`}
      >
        {children}
      </div>
    </details>
  );
}
