import "./_env";
import { driver, sql } from "../lib/server/db";
import { DEMO, reset, seed } from "../lib/server/seed";
if (process.argv.includes("--reset")) await reset();
const [r] = await sql("select count(*)::int as n from profiles");
if (r.n) { console.error("The database already has accounts. Run with --reset to erase EVERYTHING in it and start again."); process.exitCode = 1; }
else { await seed(); console.log(`Seeded. Sign in as ${DEMO.owner} or ${DEMO.admin}. The code arrives in /dev/mailbox.`); }
await (await driver()).close();
