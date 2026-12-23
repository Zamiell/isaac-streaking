-- "lost" used to mean Tainted Lost. It is now the category for The Lost.
UPDATE "streak" SET "category" = 'tainted-lost' WHERE "category" = 'lost';--> statement-breakpoint
UPDATE "imported_streak" SET "category" = 'tainted-lost' WHERE "category" = 'lost';
