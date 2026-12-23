ALTER TABLE "imported_streak" ADD COLUMN "editorId" text;--> statement-breakpoint
ALTER TABLE "imported_streak" ADD COLUMN "editedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "imported_streak" ADD CONSTRAINT "imported_streak_editorId_user_id_fk" FOREIGN KEY ("editorId") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;