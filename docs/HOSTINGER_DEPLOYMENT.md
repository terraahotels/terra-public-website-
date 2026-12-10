# Terraa Hotels — Hostinger Production Deployment Guide
**Target Environment:** Hostinger Managed Node.js Web App (Business / Cloud Hosting via hPanel) + Hostinger Managed MySQL Database

> [!IMPORTANT]
> This guide is written specifically for **Hostinger Managed Node.js Web Apps in hPanel** (no root SSH, PM2, or manual NGINX editing required). Do **not** alter existing `MX`, `SPF`, `DKIM`, or `DMARC` DNS records when pointing your domain.

---

## 1. Create the MySQL Database in Hostinger hPanel
1. Sign in to **Hostinger hPanel** → select your hosting plan → **Databases** → **Management**.
2. Under **Create a New MySQL Database And Database User**, enter:
   - **MySQL Database Name:** e.g. `u123456789_terraa_prod`
   - **MySQL Username:** e.g. `u123456789_terraa_app`
   - **Password:** Generate a strong 24+ character password and store it securely.
3. Click **Create**.
4. Construct your Prisma MySQL connection URL (note the `connection_limit=5` parameter tuned for Hostinger CloudLinux LVE limits):
   ```text
   mysql://u123456789_terraa_app:YOUR_DB_PASSWORD@127.0.0.1:3306/u123456789_terraa_prod?connection_limit=5&pool_timeout=15
   ```

---

## 2. Push the Repository to GitHub
1. Verify `.gitignore` excludes `node_modules/`, `dist/`, `.env`, `*.db`, and `storage/uploads/*`.
2. Push your code to a private GitHub repository:
   ```bash
   git init
   git add .
   git commit -m "chore: initial production release of Terraa Hotels platform"
   git branch -M main
   git remote add origin https://github.com/YOUR_ORG/terraa-hotels.git
   git push -u origin main
   ```

---

## 3. Create the Node.js Web App in Hostinger hPanel
1. In **hPanel**, navigate to **Websites** → **Add Website** → **Node.js Web App**.
2. Connect your **GitHub account** and select the `terraa-hotels` repository and `main` branch.

---

## 4. Select Node.js Version, Build Command & Start Command
Configure the build settings in the Hostinger Node.js configuration screen:

| Setting | Value |
| :--- | :--- |
| **Node.js Version** | `20.x LTS` (or `22.x LTS`) |
| **Package Manager** | `npm` |
| **Install Command** | `npm ci` (or `npm install`) |
| **Build Command** | `npm run build` |
| **Start Command** | `npm start` *(executes `node server.js`)* |
| **Entry File** | `server.js` *(the default; it starts the built bundle `dist/server/index.cjs`, which also works as the entry file)* |

- **Automatic database setup:** on every start, `server.js` applies pending migrations (`prisma migrate deploy`) and, on the first start only (no hotels yet), runs the seed. It also regenerates the Prisma client if it was built for a different database type than `DATABASE_URL`. No SSH or extra build steps are needed. Set `AUTO_DB_SETUP=false` to turn this off.
- On a live (MySQL) database the seed never creates the demo staff logins and never uses the public default admin password: set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` before the first start, or read the generated password from the runtime log.
- **Forgot the admin password?** Add the environment variable `ADMIN_RESET_PASSWORD` (10+ characters) and restart. The Super Admin account `SEED_ADMIN_EMAIL` (default `admin@terraahotels.com`) is created or updated with that password and re-activated. Log in, then delete the variable.
- The built server always runs in production mode, even if `NODE_ENV` isn't set in hPanel. (Before this fix, a missing `NODE_ENV` started the Vite dev server and the site answered "Upgrade Required".)
- `server.js` exits with a clear message if `dist/server/index.cjs` is missing, which means the build step didn't run.
- The server automatically reads `process.env.PORT` injected by Hostinger and binds to `0.0.0.0`.

---

## 5. Configure Environment Variables in hPanel
In **hPanel → Node.js → Environment Variables**, add the following production variables:

```env
NODE_ENV=production
APP_URL=https://www.terraahotels.com
API_URL=https://www.terraahotels.com/api/v1
CANONICAL_DOMAIN=https://www.terraahotels.com
FORCE_WWW_REDIRECT=true
TRUST_PROXY=true

DATABASE_URL=mysql://u123456789_terraa_app:YOUR_DB_PASSWORD@127.0.0.1:3306/u123456789_terraa_prod?connection_limit=5&pool_timeout=15
TOKIO_WORKER_THREADS=2

