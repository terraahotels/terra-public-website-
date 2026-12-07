-- Allow Vimeo links as a video review source.
ALTER TABLE `VideoReview` MODIFY `sourceType` ENUM('UPLOAD', 'YOUTUBE', 'INSTAGRAM', 'VIMEO') NOT NULL DEFAULT 'UPLOAD';
