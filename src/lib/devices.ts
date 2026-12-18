import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { one, q } from "./db";
import { sessionKey } from "./session";

/**
 * Shared counter devices: a phone or tablet the whole team uses ("Main Counter", "Till 1").
 *
 * - The owner adds a device by name, then authorises the actual phone with a setup link/QR.
 *   The link is single-use and expires after 15 minutes; only its sha256 is stored.
 * - The phone then holds a signed cookie (device id + version). Revoking, or setting the device
 *   up on a new phone, bumps the version, so the old phone stops working on its next tap.
 * - Normal scans on a device need no PIN and are recorded against the device.
 *   Sensitive actions (undo, sending a treat) ask for a personal staff PIN.
 */

export const DEVICE_NAME_SUGGESTIONS = ["Main Counter", "Till 1", "Reception", "Front Desk", "Shop Phone"];
export const SETUP_MINUTES = 15;
const COOKIE = "imor_device";
const DAYS = 400; // browsers cap cookies at 400 days

export type Device = {
  id: string;
  business_id: string;
  name: string;
  active: boolean;
  locked: boolean;
  version: number;
  setup_expires: string | null;
  set_up_at: string | null;
  last_seen_at: string | null;
  created_at: string;
};
export type DeviceSession = { deviceId: string; businessId: string; name: string; locked: boolean };

const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export async function listDevices(businessId: string) {
  return q<Device>("select * from devices where business_id = $1 and active order by created_at", [businessId]);
}

export async function addDevice(businessId: string, name: string) {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 30);
  if (!clean) return { error: "Give the device a name, e.g. Main Counter." } as const;
  const taken = await one("select 1 from devices where business_id = $1 and active and lower(name) = lower($2)", [businessId, clean]);
  if (taken) return { error: `You already have a device called ${clean}.` } as const;
  const [d] = await q<Device>("insert into devices (business_id, name) values ($1, $2) returning *", [businessId, clean]);
  return { device: d } as const;
}

/** A fresh one-time setup token for this device (any earlier unused link stops working). */
export async function newSetupToken(businessId: string, deviceId: string) {
  const token = crypto.randomBytes(24).toString("base64url");
  const d = await one<Device>(
    `update devices set setup_hash = $3, setup_expires = now() + make_interval(mins => $4)
      where id = $1 and business_id = $2 and active returning *`,
    [deviceId, businessId, sha(token), SETUP_MINUTES],
  );
  return d ? { token, expires: d.setup_expires! } : null;
}

/** What a setup link is for, without using it (so link previews can't use it up). */
export async function peekSetup(token: string) {
  return one<{ id: string; name: string; business_name: string }>(
    `select d.id, d.name, b.name as business_name from devices d join businesses b on b.id = d.business_id
      where d.setup_hash = $1 and d.setup_expires > now() and d.active`,
    [sha(token)],
  );
}

/** Use the setup link: works once, before it expires. Older phones for this device are signed out. */
export async function consumeSetup(token: string) {
  const d = await one<Device>(
    `update devices set setup_hash = null, setup_expires = null, set_up_at = now(), locked = false,
            version = version + 1, last_seen_at = now()
      where setup_hash = $1 and setup_expires > now() and active returning *`,
    [sha(token)],
  );
  if (!d) return null;
  const jwt = await new SignJWT({ kind: "device", deviceId: d.id, businessId: d.business_id, v: d.version })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DAYS}d`)
    .sign(await sessionKey());
  (await cookies()).set(COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DAYS * 86400,
  });
  return d;
}

/** The device this browser is authorised as, if it's still active (revoked = null straight away). */
export async function getDevice(): Promise<DeviceSession | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const p = (await jwtVerify(token, await sessionKey())).payload as { kind?: string; deviceId?: string; businessId?: string; v?: number };
    if (p.kind !== "device" || !p.deviceId) return null;
    const d = await one<Device>(
      `update devices set last_seen_at = now() where id = $1 and business_id = $2 and active and version = $3 returning *`,
      [p.deviceId, p.businessId, p.v],
    );
    return d ? { deviceId: d.id, businessId: d.business_id, name: d.name, locked: d.locked } : null;
  } catch {
    return null;
  }
}

export async function forgetDevice() {
  (await cookies()).delete(COOKIE);
}

export async function setLocked(businessId: string, deviceId: string, locked: boolean) {
  await q("update devices set locked = $3 where id = $1 and business_id = $2", [deviceId, businessId, locked]);
}

export async function renameDevice(businessId: string, deviceId: string, name: string) {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 30);
  if (!clean) return;
  await q("update devices set name = $3 where id = $1 and business_id = $2 and active", [deviceId, businessId, clean]);
}

/** Owner removes access. The phone stops working on its next tap. Past activity keeps the device name. */
export async function revokeDevice(businessId: string, deviceId: string) {
  await q(
    `update devices set active = false, revoked_at = now(), version = version + 1, setup_hash = null, setup_expires = null
      where id = $1 and business_id = $2`,
    [deviceId, businessId],
  );
}
