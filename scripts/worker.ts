import "./_env";
import { driver } from "../lib/server/db";
import { env } from "../lib/server/env";
import { runJobs } from "../lib/server/jobs";
if (!env().DATABASE_URL) throw new Error("A separate worker needs DATABASE_URL. Without it, jobs run inside the web process.");
process.env.IS_VIDEO_WORKER = "true"; let on = true;
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => { on = false; });
console.log("Worker running"); while (on) { await runJobs(); await new Promise((r) => setTimeout(r, 1000)); }
await (await driver()).close();
