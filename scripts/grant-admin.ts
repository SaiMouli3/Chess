import "./_env";
import { driver, sql } from "../lib/server/db";
const email = process.argv[2]?.toLowerCase(); if (!email) { console.error("Usage: npm run grant-admin -- person@example.com"); process.exit(1); }
const [p] = await sql("update profiles set role = 'admin' where lower(email) = $1 returning email", [email]);
console.log(p ? `${p.email} is now an administrator.` : "No such account. The person must sign in once first."); await (await driver()).close();
