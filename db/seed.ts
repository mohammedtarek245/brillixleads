/**
 * Seeds a database with the two rows the app cannot start without: the
 * scoring settings, and one user to sign in as.
 *
 *   npm run db:seed          # settings + admin user
 *   npm run db:seed:user     # the user only, safe to re-run
 *
 * No sample leads. An empty Brillix shows its empty states, which is the
 * honest thing for a CRM to do before the first scrape.
 *
 * The password is read from SEED_ADMIN_PASSWORD and hashed with scrypt
 * before it goes anywhere near the database; no plaintext is ever written
 * or printed. Re-running with a different password updates the hash, which
 * is also how you reset it.
 */

import "dotenv/config";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { DEFAULT_SETTINGS } from "../lib/constants";
import { hashPassword, passwordProblem } from "../lib/auth/password";
import * as s from "./schema";

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) {
  console.error(
    "Set DIRECT_URL (Supabase session pooler or direct connection) first.",
  );
  process.exit(1);
}

const userOnly = process.argv.includes("--user-only");
const DEFAULT_PASSWORD = "admin";
const username = (process.env.SEED_ADMIN_USERNAME ?? "admin")
  .trim()
  .toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD ?? DEFAULT_PASSWORD;
const isDefault = password === DEFAULT_PASSWORD;

const sql = postgres(url, { prepare: false, max: 1 });
const db = drizzle(sql, { schema: s });

async function main() {
  if (!userOnly) {
    const existing = await db.select().from(s.settings).limit(1);
    if (existing.length === 0) {
      await db.insert(s.settings).values({
        id: 1,
        targetSpecialties: DEFAULT_SETTINGS.targetSpecialties,
        nearbySpecialties: DEFAULT_SETTINGS.nearbySpecialties,
        targetStates: DEFAULT_SETTINGS.targetStates,
        points: DEFAULT_SETTINGS.points,
        tavilyMonthlyCap: DEFAULT_SETTINGS.tavilyMonthlyCap,
        disqualifyingTaxonomies: DEFAULT_SETTINGS.disqualifyingTaxonomies,
      });
      console.log("settings: created with the defaults from the spec");
    } else {
      console.log("settings: already set, left alone");
    }
  }

  // Only block a weak password when it is not the documented default — the
  // default exists so a local database works the moment it is created.
  if (!isDefault) {
    const problem = passwordProblem(password);
    if (problem) {
      console.error(`SEED_ADMIN_PASSWORD rejected: ${problem}`);
      process.exit(1);
    }
  }

  const passwordHash = await hashPassword(password);

  const [existing] = await db
    .select({ id: s.users.id })
    .from(s.users)
    .where(eq(s.users.username, username))
    .limit(1);

  if (existing) {
    await db
      .update(s.users)
      .set({ passwordHash, role: "admin", mustChangePassword: isDefault })
      .where(eq(s.users.id, existing.id));
    console.log(`user: "${username}" password reset`);
  } else {
    await db.insert(s.users).values({
      username,
      passwordHash,
      role: "admin",
      mustChangePassword: isDefault,
    });
    console.log(`user: "${username}" created as admin`);
  }

  if (isDefault) {
    console.log(
      [
        "",
        "  ⚠  This account uses the default password.",
        "",
        "     Fine on your laptop. On a public URL it means anyone who finds",
        "     the address can read every lead. Before you point a domain at",
        "     this, set SEED_ADMIN_PASSWORD and run:",
        "",
        "       npm run db:seed:user",
        "",
      ].join("\n"),
    );
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => sql.end());
