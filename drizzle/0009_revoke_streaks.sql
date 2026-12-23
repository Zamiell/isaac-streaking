ALTER TABLE "streak" ADD COLUMN "revokedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "streak" ADD COLUMN "revokerId" text;--> statement-breakpoint
ALTER TABLE "streak" ADD COLUMN "revokeNote" text;--> statement-breakpoint
ALTER TABLE "streak" ADD CONSTRAINT "streak_revokerId_user_id_fk" FOREIGN KEY ("revokerId") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;