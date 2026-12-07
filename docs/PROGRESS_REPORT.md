# Terraa Hotels — V4 Progress Report

Last updated: 7 December 2026. Covers the Variation 4 build described in `docs/ANTIGRAVITY_BUILD_PROMPT.md`.

## Status by build step

| Step | What was delivered | Status |
| :--- | :--- | :--- |
| Schema, migration, seed | V4 Prisma models (booking requests on `Lead`, `Notification` queue, `VideoReview`, settings), migration, Himachal seed with the 8 real properties in 5 destinations. Seed also retires pre-V4 sample content (India-wide copy, sample offers, off-region journal posts, test records) without touching admin edits. | Done |
| Booking API, SMTP, WhatsApp | `POST /api/v1/booking-requests` with shared zod validation, honeypot, IP/phone rate limits, duplicate merge, `TH-REQ-000123` refs, per-hotel or default WhatsApp routing, click beacon. DB-backed email queue with 3 attempts (1 min / 5 min / 30 min backoff), branded HTML + plain-text emails, encrypted SMTP password. | Done |
| BookingWidget, header, footer | One widget (`bar` / `stack`, light / ivory / dark) used on home, hotels list, hotel detail, /book and the side drawer. Native date pickers with min/clear logic, guest/room stepper, step-2 modal with focus trap, success state with ref, WhatsApp hand-off and optional QR. Full-screen header menu with focus trap and photo swap. | Done |
| Public pages | Destination-index home, hotels list, hotel detail (lightbox, rooms, map, FAQ, sticky mobile bar), destinations, offers, experiences, journal, contact, about, FAQs, legal, thank-you. All SSR. | Done |
| Admin | New shell with V4 sidebar, URL routing and a 30-second new-request badge. Dashboard, Booking requests (filters, detail, delivery timeline, resend, convert, notes, CSV, add manually), Hotels & rooms (details, photos with required alt text, rooms, contact & routing, SEO, drag reorder, preview), Reviews (video with consent-gated publishing, written approve/hide), Settings (SMTP + test send, WhatsApp template + preview, email templates + preview, booking form, review sources). | Done |
| Tests | See below. | Done |
| Journal content | 8 published Terraa Journal posts (one guide per destination, two for Manali, Himachali food, multi-stop trip planning), seeded once by slug from `prisma/seed-journal.ts`. Only well-known public facts; hotels are named and linked, with no invented amenities, prices or quotes. Public category tabs show only categories that have published posts. | Done |
| Vimeo video reviews | `VIMEO` source (migration `20261208000000_vimeo_video_source`): public, unlisted (`/id/hash`) and player URLs accepted; thumbnail and length looked up from Vimeo oEmbed when saving; `player.vimeo.com` allowed in the CSP. | Done |
| Docs | `.env.example`, `HOSTINGER_DEPLOYMENT.md` §9 (SMTP, SPF/DKIM/DMARC, worker, WhatsApp), `PRODUCTION_SETUP.md` (encryption key, roles), this report. | Done |

## What was verified, and how

