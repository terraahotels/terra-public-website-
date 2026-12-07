# Terraa Hotels — Variation 4 Implementation Plan

## Objective
Upgrade the existing Terraa Hotels full-stack platform (React 18, TypeScript, Vite, Express SSR, Prisma MySQL, Nodemailer) to the approved **Variation 4 ("Destination Index")** brand design (`#0E1A22` Ink, `#14232E` Panel, `#A8262C` Terraa Crimson, `#E6BE55` Marigold Gold, `#7A6334` Antique Gold, `#F4F0E8` Warm Ivory, `#25D366` WhatsApp Green), unify all booking entry points into one `BookingWidget` backed by SMTP email notifications + WhatsApp redirect, and upgrade the `/admin` workspace to match the Variation 4 Admin canvas.

## Step-by-Step Execution Order
1. **Assets & Tokens:** Copy `design-reference/images/*` into `public/images/` and centralize brand tokens in `src/client/styles/tokens.css` + `src/client/styles/terraa.css`.
2. **Prisma Schema, Additive Migration & Seed:**
   - Extend `Lead` with `requestNumber`, `nights`, `specialRequest`, `sourcePage`, `guestEmailStatus`, `teamEmailStatus`, `emailError`, `whatsappNumberUsed`, `whatsappRedirectedAt`, `consentAt`, `ipHash`, `userAgent`.
   - Extend `LeadSource` (`BOOKING_WIDGET`, `EXPERIENCES`), `LeadStatus` (`CONFIRMED`, `CANCELLED`), `PropertyStatus` (`COMING_SOON`), `EmailStatus` (`PENDING`, `SENT`, `FAILED`, `SKIPPED`).
   - Extend `Hotel` with `sortOrder`, `reservationEmail`, `ccEmails`, `whatsappNumber`, `receptionPhone`, `gettingThere`, `nearby`.
   - Extend `HotelImage` with `category` (`EXTERIOR`, `ROOMS`, `DINING`, `VIEWS`, `SURROUNDINGS`, `WELLNESS`).
   - Add `VideoReview` model (`UPLOAD`, `YOUTUBE`, `INSTAGRAM`, `DRAFT`, `PUBLISHED`, `HIDDEN`, `consentConfirmed`, `sortOrder`).
   - Extend `Review` with `source` (`GOOGLE`, `TRIPADVISOR`, `DIRECT`) and `sortOrder`.
   - Extend `Notification` with queue fields (`leadId`, `attempts`, `maxAttempts`, `nextAttemptAt`, `htmlBody`, `textBody`, `replyTo`).
   - Create additive MySQL migration `prisma/migrations/20261207000000_v4_booking_requests_and_reviews/migration.sql` without modifying the init migration.
   - Update `prisma/seed.ts` to seed the 5 Himachal Pradesh destinations, 8 real Terraa properties, default SMTP/WhatsApp/BookingForm/ReviewSource settings, and `BOOKING_REQUEST_GUEST` + `BOOKING_REQUEST_TEAM` templates (no fabricated reviews, ratings, or prices).
3. **Shared Validation, Booking Request API & SMTP Queue:**
   - `src/shared/validation/bookingRequest.ts` shared between `BookingWidget` and Express.
   - AES-256-GCM encryption utility (`src/server/utils/crypto.ts`) for `smtp.passwordEnc`.
   - Refactored `src/server/services/notification.service.ts` reading `WebsiteSetting` first (fallback `.env`), branded inline-CSS HTML + plain-text emails, `verifyConnection()`, `sendTest()`, and an in-process DB-backed queue worker (15s poll, 3 retries with 1m / 5m / 30m backoff).
   - `src/server/services/bookingRequest.service.ts` and `src/server/routes/bookingRequests.routes.ts` (`POST /api/v1/booking-requests`, `POST /api/v1/booking-requests/:ref/whatsapp-click`, plus admin booking-requests, settings, video-reviews, and review moderation endpoints).
4. **Shared V4 Components:**
   - `SiteHeader` (transparent over hero → solid on 60px scroll, `solid` prop, full-screen clip-path menu overlay with 7 numbered links, hover photo swap, Escape + focus return + body scroll lock).
   - `SiteFooter` (`#0E1A22`, "Where will you wake up next?" newsletter, dynamic hotels/contacts).
   - `BookingWidget` (`bar` / `stack`, `light` / `ivory` / `dark`, `drop="down"|"up"`, native date pickers with min/clear/night count, guest stepper popover, focus-trapped Step 2 modal with honeypot + Zod validation, Step 3 success + WhatsApp redirect/QR + `/booking/thank-you?ref=…`).
   - `VideoReviewsSlider` (9:16 cards, modal MP4/YouTube/Instagram player, Escape & pause on close) and `WrittenReviews` (rating summary from settings, destination chips, sliding carousel).
5. **Public Pages (SSR Preserved):**
   - Rebuild `/`, `/hotels`, `/hotels/:slug` (full-screen lightbox gallery with categories + keyboard/swipe, sticky section nav, highlights, expandable rooms, grouped amenities, Getting There tabs, reviews, policies, FAQs, mobile sticky bar), `/destinations`, `/destinations/:slug`, `/offers`, `/experiences`, `/blogs`, `/blogs/:slug`, `/about`, `/contact`, `/faqs`, `/legal/:slug`, `/manage-booking`, `/book`, and `/booking/thank-you`.
6. **Admin Panel Restyle & New V4 Modules:**
   - Restyle `/admin` with `#0E1A22` `AdminSidebar` (Overview / Properties / Content / System + live polling new-requests badge), `AdminDashboard`, `AdminRequests`, `AdminHotels` (5 tabs + routing + `sortOrder`), `AdminReviews` (Video + Written tabs + Add Video modal), and `AdminSettings` (SMTP + test, WhatsApp + live bubble preview, Email templates + rendered preview, Booking form, Review sources). Keep existing CMS/Media/Users/SEO/Reports accessible.
7. **Tests & Documentation:**
   - Add server, client, and E2E tests covering all requirements in Section 9.
   - Update `.env.example`, `docs/HOSTINGER_DEPLOYMENT.md`, `docs/PRODUCTION_SETUP.md`, and `docs/PROGRESS_REPORT.md`.
   - Verify `npm run typecheck`, `npm test`, and `npm run build`.
