import crypto from 'node:crypto';

export function generateWebhookSecret(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generateEventId() {
  return crypto.randomUUID();
}

export function signWebhookPayload(secret, rawBody) {
  return crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

export function verifyWebhookSignature(secret, rawBody, signatureHex) {
  if (typeof signatureHex !== 'string' || !/^[a-f0-9]{64}$/i.test(signatureHex)) {
    return false;
  }
  const expected = signWebhookPayload(secret, rawBody);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signatureHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
