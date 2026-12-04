import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const BCRYPT_ROUNDS = 12;
const BCRYPT_PREFIX = '$2a$';

function isBcryptHash(value: string): boolean {
  return value.startsWith(BCRYPT_PREFIX) || value.startsWith('$2b$') || value.startsWith('$2y$');
}

export async function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, BCRYPT_ROUNDS);
}

/**
 * Migration-safe password verification.
 * Supports both bcrypt hashes and legacy plaintext comparison.
 * When a plaintext match is found, caller should re-hash and store.
 */
export async function verifyPassword(
  storedHash: string | null | undefined,
  input: string
): Promise<{ valid: boolean; needsRehash: boolean }> {
  const stored = String(storedHash ?? '').trim();
  const typed = String(input ?? '').trim();

  // An account with no stored credential must never authenticate, and an empty
  // password is never acceptable.
  if (!stored || !typed) return { valid: false, needsRehash: false };

  if (isBcryptHash(stored)) {
    const valid = await bcrypt.compare(typed, stored);
    return { valid, needsRehash: false };
  }

  // Legacy plaintext comparison (migration path), constant-time to avoid
  // leaking the stored value through response timing.
  const storedBuf = Buffer.from(stored, 'utf8');
  const typedBuf = Buffer.from(typed, 'utf8');
  const valid = storedBuf.length === typedBuf.length && crypto.timingSafeEqual(storedBuf, typedBuf);
  return { valid, needsRehash: valid };
}
