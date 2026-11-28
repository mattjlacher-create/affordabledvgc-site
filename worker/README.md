# adv-leads: lead intake Worker

Cloudflare Worker that receives the affordabledvgc.com lead form.

Production endpoint: `https://adv-leads.mattjlacher.workers.dev/` (workers.dev only, no zone, no custom route).

## What it does
1. Accepts `POST` as `application/x-www-form-urlencoded` or `multipart/form-data`. `Service Needed` may arrive as repeated checkbox values (no JS) or one combined `"A, B"` value (site.js). Both work.
2. Checks the request's `Origin` (or `Referer` when `Origin` is missing) against `www.affordabledvgc.com`, `affordabledvgc.com`, `affordabledvgc-site.onrender.com`. Under `wrangler dev`, `localhost` / `127.0.0.1` are allowed too. If neither header is present, the request is rejected.
3. Drops spam without telling the sender: a filled `_honey`; a `_ts` that can't be parsed, is less than 3 s old, is more than 2 min in the future, or is more than 7 days old; no usable phone **and** no usable email; link spam (3+ links in Message, or any link in Name/Town); a non-empty Message with no Latin letters at all (`[A-Za-z]`, catches messages written entirely in Chinese, Arabic, etc.; an empty Message is fine, and Name/Town aren't checked). A **missing** `_ts` (no JS, or a stale cached page) is not dropped.
4. **Cloudflare Turnstile** (invisible widget `affordabledvgc-leads`, sitekey `0x4AAAAAAGXRrWX7saptW4Xc`). Runs after the checks above and before any email. The token comes from the `cf-turnstile-response` field (injected by Turnstile's `api.js` on the page) and is POSTed as `application/x-www-form-urlencoded` to `https://challenges.cloudflare.com/turnstile/v0/siteverify` with `secret`, `response` and `remoteip` (from `CF-Connecting-IP`, omitted if missing), 8 s timeout.
   - `TURNSTILE_SECRET` not set (e.g. `wrangler dev` without it in `.dev.vars`): the check is **skipped** and logged; the lead goes through.
   - Secret set but token missing, empty or over 2048 chars: dropped (`drop: turnstile missing/invalid token`).
   - siteverify answers `success !== true`: dropped, error-codes logged.
   - `success: true` but `action` present and not `lead`, or `hostname` present and not `affordabledvgc.com` / `www.affordabledvgc.com` (plus `localhost` / `127.0.0.1` under `wrangler dev`): dropped.
   - siteverify itself fails (network error, timeout, non-2xx, non-JSON): **fail open**, the error is logged and the lead is sent, so a real customer isn't lost to a Cloudflare blip.
   - Turnstile needs JavaScript, so a no-JS submit has no token and is dropped once the secret is set. Accepted tradeoff; there is no visible CAPTCHA fallback.
5. Emails the lead through Resend (`leads@mail.affordabledvgc.com` → `affordabledvgc@gmail.com`). Reply-To is the customer's email when it looks valid. The subject is the posted `_subject` when it starts with `New Lead:`; otherwise the Worker builds one in the same format. The body is plain HTML plus a text version: Name, tappable phone, email, Service Needed, Address/Town, Message, Page and time received (ET). There are no images, no tracking and no links except `tel:` / `mailto:`.
6. If Resend errors or returns non-2xx, it forwards the lead to FormSubmit (`formsubmit.co/affordabledvgc@gmail.com`) so the lead isn't lost. Failures are logged (`npx wrangler tail`).
7. Always answers `303` → `/thank-you/`. It follows `_next` only for an allowlisted https host with the path `/thank-you/` or `/thank-you/index.html`, so it can't be used as an open redirect. If the request sends `Accept: application/json` or `_format=json`, it returns `{ "ok": true, "redirect": … }` with CORS for allowlisted origins (for a possible future fetch client; the site doesn't use one). `GET` returns `ok` (health check). Other methods get 405.

## Secrets
`RESEND_API_KEY` and `TURNSTILE_SECRET`. Set once per account. They are never committed, and they don't go in `wrangler.toml`, the HTML or `.dev.vars` in git. Both are already set on the production Worker; only re-run these for a new account or a rotated key.

```bash
npx wrangler secret put RESEND_API_KEY
```

```bash
npx wrangler secret put TURNSTILE_SECRET
```

`mail.affordabledvgc.com` must be a verified sending domain in Resend.

## Deploy
The operator deploys, from this folder:

```bash
npx wrangler deploy
```

Claude must not run `wrangler deploy` or `wrangler secret put`.

**Order matters for Turnstile:** deploy the site (Render) first and confirm the live forms load the Turnstile widget. Only then deploy the Worker. A Worker with Turnstile checks in front of forms without the widget silently drops every real lead (no token).

After deploying, check `curl https://adv-leads.mattjlacher.workers.dev/` (it should print `ok`).

## Local test
⚠️ With the real key, a test lead **emails Nick's Gmail**. For local tests, put a throwaway Resend key in `worker/.dev.vars` (it's gitignored). You can also leave `RESEND_API_KEY` out, but then the Worker uses the FormSubmit fallback, which also emails Nick. Use the real key only when the operator is ready.

```
# worker/.dev.vars  (never commit)
RESEND_API_KEY=re_throwaway_test_key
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

Expected: `HTTP/1.1 303 See Other` and `Location: https://www.affordabledvgc.com/thank-you/`. The `wrangler dev` console shows whether Resend or the fallback ran, or why a lead was dropped (`drop: …`). A dropped lead still gets the same 303. To see a drop, send `_ts` with the current time or fill `_honey`.

Turnstile: without `TURNSTILE_SECRET` in `.dev.vars`, the check is skipped and the curl above still sends. Against a Worker that has `TURNSTILE_SECRET` set (including production), the same curl has no `cf-turnstile-response`, so it is dropped (`drop: turnstile missing/invalid token`) and still answers 303. To test the real check locally, use Cloudflare's documented Turnstile test secret keys in `.dev.vars`, not the production secret.
