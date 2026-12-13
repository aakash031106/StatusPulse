import { describe, expect, it } from 'vitest';
import { validateTargetUrl } from '../../src/domain/urlPolicy.js';

describe('urlPolicy domain rules', () => {
  it('accepts valid public HTTP and HTTPS URLs', () => {
    expect(validateTargetUrl('https://api.example.com/health').valid).toBe(true);
    expect(validateTargetUrl('http://example.org:8080/ping').valid).toBe(true);
  });

  it.each([
    ['ftp://example.com/file', 'non-http protocol'],
    ['file:///etc/passwd', 'file protocol'],
    ['javascript:alert(1)', 'javascript protocol'],
    ['https://user:pass@example.com/', 'embedded credentials'],
    ['http://localhost:3000/health', 'localhost'],
    ['http://api.localhost/health', 'sub.localhost'],
    ['http://127.0.0.1:5000/health', 'loopback IP'],
    ['http://10.0.0.5/internal', 'private IP'],
    ['http://169.254.169.254/latest/meta-data', 'metadata IP'],
    ['http://metadata.google.internal/computeMetadata/v1/', 'metadata hostname'],
    ['http://[::1]:8080/', 'IPv6 loopback'],
    ['http://invalid..hostname/', 'invalid hostname'],
    ['not a url', 'malformed URL'],
  ])('rejects %s (%s)', (url) => {
    expect(validateTargetUrl(url, { allowPrivateTargets: false }).valid).toBe(false);
  });

  it('allows localhost in explicit dev private-target mode while still rejecting metadata', () => {
    expect(validateTargetUrl('http://localhost:5000/api/demo/healthy', { allowPrivateTargets: true }).valid).toBe(true);
    expect(validateTargetUrl('http://metadata.google.internal/', { allowPrivateTargets: true }).valid).toBe(false);
  });
});
