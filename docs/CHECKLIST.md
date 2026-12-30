# Project checklist

Status on 30 December 2026.

| Area | State |
| --- | --- |
| Homepage, live clock, first-visit opening, live moments | Done |
| Exploring by clock, grid and stories; time search; random travel | Done |
| Claiming: choose, write, preview, reserve, pay | Done with the simulated provider |
| Success sequence, receipts, renewal, self-service refund | Done with the simulated provider |
| Public pages, reminders, reports, share images, eight-second film | Done |
| Gifts with single-use links | Done |
| Account: editing, privacy, export, deletion | Done |
| Administration: review, orders, refunds, reservations, prices, reports, audit log | Done |
| Emails, reminders, background jobs | Done; delivery through Resend not tried |
| Dodo Payments adapter | Written from its documentation, **not tried** |
| Supabase Storage adapter | Written, **not tried** |
| Legal pages | Drafts, need a lawyer |

## Test results

| Suite | Result | Runs on |
| --- | --- | --- |
| Unit | 72 of 72 | Node |
| Integration | 50 of 50 | A temporary PostgreSQL, separate connections |
| Browser | 38 of 38 | Production build in demo mode, Chromium |

Lighthouse 13, local production build, simulated mobile phone unless noted:

| Page | Performance | Accessibility | Best practices | LCP | CLS |
| --- | --- | --- | --- | --- | --- |
| Home, desktop | 100 | 100 | 100 | 0.6 s | 0 |
| Home | 97 | 100 | 100 | 2.5 s | 0 |
| Explore | 97 | 100 | 100 | 1.4 s | 0.001 |
| Public moment | 96 | 100 | 100 | 1.4 s | 0.001 |
| Claim | 96 | 100 | 100 | 0.8 s | 0 |
| Gift | 100 | 100 | 100 | 0.8 s | 0 |

SEO scored 66 to 69. The only failing check is "blocked from indexing", which demonstrations do on purpose.

The test machine has no graphics card, so these scores were measured with the 2D clock that such machines receive. The cost of the 3D clock on real graphics hardware has not been measured.

## Not covered by automated tests

- Real payments, email delivery and cloud storage: no credentials
- Safari, Firefox and physical phones: only Chromium was available
- Screen readers: roles, names and keyboard use are tested, but nobody has listened to it
- Load: 30 simultaneous buyers of one second are tested, thousands of visitors are not
