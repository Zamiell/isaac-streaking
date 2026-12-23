import { defineConfig } from "drizzle-kit";
import { loadEnvFile } from "node:process";

if (process.env["DATABASE_URL"] === undefined) {
  try {
    loadEnvFile();
  } catch {
    // The ".env" file is not needed to generate migrations.
  }
}

export default defineConfig({
  dbCredentials: {
    url: process.env["DATABASE_URL"] ?? "",
  },
  dialect: "postgresql",
  out: "./drizzle",
  schema: "./src/db/schema.ts",
});
