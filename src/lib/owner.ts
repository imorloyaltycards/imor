import "server-only";
import { redirect } from "next/navigation";
import { getOwner } from "./session";
import { getBusiness, type Business } from "./store";

export async function requireOwner() {
  const o = await getOwner();
  if (!o) redirect("/portal/login");
  return o;
}

export async function requireBusiness(): Promise<Business> {
  const o = await requireOwner();
  if (!o.businessId) redirect("/portal/setup");
  const b = await getBusiness(o.businessId);
  if (!b) redirect("/portal/setup");
  return b;
}
