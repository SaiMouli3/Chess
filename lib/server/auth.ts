import "./server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { sql, tx } from "./db";
import { digest, newCode, newToken, safeEqual, sign, unsign } from "./crypto";
import { AppError, forbidden } from "./errors";
import { site } from "@/config/site";
import { sendMail } from "./mail";
import { magicLink } from "@/lib/email/templates";

export interface User {
  id: string; email: string; display_name: string; timezone: string; preferred_time_format: "12h" | "24h";
  role: "member" | "admin"; notify_renewal: boolean; notify_product: boolean; referral_code: string;
}
const SESSION_DAYS = 30, LINK_MINUTES = 15;
const secure = site.url.startsWith("https://");
export const SESSION_COOKIE = secure ? "__Host-sid" : "sid";
const ANON_COOKIE = "aid";
const cookieOpts = (maxAge: number) => ({ httpOnly: true, secure, sameSite: "lax" as const, path: "/", maxAge });

export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [u] = await sql<User>(
    `select p.id, p.email, p.display_name, p.timezone, p.preferred_time_format, p.role, p.notify_renewal, p.notify_product, p.referral_code
     from sessions s join profiles p on p.id = s.user_id where s.token_digest = $1 and s.expires_at > now()`, [digest(token)]);
  return u ?? null;
});
export async function requireUser(): Promise<User> {
  const u = await getUser();
  if (!u) throw new AppError(401, "signed_out", "Please sign in to continue.");
  return u;
}
export async function requireAdmin(): Promise<User> {
  const u = await requireUser();
  if (u.role !== "admin") throw forbidden();
  return u;
}
export async function pageUser(next: string): Promise<User> {
  return (await getUser()) ?? redirect(`/login?next=${encodeURIComponent(next)}`);
}

export async function requestLogin(email: string, next: string) {
  const token = newToken(), code = newCode();
  await sql(`insert into login_tokens (email, token_digest, code_digest, next_path, expires_at)
             values ($1, $2, $3, $4, now() + make_interval(mins => $5))`, [email, digest(token), digest(`${email}:${code}`), next, LINK_MINUTES]);
  // Sent directly rather than queued, so a live credential is never written to the job table.
  await sendMail(email, magicLink({ url: `${site.url}/login/verify?token=${token}`, code, minutes: LINK_MINUTES }));
}

async function startSession(email: string) {
  const token = newToken();
  await tx(async (db) => {
    await db.query(`insert into profiles (email) values ($1) on conflict (lower(email)) do nothing`, [email]);
    await db.query(`insert into sessions (user_id, token_digest, expires_at)
      select id, $2, now() + make_interval(days => $3) from profiles where lower(email) = lower($1)`, [email, digest(token), SESSION_DAYS]);
  });
  (await cookies()).set(SESSION_COOKIE, token, cookieOpts(SESSION_DAYS * 86400));
}
export async function loginWithToken(token: string): Promise<string | null> {
  const [t] = await sql<{ email: string; next_path: string }>(
    `update login_tokens set used_at = now() where token_digest = $1 and used_at is null and expires_at > now() returning email, next_path`, [digest(token)]);
  if (!t) return null;
  await startSession(t.email);
  return t.next_path;
}
export async function loginWithCode(email: string, code: string): Promise<string> {
  const [t] = await sql<{ id: string; code_digest: string; next_path: string }>(
    `update login_tokens set attempts = attempts + 1 where id = (
       select id from login_tokens where lower(email) = $1 and used_at is null and expires_at > now() and attempts < 5
       order by created_at desc limit 1) returning id, code_digest, next_path`, [email]);
  const [used] = t && safeEqual(t.code_digest, digest(`${email}:${code}`))
    ? await sql(`update login_tokens set used_at = now() where id = $1 and used_at is null returning id`, [t.id]) : [];
  if (!used) throw new AppError(400, "bad_code", "That code is not right, or it has expired.", { code: "Check the code, or request a new one." });
  await startSession(email);
  return t.next_path;
}
export async function logout() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await sql(`delete from sessions where token_digest = $1`, [digest(token)]);
  jar.set(SESSION_COOKIE, "", cookieOpts(0));
}

/** Lets a visitor own a private upload before they have an account. */
export async function anonOwner(create = false): Promise<string | null> {
  const jar = await cookies();
  const existing = unsign(jar.get(ANON_COOKIE)?.value);
  if (existing || !create) return existing;
  const id = newToken(18);
  jar.set(ANON_COOKIE, sign(id), cookieOpts(7 * 86400));
  return id;
}
