# Deployment

## What you need

- A host that runs Node 20.9+ as a long-lived process (a container platform or a server). `/api/live` holds connections open and videos need `ffmpeg`, so a purely serverless host works only with polling and an external worker.
- PostgreSQL 15 or later
- A Dodo Payments account, with a one-time product that has pay-what-you-want enabled
- A Resend account with a verified sending domain
- Private object storage (Supabase Storage) or a persistent disk

## Environment variables

| Name | Needed in production | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Yes, **at build time and at run time** | `https://…`. Used in emails, share cards and return addresses |
| `DATABASE_URL` | Yes | The role must own the tables and be allowed to create roles when migrating |
| `DATABASE_SSL` | If your provider requires it | `require` or `disable` |
| `SESSION_SECRET` | Yes | 32+ characters: `openssl rand -base64 48` |
| `CRON_SECRET` | Yes | Protects `/api/cron` |
| `RESEND_API_KEY`, `EMAIL_FROM` | Yes | |
| `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_PRODUCT_ID` | Yes | |
| `DODO_ENVIRONMENT` | Yes for real money | `test` (default) or `live` |
| `STORAGE_DRIVER` | Recommended | `supabase`, or `local` with a persistent disk |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET` | With `supabase` | Keep the bucket private |
| `STORAGE_DIR` | With `local` | Must survive a redeploy |
| `NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_LEGAL_ENTITY`, `NEXT_PUBLIC_SOCIAL_INSTAGRAM`, `NEXT_PUBLIC_SOCIAL_X` | Before launch | Read at build time |
| `WORKER_INLINE` | No | `true` runs jobs inside the web process |
| `VIDEO_WORKER` | No | `external` when only the worker has `ffmpeg` |
| `FFMPEG_PATH` | No | Defaults to `ffmpeg` |
| `DEMO_PASSWORD` | Hosted demonstrations only | 12+ characters. Ignored outside `demo` mode |
| `APP_MODE` | No | Leave unset. `demo` enables simulated payments and must never be used for a real site |

## Steps

1. Put the variables above in the host's secret store, not in the repository.
2. `npm ci && npm run build`
3. `npm run migrate`. Migrations are applied once each, inside a transaction.
4. `npm start`. If anything is missing the process stops and names it.
5. Run the background jobs in **one** of these ways:
   - `npm run worker` as a second process (recommended; also renders videos)
   - `WORKER_INLINE=true` on the web process
   - call `GET /api/cron` every minute with `Authorization: Bearer $CRON_SECRET` (no videos)
6. In Dodo Payments, point a webhook at `https://your-domain/api/webhooks/payments` and subscribe to the payment and refund events.
7. Sign in once with your own email, then `npm run grant-admin -- you@your-domain`.
8. Buy, approve and refund one second with `DODO_ENVIRONMENT=test` before switching to `live`.

Set `NODE_ENV=production` for the worker and the scripts too, so that they load the same settings as the site.

The host's proxy must set `X-Real-IP`, or append the visitor's address to `X-Forwarded-For`, and must overwrite any `X-Real-IP` a visitor sends. Rate limits depend on it.

The `Dockerfile` contains everything needed, including `ffmpeg`. The same image runs the site (`npm start`), `npm run migrate` and `npm run worker`. Pass the `NEXT_PUBLIC_…` values as build arguments. Making a film failed with 512 MB of memory, so give the worker more.

## Rolling back

Redeploy the previous build. Migrations only move forward: before a release that contains one, take a backup, and undo a schema change with a new migration.

## Backup and recovery

- **Database:** enable point-in-time recovery with at least 7 days, plus a daily `pg_dump --format=custom "$DATABASE_URL" > backup.dump` kept with another provider.
- **Photographs:** copy the bucket or `STORAGE_DIR` daily. Videos and share cards can be drawn again.
- **Restore:** stop the web and worker processes, `pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" backup.dump`, run `npm run migrate`, start the web process, check `/admin/orders`, then start the worker.
- **After a restore,** payments made since the backup are missing. In the provider's dashboard, resend the webhooks from that period. Events that are already recorded are ignored, and events for orders lost with the database are answered as "ignored", so compare the provider's payment list with `/admin/orders` and refund what has no order.
- **Deletion requests** made since the backup must be repeated by hand.
- **If a secret leaks:** replace it at the provider, update the host and restart. Changing `SESSION_SECRET` signs everyone out.
- Rehearse a restore into a separate database every quarter.
