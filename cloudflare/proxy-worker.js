// iMor: Cloudflare Worker that serves imor.co.uk from the Cloud Run app.
// Paste this whole file into the Worker editor in the Cloudflare dashboard.
// (Cloud Run custom domains aren't available in London, and a Google load
// balancer costs money; this Worker is free.)

const ORIGIN = "imor-860585937820.europe-west2.run.app";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const publicHost = url.host;

    // www.imor.co.uk -> imor.co.uk
    if (publicHost.startsWith("www.")) {
      url.host = publicHost.slice(4);
      return Response.redirect(url.toString(), 301);
    }

    url.protocol = "https:";
    url.host = ORIGIN;

    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.set("x-forwarded-host", publicHost);
    headers.set("x-forwarded-proto", "https");

    const response = await fetch(url.toString(), {
      method: request.method,
      headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
      redirect: "manual",
    });

    // Keep any redirects on imor.co.uk.
    const out = new Response(response.body, response);
    const location = out.headers.get("location");
    if (location && location.includes(ORIGIN)) {
      out.headers.set("location", location.split(ORIGIN).join(publicHost));
    }
    return out;
  },
};
