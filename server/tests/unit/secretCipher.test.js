import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, isEncryptedValue } from '../../src/utils/secretCipher.js';

describe('secretCipher AES-256-GCM encryption at rest', () => {
  const key = 'encryption-key-must-be-at-least-32-characters-long';

  it('encrypts and decrypts monitor secrets transparently', () => {
    const plain = 'Bearer super-secret-api-token';
    const encrypted = encryptSecret(plain, key);

    expect(isEncryptedValue(encrypted)).toBe(true);
    expect(encrypted).not.toContain('super-secret-api-token');
    expect(decryptSecret(encrypted, key)).toBe(plain);

    // Idempotent if already encrypted
    expect(encryptSecret(encrypted, key)).toBe(encrypted);
  });

  it('leaves legacy plaintext untouched when key is unset and fails decryption with wrong key', () => {
    expect(encryptSecret('plain', undefined)).toBe('plain');
    expect(decryptSecret('plain', key)).toBe('plain');

    const encrypted = encryptSecret('secret', key);
    expect(() => decryptSecret(encrypted, 'wrong-key-at-least-32-characters-long')).toThrow();
    expect(() => decryptSecret(encrypted, undefined)).toThrow(/MONITOR_ENCRYPTION_KEY/);
  });
});
