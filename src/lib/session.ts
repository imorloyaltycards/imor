import "server-only";
import { cookies } from "next/headers";
import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { one, q } from "./db";

/**
 * Signed cookie sessions for owners and staff.
 * Owner: logged in with email + password, 30 days.
 * Staff: logged in with a 4-digit PIN on the shop's till/tablet, 14 days,
 *        so they don't have to keep typing it in.
 */

/**
 * Signing key: SESSION_SECRET if set, otherwise a random key generated once and kept
 * in the database (so nobody has to create or paste one by hand).
 */
let cachedKey: Uint8Array | null = null;
export async function sessionKey(): Promise<Uint8Array> {
  if (cachedKey) return cachedKey;
  let s = process.env.SESSION_SECRET;
  if (!s) {
    await q("insert into app_secrets (name, value) values ('session', $1) on conflict (name) do nothing", [
      crypto.randomBytes(32).toString("hex"),
    ]);
    s = (await one<{ value: string }>("select value from app_secrets where name = 'session'"))!.value;
  }
  cachedKey = new TextEncoder().encode(s);
  return cachedKey;
}

/** via: how this sign-in proved the email. "google" = Google confirmed the address; password accounts are not email-verified. */
export type OwnerSession = { kind: "owner"; ownerId: string; businessId: string | null; email: string; via?: "google" | "password" };
export type StaffSession = { kind: "staff"; staffId: string; businessId: string; name: string };

const OWNER = "imor_owner";
const STAFF = "imor_staff";

async function sign(payload: Record<string, unknown>, days: number) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${days}d`)
    .sign(await sessionKey());
}

async function read<T>(name: string): Promise<T | null> {
  const token = (await cookies()).get(name)?.value;
  if (!token) return null;
  try {
    return (await jwtVerify(token, await sessionKey())).payload as T;
  } catch {
    return null;
  }
}

const cookieOpts = (days: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: days * 86400,
});

export async function setOwnerSession(s: Omit<OwnerSession, "kind">) {
  (await cookies()).set(OWNER, await sign({ kind: "owner", ...s }, 30), cookieOpts(30));
}
export async function setStaffSession(s: Omit<StaffSession, "kind">) {
  (await cookies()).set(STAFF, await sign({ kind: "staff", ...s }, 14), cookieOpts(14));
}
export const getOwner = () => read<OwnerSession>(OWNER);
export const getStaff = () => read<StaffSession>(STAFF);
export async function clearOwner() {
  (await cookies()).delete(OWNER);
}
export async function clearStaff() {
  (await cookies()).delete(STAFF);
}

/**
 * Super-admin access: the email is in ADMIN_EMAILS AND this session came from Google sign-in, which proves the
 * person owns that address. A password account is never admin: sign-up doesn't verify email, so anyone could
 * register an admin's address before they do.
 */
export function isAdmin(o: OwnerSession | null): boolean {
  return !!o && o.via === "google" && isAdminEmail(o.email);
}

/** Super-admin = Asif. Set ADMIN_EMAILS in the environment (comma separated). */
export function isAdminEmail(email: string) {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

/**
 * Staff session, but only while that person is still on the team. When the owner marks someone as left,
 * their PIN stops working and any till they're signed in on is signed out on its next tap.
 */
export async function getActiveStaff() {
  const s = await getStaff();
  if (!s) return null;
  const { one } = await import("./db");
  const r = await one<{ active: boolean }>("select active from staff where id = $1 and business_id = $2", [s.staffId, s.businessId]);
  return r?.active ? s : null;
}
