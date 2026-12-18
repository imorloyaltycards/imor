"use server";

import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { q } from "@/lib/db";
import { requireBusiness } from "@/lib/owner";
import { learnAppUrl } from "@/lib/url";
import { addDevice, newSetupToken, renameDevice, revokeDevice, setLocked, SETUP_MINUTES } from "@/lib/devices";

export type SetupLink = { deviceId: string; name: string; url: string; qr: string; minutes: number };

async function setupLink(businessId: string, deviceId: string, name: string): Promise<SetupLink | null> {
  const t = await newSetupToken(businessId, deviceId);
  if (!t) return null;
  const url = `${await learnAppUrl()}/staff/setup/${t.token}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, color: { dark: "#2a1146", light: "#00000000" } });
  return { deviceId, name, url, qr, minutes: SETUP_MINUTES };
}

/** Add a shared device by name and hand back its first one-time setup link. */
export async function addDeviceAction(name: string): Promise<{ error: string } | { link: SetupLink }> {
  const b = await requireBusiness();
  const r = await addDevice(b.id, name);
  if ("error" in r) return { error: r.error! };
  revalidatePath("/portal/staff");
  const link = await setupLink(b.id, r.device.id, r.device.name);
  return link ? { link } : { error: "Please try again." };
}

/** A new setup link (e.g. a replacement phone). The old phone stops working once the new one is set up. */
export async function setupLinkAction(deviceId: string): Promise<SetupLink | null> {
  const b = await requireBusiness();
  const [d] = await q<{ name: string }>("select name from devices where id = $1 and business_id = $2 and active", [deviceId, b.id]);
  return d ? setupLink(b.id, deviceId, d.name) : null;
}

export async function revokeDeviceAction(deviceId: string) {
  const b = await requireBusiness();
  await revokeDevice(b.id, deviceId);
  revalidatePath("/portal/staff");
}

export async function unlockDeviceFromPortal(deviceId: string) {
  const b = await requireBusiness();
  await setLocked(b.id, deviceId, false);
  revalidatePath("/portal/staff");
}

export async function renameDeviceAction(deviceId: string, fd: FormData) {
  const b = await requireBusiness();
  await renameDevice(b.id, deviceId, String(fd.get("name") ?? ""));
  revalidatePath("/portal/staff");
}

export async function setSwitchStaffAction(on: boolean) {
  const b = await requireBusiness();
  await q("update businesses set switch_staff = $2 where id = $1", [b.id, on]);
  revalidatePath("/portal/staff");
}
