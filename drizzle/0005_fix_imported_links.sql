-- These links were corrected in the spreadsheet after the import.
UPDATE "imported_streak" SET "profileUrl" = 'https://www.youtube.com/@Po4ti' WHERE "category" = 'lost' AND "playerName" = 'Po4ti';--> statement-breakpoint
UPDATE "imported_streak" SET "videoUrl" = null WHERE "category" = 'eden' AND "playerName" = 'Fitzooouu';
