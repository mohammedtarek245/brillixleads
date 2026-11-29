"use server";

import { eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { verifyPassword } from "@/lib/auth/password";
import {
  authSecret,
  cookieOptions,
  expiryFromNow,
  SESSION_COOKIE,
  signSession,
} from "@/lib/auth/session";

export interface LoginState {
  error: string | null;
}

/**
 * One deliberate choice: every failure returns the same sentence. Telling
 * the caller whether the username exists hands an attacker half the answer.
 */
const GENERIC = "That username and password do not match.";

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const username = String(formData.get("username") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/");

  if (!username || !password) return { error: GENERIC };

  const secret = authSecret();
  if (!secret) {
    return {
      error:
        "AUTH_SECRET is not set on the server, so sessions cannot be signed.",
    };
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  if (!user) {
    // Spend the same time as a real verification would, so a missing user
    // is not detectable by how fast the answer comes back.
    await verifyPassword(password, `scrypt$${"a".repeat(22)}$${"b".repeat(86)}`);
    return { error: GENERIC };
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) return { error: GENERIC };

  await db
    .update(users)
    .set({ lastLoginAt: sql`now()` })
    .where(eq(users.id, user.id));

  const token = await signSession(
    {
      sub: user.id,
      username: user.username,
      role: user.role,
      exp: expiryFromNow(),
    },
    secret,
  );

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, cookieOptions);

  // Only ever bounce to a path on this site.
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logoutAction() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}
