import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import {
  authSecret,
  readSession,
  SESSION_COOKIE,
  type SessionPayload,
} from "./session";

/**
 * Server-side session reading. Middleware has already rejected anything with
 * a missing or forged cookie before a page renders, so these are about
 * knowing *who* is here, not about whether to let them in.
 */

export async function currentSession(): Promise<SessionPayload | null> {
  const secret = authSecret();
  if (!secret) return null;
  const jar = await cookies();
  return readSession(jar.get(SESSION_COOKIE)?.value, secret);
}

export interface CurrentUser {
  id: string;
  username: string;
  role: "admin" | "member";
  mustChangePassword: boolean;
}

/** The session the page can trust, re-checked against the database so a
 *  deleted user's cookie stops working immediately rather than in 7 days. */
export async function currentUser(): Promise<CurrentUser | null> {
  const session = await currentSession();
  if (!session) return null;

  const [row] = await db
    .select({
      id: users.id,
      username: users.username,
      role: users.role,
      mustChangePassword: users.mustChangePassword,
    })
    .from(users)
    .where(eq(users.id, session.sub))
    .limit(1);

  return row ?? null;
}

export async function requireUser(): Promise<CurrentUser> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}
