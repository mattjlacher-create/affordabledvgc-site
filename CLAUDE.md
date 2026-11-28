# Affordable Dryer Vent & Gutter Specialists: website build brief

Owner: Nick. Business: Affordable Dryer Vent & Gutter Specialists, Ocean & Monmouth County, NJ.
Phone (732) 966-6914 · affordabledvgc@gmail.com · NJ LIC# 13VH1031470 · Production domain: https://www.affordabledvgc.com

## Stack
Plain static HTML + CSS + minimal vanilla JS. No framework, no build step. Hosted as a Render static site (publish directory = repo root). Fast, accessible, mobile-first.

## Design = Option 1 (owner picked it)
Match `_reference/design/option1.png` (Option 1 = top-left of `_reference/design/options-grid.png`).
- Dark charcoal/black with orange accent (see `_reference/design/BRAND.md`), dusk-sky photo feel, heavy condensed bold headlines, clean sans body.
- Header (NOT sticky): logo left, nav (Home, Dryer Vent Services, Gutter Services, Gallery, Reviews, About, Service Areas, Contact), orange pill phone button right.
- Hero: eyebrow "CLEANER. SAFER. A SAFER HOME."; H1 where "Dryer Vent" and "Specialists" are orange and "and Gutter" is white (owner's request); subtext "Professional cleaning, repair and installation for a safer, more efficient home."; company van photo on the right; trust row (stars + review count, Certified Dryer Exhaust Technician badge, NJ Lic#, Family Owned & Operated); buttons "Call Now (732) 966-6914" (tel:) and "Get a Free Quote – It's fast and easy".
- Dryer vents lead the site; gutters stay fully present (never cut gutter content).

## Phase 1 (this session): homepage + shared design system
Build `index.html`, `assets/css/site.css`, `assets/js/site.js` as the foundation every other page will reuse. Below the hero, use the section order and copy from `_reference/v3-preview/index.html` and `_reference/content/home.md` (owner's wording), restyled to Option 1: services (dryer vent first, then gutters), why us / trust, before-after photos, reviews, service-area teaser, FAQ teaser, lead form, footer.
- Lead form is top priority: name, phone, email, service tap-buttons, Town/ZIP, message. Forms POST to the lead Worker (see "Lead form endpoint" below); secrets live in wrangler; see `/worker/README.md`.
- Mobile bottom bar: Call, Text Us (sms:+17329666914), Free Quote.
- Use the real photos in `assets/img/` (Hero.jpg, van/truck, before/after). Don't use stock-looking placeholders when a real photo fits.
- SEO: keep title/meta description/H1 intent from the current site (see the head of `_reference/v3-preview/index.html`), canonical https://www.affordabledvgc.com/, LocalBusiness JSON-LD. Add `<meta name="robots" content="noindex">` for now (preview until launch).
- Don't state a review count that can't be verified: put `{{REVIEW_COUNT}}` in the HTML with a TODO comment.

## Phase 2 (later sessions): all other pages
Same slugs as the live site, each as `/slug/index.html`: /about, /contact, /dryer-vent-services, /dryer-vent-products, /gutter-cleaning, /gutter-products, /gallery, /reviews, /frequently-asked-questions, /request-callback-form, /service-areas, /thank-you. Then a /gutter-guards page and town pages (Toms River, Freehold, Brick, Middletown first) per `_reference/seo/`.

`_reference/` is source material only. Never link to it from the site.

## Render headers (set in the Render dashboard, not in code)
No `render.yaml` / Blueprint: the owner sets these under the static site's **Headers** settings. Do not add a render.yaml.
| Path | Header | Value |
|---|---|---|
| `/assets/*` | `Cache-Control` | `public, max-age=2592000` (30 days; filenames aren't hashed, so not `immutable`) |
| `/*.html` and `/` page routes | `Cache-Control` | keep short, e.g. `public, max-age=0, must-revalidate` (Render default) |
| `/*` | `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `/*` | `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
After changing a file under `/assets/` that browsers may have cached, rename it (or add a `?v=` query) so visitors don't get the old copy for 30 days.

## Products
- Nick no longer sells Micro Guard (confirmed 2026-11-27). Don't mention it anywhere, including "we used to sell" lines.
- He sells and installs ProFlo and HydroFlo. Nothing else is known about them yet: no specs, materials, category or benefits, so don't invent any and don't add them to service lists or schema.

## Town pages (Part D)
Scope: only Ocean County (33 municipalities) and Monmouth County (53) = 86. Never add towns outside them or imply "surrounding areas" beyond the two counties. Every one of the 86 gets a page eventually.
- **Phase 1 (15, live)** at `/service-areas/<slug>/`: Toms River, Brick, Jackson, Lakewood, Berkeley, Manchester, Lacey, Stafford/Manahawkin, Barnegat, Point Pleasant, Howell, Freehold Township, Middletown, Manalapan, Marlboro.
- **Batch 2 (20, live 2026-11-27)**: `long-branch-nj`, `neptune-township-nj` (not Neptune City), `ocean-township-monmouth-county-nj` (Oakhurst/Wanamassa), `wall-nj`, `little-egg-harbor-nj`, `hazlet-nj`, `aberdeen-nj`, `tinton-falls-nj`, `holmdel-nj`, `asbury-park-nj`, `eatontown-nj`, `red-bank-nj`, `freehold-nj` (Freehold Borough; cross-linked with Freehold Township), `beachwood-nj`, `millstone-township-nj`, `colts-neck-nj`, `keansburg-nj`, `matawan-nj`, `ocean-township-ocean-county-nj` (Waretown), `west-long-branch-nj` (cross-linked with Long Branch). The two Ocean Township pages link to each other and say which county they cover.
- Towns without a page appear as plain text in the `/service-areas/` directory (and the homepage teaser). Nearby-town chips for them point to the `/service-areas/` hub, never to an invented slug. When a page goes live: link it in the hub directory, swap any hub-pointing chips on neighboring pages to the real slug, and add it to sitemap.xml and llms.txt "Town pages".
- Each page: unique hand-written copy (no swapped-name templates, no invented jobs, reviews or stats), ~800–950 words in `<main>`, built on the `/service-areas/toms-river-nj/` layout. BreadcrumbList + Service (town in `areaServed` with `containedInPlace` county) + FAQPage JSON-LD (FAQ schema text must equal the visible text), the shared LocalBusiness block (same `@id`, keep the full 86-town `areaServed` and the real hours), a lead form posting to `LEAD_FORM_ENDPOINT` with `Page` set to the page path, and a `<!-- NICK: ... -->` placeholder for real local photos/reviews.
- Fonts are self-hosted in `/assets/fonts/` with metric-matched fallback faces in site.css; keep the inline `no-js`→`js` script in `<head>` (it prevents the mobile-nav layout shift).

### Remaining backlog (51), in 2020 Census population order
| Town | County | Type | 2020 pop | Slug | Notes |
|---|---|---|---|---|---|
| Plumsted Township | Ocean | Township | 8,072 | `/service-areas/plumsted-nj/` | New Egypt, Archertown, Brindletown |
| Rumson | Monmouth | Borough | 7,343 | `/service-areas/rumson-nj/` |  |
| Upper Freehold Township | Monmouth | Township | 7,273 | `/service-areas/upper-freehold-township-nj/` |  |
| Keyport | Monmouth | Borough | 7,204 | `/service-areas/keyport-nj/` |  |
| Fair Haven | Monmouth | Borough | 6,269 | `/service-areas/fair-haven-nj/` |  |
| Oceanport | Monmouth | Borough | 6,150 | `/service-areas/oceanport-nj/` |  |
| Little Silver | Monmouth | Borough | 6,131 | `/service-areas/little-silver-nj/` |  |
| Manasquan | Monmouth | Borough | 5,938 | `/service-areas/manasquan-nj/` |  |
| Belmar | Monmouth | Borough | 5,907 | `/service-areas/belmar-nj/` |  |
| Union Beach | Monmouth | Borough | 5,723 | `/service-areas/union-beach-nj/` |  |
| Brielle | Monmouth | Borough | 4,982 | `/service-areas/brielle-nj/` |  |
| Spring Lake Heights | Monmouth | Borough | 4,890 | `/service-areas/spring-lake-heights-nj/` |  |
| Point Pleasant Beach | Ocean | Borough | 4,766 | `/service-areas/point-pleasant-beach-nj/` | separate from live Point Pleasant Borough |
| Neptune City | Monmouth | Borough | 4,626 | `/service-areas/neptune-city-nj/` | separate from Neptune Township |
| Highlands | Monmouth | Borough | 4,621 | `/service-areas/highlands-nj/` |  |
| Atlantic Highlands | Monmouth | Borough | 4,414 | `/service-areas/atlantic-highlands-nj/` |  |
| Bradley Beach | Monmouth | Borough | 4,282 | `/service-areas/bradley-beach-nj/` |  |
| Shrewsbury Borough | Monmouth | Borough | 3,809 | `/service-areas/shrewsbury-nj/` |  |
| South Toms River | Ocean | Borough | 3,643 | `/service-areas/south-toms-river-nj/` |  |
| Tuckerton | Ocean | Borough | 3,577 | `/service-areas/tuckerton-nj/` |  |
| Monmouth Beach | Monmouth | Borough | 3,174 | `/service-areas/monmouth-beach-nj/` |  |
| Long Beach Township | Ocean | Township | 3,153 | `/service-areas/long-beach-township-nj/` | Loveladies, High Bar Harbor, North Beach Haven |
| Spring Lake | Monmouth | Borough | 2,789 | `/service-areas/spring-lake-nj/` |  |
| Lakehurst | Ocean | Borough | 2,636 | `/service-areas/lakehurst-nj/` |  |
| Seaside Heights | Ocean | Borough | 2,440 | `/service-areas/seaside-heights-nj/` |  |
| Englishtown | Monmouth | Borough | 2,346 | `/service-areas/englishtown-nj/` |  |
| Pine Beach | Ocean | Borough | 2,139 | `/service-areas/pine-beach-nj/` |  |
| Avon-by-the-Sea | Monmouth | Borough | 1,933 | `/service-areas/avon-by-the-sea-nj/` |  |
| Ocean Gate | Ocean | Borough | 1,932 | `/service-areas/ocean-gate-nj/` |  |
| Sea Girt | Monmouth | Borough | 1,866 | `/service-areas/sea-girt-nj/` |  |
| Lavallette | Ocean | Borough | 1,787 | `/service-areas/lavallette-nj/` |  |
| Allentown | Monmouth | Borough | 1,734 | `/service-areas/allentown-nj/` |  |
| Eagleswood Township | Ocean | Township | 1,722 | `/service-areas/eagleswood-nj/` | West Creek |
| Lake Como | Monmouth | Borough | 1,697 | `/service-areas/lake-como-nj/` |  |
| Island Heights | Ocean | Borough | 1,650 | `/service-areas/island-heights-nj/` |  |
| Farmingdale | Monmouth | Borough | 1,504 | `/service-areas/farmingdale-nj/` |  |
| Sea Bright | Monmouth | Borough | 1,449 | `/service-areas/sea-bright-nj/` |  |
| Seaside Park | Ocean | Borough | 1,436 | `/service-areas/seaside-park-nj/` |  |
| Surf City | Ocean | Borough | 1,243 | `/service-areas/surf-city-nj/` |  |
| Ship Bottom | Ocean | Borough | 1,098 | `/service-areas/ship-bottom-nj/` |  |
| Shrewsbury Township | Monmouth | Township | 1,076 | `/service-areas/shrewsbury-township-nj/` | separate from Shrewsbury Borough |
| Beach Haven | Ocean | Borough | 1,027 | `/service-areas/beach-haven-nj/` |  |
| Bay Head | Ocean | Borough | 930 | `/service-areas/bay-head-nj/` |  |
| Deal | Monmouth | Borough | 900 | `/service-areas/deal-nj/` |  |
| Interlaken | Monmouth | Borough | 828 | `/service-areas/interlaken-nj/` |  |
| Roosevelt | Monmouth | Borough | 808 | `/service-areas/roosevelt-nj/` |  |
| Barnegat Light | Ocean | Borough | 640 | `/service-areas/barnegat-light-nj/` |  |
| Allenhurst | Monmouth | Borough | 472 | `/service-areas/allenhurst-nj/` |  |
| Harvey Cedars | Ocean | Borough | 391 | `/service-areas/harvey-cedars-nj/` |  |
| Mantoloking | Ocean | Borough | 331 | `/service-areas/mantoloking-nj/` |  |
| Loch Arbour | Monmouth | Village | 194 | `/service-areas/loch-arbour-nj/` |  |

## Lead form endpoint
`LEAD_FORM_ENDPOINT = https://adv-leads.mattjlacher.workers.dev/`
- Cloudflare Worker in `/worker/` (workers.dev subdomain `mattjlacher`, no zone/route). Emails the lead via Resend, falls back to FormSubmit, 303s to `/thank-you/`. The one secret (`RESEND_API_KEY`) is set with `wrangler secret put`, never in git. See `/worker/README.md`.
- Secrets are `RESEND_API_KEY` and `TURNSTILE_SECRET`, set with `wrangler secret put`, never in git.
- Cutover status: done (2026-11-27). The Worker is live and every lead form (one per HTML page, 49 pages as of 2026-11-28) uses `action="https://adv-leads.mattjlacher.workers.dev/"`. New pages with a lead form must use `LEAD_FORM_ENDPOINT` too. FormSubmit is only the Worker's server-side fallback; no form posts to it directly.
- Cloudflare Turnstile (invisible widget `affordabledvgc-leads`, sitekey `0x4AAAAAAGXRrWX7saptW4Xc`) is on every lead form, and the Worker verifies the token. Every page with a lead form must have `<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>` in `<head>` and `<div class="cf-turnstile" data-sitekey="0x4AAAAAAGXRrWX7saptW4Xc" data-action="lead"></div>` just before the submit button. site.js waits up to 8 s for the token, then submits natively (no fetch). No-JS submits have no token and are dropped (accepted). The Worker fails open if siteverify itself is unreachable, and skips the check when `TURNSTILE_SECRET` is unset (local dev). It also drops a non-empty Message with no Latin letters. See `/worker/README.md`.
- Every form has a hidden `_ts` (load time in ms) set by an inline script beside it and by site.js; the Worker drops sub-3-second submits. Keep field names (`Name`, `Phone`, lowercase `email`, `Address/Town`, `Service Needed`, `Message`, `Page`, `_subject`, `_next`, `_honey`, `_ts`) as they are: the Worker reads them. It also reads `cf-turnstile-response`, which Turnstile injects (never hand-write it).
