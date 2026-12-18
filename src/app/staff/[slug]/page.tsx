import { notFound } from "next/navigation";
import { getBusinessBySlug } from "@/lib/store";
import { PinPad } from "./PinPad";
import { pinLogin } from "../actions";
import { Wordmark } from "@/components/Wordmark";
import { getDevice } from "@/lib/devices";
import Link from "next/link";

export const metadata = { title: "Staff sign in" };

/** Bookmark this on the shop tablet/phone: imor.co.uk/staff/<shop> */
export default async function StaffLogin({ params }: PageProps<"/staff/[slug]">) {
  const { slug } = await params;
  const b = await getBusinessBySlug(slug);
  if (!b) notFound();
  const device = await getDevice();
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center px-6 py-10">
      <Wordmark href={`/staff/${slug}`} className="mb-8 text-[28px]" />
      <div className="font-display text-2xl font-semibold">{b.name}</div>
      <div className="mt-1 text-ink-soft">Enter your staff PIN</div>
      <PinPad action={pinLogin.bind(null, slug)} />
      {device && device.businessId === b.id && !device.locked && (
        <Link href="/staff" className="btn-ghost mt-6 w-full">
          Continue as {device.name}
        </Link>
      )}
    </main>
  );
}
