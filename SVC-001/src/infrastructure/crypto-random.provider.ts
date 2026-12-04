import crypto from 'crypto';

/**
 * C4: CryptoRandomProvider / C3: Security & Crypto Utilities.
 * Provides cryptographically secure random bytes, secret hashing, and constant-time comparison.
 */
export class CryptoRandomProvider {
  nextBytes(length: number): Buffer {
    return crypto.randomBytes(length);
  }

  generateSecureRandomCode(length: number, charset: string): string {
    const bytes = this.nextBytes(length);
    const chars: string[] = [];
    for (let i = 0; i < length; i += 1) {
      chars.push(charset[bytes[i] % charset.length]);
    }
    return chars.join('');
  }

  hashSecret(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  compareHashSecurely(value: string, expectedHash: string): boolean {
    const candidateHash = this.hashSecret(value);
    const a = Buffer.from(candidateHash, 'utf8');
    const b = Buffer.from(expectedHash, 'utf8');
    if (a.length !== b.length) {
      return false;
    }
    return crypto.timingSafeEqual(a, b);
  }
}