JWT_SECRET=GENERATE_64_CHAR_RANDOM_HEX_SECRET
SESSION_SECRET=GENERATE_64_CHAR_RANDOM_HEX_SESSION_SECRET
JWT_EXPIRES_IN=12h
COOKIE_SECURE=true

# Recommended for Managed Web Apps so uploaded media survives redeployments:
STORAGE_PROVIDER=s3
STORAGE_BUCKET=terraa-hotels-media
STORAGE_REGION=auto
STORAGE_ENDPOINT=https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com
STORAGE_ACCESS_KEY=YOUR_S3_OR_R2_ACCESS_KEY
STORAGE_SECRET_KEY=YOUR_S3_OR_R2_SECRET_KEY
STORAGE_PUBLIC_BASE_URL=https://media.terraahotels.com
STORAGE_MAX_FILE_SIZE_MB=8

BOOKING_INVENTORY_MODE=development
RESERVATION_HOLD_MINUTES=20

PAYMENT_GATEWAY=development_sandbox
PAYMENT_CURRENCY=INR

SMTP_ENABLED=true
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=reservations@terraahotels.com
SMTP_PASSWORD=YOUR_EMAIL_PASSWORD
NOTIFICATION_FROM_EMAIL=Terraa Hotels <reservations@terraahotels.com>
NOTIFICATION_ADMIN_EMAIL=crm@terraahotels.com

# V4 booking requests
SETTINGS_ENCRYPTION_KEY=GENERATE_ONCE_AND_KEEP   # required; see section 9
PUBLIC_SITE_URL=https://www.terraahotels.com
WHATSAPP_DEFAULT_NUMBER=91XXXXXXXXXX             # fallback; admin setting wins
IP_HASH_SALT=GENERATE_A_RANDOM_STRING
TURNSTILE_SECRET_KEY=                            # optional
```

> [!TIP]
> Why `TOKIO_WORKER_THREADS=2` and `connection_limit=5`? Hostinger shared/cloud plans run CloudLinux LVE with per-account thread caps. Keeping Prisma's worker pool compact prevents `Resource temporarily unavailable` errors under traffic spikes.

---

## 6. Run Database Migrations & Initial Seed
1. If SSH access is enabled on your Business/Cloud plan (**hPanel → Advanced → SSH Access**), run inside your app directory:
   ```bash
   npx prisma migrate deploy --schema=prisma/schema.prisma
   ```
   *(Alternatively, add `npx prisma migrate deploy --schema=prisma/schema.prisma &&` before the build step, or import `prisma/migrations/20261205000000_init/migration.sql` once via **hPanel → Databases → phpMyAdmin → Import**.)*
2. For initial first-time setup only, seed default roles, corporate settings, and starter CMS pages:
   ```bash
   SEED_ADMIN_EMAIL=admin@terraahotels.com SEED_ADMIN_PASSWORD="StrongUniquePassword!2026" npm run db:seed
   ```
   Immediately change the admin password after first login at `/admin`.

---

## 7. Configure Persistent Media Storage
Hostinger Git redeployments replace the build container directory on each deploy.
- **Recommended Production Option (`STORAGE_PROVIDER=s3`):** Point `STORAGE_*` variables to an S3-compatible bucket (Cloudflare R2, AWS S3, or Hostinger Object Storage). Uploaded photographs persist across every deployment and load via CDN.
- **Alternative Shared Filesystem Option (`STORAGE_PROVIDER=local`):** If using SSH on Cloud Hosting, set `STORAGE_LOCAL_PATH=/home/u123456789/terraa_persistent_uploads` (outside `public_html` / app repo folder) so deployments never overwrite uploaded media.

---

## 8. Connect Custom Domain & Enable SSL
1. In **hPanel → Domains / DNS Zone Editor**:
   - Point `@` (`A` record) to your Hostinger hosting IP.
   - Point `www` (`CNAME` record) to `terraahotels.com`.
   - **Do NOT delete or modify existing `MX`, `TXT (v=spf1...)`, or `_dmarc` records** used by your corporate email.
2. In **hPanel → Security → SSL**, verify the **Lifetime SSL Certificate** is **Active** and toggle **Force HTTPS** ON.

---

## 9. Booking-Request Email (SMTP) & WhatsApp

Every booking request is saved first, then two emails are queued (guest acknowledgement + team alert) and the guest is sent to WhatsApp. A failed email never loses the request; it shows as **Failed** in **Admin → Booking requests** with a **Resend emails** button.

### 9.1 Create the mailbox
1. **hPanel → Emails → Email Accounts**: create `reservations@terraahotels.com` (or the address you want guests to see).
2. Note the password. Hostinger SMTP is `smtp.hostinger.com`, port `465` (SSL) or `587` (STARTTLS).

### 9.2 Set the encryption key (once)
The SMTP password is stored encrypted in the database. Generate a key on any machine and add it to the Node.js app environment as `SETTINGS_ENCRYPTION_KEY`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```
The server will not start in production without it. Keep it stable: if you ever change it, re-enter the SMTP password in admin.

