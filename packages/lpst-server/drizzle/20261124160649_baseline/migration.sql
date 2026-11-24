-- The application tables were created by the previous server (Prisma). Their
-- statements only create what is missing, so this migration adopts the
-- production database as it is and builds a new one from nothing. The "auth"
-- schema (Better Auth) is new everywhere.
CREATE SCHEMA "auth";
--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "Category" AS ENUM('RESTAURANT', 'WINEBAR', 'CATERING'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "MenuType" AS ENUM('takeaway', 'menu', 'valentine_day', 'christmas', 'new_year_eve'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "Announcement" (
	"id" text PRIMARY KEY,
	"title" varchar(255) NOT NULL,
	"content" text NOT NULL,
	"isActive" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "BlockedDate" (
	"id" text PRIMARY KEY,
	"date" date NOT NULL,
	"reason" varchar(255),
	"createdAt" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "Booking" (
	"id" text PRIMARY KEY,
	"firstName" varchar(255) NOT NULL,
	"lastName" varchar(255) NOT NULL,
	"email" text NOT NULL,
	"phone" varchar(15) NOT NULL,
	"seats" smallint,
	"arrivalDate" timestamp(3) with time zone,
	"comment" text,
	"category" "Category" NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL,
	"eventLocation" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "GiftCard" (
	"id" text PRIMARY KEY,
	"giftId" text NOT NULL,
	"paymentDate" timestamp(3) with time zone NOT NULL,
	"customerName" varchar(255) NOT NULL,
	"dailySequence" smallint NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "Menu" (
	"id" text PRIMARY KEY,
	"type" "MenuType" NOT NULL,
	"name" varchar(255) NOT NULL,
	"isActive" boolean DEFAULT false NOT NULL,
	"pdfUrl" text,
	"createdAt" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "NewsletterSubscription" (
	"id" text PRIMARY KEY,
	"email" text NOT NULL,
	"createdAt" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth"."account" (
	"id" text PRIMARY KEY,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth"."passkey" (
	"id" text PRIMARY KEY,
	"name" text,
	"public_key" text NOT NULL,
	"user_id" text NOT NULL,
	"credential_id" text NOT NULL,
	"counter" integer NOT NULL,
	"device_type" text NOT NULL,
	"backed_up" boolean NOT NULL,
	"transports" text,
	"created_at" timestamp with time zone,
	"aaguid" text
);
--> statement-breakpoint
CREATE TABLE "auth"."session" (
	"id" text PRIMARY KEY,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL UNIQUE,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth"."user" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth"."verification" (
	"id" text PRIMARY KEY,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "BlockedDate_date_key" ON "BlockedDate" ("date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "BlockedDate_date_idx" ON "BlockedDate" ("date");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "GiftCard_giftId_key" ON "GiftCard" ("giftId");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "GiftCard_paymentDate_idx" ON "GiftCard" ("paymentDate");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "Menu_type_key" ON "Menu" ("type");--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "auth"."account" ("user_id");--> statement-breakpoint
CREATE INDEX "passkey_userId_idx" ON "auth"."passkey" ("user_id");--> statement-breakpoint
CREATE INDEX "passkey_credentialID_idx" ON "auth"."passkey" ("credential_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "auth"."session" ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "auth"."verification" ("identifier");--> statement-breakpoint
ALTER TABLE "auth"."account" ADD CONSTRAINT "account_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth"."passkey" ADD CONSTRAINT "passkey_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth"."session" ADD CONSTRAINT "session_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE CASCADE;--> statement-breakpoint
-- The backoffice accounts of the previous server keep their identity: each
-- becomes a Better Auth user with its Google account linked. The old "User"
-- and "session" tables are left in place, unused.
DO $$ BEGIN
	IF to_regclass('public."User"') IS NOT NULL THEN
		INSERT INTO "auth"."user" ("id", "name", "email", "email_verified", "image", "created_at", "updated_at")
		SELECT "id", "displayName", lower("email"), true, "picture", "createdAt", "updatedAt" FROM public."User"
		ON CONFLICT DO NOTHING;
		INSERT INTO "auth"."account" ("id", "account_id", "provider_id", "user_id", "created_at", "updated_at")
		SELECT gen_random_uuid()::text, "googleId", 'google', "id", "createdAt", "updatedAt" FROM public."User"
		WHERE EXISTS (SELECT 1 FROM "auth"."user" WHERE "auth"."user"."id" = public."User"."id");
	END IF;
END $$;
