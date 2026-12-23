ALTER TABLE "submission" ADD COLUMN "length" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "submission" ADD COLUMN "channelUrl" text;--> statement-breakpoint
ALTER TABLE "submission" ADD COLUMN "clipUrl" text;--> statement-breakpoint
ALTER TABLE "submission" ADD COLUMN "comment" text;--> statement-breakpoint
-- Old submissions listed every win instead of having a total.
UPDATE "submission" SET "length" = (
  SELECT count(*) FROM "run"
  INNER JOIN "submission" AS "previous" ON "previous"."id" = "run"."submissionId"
  WHERE "previous"."id" = "submission"."id"
    OR (
      "previous"."streakId" = "submission"."streakId"
      AND "previous"."id" < "submission"."id"
      AND "previous"."status" = 'approved'
    )
);
