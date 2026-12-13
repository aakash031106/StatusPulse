export function evaluateResponse(outcome, monitorConfig) {
  if (!outcome.ok) {
    return {
      ok: false,
      statusCode: outcome.statusCode ?? null,
      errorType: outcome.errorType || 'CONNECTION_ERROR',
      errorMessage: outcome.errorMessage || 'Network request failed',
    };
  }

  const statusCode = outcome.statusCode;
  const min = monitorConfig?.expectedStatus?.min ?? 200;
  const max = monitorConfig?.expectedStatus?.max ?? 299;

  if (typeof statusCode !== 'number' || statusCode < min || statusCode > max) {
    return {
      ok: false,
      statusCode: statusCode ?? null,
      errorType: 'HTTP_ERROR',
      errorMessage: `Expected status ${min}-${max}, received ${statusCode ?? 'none'}`,
    };
  }

  const assertContains = monitorConfig?.assertContains;
  if (typeof assertContains === 'string' && assertContains.length > 0) {
    const bodyText = typeof outcome.bodyText === 'string' ? outcome.bodyText : '';
    if (!bodyText.includes(assertContains)) {
      return {
        ok: false,
        statusCode,
        errorType: 'RESPONSE_MISMATCH',
        errorMessage: 'Response body did not contain expected assertion text',
      };
    }
  }

  return {
    ok: true,
    statusCode,
    errorType: null,
    errorMessage: null,
  };
}
