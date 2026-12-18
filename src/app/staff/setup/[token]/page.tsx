import { peekSetup } from "@/lib/devices";
import { Wordmark } from "@/components/Wordmark";
import { claimSetupAction } from "../../actions";

export const metadata = { title: "Set up this device", robots: { index: false } };

/**
 * Owner's one-time setup link for a shared counter device. Opening it changes nothing
 * (so message previews can't use it up); the button below authorises this phone or tablet.
 */
export default async function SetupDevice({ params, searchParams }: PageProps<"/staff/setup/[token]">) {
  const { token } = await params;
  const sp = await searchParams;
  const d = await peekSetup(token);
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center px-6 py-10 text-center">
      <Wordmark href="/" className="mb-6 text-[26px]" />
      {d ? (
        <>
          <div className="text-ink-soft">{d.business_name}</div>
          <h1 className="mt-1 font-display text-2xl font-semibold">Set up this device as {d.name}?</h1>
          <p className="mt-2 text-ink-soft">Your team can then scan loyalty cards here without signing in. You can remove it any time.</p>
          <form action={claimSetupAction.bind(null, token)} className="mt-6 w-full">
            <button className="btn-primary w-full py-4 text-lg">Set up {d.name}</button>
          </form>
        </>
      ) : (
        <>
          <h1 className="font-display text-2xl font-semibold">This setup link has expired</h1>
          <p className="mt-2 text-ink-soft">
            {sp.e === "used" ? "It was already used, or it ran out. " : "Setup links work once and only for 15 minutes. "}
            Ask the owner to tap <b>Set up device</b> again in Staff &amp; Devices.
          </p>
        </>
      )}
    </main>
  );
}
