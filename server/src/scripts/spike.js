import http from 'node:http';
import assert from 'node:assert/strict';
import { validateTargetUrl } from '../domain/urlPolicy.js';
import { evaluateResponse } from '../domain/evaluateResponse.js';
import { safeHttpRequest } from '../net/safeHttpClient.js';

async function runSpike() {
  const server = http.createServer((req, res) => {
    if (req.url === '/ok') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    if (req.url === '/redirect') {
      res.writeHead(302, { Location: 'http://127.0.0.1/' });
      res.end();
      return;
    }
    if (req.url === '/slow') {
      setTimeout(() => {
        res.writeHead(200);
        res.end('slow');
      }, 1500);
      return;
    }
    res.writeHead(500);
    res.end('error');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. SSRF checks in production mode (allowPrivateTargets: false)
    assert.equal(validateTargetUrl('http://127.0.0.1:8080', { allowPrivateTargets: false }).valid, false);
    assert.equal(validateTargetUrl('http://169.254.169.254/latest', { allowPrivateTargets: false }).valid, false);
    assert.equal(validateTargetUrl('http://10.0.0.1/admin', { allowPrivateTargets: false }).valid, false);
    assert.equal(validateTargetUrl('http://[::1]/', { allowPrivateTargets: false }).valid, false);
    assert.equal(validateTargetUrl('https://user:pass@example.com', { allowPrivateTargets: false }).valid, false);
    assert.equal(validateTargetUrl('https://api.example.com/health', { allowPrivateTargets: false }).valid, true);

    // 2. Controlled local target check
    const okRaw = await safeHttpRequest(
      { url: `${baseUrl}/ok`, method: 'GET', timeoutMs: 2000 },
      { allowPrivateTargets: true }
    );
    const okEval = evaluateResponse(okRaw, { expectedStatus: { min: 200, max: 299 }, assertContains: '"ok"' });
    assert.equal(okEval.ok, true, `Expected okEval.ok=true, got: ${JSON.stringify({ okRaw, okEval })}`);

    // 3. Redirect rejection
    const redirRaw = await safeHttpRequest(
      { url: `${baseUrl}/redirect`, method: 'GET', timeoutMs: 2000 },
      { allowPrivateTargets: true }
    );
    assert.equal(redirRaw.ok, false);
    assert.equal(redirRaw.errorType, 'INVALID_RESPONSE');

    // 4. Timeout handling
    const slowRaw = await safeHttpRequest(
      { url: `${baseUrl}/slow`, method: 'GET', timeoutMs: 250 },
      { allowPrivateTargets: true }
    );
    assert.equal(slowRaw.ok, false);
    assert.equal(slowRaw.errorType, 'TIMEOUT');

    // 5. Blocked private IP when allowPrivateTargets=false
    const blockedRaw = await safeHttpRequest(
      { url: `${baseUrl}/ok`, method: 'GET', timeoutMs: 1000 },
      { allowPrivateTargets: false }
    );
    assert.equal(blockedRaw.ok, false);

    console.log('SPIKE PASSED: SSRF policy, pinned lookup, redirect rejection, and timeout checks verified.');
  } finally {
    server.close();
  }
}

runSpike().catch((err) => {
  console.error('SPIKE FAILED:', err);
  process.exit(1);
});
