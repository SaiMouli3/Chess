import "./server-only";
import { z } from "zod";

/**
 * APP_MODE decides what may be simulated.
 *  development  next dev default. Local adapters, mock payments, dev mailbox.
 *  demo         a production build that is explicitly a demonstration. Must be chosen by hand.
 *  production   default for any production build. Refuses to start when a secret is missing.
 */
const schema = z.object({
  APP_MODE: z.enum(["development", "demo", "production"]),
  DATABASE_URL: z.string().optional(),
  DATABASE_SSL: z.enum(["require", "disable"]).optional(),
  SESSION_SECRET: z.string().optional(),
  PAYMENT_PROVIDER: z.enum(["mock", "dodo"]),
  DODO_PAYMENTS_API_KEY: z.string().optional(),
  DODO_PAYMENTS_WEBHOOK_KEY: z.string().optional(),
  DODO_PRODUCT_ID: z.string().optional(),
  DODO_ENVIRONMENT: z.enum(["test", "live"]).default("test"),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  STORAGE_DRIVER: z.enum(["local", "supabase", "database"]).default("local"),
  STORAGE_DIR: z.string().default(".data/storage"),
  SUPABASE_URL: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_BUCKET: z.string().default("moments"),
  CRON_SECRET: z.string().optional(),
  WORKER_INLINE: z.enum(["true", "false"]).optional(),
  FFMPEG_PATH: z.string().default("ffmpeg"),
  NEXT_PUBLIC_SITE_URL: z.string().optional(),
  RENDER_EXTERNAL_URL: z.string().optional(),
  DEMO_PASSWORD: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

export function readEnv(source: Record<string, string | undefined> = process.env): Env {
  const clean = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ""));
  const APP_MODE = clean.APP_MODE ?? (clean.NODE_ENV === "production" ? "production" : "development");
  const env = schema.parse({
    ...clean, APP_MODE, PAYMENT_PROVIDER: clean.PAYMENT_PROVIDER ?? (APP_MODE === "production" ? "dodo" : "mock"),
  });
  if (env.APP_MODE !== "production") {
    if (env.PAYMENT_PROVIDER === "dodo" && env.DODO_ENVIRONMENT === "live")
      throw new Error("Live payments are only allowed with APP_MODE=production.");
    // A hosted demonstration exposes a mailbox full of sign-in codes, so it must be locked.
    if (env.APP_MODE === "demo" && (env.NEXT_PUBLIC_SITE_URL ?? env.RENDER_EXTERNAL_URL)?.startsWith("https://") && (env.DEMO_PASSWORD?.length ?? 0) < 12)
      throw new Error("Refusing to start: a hosted demonstration needs DEMO_PASSWORD with at least 12 characters.");
    return env;
  }
  const problems: string[] = [];
  const need = (k: keyof Env) => { if (!env[k]) problems.push(`${k} is missing`); };
  need("DATABASE_URL"); need("CRON_SECRET"); need("RESEND_API_KEY"); need("EMAIL_FROM"); need("NEXT_PUBLIC_SITE_URL");
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) problems.push("SESSION_SECRET must be at least 32 characters");
  if (env.PAYMENT_PROVIDER === "mock") problems.push("PAYMENT_PROVIDER=mock is not allowed in production");
  else { need("DODO_PAYMENTS_API_KEY"); need("DODO_PAYMENTS_WEBHOOK_KEY"); need("DODO_PRODUCT_ID"); }
  if (env.STORAGE_DRIVER === "database") problems.push("STORAGE_DRIVER=database is for demonstrations only");
  if (env.STORAGE_DRIVER === "supabase") { need("SUPABASE_URL"); need("SUPABASE_SERVICE_ROLE_KEY"); }
  if (env.NEXT_PUBLIC_SITE_URL && !env.NEXT_PUBLIC_SITE_URL.startsWith("https://")) problems.push("NEXT_PUBLIC_SITE_URL must be https");
  if (problems.length) throw new Error(`Refusing to start in production:\n - ${problems.join("\n - ")}`);
  return env;
}

let cached: Env | undefined;
export const env = () => (cached ??= readEnv());
export const isProd = () => env().APP_MODE === "production";
/** Fictional fixtures, mock checkout and the dev mailbox exist only when this is true. */
export const simulationsAllowed = () => !isProd();
export const sessionSecret = () => env().SESSION_SECRET ?? "local-development-secret-not-for-production";
