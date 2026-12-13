import http from 'node:http';
import https from 'node:https';
import { performance } from 'node:perf_hooks';
import axios from 'axios';
import { validateTargetUrl } from '../domain/urlPolicy.js';
import { classifyNetworkError } from '../domain/errorClassify.js';
import { createPinnedLookup, resolveAndValidateHost } from './safeLookup.js';

const DEFAULT_MAX_RESPONSE_BYTES = 1024 * 1024; // 1 MB
const ASSERTION_TEXT_SLICE_BYTES = 64 * 1024; // 64 KB decoded text for assertions

export async function safeHttpRequest(
  {
    url,
    method = 'GET',
    headers = [],
    body = '',
    timeoutMs = 10000,
    maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES,
    rejectRedirects = true,
  },
  { allowPrivateTargets = false, dnsLookup } = {}
) {
  const startedAt = performance.now();

  const urlValidation = validateTargetUrl(url, { allowPrivateTargets });
  if (!urlValidation.valid) {
    return {
      ok: false,
      statusCode: null,
      latencyMs: Math.round(performance.now() - startedAt),
      bodyText: '',
      errorType: 'INVALID_RESPONSE',
      errorMessage: urlValidation.reason,
    };
  }

  let resolved;
  try {
    resolved = await resolveAndValidateHost(urlValidation.hostname, {
      allowPrivateTargets,
      dnsLookup,
    });
  } catch (err) {
    const classified = classifyNetworkError(err);
    return {
      ok: false,
      statusCode: null,
      latencyMs: Math.round(performance.now() - startedAt),
      bodyText: '',
      ...classified,
    };
  }

  const pinnedLookup = createPinnedLookup(urlValidation.hostname, resolved.addresses);
  const agentOptions = {
    keepAlive: false,
    lookup: pinnedLookup,
  };
  const httpAgent = new http.Agent(agentOptions);
  const httpsAgent = new https.Agent({
    ...agentOptions,
    servername: urlValidation.hostname,
  });

  const headerMap = {};
  for (const h of headers) {
    if (h && typeof h.key === 'string' && h.key.trim() !== '') {
      headerMap[h.key.trim()] = String(h.value ?? '');
    }
  }
  if (!headerMap['User-Agent'] && !headerMap['user-agent']) {
    headerMap['User-Agent'] = 'StatusPulse-Monitor/1.0';
  }

  const controller = new AbortController();
  const hardTimer = setTimeout(() => {
    controller.abort();
  }, timeoutMs + 250);

  try {
    const response = await axios.request({
      url: urlValidation.url,
      method,
      headers: headerMap,
      data: method === 'POST' && body ? body : undefined,
      timeout: timeoutMs,
      signal: controller.signal,
      maxRedirects: 0,
      proxy: false,
      httpAgent,
      httpsAgent,
      responseType: 'arraybuffer',
      maxContentLength: maxResponseBytes,
      maxBodyLength: maxResponseBytes,
      validateStatus: () => true,
    });

    const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));

    if (rejectRedirects && response.status >= 300 && response.status < 400) {
      return {
        ok: false,
        statusCode: response.status,
        latencyMs,
        bodyText: '',
        errorType: 'INVALID_RESPONSE',
        errorMessage: `Redirects are disabled (received HTTP ${response.status})`,
      };
    }

    let bodyText = '';
    if (response.data && Buffer.isBuffer(response.data)) {
      bodyText = response.data
        .subarray(0, ASSERTION_TEXT_SLICE_BYTES)
        .toString('utf8');
    } else if (response.data instanceof ArrayBuffer || ArrayBuffer.isView(response.data)) {
      bodyText = Buffer.from(response.data)
        .subarray(0, ASSERTION_TEXT_SLICE_BYTES)
        .toString('utf8');
    }

    return {
      ok: true,
      statusCode: response.status,
      latencyMs,
      bodyText,
      errorType: null,
      errorMessage: null,
    };
  } catch (err) {
    const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));
    if (err.code === 'ERR_BAD_RESPONSE' || /maxContentLength/i.test(String(err.message))) {
      return {
        ok: false,
        statusCode: null,
        latencyMs,
        bodyText: '',
        errorType: 'INVALID_RESPONSE',
        errorMessage: 'Response exceeded maximum allowed size',
      };
    }
    const classified = classifyNetworkError(err);
    return {
      ok: false,
      statusCode: null,
      latencyMs,
      bodyText: '',
      ...classified,
    };
  } finally {
    clearTimeout(hardTimer);
    httpAgent.destroy();
    httpsAgent.destroy();
  }
}
