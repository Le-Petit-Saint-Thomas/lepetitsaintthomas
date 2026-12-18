CREATE TABLE `Announcement` (
	`id` text PRIMARY KEY,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`isActive` integer DEFAULT false NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `BlockedDate` (
	`id` text PRIMARY KEY,
	`date` text NOT NULL,
	`reason` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `Booking` (
	`id` text PRIMARY KEY,
	`firstName` text NOT NULL,
	`lastName` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`seats` integer,
	`arrivalDate` integer,
	`comment` text,
	`category` text NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`eventLocation` text
);
--> statement-breakpoint
CREATE TABLE `GiftCard` (
	`id` text PRIMARY KEY,
	`giftId` text NOT NULL,
	`paymentDate` integer NOT NULL,
	`customerName` text NOT NULL,
	`dailySequence` integer NOT NULL,
	`amount_cents` integer,
	`coffret_type` text,
	`status` text DEFAULT 'valid' NOT NULL,
	`notes` text,
	`used` integer DEFAULT false NOT NULL,
	`paper_card_done` integer DEFAULT false NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `GiftCardSequence` (
	`day` text PRIMARY KEY,
	`sequence` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `Menu` (
	`id` text PRIMARY KEY,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`isActive` integer DEFAULT false NOT NULL,
	`pdfUrl` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `NewsletterSubscription` (
	`id` text PRIMARY KEY,
	`email` text NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `SubmissionBudget` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`bucketKey` text NOT NULL,
	`recordedAt` integer NOT NULL,
	`expiresAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `account` (
	`id` text PRIMARY KEY,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_account_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `passkey` (
	`id` text PRIMARY KEY,
	`name` text,
	`public_key` text NOT NULL,
	`user_id` text NOT NULL,
	`credential_id` text NOT NULL,
	`counter` integer NOT NULL,
	`device_type` text NOT NULL,
	`backed_up` integer NOT NULL,
	`transports` text,
	`created_at` integer,
	`aaguid` text,
	CONSTRAINT `fk_passkey_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL UNIQUE,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	CONSTRAINT `fk_session_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`email` text NOT NULL UNIQUE,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `BlockedDate_date_key` ON `BlockedDate` (`date`);--> statement-breakpoint
CREATE INDEX `BlockedDate_date_idx` ON `BlockedDate` (`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `GiftCard_giftId_key` ON `GiftCard` (`giftId`);--> statement-breakpoint
CREATE INDEX `GiftCard_paymentDate_idx` ON `GiftCard` (`paymentDate`);--> statement-breakpoint
CREATE UNIQUE INDEX `Menu_type_key` ON `Menu` (`type`);--> statement-breakpoint
CREATE INDEX `SubmissionBudget_bucketKey_recordedAt_idx` ON `SubmissionBudget` (`bucketKey`,`recordedAt`);--> statement-breakpoint
CREATE INDEX `SubmissionBudget_expiresAt_idx` ON `SubmissionBudget` (`expiresAt`);--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE INDEX `passkey_userId_idx` ON `passkey` (`user_id`);--> statement-breakpoint
CREATE INDEX `passkey_credentialID_idx` ON `passkey` (`credential_id`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);