import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/** Driver-agnostic so that the tests can use an in-memory database. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

function createDatabase(url: string): Database {
  const client = postgres(url, {
    // Old versions of the Supabase transaction pooler hang on pipelined queries.
    max_pipeline: 1,

    // The Supabase transaction pooler does not support prepared statements.
    prepare: false,

    // We do not use custom types, and looking them up breaks the first query on the local database.
    fetch_types: false,
  });
  return drizzle(client, { schema });
}

// Reuse the connection pool when the development server reloads this file.
const globalForDB = globalThis as { db?: Database };

/** Returns undefined if the "DATABASE_URL" environment variable is not set. */
export function getDB(): Database | undefined {
  const url = process.env["DATABASE_URL"];
  if (url === undefined || url === "") {
    return undefined;
  }

  globalForDB.db ??= createDatabase(url);
  return globalForDB.db;
}
