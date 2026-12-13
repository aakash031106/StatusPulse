import { describe, expect, it } from 'vitest';
import {
  generateWebhookSecret,
  signWebhookPayload,
  verifyWebhookSignature,
} from '../../src/utils/hmac.js';

describe('HMAC webhook signature utilities', () => {
  it('signs and verifies exact raw JSON body', () => {
    const secret = generateWebhookSecret(32);
    const rawBody = JSON.stringify({ event: 'incident.opened', id: '123' });
    const sig = signWebhookPayload(secret, rawBody);

    expect(sig).toMatch(/^[a-f0-9]{64}$/);
    expect(verifyWebhookSignature(secret, rawBody, sig)).toBe(true);
    expect(verifyWebhookSignature(secret, `${rawBody} `, sig)).toBe(false);
    expect(verifyWebhookSignature('wrong-secret', rawBody, sig)).toBe(false);
    expect(verifyWebhookSignature(secret, rawBody, 'invalid')).toBe(false);
  });
});
