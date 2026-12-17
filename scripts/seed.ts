/** Local demo data. Run: npm run seed (see src/lib/demo-seed.ts for the logins). */
import { seedDemo } from "../src/lib/demo-seed";

seedDemo().then((id) => {
  console.log("Seeded Larks Café:", id);
  process.exit(0);
});
