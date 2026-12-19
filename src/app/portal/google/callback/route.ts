import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { learnAppUrl } from "@/lib/url";
import { one, q } from "@/lib/db";
import { hashSecret } from "@/lib/crypto";
import { setOwnerSession } from "@/lib/session";
import { googleClient, googleLoginEnabled, STATE_COOKIE } from "@/lib/google-login";

const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

/** Google sends the owner back here. Log them in, or create their account if it's new. */
export async function GET(req: NextRequest) {
  const base = await learnAppUrl();
  const fail = (why: string) => NextResponse.redirect(new URL(`/portal/login?google=${why}`, base));
  if (!googleLoginEnabled()) return fail("off");

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code || !state || state !== req.cookies.get(STATE_COOKIE)?.value) return fail("cancelled");

  const { id, secret } = googleClient();
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: `${base}/portal/google/callback`, grant_type: "authorization_code" }),
  });
  if (!tokenRes.ok) return fail("error");
  const { id_token } = (await tokenRes.json()) as { id_token?: string };
  if (!id_token) return fail("error");

  let claims: import("jose").JWTPayload & { email?: string; email_verified?: boolean; name?: string; given_name?: string };
  try {
    ({ payload: claims } = await jwtVerify<typeof claims>(id_token, JWKS, { issuer: ["https://accounts.google.com", "accounts.google.com"], audience: id }));
  } catch {
    return fail("error");
  }
  const email = claims.email?.trim().toLowerCase();
  if (!email || !claims.email_verified) return fail("unverified");

  let owner = await one<{ id: string; business_id: string | null }>("select id, business_id from owners where email = $1", [email]);
  if (!owner) {
    // New owner: no password to remember. A random one is stored so the column stays filled.
    const name = (claims.given_name || claims.name || email.split("@")[0]).slice(0, 60);
    [owner] = await q<{ id: string; business_id: string | null }>(
      "insert into owners (email, name, password_hash) values ($1,$2,$3) returning id, business_id",
      [email, name, hashSecret(randomBytes(24).toString("base64url"))],
    );
  }
  await setOwnerSession({ ownerId: owner.id, businessId: owner.business_id, email, via: "google" });
  const res = NextResponse.redirect(new URL(owner.business_id ? "/portal" : "/portal/setup", base));
  res.cookies.delete({ name: STATE_COOKIE, path: "/portal/google" });
  return res;
}
