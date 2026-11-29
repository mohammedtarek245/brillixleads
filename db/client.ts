import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * One Postgres client per process, created on first query rather than on
 * import.
 *
 * Laziness matters: `next build` loads every module to collect route config,
 * and a client built at import time would make the build demand a database
 * it has no reason to touch. Nothing here connects until a query runs.
 *
 * `prepare: false` is required — Supabase's shared pooler in transaction
 * mode does not support prepared statements, and without it every query
 * fails once the app is on Vercel. `max: 1` is the serverless default: each
 * function holds a single connection rather than a pool it cannot reuse.
 */

type Db = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  brillixSql?: ReturnType<typeof postgres>;
  brillixDb?: Db;
};

function connect(): Db {
  if (globalForDb.brillixDb) return globalForDb.brillixDb;

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local and point " +
        "it at Postgres — `docker compose up` locally, or the Supabase " +
        "transaction pooler in production.",
    );
  }

  const sql =
    globalForDb.brillixSql ??
    postgres(url, {
      prepare: false,
      max: process.env.NODE_ENV === "production" ? 1 : 5,
      idle_timeout: 20,
      connect_timeout: 15,
    });

  const instance = drizzle(sql, { schema });

  // Cached in dev so hot reload does not open a connection on every save;
  // in production the module is loaded once anyway.
  if (process.env.NODE_ENV !== "production") {
    globalForDb.brillixSql = sql;
    globalForDb.brillixDb = instance;
  }
  return instance;
}

/** Looks and behaves like the Drizzle instance; connects on first use. */
export const db = new Proxy({} as Db, {
  get(_target, property, receiver) {
    const live = connect() as unknown as Record<string | symbol, unknown>;
    const value = Reflect.get(live, property, receiver);
    return typeof value === "function" ? value.bind(live) : value;
  },
});

export { schema };
