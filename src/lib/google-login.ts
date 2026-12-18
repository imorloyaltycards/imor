import "server-only";

/**
 * "Continue with Google" for shop owners (OpenID Connect, authorization-code flow).
 * Needs GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET; the button is hidden until both are set.
 * Redirect URI to register in Google Cloud: <site>/portal/google/callback
 */
export function googleLoginEnabled() {
  return Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() && process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim());
}

export const googleClient = () => ({
  id: process.env.GOOGLE_OAUTH_CLIENT_ID!.trim(),
  secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!.trim(),
});

export const STATE_COOKIE = "imor_g_state";
