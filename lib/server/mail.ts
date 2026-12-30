import "./server-only";
import { env, simulationsAllowed } from "./env";
import { sql } from "./db";

export interface Mail { subject: string; html: string; text: string }
/** Resend when configured. Otherwise, outside production only, a local mailbox at /dev/mailbox. */
export async function sendMail(to: string, mail: Mail, idempotencyKey?: string) {
  const e = env();
  if (e.RESEND_API_KEY && e.EMAIL_FROM) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(15_000),
      headers: { authorization: `Bearer ${e.RESEND_API_KEY}`, "content-type": "application/json", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
      body: JSON.stringify({ from: e.EMAIL_FROM, to: [to], subject: mail.subject, html: mail.html, text: mail.text }),
    });
    if (!r.ok) throw new Error(`Email provider answered ${r.status}`);
    return;
  }
  if (!simulationsAllowed()) throw new Error("Email is not configured");
  await sql(`insert into dev_mailbox (recipient, subject, html, body_text) values ($1,$2,$3,$4)`, [to, mail.subject, mail.html, mail.text]);
}