### 9.3 Configure SMTP in the admin (Super Admin only)
1. Sign in at `/admin` → **Settings → Email (SMTP)**.
2. Enter host, port, username (the full mailbox address), password, *From name*, *From email* (must be the same mailbox or an alias on your domain), and the **Team recipients** (comma-separated) who should get every new request.
3. Turn **Sending on**, click **Save email settings**, then **Send test** to your own inbox. The result and time of the last test also show on the dashboard.
4. Choose which emails are sent with the three toggles (guest email, team email, open WhatsApp after submit).

Per-hotel routing: **Hotels & rooms → (hotel) → Contact & routing** sets that hotel's WhatsApp number, reservation email and CC addresses. When a hotel has a reservation email (or CCs), its team alerts go there; otherwise they go to the default **Team recipients**.

### 9.4 SPF, DKIM and DMARC (so emails don't land in spam)
In **hPanel → Emails → (domain) → DNS / Email authentication** Hostinger shows the exact records for your plan. Make sure all three exist in **DNS Zone Editor**:

| Record | Type | Typical value (use the one hPanel shows) |
| :--- | :--- | :--- |
| `@` | TXT | `v=spf1 include:_spf.mail.hostinger.com ~all` (one SPF record only; merge `include:` entries if you already have one) |
| DKIM (name shown in hPanel, ends in `._domainkey`) | CNAME or TXT | exactly as hPanel lists it |
| `_dmarc` | TXT | `v=DMARC1; p=none; rua=mailto:dmarc@terraahotels.com` — move to `p=quarantine` after a few weeks of clean reports |

Then send a test to a Gmail address and check *Show original*: SPF, DKIM and DMARC should all read **PASS**.

### 9.5 The email worker
There is no separate worker process. The Node app starts an in-process queue worker on boot that sends queued emails every 15 seconds and retries failures after 1 minute, 5 minutes and 30 minutes (3 attempts), then marks them **Failed**.
- Run the app as a **single instance** (the default for a Hostinger Node.js app). Two instances would both poll the queue.
- If the app restarts, queued emails are picked up again on the next boot; nothing is lost.

### 9.6 WhatsApp
**Settings → WhatsApp**: set the default number (digits with country code), choose per-hotel or default routing, auto-open vs button, and desktop behaviour (WhatsApp Web or a QR code). Edit the pre-filled message with the field chips; the preview shows what the guest will send.

---

## 10. Production Verification Checklist
1. Open `https://www.terraahotels.com/api/health` → confirm `"status": "healthy"`.
2. Right-click `https://www.terraahotels.com/` and `https://www.terraahotels.com/hotels` → **View Page Source** → confirm full SSR hotel HTML, `<link rel="canonical">`, and `application/ld+json` schemas are present in raw HTML.
3. Open `https://www.terraahotels.com/sitemap.xml` and `/robots.txt`.
4. On any hotel page, send a booking request with your own phone and email. Confirm you get a `TH-REQ-…` reference, WhatsApp opens with the pre-filled message, and the request appears in **Admin → Booking requests** with guest/team email status **Sent**.
5. In **Admin → Settings → Email (SMTP)** send a test email and confirm it arrives (check SPF/DKIM/DMARC pass).

---

## 11. Safe Redeployment Workflow
1. Commit and push tested changes to `main` on GitHub.
2. Hostinger's GitHub webhook (or **hPanel → Node.js → Redeploy**) pulls the new code, runs `npm run build`, and restarts the Node.js process.
3. Because `prisma migrate deploy` applies only new forward migrations, **existing production hotels, leads, bookings, and payments are never deleted or overwritten**.
4. On start, `server.js` applies new migrations, regenerates the database client if `prisma/schema.prisma` changed, and re-runs the seed only when `prisma/seed-version.txt` differs from the version stored in the database. The seed fills in new content without overwriting what was edited in admin. The startup log shows `Updating content (seed X → Y)` when that happens.
