import { isAllowedIp, normalizeIp } from './ipClassify.js';

const LOCALHOST_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
]);

const METADATA_HOSTNAMES = new Set([
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

function isValidDomainLabel(label) {
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label);
}

export function isValidHostname(hostname) {
  if (typeof hostname !== 'string' || hostname.length === 0 || hostname.length > 253) {
    return false;
  }
  const bare = hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
  if (normalizeIp(bare)) {
    return true;
  }
  if (hostname.endsWith('.')) {
    return false;
  }
  const labels = hostname.split('.');
  return labels.every(isValidDomainLabel);
}

function hasWhitespaceOrControlChars(str) {
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) {
      return true;
    }
  }
  return /\s/.test(str);
}

export function validateTargetUrl(rawUrl, { allowPrivateTargets = false } = {}) {
  if (typeof rawUrl !== 'string' || rawUrl.trim() === '') {
    return { valid: false, reason: 'URL is required' };
  }
  const trimmed = rawUrl.trim();
  if (hasWhitespaceOrControlChars(trimmed)) {
    return { valid: false, reason: 'URL contains invalid whitespace or control characters' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Malformed URL' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only http and https protocols are allowed' };
  }

  if (parsed.username !== '' || parsed.password !== '') {
    return { valid: false, reason: 'URLs with embedded credentials are not allowed' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || !isValidHostname(hostname)) {
    return { valid: false, reason: 'Invalid hostname' };
  }

  if (parsed.port !== '') {
    const portNum = Number(parsed.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return { valid: false, reason: 'Invalid port number' };
    }
  }

  if (METADATA_HOSTNAMES.has(hostname) || hostname.endsWith('.internal')) {
    return { valid: false, reason: 'Cloud metadata and internal hostnames are not allowed' };
  }

  const isLocalName =
    LOCALHOST_HOSTNAMES.has(hostname) || hostname.endsWith('.localhost');

  if (isLocalName && !allowPrivateTargets) {
    return { valid: false, reason: 'Localhost targets are not allowed' };
  }

  const bareHost =
    hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
  const ipCheck = isAllowedIp(bareHost, { allowPrivateTargets });
  if (normalizeIp(bareHost) && !ipCheck.allowed) {
    return { valid: false, reason: ipCheck.reason };
  }

  const effectivePort = parsed.port
    ? Number(parsed.port)
    : parsed.protocol === 'https:'
      ? 443
      : 80;

  return {
    valid: true,
    url: parsed.toString(),
    protocol: parsed.protocol,
    hostname: bareHost,
    port: effectivePort,
    reason: null,
  };
}
