-- Additive MySQL migration for Terraa Hotels Variation 4 (Booking Requests, SMTP Queue, Hotel Routing, Video Reviews)

-- 1. Extend Hotel with routing, sortOrder, gettingThere, nearby, and COMING_SOON status
ALTER TABLE `Hotel`
  MODIFY `status` ENUM('DRAFT', 'PUBLISHED', 'COMING_SOON', 'UNPUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN `receptionPhone` VARCHAR(50) NULL AFTER `phone`,
  ADD COLUMN `whatsappNumber` VARCHAR(30) NULL AFTER `whatsapp`,
  ADD COLUMN `reservationEmail` VARCHAR(191) NULL AFTER `email`,
  ADD COLUMN `ccEmails` TEXT NULL AFTER `reservationEmail`,
  ADD COLUMN `gettingThere` JSON NULL AFTER `faqs`,
  ADD COLUMN `nearby` JSON NULL AFTER `gettingThere`,
  ADD COLUMN `sortOrder` INTEGER NOT NULL DEFAULT 0 AFTER `nearby`;

CREATE INDEX `Hotel_status_sortOrder_idx` ON `Hotel`(`status`, `sortOrder`);

-- 2. Extend Destination status enum to match PropertyStatus
ALTER TABLE `Destination`
  MODIFY `status` ENUM('DRAFT', 'PUBLISHED', 'COMING_SOON', 'UNPUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT';

-- 3. Extend HotelImage with gallery category
ALTER TABLE `HotelImage`
  ADD COLUMN `category` ENUM('EXTERIOR', 'ROOMS', 'DINING', 'VIEWS', 'SURROUNDINGS', 'WELLNESS') NOT NULL DEFAULT 'EXTERIOR' AFTER `imageType`;

-- 4. Extend Lead for unified booking requests, email delivery tracking, WhatsApp redirect, consent, and IP hash
ALTER TABLE `Lead`
  MODIFY `source` ENUM('HOMEPAGE', 'HOTEL_DETAIL', 'CONTACT_PAGE', 'OFFERS', 'WEDDING_EVENTS', 'BLOG', 'GOOGLE_ADS', 'META_ADS', 'MANUAL', 'BOOKING_WIDGET', 'EXPERIENCES') NOT NULL DEFAULT 'HOMEPAGE',
  MODIFY `status` ENUM('NEW', 'CONTACTED', 'QUALIFIED', 'FOLLOW_UP', 'CONFIRMED', 'CONVERTED', 'CANCELLED', 'LOST') NOT NULL DEFAULT 'NEW',
  ADD COLUMN `requestNumber` VARCHAR(30) NULL AFTER `leadNumber`,
  ADD COLUMN `nights` INTEGER NULL AFTER `checkOut`,
  ADD COLUMN `specialRequest` TEXT NULL AFTER `message`,
  ADD COLUMN `sourcePage` VARCHAR(80) NULL AFTER `source`,
  ADD COLUMN `guestEmailStatus` ENUM('PENDING', 'SENT', 'FAILED', 'SKIPPED') NOT NULL DEFAULT 'PENDING' AFTER `assignedTo`,
  ADD COLUMN `teamEmailStatus` ENUM('PENDING', 'SENT', 'FAILED', 'SKIPPED') NOT NULL DEFAULT 'PENDING' AFTER `guestEmailStatus`,
  ADD COLUMN `emailError` TEXT NULL AFTER `teamEmailStatus`,
  ADD COLUMN `whatsappNumberUsed` VARCHAR(30) NULL AFTER `emailError`,
  ADD COLUMN `whatsappRedirectedAt` DATETIME(3) NULL AFTER `whatsappNumberUsed`,
  ADD COLUMN `consentAt` DATETIME(3) NULL AFTER `whatsappRedirectedAt`,
  ADD COLUMN `ipHash` VARCHAR(64) NULL AFTER `consentAt`,
  ADD COLUMN `userAgent` VARCHAR(255) NULL AFTER `ipHash`,
  ADD COLUMN `convertedBookingId` VARCHAR(191) NULL AFTER `userAgent`;

CREATE UNIQUE INDEX `Lead_requestNumber_key` ON `Lead`(`requestNumber`);
CREATE INDEX `Lead_sourcePage_idx` ON `Lead`(`sourcePage`);
CREATE INDEX `Lead_phone_hotelId_createdAt_idx` ON `Lead`(`phone`, `hotelId`, `createdAt`);

-- 5. Extend Review with source and sortOrder
ALTER TABLE `Review`
  ADD COLUMN `source` ENUM('GOOGLE', 'TRIPADVISOR', 'DIRECT') NOT NULL DEFAULT 'DIRECT' AFTER `review`,
  ADD COLUMN `sortOrder` INTEGER NOT NULL DEFAULT 0 AFTER `source`;

-- 6. Create VideoReview table
CREATE TABLE `VideoReview` (
  `id` VARCHAR(191) NOT NULL,
  `hotelId` VARCHAR(191) NULL,
  `guestName` VARCHAR(150) NOT NULL,
  `stayPeriod` VARCHAR(80) NULL,
  `quote` VARCHAR(300) NOT NULL,
  `sourceType` ENUM('UPLOAD', 'YOUTUBE', 'INSTAGRAM') NOT NULL DEFAULT 'UPLOAD',
  `videoUrl` VARCHAR(500) NOT NULL,
  `posterUrl` VARCHAR(500) NULL,
  `durationSec` INTEGER NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `status` ENUM('DRAFT', 'PUBLISHED', 'HIDDEN') NOT NULL DEFAULT 'DRAFT',
  `consentConfirmed` BOOLEAN NOT NULL DEFAULT false,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  INDEX `VideoReview_status_sortOrder_idx`(`status`, `sortOrder`),
  INDEX `VideoReview_hotelId_status_idx`(`hotelId`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `VideoReview`
  ADD CONSTRAINT `VideoReview_hotelId_fkey`
  FOREIGN KEY (`hotelId`) REFERENCES `Hotel`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- 7. Create RequestCounter for atomic TH-REQ sequence generation
CREATE TABLE `RequestCounter` (
  `id` VARCHAR(60) NOT NULL,
  `seq` INTEGER NOT NULL DEFAULT 0,
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 8. Extend Notification for DB-backed SMTP retry queue
ALTER TABLE `Notification`
  ADD COLUMN `leadId` VARCHAR(191) NULL AFTER `eventKey`,
  ADD COLUMN `replyTo` VARCHAR(191) NULL AFTER `recipientUserId`,
  ADD COLUMN `htmlBody` LONGTEXT NULL AFTER `subject`,
  ADD COLUMN `textBody` TEXT NULL AFTER `htmlBody`,
  ADD COLUMN `attempts` INTEGER NOT NULL DEFAULT 0 AFTER `status`,
  ADD COLUMN `maxAttempts` INTEGER NOT NULL DEFAULT 3 AFTER `attempts`,
  ADD COLUMN `nextAttemptAt` DATETIME(3) NULL AFTER `maxAttempts`,
  ADD COLUMN `sentAt` DATETIME(3) NULL AFTER `nextAttemptAt`;

CREATE INDEX `Notification_status_nextAttemptAt_idx` ON `Notification`(`status`, `nextAttemptAt`);
CREATE INDEX `Notification_leadId_idx` ON `Notification`(`leadId`);
