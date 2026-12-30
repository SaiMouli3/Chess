# Before launch

## Only the owner can do these

- [ ] Choose the final name and domain, and check trademarks
- [ ] Name the operating business (`NEXT_PUBLIC_LEGAL_ENTITY`) and a contact address that someone reads (`NEXT_PUBLIC_CONTACT_EMAIL`)
- [ ] Have a lawyer review `/terms`, `/privacy`, `/refunds` and `/guidelines`, then remove the draft notice in `components/legal.tsx`
- [ ] Confirm the refund policy: a full refund until a story is first published
- [ ] Confirm prices in `config/site.ts`
- [ ] Complete the payment provider's verification
- [ ] Decide who moderates, and how quickly

## Verify with real test accounts

Nothing below could be tried without credentials.

- [ ] Dodo sandbox: pay, decline, abandon, pay after the hold ended, refund in full and in part. Check that the webhook field names match `lib/server/payments/dodo.ts`: `metadata.order_id`, `checkout_session_id`, `total_amount`, `tax`, and the refund `amount`. **The refund event names are unconfirmed**
- [ ] Resend: a sign-in code and a receipt reach Gmail and Outlook inboxes; SPF, DKIM and DMARC pass
- [ ] Supabase Storage: upload, view and delete a photograph; the bucket is private
- [ ] Share a public moment on the networks you care about and check the preview
- [ ] The site on a real iPhone and a real Android phone
- [ ] Restore a backup into an empty database

## Security checklist

Built in:

- [x] Production refuses to start without its secrets, with simulated payments, or without https
- [x] Simulated checkout and mailbox return 404 in production
- [x] Webhooks need a valid signature less than five minutes old; events are processed once
- [x] Prices, states and ownership are decided on the server and enforced by the database
- [x] Row level security on customer data
- [x] Sessions, sign-in codes and gift links are stored only as digests
- [x] Cookies are HttpOnly, SameSite=Lax and Secure on https; writes from other sites are refused
- [x] Content Security Policy with a nonce for each request, HSTS, no framing
- [x] Rate limits on sign-in, holds, checkout, uploads and reports
- [x] Uploads are checked by content, re-encoded and stripped of location data
- [x] Logs contain messages, never story text, email addresses or secrets

For the owner:

- [ ] Restrict database access to the application's network
- [ ] Turn on two-factor sign-in at every provider
- [ ] Send process logs to a service that raises alerts, and watch for `[job:` and `[api]`
- [ ] Commission an independent security review before significant volume
- [ ] Run `npm audit` on a schedule

## On the day

- [ ] `APP_MODE` is unset and `DODO_ENVIRONMENT=live`
- [ ] The database has no sample content: `select count(*) from reservations where is_demo` returns 0
- [ ] `/robots.txt` allows indexing and `/sitemap.xml` opens
- [ ] Buy one second with a real card, approve it, watch it appear, refund it
