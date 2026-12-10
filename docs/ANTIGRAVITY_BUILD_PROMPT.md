# Terraa Hotels — Antigravity Build Prompt
## Final website (Hero A glass theme), booking requests with SMTP email and WhatsApp, admin panel

Copy everything below the line into Antigravity. Run it from the project root: `D:\terraa hotels new and final website`.

---

## 0. Your role and the most important rules

You are a senior full-stack engineer working inside an **existing** codebase, the Terraa Hotels platform. It uses React 18, TypeScript, Vite, Express SSR, Prisma (MySQL) and nodemailer. Your job:

1. Rebuild the public website in the approved **final design: the "Hero A" glass theme** (floating frosted-glass header, full-screen hotel slider on the homepage, centred photo heroes on inner pages), with the Variation 4 colours, type and sections.
2. Replace every booking form with **one** easy booking widget. When a guest submits it:
   - the request is **saved**,
   - it is **emailed through SMTP** to the guest and to the reservations team,
   - the guest is **redirected to WhatsApp** with their details pre-filled.
3. Build the matching **admin screens** to manage booking requests, hotels and rooms, video and written reviews, and settings (SMTP, WhatsApp, email templates, booking form).

Rules you must follow:

- **Inspect before you change.** Read `README.md`, `docs/PROGRESS_REPORT.md`, `prisma/schema.prisma`, `src/server/services/notification.service.ts`, `src/server/routes/leads.routes.ts`, `src/client/components/*`, `src/client/pages/*` and `src/admin/*` first. Then write a short plan in `docs/V4_IMPLEMENTATION_PLAN.md` and follow it.
- **Extend, don't rewrite.** Keep the existing Express app, SSR, auth/RBAC, audit logging, storage service, Prisma setup and tests working. Do not delete working modules. Do not create a second database or a second API style.
- **No fake business data.** Prices, ratings, review text, room sizes, phone numbers and addresses come from the database or admin. If a value is missing, show nothing or a neutral fallback. Never invent one.
- **A booking request is not a confirmed booking.** All UI and email copy must say a request was received and that the team will confirm. Nothing may say "booking confirmed" unless an admin marks it confirmed.
- **Secrets never reach the client.** SMTP passwords are stored encrypted and are never returned by any API.
- **Test what you build.** Run `npm run typecheck` and `npm test`, and add the tests listed in section 9. Do not report a feature as done until it has been tested.

---

## 1. Design source of truth

The approved design is the Claude Design canvas **"Terraa Hotels — Website Design"**:
https://claude.ai/artifact/MDpkU5QDFai6bWNJgerTCT

The canvas has three pages:

- **Website**: every public page in the final Hero A glass theme.
- **Homepage variations**: **Hero A — Glass slider** is final and already on the homepage. The other variations (1–4, Hero B, Hero C) are for reference only; do not build them.
- **Admin panel**: the admin screens.

Reproduce the layout, type, spacing, motion and interactions closely. Do not invent a new visual language.

### 1.1 Design tokens (brand palette taken from the Terraa logo; put these in one tokens file and use them everywhere)

