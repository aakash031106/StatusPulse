import dns from 'node:dns';
import { isAllowedIp, normalizeIp } from '../domain/ipClassify.js';

export async function resolveAndValidateHost(
  hostname,
  { allowPrivateTargets = false, dnsLookup = dns.promises.lookup } = {}
) {
  const normalizedLiteral = normalizeIp(hostname);
  if (normalizedLiteral) {
    const check = isAllowedIp(normalizedLiteral.toString(), { allowPrivateTargets });
    if (!check.allowed) {
      const err = new Error(check.reason || 'Target IP address is blocked');
      err.ssrfCode = 'SSRF_BLOCKED_DNS';
      throw err;
    }
    return {
      hostname,
      addresses: [{ address: check.normalizedIp, family: check.family }],
    };
  }

  let records;
  try {
    records = await dnsLookup(hostname, { all: true, verbatim: true });
  } catch (err) {
    const dnsErr = new Error(`DNS resolution failed for host: ${err.code || err.message}`);
    dnsErr.code = err.code || 'ENOTFOUND';
    throw dnsErr;
  }

  if (!Array.isArray(records) || records.length === 0) {
    const emptyErr = new Error('DNS resolution returned no addresses');
    emptyErr.code = 'ENOTFOUND';
    throw emptyErr;
  }

  const validated = [];
  for (const record of records) {
    const check = isAllowedIp(record.address, { allowPrivateTargets });
    if (!check.allowed) {
      const err = new Error(check.reason || 'Resolved IP address is blocked');
      err.ssrfCode = 'SSRF_BLOCKED_DNS';
      throw err;
    }
    validated.push({ address: check.normalizedIp, family: check.family });
  }

  return { hostname, addresses: validated };
}

export function createPinnedLookup(expectedHostname, validatedAddresses) {
  const primary = validatedAddresses[0];
  return function pinnedLookup(hostname, options, callback) {
    let cb = callback;
    let opts = options;
    if (typeof options === 'function') {
      cb = options;
      opts = {};
    }

    if (!hostname || hostname.toLowerCase() !== expectedHostname.toLowerCase()) {
      const err = new Error('Unexpected hostname during pinned socket lookup');
      err.ssrfCode = 'SSRF_BLOCKED_DNS';
      return cb(err);
    }

    if (opts && opts.all) {
      return cb(null, validatedAddresses);
    }
    return cb(null, primary.address, primary.family);
  };
}
