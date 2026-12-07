# Terraa Hotels — Backup, Data Protection & Disaster Recovery Plan

## 1. Automated & Manual MySQL Database Backups
1. **Hostinger Automated Backups:** Verify daily/weekly backups are enabled under **hPanel → Files → Backups → Database backups**.
2. **Pre-Release Manual Snapshot (Mandatory before schema migrations):**
   - Via SSH:
     ```bash
     mysqldump -h 127.0.0.1 -u u123456789_terraa_app -p --single-transaction --routines --triggers u123456789_terraa_prod | gzip > backup_terraa_$(date +%F_%H%M).sql.gz
     ```
   - Or via **hPanel → Databases → phpMyAdmin → Export → Custom → InnoDB transactional export (SQL)**.
   - Download encrypted off-site copies to restricted company cloud storage; never commit `.sql` dumps to Git.

---

## 2. Uploaded Media Backups
- **If using S3 / Cloudflare R2 (`STORAGE_PROVIDER=s3`):** Enable bucket versioning and lifecycle retention rules so accidental overwrites can be rolled back.
- **If using persistent local folder (`STORAGE_PROVIDER=local`):** Sync `/home/u123456789/terraa_persistent_uploads` weekly using `tar -czf` or `rclone` to off-site storage.

---

## 3. Non-Destructive Migration & Referential Integrity Safeguards
- **Historical Financial & Booking Protection:** `Booking` -> `Hotel`, `Booking` -> `Room`, `Booking` -> `Guest`, and `Payment` -> `Booking` enforce `ON DELETE RESTRICT` at the database level. Properties are **archived** (`status = 'ARCHIVED'`), never hard-deleted, preserving historical booking and tax records permanently.
- **Safe Production Migrations:** Only run `npx prisma migrate deploy --schema=prisma/schema.prisma` in production. Never run `prisma migrate reset` or `prisma db push --force-reset` against production databases.

---

## 4. Step-by-Step Database Restore Procedure
1. Place the application in maintenance or pause incoming traffic in hPanel if performing a full point-in-time restore.
2. Create a fresh safety export of the current database state before restoring.
3. Restore the verified backup into a clean or target MySQL database:
   ```bash
   gunzip < backup_terraa_YYYY-MM-DD_HHMM.sql.gz | mysql -h 127.0.0.1 -u u123456789_terraa_app -p u123456789_terraa_prod
   ```
4. Run `npx prisma migrate status --schema=prisma/schema.prisma` to verify `_prisma_migrations` matches the deployed application release.
5. Restart the Node.js application and verify `/api/health`, `/admin` Dashboard totals, and recent bookings.
