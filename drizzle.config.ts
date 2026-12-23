import { defineConfig } from "drizzle-kit";
import { loadEnvFile } from "node:process";

if (process.env["DATABASE_URL"] === undefined) {
  try {
    loadEnvFile();
  } catch {
    // The ".env" file is not needed to generate migrations.
  }
}

// Migrations need a direct connection. Neon uses the same hostname for it, without "-pooler".
const url = (process.env["DATABASE_URL"] ?? "").replace("-pooler.", ".");

export default defineConfig({
  dbCredentials: {
    url,
  },
  dialect: "postgresql",
  out: "./drizzle",
  schema: "./src/db/schema.ts",
});
