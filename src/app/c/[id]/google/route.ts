import { learnAppUrl } from "@/lib/url";
import { redirect } from "next/navigation";
import { getBusiness, getCard, setCardWallet } from "@/lib/store";
import { googleConfigured } from "@/lib/wallet";
import { saveUrl } from "@/lib/wallet/google";
import { track } from "@/lib/metrics";

/** "Add to Google Wallet": marks the card as a Google card (rotating QR from now on) and hands off to Google. */
export async function GET(_req: Request, ctx: RouteContext<"/c/[id]/google">) {
  const { id } = await ctx.params;
  await learnAppUrl();
  const card = await getCard(id);
  if (!card || !googleConfigured()) redirect(`/c/${id}`);
  const b = (await getBusiness(card.business_id))!;
  await setCardWallet(card.id, "google");
  track("wallet_google", b.id, card.id);
  redirect(await saveUrl(b, { ...card, wallet: "google" }));
}
