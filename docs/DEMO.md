# A private demonstration on Render

`render.yaml` describes a small, free, password-protected copy with simulated payments and fictional stories. It takes no real money and sends no real email.

## Set it up

1. Sign in to [Render](https://dashboard.render.com) with the GitHub account that owns this repository.
2. Choose **New**, then **Blueprint**, and pick this repository.
3. Choose the branch `claude/serene-fermi-9bs18l`. `render.yaml` is only on that branch.
4. When asked for `DEMO_PASSWORD`, enter a password of 12 or more characters that you use nowhere else.
5. Check that both the web service and the database say **Free**, then apply.
6. Open the `onrender.com` address. Any user name works with the password.

Sign in as `demo@example.com` or `admin@example.com`. The code arrives in `/dev/mailbox`.

## Limits

- It sleeps after 15 minutes without visitors, and takes about a minute to wake.
- Render's free database expires 30 days after it is created, and is deleted 14 days later. Don't keep anything in it that matters.
- Making films is turned off: it needs more than the plan's 512 MB of memory.
- Anyone with the password can read the test mailbox and so sign in as any user, including the administrator. Share it only with people you trust, and don't enter real personal details.
- New commits are not deployed automatically. Use **Manual Deploy** in Render.

To remove it, delete the web service and the database in Render.

This setup is not for real customers. For those, see [DEPLOYMENT.md](DEPLOYMENT.md).
