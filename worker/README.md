# adv-leads: lead intake Worker

Cloudflare Worker that receives the affordabledvgc.com lead form.

Production endpoint: `https://adv-leads.mattjlacher.workers.dev/` (workers.dev only, no zone, no custom route).

## What it does
1. Accepts `POST` as `application/x-www-form-urlencoded` or `multipart/form-data`. `Service Needed` may arrive as repeated checkbox values (no JS) or one combined `"A, B"` value (site.js). Both work.
2. Checks the request's `Origin` (or `Referer` when `Origin` is missing) against `www.affordabledvgc.com`, `affordabledvgc.com`, `affordabledvgc-site.onrender.com`. Under `wrangler dev`, `localhost` / `127.0.0.1` are allowed too. If neither header is present, the request is rejected.
3. Drops spam without telling the sender: a filled `_honey`; a `_ts` that can't be parsed, is less than 3 s old, is more than 2 min in the future, or is more than 7 days old; no usable phone **and** no usable email; link spam (3+ links in Message, or any link in Name/Town). A **missing** `_ts` (no JS, or a stale cached page) is not dropped.
4. Emails the lead through Resend (`leads@mail.affordabledvgc.com` → `affordabledvgc@gmail.com`). Reply-To is the customer's email when it looks valid. The subject is the posted `_subject` when it starts with `New Lead:`; otherwise the Worker builds one in the same format. The body is plain HTML plus a text version: Name, tappable phone, email, Service Needed, Address/Town, Message, Page and time received (ET). There are no images, no tracking and no links except `tel:` / `mailto:`.
5. Pushes an ntfy notification at the same time (high priority; tapping it calls the customer). The redirect never waits on ntfy.
6. If Resend errors or returns non-2xx, it forwards the lead to FormSubmit (`formsubmit.co/affordabledvgc@gmail.com`) so the lead isn't lost. Failures are logged (`npx wrangler tail`).
7. Always answers `303` → `/thank-you/`. It follows `_next` only for an allowlisted https host with the path `/thank-you/` or `/thank-you/index.html`, so it can't be used as an open redirect. If the request sends `Accept: application/json` or `_format=json`, it returns `{ "ok": true, "redirect": … }` with CORS for allowlisted origins (for a possible future fetch client; the site doesn't use one). `GET` returns `ok` (health check). Other methods get 405.

## Secrets
These are set once per account. They are never committed, and they don't go in `wrangler.toml`.

```bash
npx wrangler secret put RESEND_API_KEY
```

```bash
npx wrangler secret put NTFY_TOPIC
```

`mail.affordabledvgc.com` must be a verified sending domain in Resend.

## Deploy
The operator deploys, from this folder:

```bash
npx wrangler deploy
```

Claude must not run `wrangler deploy` or `wrangler secret put`.

After deploying, check `curl https://adv-leads.mattjlacher.workers.dev/` (it should print `ok`). Then switch the site's form `action`s from FormSubmit to the Worker (one search-replace across the 29 pages; see the "Lead form endpoint" section of CLAUDE.md).

## Local test
⚠️ With real secrets, a test lead **emails Nick's Gmail and pushes to the real ntfy topic**. For local tests, put a throwaway Resend key and a dummy topic in `worker/.dev.vars` (it's gitignored). You can also leave `RESEND_API_KEY` out, but then the Worker uses the FormSubmit fallback, which also emails Nick. Use real values only when the operator is ready.

```
# worker/.dev.vars  (never commit)
RESEND_API_KEY=re_throwaway_test_key
NTFY_TOPIC=adv-leads-test-change-me
```

```bash
npx wrangler dev
```

In another terminal, send a lead with a `_ts` 10 seconds in the past:

```bash
curl -i http://localhost:8787/ \
  -H "Origin: https://www.affordabledvgc.com" \
  --data-urlencode "Name=Test Lead" \
  --data-urlencode "Phone=(732) 555-0123" \
  --data-urlencode "email=test@example.com" \
  --data-urlencode "Address/Town=Toms River" \
  --data-urlencode "Service Needed=Dryer Vent Cleaning" \
  --data-urlencode "Service Needed=Gutter Cleaning" \
  --data-urlencode "Message=Local test, please ignore" \
  --data-urlencode "Page=Home — /" \
  --data-urlencode "_next=https://www.affordabledvgc.com/thank-you/" \
  --data-urlencode "_ts=$(( $(date +%s) * 1000 - 10000 ))"
```

Expected: `HTTP/1.1 303 See Other` and `Location: https://www.affordabledvgc.com/thank-you/`. The `wrangler dev` console shows whether Resend, ntfy or the fallback ran, or why a lead was dropped (`drop: …`). A dropped lead still gets the same 303. To see a drop, send `_ts` with the current time or fill `_honey`.
