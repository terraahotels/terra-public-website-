# Terraa Hotels — Production Setup & Integrations Guide

## 0. Required before first start: `SETTINGS_ENCRYPTION_KEY`
The admin-saved SMTP password is encrypted (AES-256-GCM) with `SETTINGS_ENCRYPTION_KEY`. In production the server exits at startup if the key is missing or still the placeholder.

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```
Add the output to the Node.js app environment and keep it unchanged. If it is ever rotated, sign in as Super Admin and re-enter the SMTP password under **Settings → Email (SMTP)**. The password is never returned by any API (the admin only sees "a password is saved").

## How guests book today
The public site takes **booking requests**, not instant bookings. Every "Book" button opens the same booking widget; the guest picks dates and guests, enters name / mobile / email, gets a `TH-REQ-000123` reference and continues on WhatsApp. The reservations team confirms availability and price. Nothing on the site tells the guest their stay is confirmed. The sections below on payment gateways and PMS apply only if you later switch on instant booking.

---

## 1. Switching From Development Booking Mode to Live Payment Gateway (Razorpay)
By default, the platform runs in `PAYMENT_GATEWAY=development_sandbox` so no fake live transactions can occur prior to merchant onboarding.

Once your Razorpay merchant account is approved:
1. Obtain your live `Key ID` and `Key Secret` from the Razorpay Dashboard.
2. Create a Webhook in Razorpay pointing to:
   ```text
   https://www.terraahotels.com/api/v1/webhooks/payment
   ```
   Enable event `payment.captured` and set a strong **Webhook Secret**.
3. Update environment variables in Hostinger hPanel:
   ```env
   PAYMENT_GATEWAY=razorpay
   PAYMENT_PUBLIC_KEY=rzp_live_XXXXXXXXXXXXXX
   PAYMENT_SECRET_KEY=YOUR_LIVE_SECRET_KEY
   PAYMENT_WEBHOOK_SECRET=YOUR_WEBHOOK_SECRET
   ```
4. Redeploy / restart the Node.js app. All bookings are confirmed **strictly after server-side HMAC-SHA256 verification** (`paymentService.verifyCheckoutSignature` / `verifyWebhookSignature`), never from browser URL redirects.

---

## 2. Connecting an External PMS / Channel Manager
Until your hotel PMS (eZee, STAAH, AxisRooms, or Opera) API credentials are provided, `BOOKING_INVENTORY_MODE=development` uses internal database calendars (`RoomInventory` & `RoomRate`) and displays a transparent banner on `/book`.

To connect a live PMS:
1. Implement property/room code mapping inside `ExternalPmsAdapter` (`src/server/services/pms.service.ts`).
2. Set:
   ```env
   BOOKING_INVENTORY_MODE=external_pms
   PMS_PROVIDER_NAME=staah
   PMS_API_BASE_URL=https://api.your-pms-provider.com
   PMS_API_KEY=YOUR_PMS_API_KEY
   ```

---

## 3. Marketing Analytics & Consent Management
1. Sign in to `/admin` → **Operations → Analytics & site keys**.
2. Enter your **GA4 Measurement ID**, **GTM Container ID**, **Google Ads Conversion ID**, and **Meta Pixel ID**.
3. Leave **Require Cookie Consent Banner** enabled so tracking events fire only after visitor consent. Booking-widget events are `booking_widget_open`, `booking_step1_complete`, `booking_request_submitted` (ref, hotel, nights) and `whatsapp_redirect`; PII keys (`email`, `phone`, `name`) are stripped before anything is sent.

---

## 4. Email Notifications (Hostinger / SMTP)
Configure SMTP in **Admin → Settings → Email (SMTP)** (Super Admin only) and use **Send test** to confirm delivery. The `SMTP_*` environment variables are only first-run defaults; saved admin settings take precedence. Subjects and bodies of the guest and team emails are edited under **Settings → Email templates** (with a preview). DNS (SPF/DKIM/DMARC) and worker notes are in `docs/HOSTINGER_DEPLOYMENT.md` §9.

## 5. Roles
- **Super Admin**: everything, including SMTP and WhatsApp settings.
- **Sales Manager** (or any role with `leads:assign`): sees and assigns all booking requests.
- **Sales & CRM Executive**: sees only requests assigned to them. Note: databases seeded before V4 may have given this role `leads:assign`; remove it in **Users & roles** if executives should only see their own requests.
