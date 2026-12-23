CREATE TYPE "public"."imported_streak_status" AS ENUM('alive', 'dead', 'dropped', 'on_pause', 'unknown');--> statement-breakpoint
CREATE TABLE "imported_streak" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "imported_streak_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"category" text NOT NULL,
	"playerName" text NOT NULL,
	"profileUrl" text NOT NULL,
	"userId" text,
	"length" integer NOT NULL,
	"status" "imported_streak_status" NOT NULL,
	"videoUrl" text
);
--> statement-breakpoint
ALTER TABLE "imported_streak" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "imported_streak" ADD CONSTRAINT "imported_streak_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "imported_streak_category_index" ON "imported_streak" USING btree ("category");--> statement-breakpoint
CREATE INDEX "imported_streak_userId_index" ON "imported_streak" USING btree ("userId");