import { MONTHS } from "@/lib/occasions";
import { saveBirthdayAction, skipBirthdayAction } from "./actions";

/** Day + month only (never the year). Shown only when the shop has a birthday treat set up. */
export function BirthdayForm({ cardId, firstName, shop, reward, prompt }: { cardId: string; firstName: string; shop: string; reward: string; prompt: boolean }) {
  return (
    <section className="w-full rounded-3xl border border-line bg-paper p-6 text-center">
      {prompt && (
        <>
          <div className="text-4xl" aria-hidden>
            ✅
          </div>
          <h2 className="mt-1 font-display text-2xl font-semibold">You&apos;re all set, {firstName}!</h2>
          <p className="text-ink-soft">Your {shop} loyalty card is ready.</p>
          <hr className="my-5 border-line" />
        </>
      )}
      <div className="text-4xl" aria-hidden>
        🎂
      </div>
      <h2 className="mt-1 font-display text-2xl font-semibold">When&apos;s your birthday?</h2>
      <p className="mt-1">
        {shop} would love to treat you on your birthday: {reward.toLowerCase()}.
      </p>
      <form action={saveBirthdayAction.bind(null, cardId)} className="mt-4 flex flex-col gap-3">
        <div className="grid grid-cols-[1fr_1.6fr] gap-3 text-left">
          <label>
            <span className="label">Day</span>
            <select name="day" required defaultValue="" className="field py-3">
              <option value="" disabled>
                Day
              </option>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">Month</span>
            <select name="month" required defaultValue="" className="field py-3">
              <option value="" disabled>
                Month
              </option>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button className="btn-primary py-4 text-lg">Save my birthday</button>
        <p className="text-xs text-ink-soft">Just the day and month. Once saved, ask at the counter if it needs changing.</p>
      </form>
      {prompt && (
        <form action={skipBirthdayAction.bind(null, cardId)}>
          <button className="mt-3 text-ink-soft underline underline-offset-4">Maybe later</button>
        </form>
      )}
    </section>
  );
}