- **`npm run typecheck`**: passes.
- **`npm test`**: 35 tests in 4 files pass (run against the local SQLite dev database, one file at a time):
  - `tests/booking-requests.test.ts` (10): valid request → 201, ref, `wa.me` URL, 2 queued email jobs; invalid input → 400; honeypot → 200 with nothing saved; duplicate → same ref; 6th request from one connection in 10 min → 429; per-hotel vs default WhatsApp routing; SMTP failure retried and marked FAILED after 3 attempts, lead shows email issue; SMTP password never in any response or page; RBAC (scoped staff can't read unassigned requests or SMTP/WhatsApp settings); WhatsApp click beacon.
  - `tests/platform-e2e.test.ts` (9): health, robots, sitemap; SSR of home/hotels/hotel detail/journal with no legacy content; auth and RBAC; hotel draft → preview → publish; enquiry → assign → follow-up → CSV; journal draft → publish → sitemap; contact phone change shows on site and is restored; booking-engine quote/promo/overbook/refund on a fixture hotel; **smoke test**: website request → admin list → status change → dashboard → thank-you page never says the stay is confirmed.
  - `tests/frontend.test.tsx` (12): guest summary, next-day and grouping helpers; both widget layouts; check-out min and clearing, night count; date required before step 2; stepper bounds; step-2 validation, submit payload, success ref and WhatsApp link with the "confirmed only after our team confirms" note; header menu opens as a dialog and closes on Escape; no phone link when none is configured; hotel card; journal tabs.
  - `tests/video-reviews.test.ts` (4): Vimeo URL parsing (public, unlisted, player), stable player URL, source mismatch rejected; admin API rejects bad URL and unconsented publish, saves a Vimeo review, and the home page embeds it with the CSP allowing it.
  - Every test record uses a `test-fixture-…` slug or an `@example.test` email and is deleted afterwards (`scripts/clean-dev-fixtures.ts` removes anything left over).
- **`npm run build`**: the client (`vite build`) and server bundle (`scripts/build-server.cjs`) build. Locally the first step (`prisma generate`) could not replace the Prisma engine file while the dev server was running (Windows file lock); with the client already generated, both bundles built and `node dist/server/index.cjs` served `/`, `/hotels`, `/hotels/tree-valley-manali`, `/admin`, `/about`, `/faqs` and `/book` with 200 in production mode.
- **Visual checks** (headless Chromium screenshots, 1440 px and 390 px): home hero, hotel detail, and every new admin screen. No console errors on the admin screens.

## Not done or not verifiable here (needs the business or the live server)

1. **Live SMTP**: no real mailbox credentials were used. Email sending was tested with a simulated transport (success and failure paths). Configure the mailbox, SPF/DKIM/DMARC and send a test from **Settings → Email (SMTP)** after deploying.
2. **Real WhatsApp number**: the local `.env` uses a placeholder (`919800000000`). Set the real default number (and any per-hotel numbers) in admin before launch.
3. **Production database**: tests ran on SQLite. Run `npm run db:migrate` and `npm run db:seed` against the Hostinger MySQL database and repeat the checklist in `HOSTINGER_DEPLOYMENT.md` §10.
4. **Photography**: several destination and gallery images are generic mood images, some with legacy file names (e.g. `mood-hotel-coorg-estate.jpg` used for Tirthan Valley). Replace them with real property photos through **Hotels & rooms → Photos** and **Destinations**.
5. **Contact details and ratings**: the corporate phone and WhatsApp number are blank, and the Google / Tripadvisor ratings are blank, on purpose (no invented data). Those parts stay hidden on the site until real values are entered.
6. **Reviews**: there are no guest video or written reviews yet (see item 11 for the test reel). Add real ones (with guest consent for videos) in **Reviews**.
7. **Rooms**: the eight hotels have no room records in the seed (no invented room types or prices). Add rooms per hotel; "Convert to booking" requires at least one active room.
8. **Legacy admin modules**: Reports, Destinations, Offers, Journal, Pages, Media library, Users & roles, SEO, Bookings, Room inventory, Rates, Enquiries, Contact details and Analytics keys are still the pre-V4 screens. They work and sit inside the new shell, but they keep the older styling.
9. **CSRF**: admin requests rely on `HttpOnly`, `SameSite=Lax` session cookies and JSON bodies. There is no separate CSRF token (the existing app never had one).
10. **Existing databases**: on databases seeded before V4 the *Sales & CRM Executive* role may still have `leads:assign` (lets it see every request). The seed doesn't overwrite role permissions; remove it in **Users & roles** if needed.
11. **Sample video reels**: the slider shows 12 copies of Terraa's own Royal Nest reel on Vimeo (`vimeo.com/1253182252`), added by the seed as sample content. It is labelled "Terraa Hotels", not presented as a guest. Hide or delete it in **Reviews** once real guest videos (with consent) are added. The seed won't re-add it while any review with that video exists; if it is deleted, re-running the seed adds it again, so hide it rather than delete it, or remove step 14 from `prisma/seed.ts`.
12. **Journal photos**: the new posts use the property photos and the Manali hero image. Replace with destination photography when available.
13. **Turnstile**: supported but off. It needs `TURNSTILE_SECRET_KEY` and the site key before it is switched on.
