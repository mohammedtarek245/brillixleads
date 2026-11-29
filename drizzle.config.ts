import { defineConfig } from "drizzle-kit";

/**
 * Migrations run against a direct connection, never the transaction pooler:
 * DDL and advisory locks need a session that stays put. DIRECT_URL is the
 * Supabase "Session pooler" or "Direct connection" string; DATABASE_URL is
 * the transaction pooler the app uses at runtime.
 */
export default defineConfig({
  schema: "./db/schema.ts",
  out: "./db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
  strict: true,
  verbose: true,
});
