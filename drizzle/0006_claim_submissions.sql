ALTER TABLE "submission" ADD COLUMN "claimerId" text;--> statement-breakpoint
ALTER TABLE "submission" ADD COLUMN "claimedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "submission" ADD CONSTRAINT "submission_claimerId_user_id_fk" FOREIGN KEY ("claimerId") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;