| Token | Value | Use |
|---|---|---|
| `--ink` | `#0E1A22` | Immersive dark sections, menu overlay, footer (from the logo's blue stem) |
| `--panel` | `#14232E` | Dark panels and room cards |
| `--crimson` | `#A8262C` | **Primary buttons and links** (from the logo's red bar); hover `#8A1E23` |
| `--marigold` | `#E6BE55` | Accents and eyebrows on dark, secondary CTAs on dark (from the logo's yellow arms) |
| `--antique-gold` | `#7A6334` | Eyebrow labels on ivory (from the logo's gold ring, AA contrast) |
| `--ivory` | `#F4F0E8` | Main page background |
| `--white` | `#FFFFFF` | Cards, forms |
| `--charcoal` | `#24251F` | Body text |
| `--muted` | `#6B6B63` | Secondary text |
| `--line` | `#DAD3C4` / `#E6E0D4` | Hairlines and borders |
| `--whatsapp` | `#25D366` | WhatsApp buttons only |

Photo overlays use `rgba(9,18,26,.x)` gradients. The final design files, with images, are in `design-reference/` (see its README); use them together with the canvas.

- **Typography:** `Manrope` only. Headings and hotel names use 600 with letter-spacing −0.025em, body 400–500, labels and buttons 700. No serif font and no italic emphasis. Load Manrope 400/500/600/700/800 from Google Fonts or self-host it.
- **Eyebrow labels:** Manrope 700, 10px, letter-spacing `.26em`, uppercase.
- **Shape:** square corners. No glassmorphism, no gradient washes, no emoji, no rounded "AI" cards. Overlays on photos are dark linear gradients only.
- **Motion:**
  - Photos crossfade in about 1s and slowly scale `1 → 1.05`.
  - Hover zoom on images is `scale(1.05)` over 1.4s.
  - Menu overlay reveal uses `clip-path: inset(0 0 100% 0) → inset(0)`, 0.8s `cubic-bezier(.77,0,.18,1)`. Menu links stagger in, 60ms apart.
  - Respect `prefers-reduced-motion`.

### 1.2 Canvas artboard → route / component map

| Canvas artboard | Build as |
|---|---|
| `SiteHeader` | `src/client/components/SiteHeader.tsx`: a **floating frosted-glass bar** centred near the top (max-width 1120px, 20px from the top, radius 14px, `rgba(244,240,232,.86)` with `backdrop-filter: blur(14px)`, 1px white border). It holds the logo + TERRAA wordmark, six links (Hotels, Destinations, Experiences, Offers, Journal, Contact; the active one is crimson with an underline), a crimson **BOOK NOW** button (to `/book`) and a square menu button. After 60px of scroll it becomes fixed, moves to 10px from the top and gains a soft shadow. The `solid` variant (pages without a photo hero) is sticky, white `rgba(255,255,255,.94)` with a `#E6E0D4` border. Links hide below 980px; a **simple menu panel**: a plain hamburger icon opens a white panel (360px wide, full width on mobile) that slides in from the right over a dim backdrop. It holds a plain list of links (Home, Hotels, Destinations, Experiences, Offers, Journal, About, Contact, Manage booking; 16px Manrope, divider lines, active link in crimson), a Book your stay button, reservations contact and social links. No photos, numbering or decorative animation |
| `SiteFooter` | `SiteFooter.tsx`: dark; "Where will you wake up next?" newsletter; hotels / explore / guest support / reservations columns |
| `BookingWidget` | `src/client/components/booking/BookingWidget.tsx`: see section 3 |
| `VideoReviews` | `VideoReviewsSlider.tsx`: dark section with vertical 9:16 cards, arrows and a modal player |
| `WrittenReviews` | `WrittenReviews.tsx`: ivory section with rating summary, destination filter chips and a sliding card carousel |
| `Main` | `/`: **Hero A glass slider**: a 900px full-bleed slider of all published hotels (crossfade 1.2s with a slow 7s zoom). The hotel name is centred (Manrope 600, 62px, letter-spacing −0.025em), with an eyebrow `{TYPE} · TERRAA HOTELS` in gold, a one-line description, a location pin with the destination, and an EXPLORE HOTEL link. Round glass arrows sit at left and right; a frosted thumbnail strip, gold progress dots and a `01 / 08` counter sit at the bottom. Below the hero, a white card overlapping it by 48px holds the BookingWidget bar (light tone). Then: stats strip, 8-hotel grid with destination filter and Coming Soon tile, experiences, offers banner, video reviews, written reviews, journal, footer |
| `Hotels` | `/hotels`: hero, overlapping booking bar, destination tabs with counts, sort, hotel cards |
| `HotelDetail` | `/hotels/:slug`: full-bleed hero (click opens the gallery) with **View all photos** and **Watch film**, plus a dark booking bar whose guest picker opens upward. Below it: a **sticky in-page section nav** (Overview, Gallery, Rooms, Amenities, Dining, Location, Reviews, Downloads, Policies) with Book Now; a highlights strip; the description with Read more; an At-a-glance facts grid; a **gallery mosaic with category filters** (All, Exterior, Rooms, Dining, Views, Surroundings, Wellness); a **full-screen lightbox** (single view and grid view, counter, captions, thumbnails strip, ← → keys, swipe, Escape, focus trap); rooms with a photo button and an expandable *Room details & amenities* panel; grouped amenities with Show all; dining and experience cards; location with *Getting there* tabs (air, road, rail) and a nearby list; guest rating with category score bars; video and written reviews; *Why book direct*; a **Downloads** section (PDF cards: red PDF icon, title, one-line description and file size, a round download button, and a *Download all (ZIP)* button; hidden when the hotel has no visible PDFs); house rules and policies; an FAQ accordion; *Also in {destination}*; and a sticky mobile Book Now bar. Photo categories come from `HotelImage.category`, a new enum field. |
| `Destinations`, `Destination` | `/destinations`, `/destinations/:slug` |
| `Offers`, `Experiences`, `About` | `/offers`, `/experiences` (enquiry form → booking request with type `EXPERIENCE`), `/about` |
| `Blog`, `BlogPost` | `/blogs`, `/blogs/:slug` |
| `Contact`, `FAQs`, `Legal`, `ManageBooking` | existing routes, restyled |
| `Checkout` | `/book`: "Request your stay" page with the widget in stack layout and a "How booking works" panel |
| `Confirmation` | `/booking/thank-you?ref=…`: thank-you page with WhatsApp button (also the conversion page for analytics) |
| Admin artboards | see section 6 |

### 1.3 Real properties (seed these; don't invent others)

| Hotel | Destination | Type |
|---|---|---|
| Tree Valley by Terraa Hotels | Manali | Hotel |
| Mountain Nest by Terraa Hotels | Manali | Hotel |
| Royal Nest by Terraa Hotels | Manali | Hotel |
| The Mangalam by Terraa Hotels | Tirthan Valley | Riverside stay |
| Rudraksh Riverside Camping by Terraa Hotels | Kasol | Camp |
| Raja's Palace by Terraa Hotels | Dharamshala | Hotel |
| Mist Wood by Terraa Hotels | Dalhousie | Hotel |
| The Jade Mountain by Terraa Hotels | Dalhousie | Hotel |

- **Destinations** (all in Himachal Pradesh): Manali (Kullu Valley), Tirthan Valley (Kullu), Kasol (Parvati Valley), Dharamshala (Kangra), Dalhousie (Chamba).
- **Coming Soon:** support a hotel status `COMING_SOON` that renders as the "Coming soon" tile.
- **Photos:** photos are uploaded through the admin Media Library. `public/images/*` holds temporary mood images only. Do not hard-code hotel photos in components.

---

### 1.4 Real business, contact and bank details (use exactly these; never invent others)

- **Legal name:** Terraa Hotels by Almighty Hotels Private Limited
- **GST:** 02ABACA2586K1ZS
- **Corporate office:** Angel Corporate Plaza, Sector 14, Kaushambi, Ghaziabad, Uttar Pradesh 201010, India
- **Email:** sale.terraahotels@gmail.com
- **Phone:** +91 99911 12941, +91 99922 23942 (the first number is used for Call and WhatsApp buttons unless Settings say otherwise)
- **Bank transfer (Contact page, `#bank` section, and booking confirmation emails once a booking is confirmed):**
  - A/C name: Almighty Hotels Private Limited
  - A/C no.: 50200093630421
  - Type: Current
  - Bank: HDFC Bank
  - Branch: Nilokheri
  - IFSC: HDFC0002898

Store these in `WebsiteSetting` (`company.legalName`, `company.gst`, `company.address`, `contact.email`, `contact.phones` (JSON array), `contact.whatsapp`, `bank.accountName`, `bank.accountNumber`, `bank.type`, `bank.bank`, `bank.branch`, `bank.ifsc`, `bank.showOnContact`) and seed them with the values above. Add a **Company & bank** tab to Admin › Settings to edit them (owner role only for the bank fields; log every change). The header menu panel, footer, Contact page, Checkout help line, Legal pages and email templates all read from these settings: never hard-code them in components.

On the Contact page the bank card matches the design: logo, TERRAA HOTELS, label–value rows, **Copy** buttons for the account number and IFSC (Clipboard API, "Copied ✓" for 1.8s), and a footer line "Terraa Hotels by Almighty Hotels Private Limited". Show the 3-step note beside it: pay only after the team confirms the booking, check the account name, then send the payment screenshot with the booking reference on WhatsApp.

## 2. Data model changes (Prisma, MySQL)

Create a new migration. Don't edit the existing init migration.

1. **Booking requests:** reuse the existing `Lead` model; don't create a parallel table. Add:
   - `requestNumber String? @unique @db.VarChar(30)`: human reference `TH-REQ-000123`, generated server-side from a sequence-safe counter.
   - `nights Int?`
   - `specialRequest String? @db.Text`
   - `sourcePage String? @db.VarChar(80)`: one of `HOME_HERO`, `HOTELS_LIST`, `HOTEL_DETAIL`, `BOOK_PAGE`, `OFFERS`, `EXPERIENCES`, `CONTACT`.
   - `guestEmailStatus EmailStatus @default(PENDING)` and `teamEmailStatus EmailStatus @default(PENDING)`, plus `emailError String? @db.Text`.
   - `whatsappNumberUsed String? @db.VarChar(30)`, `whatsappRedirectedAt DateTime?`
   - `consentAt DateTime?`, `ipHash String? @db.VarChar(64)` (SHA-256 of IP plus a salt; never store the raw IP), `userAgent String? @db.VarChar(255)`
   - Add `BOOKING_WIDGET` and `EXPERIENCES` to `LeadSource`.
   - Add `enum EmailStatus { PENDING SENT FAILED SKIPPED }`.
   - Keep `LeadStatus` values. Map them to the UI labels New / Contacted / Confirmed / Cancelled / Lost; add any value that's missing.
2. **Hotel routing fields** on `Hotel`: `reservationEmail`, `ccEmails` (comma list), `whatsappNumber` (E.164), `receptionPhone`, plus `status` support for `COMING_SOON`.
3. **Hotel PDF downloads:** new model `HotelDocument`:
   - `id`, `hotelId` (cascade delete), `title VarChar(120)`, `description VarChar(160)?`, `filePath`, `fileName`, `sizeBytes Int`, `mimeType` (always `application/pdf`), `isVisible Boolean @default(true)`, `sortOrder Int`, `createdAt`, `updatedAt`. Index `(hotelId, isVisible, sortOrder)`.
   - Store files outside the public build folder (`uploads/hotel-docs/{hotelId}/{uuid}.pdf`) and serve them through `GET /api/v1/hotels/:slug/documents/:id/download`. That route sends `Content-Type: application/pdf` and `Content-Disposition: attachment; filename="{hotel-slug}-{title-slug}.pdf"`, plus a long cache header. It returns 404 for hidden files and unpublished hotels.
   - `GET /api/v1/hotels/:slug/documents/zip` streams a ZIP of the visible PDFs (use `archiver`), when the admin has turned that option on.
   - Uploads: PDF only. Check the magic bytes `%PDF`, not just the extension. Maximum 15 MB per file, at most 12 files per hotel. Clean file names. Upload with multer to a temp folder, then move the file.
   - Optional: count downloads (`downloadCount Int @default(0)`) and show the count in admin.
4. **Video reviews:** new model `VideoReview`:
   - `id`, `hotelId?`, `guestName`, `quote` (short pull-quote), `sourceType` (`UPLOAD | YOUTUBE | INSTAGRAM`), `videoUrl`, `posterUrl?`, `durationSec?`, `sortOrder Int`, `status` (`DRAFT | PUBLISHED | HIDDEN`), `consentConfirmed Boolean`, timestamps.
   - Index `(status, sortOrder)`.
5. **Written reviews:** extend `Review` with `source` (`GOOGLE | TRIPADVISOR | DIRECT`) and `sortOrder`.
6. **Settings** live in `WebsiteSetting`, grouped by `settingGroup`. Keys:
   - `smtp.host`, `smtp.port`, `smtp.secure`, `smtp.user`, `smtp.passwordEnc`, `smtp.fromName`, `smtp.fromEmail`, `smtp.replyTo`, `smtp.teamRecipients`
   - `notify.guestEmailEnabled`, `notify.teamEmailEnabled`, `notify.whatsappRedirectEnabled`
   - `whatsapp.defaultNumber`, `whatsapp.routing` (`PER_HOTEL | DEFAULT_ONLY`), `whatsapp.afterSubmit` (`AUTO_OPEN | BUTTON_ONLY`), `whatsapp.desktopMode` (`WEB | QR`), `whatsapp.messageTemplate`
   - `bookingForm.maxRooms`, `bookingForm.maxGuestsPerRoom`, `bookingForm.maxNights`, `bookingForm.emailRequired`, `bookingForm.consentText`, `bookingForm.turnstileEnabled`, `bookingForm.duplicateWindowMinutes`
   - `reviews.googleRating`, `reviews.googleCount`, `reviews.tripadvisorRating`, `reviews.tripadvisorCount`, `reviews.googleProfileUrl`
7. **Email templates:** seed `NotificationTemplate` rows `BOOKING_REQUEST_GUEST` and `BOOKING_REQUEST_TEAM`. They use the existing `{{variable}}` syntax.
   - The admin design shows `{hotel}` in the WhatsApp template. Use `{{hotel}}` everywhere for consistency.
   - Variables: `ref, name, phone, email, hotel, destination, check_in, check_out, nights, adults, children, rooms, request, source_page, admin_url, whatsapp_url`.
8. **Seed:** update `prisma/seed.ts` to create the 5 destinations, the 8 hotels, the default settings, both templates and the WhatsApp template. No fake reviews, prices or ratings.

---

## 3. The booking widget (one component, used everywhere)

`BookingWidget` props:

- `layout: 'bar' | 'stack'`
- `tone: 'light' | 'ivory' | 'dark'`
- `defaultHotelSlug?: string`
- `drop?: 'down' | 'up'`, the direction the guest picker opens
- `sourcePage`

Replace **every** existing booking or search form with it:

| Where | Settings |
|---|---|
| Home, below the hero slider | bar, light (inside a white card overlapping the hero) |
| `/hotels` bar | bar, light |
| Hotel detail hero bar | bar, dark, `drop="up"`, hotel preset |
| Hotel detail mobile "Book now" | opens the widget in a bottom sheet |
| `/book` | stack, light |
| Offers "Book this offer" | pre-fills offer code in `specialRequest` and the hotel |

**Step 1: stay details** (one row on desktop, stacked on mobile):

- **Hotel or destination:** `<select>` grouped by destination with optgroups, plus "Any Terraa hotel". Options come from the API (published hotels only).
- **Check-in / Check-out:** native `<input type="date">` with `min` = today and check-out `min` = check-in + 1 day.
  - Choosing a check-in after the current check-out clears the check-out.
  - Show the night count in the check-out label ("· 2 NIGHTS").
  - Enforce `bookingForm.maxNights`.
- **Guests & rooms:** a popover with steppers for adults (1–12, "Age 13+"), children (0–8, "Age 0–12") and rooms (1–`maxRooms`). Large ±36px buttons and a Done button. Closes on Escape and on outside click.
- **Book now** button. Validate dates before moving on; show inline errors, not alerts.

**Step 2: guest details**, in a modal: dialog, focus-trapped, Escape closes, returns focus to the trigger.

- A dark summary panel on the left shows hotel, dates, guests and three "how it works" steps.
- **Full name** (required, 2+ chars).
- **Mobile (WhatsApp)** with a fixed `+91` prefix, digits only, 10 digits starting 6–9. Make the country code configurable later.
- **Email** (required unless `bookingForm.emailRequired=false`).
- **Special request** (optional, 500 chars).
- **Consent** line from settings.
- **Hidden honeypot field** named `company`.
- Submit button: "Send request & open WhatsApp".
- Use `react-hook-form` + `zod`, sharing the **same zod schema** with the server (`src/shared/validation/bookingRequest.ts`).

**Step 3: success**, in the same modal:

- "Request sent, {first name}". Show the reference, "confirmation emailed to {email}" and a preview of the WhatsApp message.
- Big green **Continue on WhatsApp** button (`#25D366`).
- Note: "Booking is confirmed only after our team confirms availability."
- Also push the guest to `/booking/thank-you?ref=…` if they close the modal, so analytics can count the conversion.

**WhatsApp redirect behaviour** (avoid pop-up blockers):

- In the submit handler, call the API with `fetch`. On success, set `window.location.href = whatsappUrl` when `afterSubmit=AUTO_OPEN`. Do it after a 1.2s success display, triggered from the user gesture chain, or with a visible button as fallback.
- Never use `window.open` after `await` (blocked on iOS Safari).
- On desktop with `desktopMode=QR`, show a QR code of the URL plus the button.
- The URL is **built on the server**: `https://wa.me/{digitsOnlyNumber}?text={encodeURIComponent(renderedTemplate)}`.

**Analytics:** fire `booking_widget_open`, `booking_step1_complete`, `booking_request_submitted` (with `ref`, `hotel`, `nights`, no PII) and `whatsapp_redirect` through the existing analytics/consent layer. Fire once per request; no duplicate events.

**Accessibility:** every input has a label; the 44px minimum touch target applies; colour contrast is AA; announce errors with `role="alert"`.

---

## 4. Server: booking request API

`POST /api/v1/booking-requests` (public), in `src/server/routes/bookingRequests.routes.ts`, with its logic in `src/server/services/bookingRequest.service.ts`:

1. Validate with the shared zod schema. Reject past dates, check-out ≤ check-in, values beyond the limits and an unknown hotel. Silently accept but discard when the honeypot is filled (return 200 with a fake ref and don't save).
2. **Rate limit:** 5 requests per 10 minutes per IP hash and 20 per day per phone, using `express-rate-limit` (already installed). If `bookingForm.turnstileEnabled`, verify the Cloudflare Turnstile token server-side.
3. **Duplicates:** if the same phone + hotel + dates arrived within `duplicateWindowMinutes`, return the existing request (ref and WhatsApp URL) instead of creating a new one, and add a `LeadActivity` "duplicate submission".
4. Create the `Lead`: status NEW, source `BOOKING_WIDGET`, `enquiryType` `ROOM_BOOKING` or `EXPERIENCE`. Also store `requestNumber`, `nights`, `sourcePage`, UTM fields (read them from the body; capture them client-side from the landing URL and keep them in `sessionStorage`), `landingPage`, `consentAt`, `ipHash` and `userAgent`.
5. Resolve routing:
   - **WhatsApp number:** the hotel's `whatsappNumber` if `whatsapp.routing=PER_HOTEL` and it is set, else `whatsapp.defaultNumber`.
   - **Team recipients:** `smtp.teamRecipients` ∪ the hotel's `reservationEmail` ∪ the hotel's `ccEmails`.
6. Render the WhatsApp template and build the `wa.me` URL; save `whatsappNumberUsed`.
7. **Send emails without blocking the response.** Return to the guest within about 300ms; delivery should not depend on SMTP latency.
   - Enqueue two jobs, `BOOKING_REQUEST_GUEST` to the guest and `BOOKING_REQUEST_TEAM` to the team. Use a lightweight DB-backed queue on the existing `Notification` model with status, attempts and `nextAttemptAt`. A worker runs in-process every 15s and retries 3 times with backoff (1 min, 5 min, 30 min).
   - Update `guestEmailStatus` / `teamEmailStatus` and `emailError`, and write `LeadActivity` rows ("Guest email sent", "Team email failed: …").
   - Set the team email's `Reply-To` to the guest's email.
8. Respond `201 { ref, whatsappUrl, autoOpen: boolean, thankYouUrl }`.
9. `POST /api/v1/booking-requests/:ref/whatsapp-click` (public, rate-limited) sets `whatsappRedirectedAt` and adds an activity. Call it from the client just before redirecting.
10. Write an audit log entry for every admin change made to a request.

### 4.1 SMTP service (refactor `notification.service.ts`)

- Read SMTP config from **`WebsiteSetting` first, falling back to `.env`** (`SMTP_*`, already present). Cache the transporter and rebuild it when settings change.
- Store `smtp.passwordEnc` with AES-256-GCM using `SETTINGS_ENCRYPTION_KEY` (a new 32-byte env var; document it in `.env.example` and `docs/PRODUCTION_SETUP.md`). Never return the password; the API returns `hasPassword: true`.
- **Hostinger defaults:** `smtp.hostinger.com`, port 465, `secure: true`; or port 587 with STARTTLS.
- Add `verifyConnection()` and `sendTest(to)` for the admin Test button.
- Every email gets both an HTML version (the branded template from the canvas Settings → Email templates preview: dark header with logo, summary table, CTA button, footer disclaimer) and a plain-text alternative.
- Use inline-CSS email markup; no external CSS.
- Log every send attempt to `Notification`.

---

## 5. Public site build notes

- **SSR:** keep SSR for all public pages, and keep the SEO metadata, canonical URLs and JSON-LD (`Hotel`, `BreadcrumbList`, `FAQPage` where eligible) that already exist. The hotel listing, hotel detail, destinations and reviews come from the API or database, never hard-coded.
- **Header:** the scroll listener is passive. Lock body scroll while the menu panel is open. Escape or a click on the backdrop closes it, and focus returns to the menu button.
- **Home hero (Hero A):** auto-advances every 6.5s and stops after the user clicks an arrow or thumbnail. Slides come from published hotels in admin order (name, type, destination, short description, cover image). Arrow keys work when the slider has focus, and swipe works on touch. Pause on hover and when the tab is hidden. Respect `prefers-reduced-motion` (no zoom, instant fade). On mobile the title drops to 44px and the thumbnail strip is hidden; the dots stay.
- **Inner page heroes:** full-bleed photo with a top-to-bottom gradient `linear-gradient(180deg, rgba(9,18,26,.5), rgba(9,18,26,.2) 35%, rgba(9,18,26,.35) 65%, rgba(9,18,26,.85))`. Breadcrumb, gold eyebrow and Manrope title are **centred**, with a slow zoom-out (1.08 → 1 over 14s) on load. This applies to Hotels, Hotel detail, Destinations, Destination, Offers, Experiences and About.
- **Hotel grid filters** work client-side over the SSR'd list. "View all hotels" goes to `/hotels`.
- **Video reviews:** show only `PUBLISHED` rows ordered by `sortOrder`, and lazy-load the posters.
  - The modal plays uploaded MP4 with `<video controls playsinline preload="none">`, or a YouTube Shorts / Instagram embed.
  - Pause the video on close. Escape closes; trap focus while it's open.
  - On the hotel detail page, filter by that hotel when it has at least 3 videos; otherwise show all.
- **Written reviews:** show only `PUBLISHED` + `verified`. The rating summary comes from the `reviews.*` settings. Hide a summary block whose values are empty.
- **Images:** go through the existing storage/sharp pipeline with `srcset`/`sizes` and WebP/AVIF. Hero images are eager with `fetchpriority="high"`; everything else is lazy.
- **Performance:**
  - LCP under 2.5s on 4G mobile for home and hotel detail.
  - Prefer CSS transitions over JS animation; no animation libraries larger than 10 KB.
- **Responsive:** check 1440, 1366, 1024, 768, 390 and 360. Nothing may overflow horizontally.

---

## 6. Admin panel (match the "Admin panel" canvas page)

Reuse the existing `/admin` app, auth, RBAC and API client (`src/admin/AdminApi.ts`). Restyle it to the canvas:

- dark `#0E1A22` sidebar (`AdminSidebar`) with groups Overview / Properties / Content / System and a badge for new requests;
- ivory workspace, white cards, Manrope for everything.

Below 900px the sidebar becomes a horizontal scroll strip.

**6.1 Dashboard** (`AdminDashboard`):

- KPI strip: new requests today, requests over 7 days vs the previous 7, WhatsApp-opened %, confirmed stays, SMTP status with failed count and last test time.
- Latest requests table, requests-by-hotel bars, notification health, quick actions and reviews awaiting approval.
- All figures come from real queries; show "—" when there's no data.

**6.2 Booking requests** (`AdminRequests`):

- Status tabs with counts; filters for hotel, received date range, source page and email status; search across ref, name, phone and email; pagination; CSV export.
- The table shows ref, guest + source + time, hotel, stay, guests, email status (Sent / Failed) and WhatsApp (Opened / No).
- Clicking a row opens the detail panel:
  - Call (`tel:`), WhatsApp reply (`wa.me` link to the guest with a reply template) and Email (`mailto:`).
  - All fields, source and UTM; status, assignee and follow-up.
  - A **delivery & activity timeline**.
  - Actions: **Resend emails**, **Convert to booking** (creates a `Booking` linked to the Lead using the existing booking service, status `PENDING_PAYMENT` or manual confirmed), internal notes, and an audit log.
- RBAC: Sales Executive sees only assigned requests; Sales Manager and Super Admin see all.
- A server-sent events or polling badge updates the "new requests" count every 30s.

**6.3 Hotels & rooms** (`AdminHotels`):

- Left list of hotels with thumbnail and status, in drag-to-reorder `sortOrder`.
- Right editor with tabs:
  - **Details:** name, slug, destination, type, short and full description, check-in/out, starting rate, status Published / Draft / Coming soon / Archived, amenities chips.
  - **Photos:** upload, cover, drag order and required alt text.
  - **Rooms:** room types CRUD.
  - **Downloads:** drag-and-drop PDF upload, then a table with drag ⋮⋮ order, the title guests see, a short description, file name and size, a Visible toggle, and Replace and Remove actions. A checkbox turns the *Download all (ZIP)* button on or off.
  - **Contact & routing:** reservation email, CC emails, WhatsApp number, reception phone, address, lat/lng.
  - **SEO.**
- Preview opens `/hotels/:slug?preview=true` (already supported).

**6.4 Reviews** (`AdminReviews`):

- **Video tab:** card grid with poster, source badge, guest, hotel, duration, publish toggle and drag order.
- "Add video review" modal:
  - Upload an MP4 (9:16, size limit in settings) through the storage service, or paste a YouTube Shorts / Instagram Reel URL. Validate and normalise it to an embed URL.
  - Guest name, hotel and pull-quote.
  - Poster: auto-generate from the first frame (`ffmpeg` if available, otherwise upload).
  - A **required** consent checkbox.
- **Written tab:** table with guest, hotel, stars, excerpt, source and status, plus Approve / Hide actions and filters.

**6.5 Settings** (`AdminSettings`), with a left section nav:

- **Email (SMTP):** host, port, security, username, password (write-only), from name/email, reply-to and team recipients. Status pill, **Send test** with the result message, and Save. "When a booking request arrives" toggles: guest email, team email, WhatsApp redirect.
- **WhatsApp:** default number, routing, after-submit behaviour, desktop mode, and a message template editor with insert-variable chips. The **live WhatsApp-bubble preview** renders with sample data.
- **Email templates:** a guest confirmation / team alert switch, subject + body editor, rendered preview, Send test and Save. Sanitise HTML server-side.
- **Booking form:** limits, email required, consent text, spam protection (honeypot + rate limit, optional Turnstile) and the duplicate window.
- **Review sources:** Google / TripAdvisor rating and count, and the profile URL.

Only Super Admin can edit SMTP and WhatsApp settings. Every change is audit-logged with who, when and the old → new values; secrets are masked.

**Admin API endpoints** (all under `/api/v1/admin`, JWT cookie and RBAC, zod-validated):

- `GET/PATCH /booking-requests`, `GET /booking-requests/:id`, `POST /booking-requests/:id/resend`, `POST /booking-requests/:id/convert`, `POST /booking-requests/:id/notes`, `GET /booking-requests/export.csv`
- `GET/PUT /settings/:group`, `POST /settings/smtp/test`
- `GET/POST/PATCH/DELETE /video-reviews`, `PATCH /video-reviews/reorder`
- `PATCH /reviews/:id/status`
- Existing hotel and room endpoints, extended with the routing fields and `sortOrder`.

---

## 7. Security and privacy

- Enforce server-side validation on every endpoint. Use parameterised Prisma queries only.
- `helmet` CSP: allow `wa.me`, `api.whatsapp.com`, YouTube/Instagram embeds, Google Fonts and the map embed. Nothing else.
- Keep CSRF protection on admin mutations as the app already does. Admin cookies are `HttpOnly`, `Secure` and `SameSite=Lax`.
- Rate limits are on the public booking and click endpoints.
- No PII in logs or analytics events. Store the IP only as a salted hash.
- File uploads: check MIME type, size limits and filename sanitisation, using the existing storage service.
- Escape every template variable. Guest input must never be injected as raw HTML into emails.

---

## 8. Environment and deployment (Hostinger Node.js)

Add these to `.env.example`, keeping the existing keys:

```
SETTINGS_ENCRYPTION_KEY=   # 32-byte base64; required in production
PUBLIC_SITE_URL=https://terraahotels.com
WHATSAPP_DEFAULT_NUMBER=   # fallback only; admin setting wins
TURNSTILE_SECRET_KEY=      # optional
IP_HASH_SALT=
```

- Run the migration with `npm run db:migrate` and then `npm run db:seed`.
- Update `docs/HOSTINGER_DEPLOYMENT.md` with the SMTP (Titan/Hostinger mail) setup, SPF/DKIM/DMARC notes so emails don't land in spam, and how to run the in-process email worker under the Hostinger Node app (single instance).

---

## 9. Tests (Vitest + Supertest + Testing Library)

**Server:**

- Valid request → 201 with ref and a `wa.me` URL; Lead saved; two Notification jobs queued.
- Invalid phone, invalid email or past dates → 400.
- Honeypot → 200 and nothing saved.
- Rate limit → 429.
- Duplicate inside the window → returns the same ref.
- Per-hotel WhatsApp routing vs default.
- SMTP failure → job retried; status FAILED after the 3rd attempt; Lead activity written.
- SMTP password is never present in any API response.
- RBAC: Sales Executive cannot read unassigned requests.

**Client:**

- Date logic: check-out min date and clearing; night count.
- Guest stepper bounds.
- Step 2 validation messages.
- Success state shows the ref and a WhatsApp link with an encoded message.
- Widget works in `bar` and `stack` layouts.
- Header menu opens, traps focus and closes on Escape.

**End-to-end smoke test (`tests/platform-e2e.test.ts`):** submit from the hotel detail page → request appears in the admin list with email statuses.

---

## 10. Acceptance criteria

- [ ] Every public page matches the final Hero A canvas on desktop and mobile; there are no leftover old pages or old colours.
- [ ] The simple menu panel opens, traps focus and closes on Escape or backdrop click, on desktop and mobile.
- [ ] One `BookingWidget` is used in all booking places. Dates use native pickers with correct min/clear logic, and the guest stepper works.
- [ ] Submitting saves the request, returns a `TH-REQ-…` reference and redirects to WhatsApp with the correct pre-filled message and number routing.
- [ ] Guest and team emails arrive through SMTP using the admin-configured settings, with branded HTML and plain text; failures retry and show up in admin.
- [ ] Admin: dashboard, booking requests (filters, detail, timeline, resend, convert, notes, CSV), hotels & rooms (with routing fields), video + written reviews, and settings (SMTP with test, WhatsApp with preview, templates, booking form, review sources).
- [ ] Video reviews and written reviews render as separate sections on the home and hotel pages from published database rows only.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass. Update `docs/PROGRESS_REPORT.md` to state exactly what was tested and what remains (for example, live SMTP credentials and a real WhatsApp number).

**Deliver in this order:** plan → schema + migration + seed → shared validation + booking API + SMTP service and queue → BookingWidget + header/footer → public pages → admin screens → tests → docs. Commit after each step with clear messages.
