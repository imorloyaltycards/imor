import "server-only";

type Options = {
  /** Shown as the sender name, e.g. "Larks Café via iMor". The address is always ours (EMAIL_FROM). */
  fromName?: string;
  replyTo?: string;
  /** Marketing emails: adds one-click unsubscribe headers (Gmail/Apple Mail show an Unsubscribe button). */
  unsubscribeUrl?: string;
  /** Optional HTML version; `text` is always sent too as the plain-text fallback. */
  html?: string;
};

/** "iMor <hello@imor.co.uk>" -> "hello@imor.co.uk" */
const address = (from: string) => from.match(/<([^>]+)>/)?.[1] ?? from;

/**
 * Safety net for test sites: when EMAIL_ALLOW is set (e.g. on the preview), email only goes to the addresses or
 * @domains listed there ("asif@example.com,@imor.co.uk"). Anything else is logged and dropped, so test activity can
 * never email a real customer. The live site leaves EMAIL_ALLOW unset.
 */
export function emailAllowed(to: string) {
  const allow = (process.env.EMAIL_ALLOW ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!allow.length) return true;
  const addr = address(to).trim().toLowerCase();
  return allow.some((a) => (a.startsWith("@") ? addr.endsWith(a) : addr === a));
}

/**
 * Sends email through Resend (free tier: 3,000 emails/month, 100/day).
 * Without RESEND_API_KEY (local dev) the email is printed to the server log instead.
 */
export async function sendEmail(
  to: string,
  subject: string,
  text: string,
  opts: Options = {},
) {
  const base = process.env.EMAIL_FROM ?? "iMor <hello@imor.co.uk>";
  const from = opts.fromName
    ? `${opts.fromName.replace(/[<>"]/g, "")} <${address(base)}>`
    : base;
  if (!emailAllowed(to)) {
    console.log(`[email:blocked] to=${to} subject=${subject} (not in EMAIL_ALLOW)`);
    return;
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(
      `\n[email:dev] from=${from} to=${to} replyTo=${opts.replyTo ?? "-"}\nsubject=${subject}\n${text}\n`,
    );
    if (opts.html) {
      // Local preview of the HTML version (dev only: no email provider set up).
      const { writeFile } = await import("node:fs/promises");
      const { join } = await import("node:path");
      const { tmpdir } = await import("node:os");
      const file = join(tmpdir(), `imor-email-${Date.now()}.html`);
      await writeFile(file, opts.html).catch(() => {});
      console.log(`[email:dev] html=${file}`);
    }
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      text,
      ...(opts.html ? { html: opts.html } : {}),
      ...(opts.replyTo ? { reply_to: opts.replyTo } : {}),
      ...(opts.unsubscribeUrl
        ? {
            headers: {
              "List-Unsubscribe": `<${opts.unsubscribeUrl}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          }
        : {}),
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}
