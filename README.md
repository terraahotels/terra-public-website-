# Terraa Hotels — Full-Stack Hospitality Website, Booking Engine & Admin CRM

A production-ready full-stack hospitality platform built with **React 18 + TypeScript + Express SSR + Prisma ORM (MySQL)**, preserving the approved Terraa Hotels editorial design system (`Cormorant Garamond`, `Manrope`, Forest Green `#172A20` / `#203B2A`, Warm Ivory `#F4F0E8`, Champagne Gold `#D9B779`).

---

## System Architecture

- **Public Website (`src/client/`)** — Isomorphic **Server-Side Rendered (SSR)** React application serving:
  - `/` — 14-section CMS-driven Homepage
  - `/hotels` — Server-filtered, paginated Hotel Listing with verified guest ratings & mobile filter drawer
  - `/hotels/:slug` — 16-section dynamic Hotel Detail page with admin preview (`?preview=true`)
  - `/destinations` & `/destinations/:slug` — Dynamic Destination guides
  - `/offers` & `/experiences` — Seasonal privileges & curated property experiences
  - `/blogs` & `/blogs/:slug` — *The Terraa Journal* (Travel Inspiration) editorial CMS
  - `/book` & `/manage-booking` — Multi-step transactional Booking Engine & Guest Lookup portal
  - `/about`, `/contact`, `/faqs`, `/legal/:slug` — CMS & Corporate Contact pages
- **Admin CRM & CMS (`/admin` — `src/admin/`)** — Protected 17-module operations portal with server-enforced RBAC:
  1. Dashboard · 2. Leads & Enquiries · 3. Bookings · 4. Hotels & Properties · 5. Rooms & Inventory · 6. Rate Management · 7. Destinations · 8. Offers & Packages · 9. Blog Manager · 10. Pages & Content · 11. Media Library · 12. Contact Details · 13. Reviews · 14. Reports & Analytics · 15. Users & Roles · 16. SEO Manager · 17. Settings.
- **Backend API & Services (`src/server/`)** — Express REST API (`/api/v1/*`), Zod validation, JWT HTTP-only session cookies, Audit Logging, Storage Abstraction (`local` + `S3/R2`), PMS Inventory Abstraction (`development` + `external_pms`), Payment Gateway Abstraction (`development_sandbox` + `razorpay` HMAC-SHA256 verification), `/sitemap.xml`, `/robots.txt`, and `/api/health`.
- **Database (`prisma/`)** — Production MySQL schema (`prisma/schema.prisma`) + initial InnoDB migration (`prisma/migrations/20261205000000_init/migration.sql`) + controlled seed (`prisma/seed.ts`).

---

## Local Development Quickstart

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   Copy `.env.example` to `.env` and set `DATABASE_URL` to your MySQL instance (or `file:./dev.db` for zero-setup local relational SQL testing).
3. **Generate Prisma client, apply schema & seed test data:**
   ```bash
   npm run db:generate
   npm run db:migrate     # For MySQL (or npm run db:push:local for local SQLite dev)
   npm run db:seed
   ```
4. **Start development server:**
   ```bash
   npm run dev
   ```
   - Public Website: `http://localhost:3000`
   - Admin CRM & CMS: `http://localhost:3000/admin`

---

## Production Build & Automated Tests

```bash
npm run typecheck   # Full TypeScript verification
npm run build       # Builds Vite client + production Express/SSR bundle (dist/)
npm test            # Runs automated API, SSR, RBAC & 5-scenario E2E test suite
npm start           # Starts production server on 0.0.0.0:$PORT
```

---

## Deployment & Operations Guides

- [Hostinger Production Deployment Guide](docs/HOSTINGER_DEPLOYMENT.md)
- [Production Setup & Gateway/PMS Integrations](docs/PRODUCTION_SETUP.md)
- [Backup, Data Protection & Disaster Recovery](docs/BACKUP_AND_RECOVERY.md)
- [Stage-by-Stage Progress Report](docs/PROGRESS_REPORT.md)
