export function sanitizeErrorMessage(rawMessage) {
  if (!rawMessage || typeof rawMessage !== 'string') {
    return 'Request failed';
  }
  const stripped = rawMessage
    .replace(/https?:\/\/[^\s/@]+@/gi, 'https://[REDACTED]@')
    .replace(/(authorization|bearer)\s+[^\s]+/gi, '$1 [REDACTED]')
    .trim();
  return stripped.slice(0, 300) || 'Request failed';
}

export function classifyNetworkError(err) {
  if (!err) {
    return { errorType: 'CONNECTION_ERROR', errorMessage: 'Unknown network error' };
  }

  if (err.ssrfCode === 'SSRF_BLOCKED_DNS') {
    return {
      errorType: 'DNS_ERROR',
      errorMessage: sanitizeErrorMessage(err.message || 'Target resolved to blocked IP'),
    };
  }
  if (err.ssrfCode === 'REDIRECT_BLOCKED' || err.ssrfCode === 'RESPONSE_TOO_LARGE') {
    return {
      errorType: 'INVALID_RESPONSE',
      errorMessage: sanitizeErrorMessage(err.message),
    };
  }

  const code = String(err.code || '').toUpperCase();
  const message = String(err.message || '');

  if (
    code === 'ECONNABORTED' ||
    code === 'ETIMEDOUT' ||
    code === 'ERR_CANCELED' ||
    err.name === 'AbortError' ||
    /timeout/i.test(message)
  ) {
    return { errorType: 'TIMEOUT', errorMessage: 'Request timed out' };
  }

  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'ENODATA' || code === 'ESERVFAIL') {
    return {
      errorType: 'DNS_ERROR',
      errorMessage: sanitizeErrorMessage(`DNS lookup failed (${code})`),
    };
  }

  if (
    code.startsWith('CERT_') ||
    code.startsWith('ERR_TLS_') ||
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    code === 'ERR_SSL_WRONG_VERSION_NUMBER' ||
    /certificate|tls|ssl/i.test(message)
  ) {
    return {
      errorType: 'TLS_ERROR',
      errorMessage: sanitizeErrorMessage(message || `TLS error (${code})`),
    };
  }

  if (
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'EHOSTUNREACH' ||
    code === 'ENETUNREACH' ||
    code === 'EPIPE' ||
    code === 'ERR_SOCKET_CLOSED'
  ) {
    return {
      errorType: 'CONNECTION_ERROR',
      errorMessage: sanitizeErrorMessage(`Connection failed (${code})`),
    };
  }

  if (code === 'ERR_FR_TOO_MANY_REDIRECTS' || code === 'ERR_INVALID_PROTOCOL') {
    return {
      errorType: 'INVALID_RESPONSE',
      errorMessage: sanitizeErrorMessage(message),
    };
  }

  return {
    errorType: 'CONNECTION_ERROR',
    errorMessage: sanitizeErrorMessage(message),
  };
}
