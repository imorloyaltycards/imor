import "server-only";

/**
 * The two security emails, from Asif's design kit (18 Dec): table layout + inline CSS so they hold up in
 * Gmail, Outlook and Apple Mail. Each comes with a plain-text version. No codes in subjects or preview text.
 * Customer code emails carry the business's own logo; owner emails are iMor-branded only.
 */

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const P = "font-size:16px;line-height:25px;margin:0 0 18px;color:#41364E;";

function shell(
  preheader: string,
  header: string,
  body: string,
  footer: string,
) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>iMor</title></head>
<body style="margin:0;background:#F5F2FA;font-family:Arial,Helvetica,sans-serif;color:#20152F;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F2FA;"><tr><td align="center" style="padding:32px 16px;">
<!--[if mso]><table role="presentation" width="560" align="center"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E7E0EF;border-radius:16px;overflow:hidden;">
<tr><td height="6" style="height:6px;background:#6927D5;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:32px 32px 22px;text-align:center;">${header}</td></tr>
<tr><td style="padding:0 32px 28px;">${body}</td></tr>
<tr><td align="center" style="background:#FCFAFE;border-top:1px solid #EDE8F3;padding:22px 24px;font-size:12px;line-height:19px;color:#6B6474;">${footer}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;"><tr><td align="center" style="padding:18px 8px 0;color:#6B6474;font-size:12px;line-height:19px;">This is an automated security email. Please don't share your security credentials.</td></tr></table>
</td></tr></table></body></html>`;
}

const hello = (firstName?: string | null) => {
  const f = firstName?.trim().split(/\s+/)[0];
  return f ? `Hi ${f},` : "Hello,";
};

const imorLogo = (appUrl: string, width: number) =>
  `<img src="${esc(appUrl)}/brand/imor-logo-transparent.png" alt="iMor" width="${width}" style="display:inline-block;border:0;max-width:100%;height:auto;">`;

/** Customer "Protect my stamps" / card recovery code. Business-branded, powered by iMor. */
export function cardCodeEmail(o: {
  appUrl: string;
  business: { name: string; logo_url: string | null; brand_color: string };
  firstName?: string | null;
  code: string;
  minutes: number;
}) {
  const name = o.business.name;
  const color = /^#[0-9a-f]{6}$/i.test(o.business.brand_color)
    ? o.business.brand_color
    : "#6927D5";
  const logo = o.business.logo_url?.startsWith("https://")
    ? `<img src="${esc(o.business.logo_url)}" alt="${esc(name)}" width="94" style="display:inline-block;border:0;max-width:100%;height:auto;border-radius:12px;">`
    : // No logo uploaded: the business name in its card colour, as live text.
      `<span style="display:inline-block;background:${color};color:#FFFFFF;font-size:20px;font-weight:700;line-height:26px;padding:14px 22px;border-radius:12px;">${esc(name)}</span>`;
  const body = `<h1 style="font-size:26px;letter-spacing:-0.6px;line-height:32px;margin:0 0 16px;color:#20152F;font-weight:700;">Protect your loyalty stamps</h1>
<p style="${P}">${esc(hello(o.firstName))}</p>
<p style="${P}">Enter this code on the page where you requested it to protect your ${esc(name)} loyalty card.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3EDFC;border:1px solid #E2D5F7;border-radius:12px;margin-bottom:18px;"><tr><td align="center" style="padding:22px 8px;">
<p style="font-size:13px;font-weight:700;color:#5F359F;margin:0 0 10px;">YOUR SECURITY CODE</p>
<p style="font-family:Arial,Helvetica,sans-serif;font-size:34px;font-weight:700;letter-spacing:6px;color:#401581;margin:0;line-height:42px;">${esc(o.code)}</p>
</td></tr></table>
<p style="${P}">This code expires in <strong>${o.minutes} minutes</strong>. Never share it with anyone.</p>
<p style="${P}">Didn't request this? You can safely ignore this email.</p>`;
  const footer = `${imorLogo(o.appUrl, 80).replace("display:inline-block", "display:block;margin:0 auto 8px")}<strong>${esc(name)} Rewards</strong><br>Powered by iMor`;
  return {
    subject: `Your ${name} card security code`,
    html: shell(
      "Your requested loyalty card security code is ready.",
      logo,
      body,
      footer,
    ),
    text: `${hello(o.firstName)}\n\nEnter this code where requested to protect your ${name} loyalty card:\n\n${o.code}\n\nIt expires in ${o.minutes} minutes. Never share the code. If you didn't request it, ignore this message.\n\n${name} Rewards, powered by iMor`,
  };
}

/** Owner password reset link. iMor-branded only, never a business logo. */
export function resetEmail(o: {
  appUrl: string;
  firstName?: string | null;
  url: string;
  minutes: number;
}) {
  const body = `<h1 style="font-size:26px;letter-spacing:-0.6px;line-height:32px;margin:0 0 16px;color:#20152F;font-weight:700;">Reset your iMor password</h1>
<p style="${P}">${esc(hello(o.firstName))}</p>
<p style="${P}">We received a request to reset the password for your iMor business account.</p>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:0 0 18px;"><tr><td align="center" bgcolor="#6927D5" style="border-radius:9px;"><a href="${esc(o.url)}" style="display:block;border-radius:9px;background:#6927D5;color:#FFFFFF;font-size:16px;font-weight:700;line-height:24px;text-decoration:none;padding:15px 20px;">Reset my password</a></td></tr></table>
<p style="${P}">This link expires in <strong>${o.minutes} minutes</strong>.</p>
<p style="${P}">If you didn't request a password reset, you can safely ignore this email. Your password will remain unchanged.</p>`;
  return {
    subject: "Reset your iMor password",
    html: shell(
      "A request was made to reset your iMor business password.",
      imorLogo(o.appUrl, 134),
      body,
      "<strong>The iMor team</strong><br>Business account security",
    ),
    text: `${hello(o.firstName)}\n\nReset your iMor password here:\n${o.url}\n\nThis link expires in ${o.minutes} minutes. If you didn't request it, ignore this email. Your password will remain unchanged.\n\nThe iMor team`,
  };
}
