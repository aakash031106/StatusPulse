import { describe, expect, it } from 'vitest';
import { evaluateResponse } from '../../src/domain/evaluateResponse.js';
import { classifyNetworkError } from '../../src/domain/errorClassify.js';

describe('evaluateResponse & errorClassify', () => {
  it('passes when status matches expected range and assertion', () => {
    const res = evaluateResponse(
      { ok: true, statusCode: 200, bodyText: '{"status":"ok"}' },
      { expectedStatus: { min: 200, max: 299 }, assertContains: '"ok"' }
    );
    expect(res.ok).toBe(true);
    expect(res.errorType).toBeNull();
  });

  it('fails with HTTP_ERROR on unexpected status', () => {
    const res = evaluateResponse(
      { ok: true, statusCode: 503, bodyText: 'down' },
      { expectedStatus: { min: 200, max: 299 } }
    );
    expect(res.ok).toBe(false);
    expect(res.errorType).toBe('HTTP_ERROR');
  });

  it('fails with RESPONSE_MISMATCH when assertion text is missing', () => {
    const res = evaluateResponse(
      { ok: true, statusCode: 200, bodyText: '{"status":"degraded"}' },
      { expectedStatus: { min: 200, max: 299 }, assertContains: '"status":"ok"' }
    );
    expect(res.ok).toBe(false);
    expect(res.errorType).toBe('RESPONSE_MISMATCH');
  });

  it('classifies network errors accurately without leaking secrets', () => {
    expect(classifyNetworkError({ code: 'ENOTFOUND', message: 'fail' }).errorType).toBe('DNS_ERROR');
    expect(classifyNetworkError({ code: 'ECONNABORTED', message: 'timeout' }).errorType).toBe('TIMEOUT');
    expect(classifyNetworkError({ code: 'ECONNREFUSED', message: 'refused' }).errorType).toBe('CONNECTION_ERROR');
    expect(classifyNetworkError({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT', message: 'self signed' }).errorType).toBe('TLS_ERROR');

    const sanitized = classifyNetworkError({
      code: 'ECONNREFUSED',
      message: 'connect https://admin:supersecret@example.com failed',
    });
    expect(sanitized.errorMessage).not.toContain('supersecret');
  });
});
