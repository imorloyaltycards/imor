/**
 * Design-preview server only (PREVIEW_DEMO=1, no DATABASE_URL): fills the throwaway
 * in-memory database with the demo shop at start-up. Does nothing on the live site.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.PREVIEW_DEMO !== "1" || process.env.DATABASE_URL) return;
  const { seedDemo } = await import("./lib/demo-seed");
  await seedDemo();
  console.log("Preview: demo shop ready at /larks-cafe");
}
