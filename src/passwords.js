// Passwords are stored as salted scrypt hashes. The cost settings are saved with each hash, so they can be raised later
// without locking anyone out.
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const COST = { N: 2 ** 15, r: 8, p: 3 }; // One of OWASP's recommended settings; uses 32 MB per hash.
const KEY_LENGTH = 32;

const derive = (password, salt, { N, r, p }) =>
  scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, { N, r, p, maxmem: 256 * N * r });

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64"), key.toString("base64")].join("$");
}

// With no stored hash (no such account) it does the same work and returns false, so the time an answer takes doesn't
// show whether an account exists.
export async function verifyPassword(password, stored) {
  const [, N, r, p, salt, key] = (stored ?? (await placeholder())).split("$");
  const actual = await derive(password, Buffer.from(salt, "base64"), { N: Number(N), r: Number(r), p: Number(p) });
  return timingSafeEqual(actual, Buffer.from(key, "base64")) && stored !== undefined;
}

let placeholderHash;
const placeholder = () => (placeholderHash ??= hashPassword(randomBytes(16).toString("hex")));
