import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { learnAppUrl } from "@/lib/url";
import { googleClient, googleLoginEnabled, STATE_COOKIE } from "@/lib/google-login";

/** Sends the owner to Google's sign-in page. ?new=1 means they came from "Start free". */
export async function GET() {
  const base = await learnAppUrl();
  if (!googleLoginEnabled()) return NextResponse.redirect(new URL("/portal/login", base));
  const state = randomBytes(24).toString("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: googleClient().id,
    redirect_uri: `${base}/portal/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set(STATE_COOKIE, state, { httpOnly: true, secure: base.startsWith("https"), sameSite: "lax", path: "/portal/google", maxAge: 600 });
  return res;
}
