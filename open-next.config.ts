import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Every iMor page is dynamic (live stamp counts), so no incremental cache is needed.
export default defineCloudflareConfig({});
