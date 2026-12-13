import ipaddr from 'ipaddr.js';

const BLOCKED_ALWAYS_RANGES = new Set([
  'unspecified',
  'broadcast',
  'multicast',
  'linkLocal',
  'carrierGradeNat',
  'reserved',
  'ietfProtocolAssignments',
  'benchmarking',
  'amt',
  'as112',
  'as112v6',
  'deprecated',
  'orchid',
  'orchid2',
  '6to4',
  'teredo',
  'nat64',
  'discard',
]);

const PRIVATE_DEV_RANGES = new Set(['private', 'loopback', 'uniqueLocal']);

const METADATA_IPS = new Set([
  '169.254.169.254',
  '169.254.170.2',
  '100.100.100.200',
  'fd00:ec2::254',
]);

export function normalizeIp(rawIp) {
  if (typeof rawIp !== 'string' || rawIp.trim() === '') {
    return null;
  }
  let cleaned = rawIp.trim();
  if (cleaned.startsWith('[') && cleaned.endsWith(']')) {
    cleaned = cleaned.slice(1, -1);
  }
  // Strip IPv6 zone index if present (e.g. fe80::1%eth0)
  const zoneIdx = cleaned.indexOf('%');
  if (zoneIdx !== -1) {
    cleaned = cleaned.slice(0, zoneIdx);
  }
  if (!ipaddr.isValid(cleaned)) {
    return null;
  }
  let parsed = ipaddr.parse(cleaned);
  if (parsed.kind() === 'ipv6' && parsed.isIPv4MappedAddress()) {
    parsed = parsed.toIPv4Address();
  }
  return parsed;
}

export function classifyIp(rawIp) {
  const parsed = normalizeIp(rawIp);
  if (!parsed) {
    return { valid: false, normalizedIp: null, family: null, range: 'invalid', isMetadata: false };
  }
  const normalizedIp = parsed.toString();
  const range = parsed.range();
  const family = parsed.kind() === 'ipv4' ? 4 : 6;
  const isMetadata = METADATA_IPS.has(normalizedIp.toLowerCase());

  return {
    valid: true,
    normalizedIp,
    family,
    range,
    isMetadata,
  };
}

export function isAllowedIp(rawIp, { allowPrivateTargets = false } = {}) {
  const info = classifyIp(rawIp);
  if (!info.valid) {
    return { allowed: false, ...info, reason: 'Invalid IP address' };
  }
  if (info.isMetadata) {
    return { allowed: false, ...info, reason: 'Cloud metadata IP addresses are forbidden' };
  }
  if (info.range === 'unicast') {
    return { allowed: true, ...info, reason: null };
  }
  if (allowPrivateTargets && PRIVATE_DEV_RANGES.has(info.range)) {
    return { allowed: true, ...info, reason: null };
  }
  if (BLOCKED_ALWAYS_RANGES.has(info.range) || PRIVATE_DEV_RANGES.has(info.range)) {
    return {
      allowed: false,
      ...info,
      reason: `IP range "${info.range}" is blocked by outbound security policy`,
    };
  }
  return {
    allowed: false,
    ...info,
    reason: `IP range "${info.range}" is not permitted`,
  };
}
