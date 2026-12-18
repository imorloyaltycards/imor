import "server-only";

/**
 * The two security emails, from Asif's design kit (18 Dec): table layout + inline CSS so they hold up in
 * Gmail, Outlook and Apple Mail. Each comes with a plain-text version. No greeting: the code/button comes first. No codes in subjects or preview text.
 * Customer code emails carry the business's own logo; owner emails are iMor-branded only.
 */

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const P = "font-size:15px;line-height:22px;margin:0 0 12px;color:#41364E;";
const H1 =
  "font-size:22px;line-height:28px;margin:0 0 14px;color:#20152F;font-weight:700;";

/** Compact layout (Asif 18 Dec): 480px card, the important bit (code or button) visible without scrolling. */
function shell(
  preheader: string,
  header: string,
  body: string,
  footer: string,
) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>iMor</title></head>
<body style="margin:0;padding:0;background:#F5F2FA;font-family:Arial,Helvetica,sans-serif;color:#20152F;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F2FA;"><tr><td align="center" style="padding:16px 12px;">
<!--[if mso]><table role="presentation" width="480" align="center"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border:1px solid #E7E0EF;border-radius:14px;">
<tr><td style="padding:20px 24px 0;text-align:center;">${header}</td></tr>
<tr><td style="padding:16px 24px 8px;">${body}</td></tr>
<tr><td align="center" style="border-top:1px solid #EDE8F3;padding:12px 24px 14px;">${footer}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}

const poweredBy = (appUrl: string) =>
  `<img src="${esc(appUrl)}/brand/imor-powered-by.png" alt="Powered by iMor" width="120" style="display:inline-block;border:0;width:120px;height:auto;">`;

const imorLogo = (appUrl: string, width: number) =>
  `<img src="${esc(appUrl)}/brand/imor-logo-transparent.png" alt="iMor" width="${width}" style="display:inline-block;border:0;max-width:100%;height:auto;">`;

/** Customer "Protect my stamps" / card recovery code. Business-branded, powered by iMor. Code first, nothing else in the way. */
export function cardCodeEmail(o: {
  appUrl: string;
  business: { name: string; logo_url: string | null; brand_color: string; mode?: string };
  firstName?: string | null;
  code: string;
  minutes: number;
}) {
  const name = o.business.name;
  const units = o.business.mode === "points" ? "points" : "stamps";
  const color = /^#[0-9a-f]{6}$/i.test(o.business.brand_color)
    ? o.business.brand_color
    : "#6927D5";
  const logo = o.business.logo_url?.startsWith("https://")
    ? `<img src="${esc(o.business.logo_url)}" alt="${esc(name)}" height="44" style="display:inline-block;border:0;height:44px;width:auto;max-width:160px;border-radius:8px;">`
    : // No logo uploaded: the business name in its card colour, as live text.
      `<span style="display:inline-block;background:${color};color:#FFFFFF;font-size:15px;font-weight:700;line-height:20px;padding:8px 14px;border-radius:8px;">${esc(name)}</span>`;
  const body = `<h1 style="${H1}text-align:center;">Your ${esc(name)} security code</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3EDFC;border-radius:10px;margin:0 0 14px;"><tr><td align="center" style="padding:14px 8px;">
<p style="font-family:Arial,Helvetica,sans-serif;font-size:34px;font-weight:700;letter-spacing:6px;color:#6927D5;margin:0;line-height:40px;">${esc(o.code)}</p>
</td></tr></table>
<p style="${P}text-align:center;">Enter it on your card page to protect your ${units}. It expires in ${o.minutes} minutes.</p>
<p style="font-size:13px;line-height:19px;margin:0 0 8px;color:#6B6474;text-align:center;">Didn't ask for this? Ignore this email.</p>`;
  return {
    subject: `Your ${name} card security code`,
    html: shell(
      "Your loyalty card security code is ready.",
      logo,
      body,
      poweredBy(o.appUrl),
    ),
    text: `Your ${name} security code: ${o.code}\n\nEnter it on your card page to protect your ${units}. It expires in ${o.minutes} minutes.\n\nDidn't ask for this? Ignore this email.\n\n${name} · powered by iMor`,
  };
}

/** Owner password reset link. iMor-branded only, never a business logo. Button first. */
export function resetEmail(o: {
  appUrl: string;
  firstName?: string | null;
  url: string;
  minutes: number;
}) {
  const body = `<h1 style="${H1}text-align:center;">Reset your iMor password</h1>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:0 0 14px;"><tr><td align="center" bgcolor="#6927D5" style="border-radius:9px;"><a href="${esc(o.url)}" style="display:block;border-radius:9px;background:#6927D5;color:#FFFFFF;font-size:16px;font-weight:700;line-height:22px;text-decoration:none;padding:14px 20px;">Reset my password</a></td></tr></table>
<p style="${P}text-align:center;">This link expires in ${o.minutes} minutes.</p>
<p style="font-size:13px;line-height:19px;margin:0 0 8px;color:#6B6474;text-align:center;">Didn't ask for this? Ignore this email. Your password won't change.</p>`;
  return {
    subject: "Reset your iMor password",
    html: shell(
      "Your iMor password reset link.",
      imorLogo(o.appUrl, 104),
      body,
      `<span style="font-size:12px;line-height:18px;color:#6B6474;">The iMor team</span>`,
    ),
    text: `Reset your iMor password:\n${o.url}\n\nThis link expires in ${o.minutes} minutes.\n\nDidn't ask for this? Ignore this email. Your password won't change.\n\nThe iMor team`,
  };
}
