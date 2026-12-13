import crypto from 'node:crypto';

const CIPHER_PREFIX = 'enc:v1:';
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;

function deriveKey(rawKey) {
  return crypto.createHash('sha256').update(rawKey, 'utf8').digest();
}

export function isEncryptedValue(value) {
  return typeof value === 'string' && value.startsWith(CIPHER_PREFIX);
}

export function encryptSecret(plaintext, encryptionKey) {
  if (!plaintext || typeof plaintext !== 'string') {
    return '';
  }
  if (!encryptionKey || isEncryptedValue(plaintext)) {
    return plaintext;
  }

  const key = deriveKey(encryptionKey);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${CIPHER_PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(storedValue, encryptionKey) {
  if (!storedValue || typeof storedValue !== 'string') {
    return '';
  }
  if (!isEncryptedValue(storedValue)) {
    return storedValue;
  }
  if (!encryptionKey) {
    throw new Error('MONITOR_ENCRYPTION_KEY is required to decrypt stored monitor secrets');
  }

  const parts = storedValue.slice(CIPHER_PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted secret payload');
  }

  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveKey(encryptionKey);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
