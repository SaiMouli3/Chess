# 86,400

There are 86,400 seconds in a day. Which one belongs to you?

A visitor reserves one second of the UTC day, attaches a story, and it appears every day when the world clock reaches that second. "86,400" is a temporary name; brand, address, prices and links all live in `config/site.ts` and the environment.

## Run it

You need Node 20.9 or later. Nothing else: without a database address the app uses an embedded PostgreSQL stored in `.data/pg`, simulated payments and a local mailbox.

```bash
npm install
npm run dev            # http://localhost:3000, seeded with fictional sample stories
```

| Who | Sign in with | What you can try |
| --- | --- | --- |
| Customer | `demo@example.com` | A live story, one that ends soon (Renew), one in review, one needing changes, a gift |
| Administrator | `admin@example.com` | `/admin`: approvals, orders, refunds, reports, prices |
| Gift recipient | `/gift/demonstration-gift` | The reveal and redemption |

Sign-in codes arrive at **`/dev/mailbox`**. The simulated checkout has four buttons: pay, decline, cancel, and let the hold run out. None of this exists in production.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server; migrates, seeds and runs background jobs itself |
| `npm run build` then `npm start` | Production build and server. Refuses to start if a secret is missing |
| `npm run build` then `npm run start:demo` | Production build as an explicit demonstration |
| `npm run migrate` | Apply `db/migrations` to `DATABASE_URL` |
| `npm run seed -- --reset` | Erase the demonstration database and seed it again |
| `npm run worker` | Background jobs in their own process (needs `DATABASE_URL`) |
| `npm run grant-admin -- person@example.com` | Make an existing account an administrator |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit and integration tests. Starts a temporary PostgreSQL if one is installed |
| `npm run test:e2e` | Browser tests against a production build. Needs a Playwright Chromium |
| `npm run bake` | Redraw the clock-face artwork in `public/art` |

Stop the development server before running `migrate` or `seed` on the embedded database: only one process can open it.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Deployment, environment variables, backup and recovery](docs/DEPLOYMENT.md)
- [Private demonstration on Render](docs/DEMO.md)
- [Launch checklist and security checklist](docs/LAUNCH.md)
- [Project checklist and test results](docs/CHECKLIST.md)
