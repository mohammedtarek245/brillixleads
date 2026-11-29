import {
  randomBytes,
  scrypt,
  type ScryptOptions,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

/**
 * Password hashing with scrypt from Node's standard library — no dependency
 * to keep patched, and memory-hard enough that a stolen hash is not a
 * password. Stored as `scrypt$<salt>$<key>`, both base64url.
 *
 * Node only: the login action runs in the Node runtime. Middleware never
 * touches a password, only the signed session cookie.
 */

// promisify picks the three-argument overload; name the four-argument one
// so the cost parameter is not silently dropped.
const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
) => Promise<Buffer>;

const N = 16_384; // CPU/memory cost
const KEY_LENGTH = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password.normalize("NFKC"), salt, KEY_LENGTH, {
    N,
  });
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [scheme, saltPart, keyPart] = stored.split("$");
  if (scheme !== "scrypt" || !saltPart || !keyPart) return false;

  const salt = Buffer.from(saltPart, "base64url");
  const key = Buffer.from(keyPart, "base64url");
  const candidate = await scryptAsync(
    password.normalize("NFKC"),
    salt,
    key.length,
    { N },
  );

  // Constant time: a timing difference here leaks the password one byte at
  // a time.
  return key.length === candidate.length && timingSafeEqual(key, candidate);
}

/** Rules kept deliberately mild — this gates one person's own CRM, and a
 *  long passphrase beats a short one with a symbol in it. */
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Use at least 8 characters.";
  if (/^\s|\s$/.test(password)) return "No leading or trailing spaces.";
  return null;
}
