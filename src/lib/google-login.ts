import "server-only";

/**
 * "Continue with Google" for shop owners (OpenID Connect, authorization-code flow).
 * Configure either:
 *   GOOGLE_OAUTH_CLIENT = the whole client JSON file downloaded from Google Cloud (easiest: a Secret Manager secret), or
 *   GOOGLE_OAUTH_CLIENT_ID + GOOGLE_OAUTH_CLIENT_SECRET.
 * The button is hidden until one of these is set.
 * Redirect URI to register in Google Cloud: <site>/portal/google/callback
 */
function read(): { id: string; secret: string } | null {
  const json = process.env.GOOGLE_OAUTH_CLIENT?.trim();
  if (json) {
    try {
      const d = JSON.parse(json) as { web?: { client_id?: string; client_secret?: string } };
      if (d.web?.client_id && d.web.client_secret) return { id: d.web.client_id, secret: d.web.client_secret };
    } catch {
      /* fall through */
    }
  }
  const id = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  return id && secret ? { id, secret } : null;
}

export function googleLoginEnabled() {
  return read() !== null;
}

export const googleClient = () => read()!;

export const STATE_COOKIE = "imor_g_state";
