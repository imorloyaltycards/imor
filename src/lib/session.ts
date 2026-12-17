import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

/**
 * Signed cookie sessions for owners and staff.
 * Owner: logged in with email + password, 30 days.
 * Staff: logged in with a 4-digit PIN on the shop's till/tablet, 14 days,
 *        so they don't have to keep typing it in.
 */

const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(s ?? "dev-only-secret-change-me-dev-only-secret");
};

export type OwnerSession = { kind: "owner"; ownerId: string; businessId: string | null; email: string };
export type StaffSession = { kind: "staff"; staffId: string; businessId: string; name: string };

const OWNER = "imor_owner";
const STAFF = "imor_staff";

async function sign(payload: Record<string, unknown>, days: number) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${days}d`)
    .sign(secret());
}

async function read<T>(name: string): Promise<T | null> {
  const token = (await cookies()).get(name)?.value;
  if (!token) return null;
  try {
    return (await jwtVerify(token, secret())).payload as T;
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

/** Super-admin = Asif. Set ADMIN_EMAILS in the environment (comma separated). */
export function isAdminEmail(email: string) {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}
