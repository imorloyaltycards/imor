import { notFound } from "next/navigation";
import { getBusinessBySlug } from "@/lib/store";
import { PinPad } from "./PinPad";
import { pinLogin } from "../actions";

export const metadata = { title: "Staff sign in" };

/** Bookmark this on the shop tablet/phone: imor.co.uk/staff/<shop> */
export default async function StaffLogin({ params }: PageProps<"/staff/[slug]">) {
  const { slug } = await params;
  const b = await getBusinessBySlug(slug);
  if (!b) notFound();
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center px-6 py-10">
      <div className="font-display text-2xl font-semibold">{b.name}</div>
      <div className="mt-1 text-ink-soft">Enter your staff PIN</div>
      <PinPad action={pinLogin.bind(null, slug)} />
    </main>
  );
}
