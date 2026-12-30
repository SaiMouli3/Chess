# Architecture

Next.js App Router, TypeScript, PostgreSQL. One web process serves pages and the API; background jobs run inside it (development, demo), in `npm run worker`, or through `/api/cron`.

```
app/            pages and /api routes (thin: validate, authorise, call lib/server)
components/     interface; components/clock drives the clock engine
config/site.ts  brand, prices, limits. Safe for the browser
lib/            time, pricing, state machine, validation: pure and shared
lib/clock/      WebGL engine (three.js) and a Canvas 2D fallback
lib/client/     synchronised time, availability, preferences, sound
lib/server/     database, reservations, payments, gifts, images, moderation, jobs
db/migrations/  schema, constraints, triggers, row level security
```

## Time

Every slot is an integer from 0 to 86,399, always UTC. Time zones are only a way of displaying it. The browser measures its offset from `/api/time` and one shared ticker drives every clock on the page. A second begins at its boundary: at exactly `11:11:11.000` it is live, and its next appearance is tomorrow.

## Reservations

```
HELD -> PAYMENT_PENDING -> PAID_PENDING_REVIEW -> ACTIVE -> EXPIRED
  \-> CANCELLED (a late payment can restore it)      \-> REFUNDED / SUSPENDED
```

`lib/reservation-state.ts` lists the exact transitions. A database trigger enforces the same table, and a unit test compares the two.

Two people can never own one second. `acquire_hold()` takes an advisory lock on the second, and the partial unique index `reservations_one_live_per_second` refuses a second live row even if that function is bypassed.

The one-year term starts when a story is first approved, so review time costs the customer nothing.

## Payments

1. The server sets the price; the browser only confirms the price it showed.
2. The customer pays on the provider's page. Card data never reaches this app.
3. Only a signed webhook activates a reservation. The return address is never trusted.
4. `payment_events` is unique per provider event, so repeats do nothing. A failure after a success is ignored.
5. Before an unpaid second is released, the provider is asked whether money arrived.
6. If a payment arrives after the hold ended, the reservation is restored when the second is still free. Otherwise the customer is refunded in full, never moved to another second.

`lib/server/payments/types.ts` is the interface. `mock` and `dodo` implement it.

## Stories and moderation

Edits create a new row in `moment_versions`; the approved version stays public until the next one is approved. Rules only flag a story for attention. A person makes every decision, and each is written to `admin_audit_logs`.

## Access

The server connects as the owner role and drops to `app_user` or `app_anon` for customer and visitor queries, where row level security applies. Visitors can read one view, `public_moments`, which contains only approved, public, unexpired stories.

## Live data

Availability for all 86,400 seconds is two bitsets, about 21 KB before compression. A trigger increases a version number; `/api/live` streams it, and browsers fall back to asking every 15 seconds.

## The clock

The engine draws the dial, ticks and light. The digits, labels and controls are HTML, so they stay sharp and readable to assistive technology. If WebGL is unavailable or lost, the Canvas version takes over. `?renderer=canvas` forces it.

## Decisions worth knowing

- **Embedded PostgreSQL for development** (PGlite) runs the same migrations and policies as the real one. It has a single connection, so tests that need several customers at once run on real PostgreSQL.
- **Own email sign-in** rather than an identity service: a link or a six-digit code, stored only as digests, valid for 15 minutes, locked after five wrong guesses.
- **No recurring billing.** Renewal is always a deliberate act; reminders go out 30 days, 7 days and 1 day before the end.
