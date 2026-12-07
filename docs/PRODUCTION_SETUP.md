# Terraa Hotels — Production Setup & Integrations Guide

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
1. Sign in to `/admin` → **17. Settings**.
2. Enter your **GA4 Measurement ID**, **GTM Container ID**, **Google Ads Conversion ID**, and **Meta Pixel ID**.
3. Leave **Require Cookie Consent Banner** enabled so tracking events (`search`, `hotel_view`, `room_view`, `booking_initiation`, `guest_info_submission`, `payment_initiation`, `confirmed_booking`, `lead_submission`) fire only after visitor consent and automatically strip PII (`email`, `phone`, `name`).

---

## 4. Email Notifications (Hostinger Titan / SMTP)
Configure `SMTP_ENABLED=true`, `SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_USER`, and `SMTP_PASSWORD` in hPanel. Notification subject lines and HTML templates can be customized centrally under `/admin` → **17. Settings**.
