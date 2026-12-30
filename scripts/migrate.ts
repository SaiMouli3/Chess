import "./_env";
import { createPg, migrate } from "../lib/server/db";
if (!process.env.DATABASE_URL) { console.log("DATABASE_URL is not set. The embedded database migrates itself when the app starts."); process.exit(0); }
const d = await createPg(process.env.DATABASE_URL, 1);
const applied = await migrate(d);
console.log(applied.length ? `Applied ${applied.join(", ")}` : "Already up to date"); await d.close();
