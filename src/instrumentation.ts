/**
 * Design-preview server only (PREVIEW_DEMO=1): makes sure the demo shop exists at start-up,
 * in the preview's own schema (DB_SCHEMA) or the in-memory database. Does nothing on the live site.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.PREVIEW_DEMO !== "1") return;
  // Never seed demo data into the live tables.
  if (process.env.DATABASE_URL && !process.env.DB_SCHEMA) return;
  const { seedDemo } = await import("./lib/demo-seed");
  await seedDemo();
  console.log("Preview: demo shop ready at /larks-cafe");
}
