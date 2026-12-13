import { describe, expect, it } from 'vitest';
import { isAllowedIp } from '../../src/domain/ipClassify.js';

describe('ipClassify domain rules', () => {
  it.each([
    ['8.8.8.8', false, true],
    ['1.1.1.1', false, true],
    ['2606:4700:4700::1111', false, true],
    ['127.0.0.1', false, false],
    ['10.0.0.1', false, false],
    ['172.16.0.1', false, false],
    ['192.168.1.10', false, false],
    ['169.254.169.254', false, false],
    ['100.64.0.1', false, false],
    ['0.0.0.0', false, false],
    ['224.0.0.1', false, false],
    ['255.255.255.255', false, false],
    ['::1', false, false],
    ['fe80::1', false, false],
    ['fc00::1', false, false],
    ['fd00:ec2::254', false, false],
    ['::ffff:127.0.0.1', false, false],
    ['::ffff:192.168.0.1', false, false],
    ['not-an-ip', false, false],
  ])('isAllowedIp(%s, allowPrivate=%s) -> %s', (ip, allowPrivate, expected) => {
    expect(isAllowedIp(ip, { allowPrivateTargets: allowPrivate }).allowed).toBe(expected);
  });

  it('allows private/loopback when allowPrivateTargets=true, but still blocks metadata', () => {
    expect(isAllowedIp('127.0.0.1', { allowPrivateTargets: true }).allowed).toBe(true);
    expect(isAllowedIp('10.1.2.3', { allowPrivateTargets: true }).allowed).toBe(true);
    expect(isAllowedIp('::1', { allowPrivateTargets: true }).allowed).toBe(true);
    expect(isAllowedIp('169.254.169.254', { allowPrivateTargets: true }).allowed).toBe(false);
    expect(isAllowedIp('fd00:ec2::254', { allowPrivateTargets: true }).allowed).toBe(false);
  });
});
