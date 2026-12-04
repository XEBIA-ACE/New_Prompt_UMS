import crypto from 'crypto';

/**
 * C4: PasswordHasher
 * Validates user passwords against stored hashes.
 *
 * TODO: The specification is silent on the concrete password hashing algorithm
 * (e.g., Argon2id, bcrypt, scrypt). This scaffold provides a configurable SHA-256
 * stub with constant-time comparison; replace with the approved algorithm when specified.
 */
export class PasswordHasher {
  async hash(plaintext: string): Promise<string> {
    return crypto.createHash('sha256').update(plaintext).digest('hex');
  }

  async verify(plaintext: string, storedHash: string): Promise<boolean> {
    const candidate = await this.hash(plaintext);
    const a = Buffer.from(candidate, 'utf8');
    const b = Buffer.from(storedHash, 'utf8');
    if (a.length !== b.length) {
      return false;
    }
    return crypto.timingSafeEqual(a, b);
  }
}
