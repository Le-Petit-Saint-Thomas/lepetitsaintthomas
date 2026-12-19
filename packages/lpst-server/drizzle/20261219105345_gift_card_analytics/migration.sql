ALTER TABLE "GiftCard" ADD COLUMN "amount_cents" integer;--> statement-breakpoint
ALTER TABLE "GiftCard" ADD COLUMN "coffret_type" varchar(120);--> statement-breakpoint
ALTER TABLE "GiftCard" ADD COLUMN "status" varchar(32) DEFAULT 'valid' NOT NULL;--> statement-breakpoint
ALTER TABLE "GiftCard" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "GiftCard" ADD COLUMN "used" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "GiftCard" ADD COLUMN "paper_card_done" boolean DEFAULT false NOT NULL;