-- Contact page: GST number and bank-transfer details.
ALTER TABLE `ContactSetting`
  ADD COLUMN `gstNumber` VARCHAR(30) NULL,
  ADD COLUMN `bankAccountName` VARCHAR(191) NULL,
  ADD COLUMN `bankAccountNumber` VARCHAR(40) NULL,
  ADD COLUMN `bankAccountType` VARCHAR(40) NULL,
  ADD COLUMN `bankName` VARCHAR(120) NULL,
  ADD COLUMN `bankBranch` VARCHAR(120) NULL,
  ADD COLUMN `bankIfsc` VARCHAR(20) NULL;

-- Hotel page: downloadable PDFs (brochure, tariff, menu ...).
CREATE TABLE `HotelDownload` (
    `id` VARCHAR(191) NOT NULL,
    `hotelId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `description` VARCHAR(255) NULL,
    `fileUrl` VARCHAR(500) NOT NULL,
    `fileSize` INTEGER NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `HotelDownload_hotelId_sortOrder_idx`(`hotelId`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `HotelDownload` ADD CONSTRAINT `HotelDownload_hotelId_fkey` FOREIGN KEY (`hotelId`) REFERENCES `Hotel`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
