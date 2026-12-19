import { redirect } from "next/navigation";
import { requireBusiness } from "@/lib/owner";
import { cardInit } from "@/lib/card-init";
import { CardEditor } from "./CardEditor";

export const metadata = { title: "My card" };

/** My card: the Stitch "Loyalty card designer", inside the portal. Onboarding uses /portal/setup/card. */
export default async function CardPage({ searchParams }: PageProps<"/portal/card">) {
  if ((await searchParams).welcome === "1") redirect("/portal/setup/card");
  const b = await requireBusiness();
  return (
    <div className="flex flex-col gap-s-lg">
      <div className="flex flex-col gap-s-xs lg:hidden">
        <h1 className="text-balance font-headline text-headline-md text-light-on-surface lg:text-headline-lg">My card</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">Decide how customers earn rewards first, then personalise your card&apos;s look.</p>
      </div>
      <CardEditor initial={cardInit(b)} welcome={false} heading="My card" />
    </div>
  );
}
