# StatusPulse Testing Guide

## Test Commands

Run all tests, lint checks, and production build from the repository root:

```bash
# Run both backend and frontend automated test suites
npm test

# Run backend unit & integration tests only
npm --prefix server test

# Run frontend React Testing Library tests only
npm --prefix client test

# Run ESLint across server and client
npm run lint

# Build production frontend bundle (client/dist)
npm run build

# Run standalone SSRF/HTTP checker spike verification
npm --prefix server run spike

# Run scheduler throughput benchmark (25 monitors, concurrency=5)
npm --prefix server run benchmark
```

---

## Automated Test Coverage

Latest verified execution results:
- **Backend (`npm --prefix server test`):** 15 test files passed, **86/86 tests passed** (Vitest + Supertest + `mongodb-memory-server`).
- **Frontend (`npm --prefix client test`):** 1 test file passed, **5/5 tests passed** (Vitest + React Testing Library + `jsdom`).
- **Lint (`npm run lint`):** Passed with 0 errors and 0 warnings across `server` and `client`.
- **Production Build (`npm run build`):** Passed (`client/dist` built cleanly).
- **SSRF Spike (`npm --prefix server run spike`):** Passed.
- **Scheduler Benchmark (`npm --prefix server run benchmark`):** Passed (25 monitors with concurrency=5 in 558ms, 45 checks/sec).

### Backend Unit Tests (`server/tests/unit/`)
- `env.test.js` — Zod environment validation and production startup guards (`JWT_SECRET >= 32`, `ALLOW_PRIVATE_TARGETS=false`, required variables).
- `ipClassify.test.js` — IPv4/IPv6 public, private, loopback, link-local, CGNAT, multicast, reserved, cloud metadata (`169.254.169.254`), and IPv4-mapped IPv6 (`::ffff:127.0.0.1`) classification.
- `urlPolicy.test.js` — Allowed protocols (`http:`/`https:`), credential rejection, localhost/private blocking, metadata hostname rejection, invalid ports/hostnames.
- `evaluateResponse.test.js` — Expected status range checks, `assertContains` body verification, and sanitized error classification.
- `incidentState.test.js` — Pure `deriveMonitorState` failure threshold, incident opening, recovery threshold, and auto-resolution transitions.
- `uptimeBuckets.test.js` — Uptime percentage & latency averages (`null` on zero checks), UTC day boundaries, and range generation.
- `roles.test.js` — Table-driven RBAC permissions across `owner`, `admin`, `member`, `viewer`, and `public`, plus all 7 member management safeguards.
- `hmac.test.js` — HMAC-SHA256 webhook signature generation and timing-safe verification.
- `secretCipher.test.js` — AES-256-GCM encryption/decryption at rest and plaintext backward compatibility.

### Backend Integration & E2E Tests (`server/tests/integration/`)
Executed against `mongodb-memory-server` and Supertest / live HTTP:
- `authAndWorkspace.test.js` — Registration, workspace slug generation, HTTP-only cookie login/logout, identical error messages, cross-workspace `404` isolation, RBAC enforcement, Origin check (`403`), JSON-only (`415`), NoSQL `$`/`.` key rejection, and rate limiting (`429`).
- `monitorsAndChecks.test.js` — SSRF target rejection, secret masking (`********`, `hasBody`), masked header retention on `PATCH`, `check-now`, redirect rejection, check history, stats aggregation, overview, and idempotent daily rollups.
- `incidentsAndWebhooks.test.js` — Threshold-triggered incident opening, partial unique index duplicate active incident prevention, acknowledge/notes, public status page secret hiding, auto-recovery, and HMAC-SHA256 signed webhook delivery.
- `scheduler.test.js` — Atomic monitor claims under concurrency, expired lock reclamation, non-overlapping ticks, and graceful shutdown.
- `seedAndSingleOrigin.test.js` — Idempotent `seedDatabase` execution, `/api/health`, and `/api/demo/*` fixtures.
- `e2eSingleOrigin.test.js` — Full live HTTP single-origin user journey (health + `client/dist` index serving, registration, encrypted header storage + decryption on check, controlled failure → incident open → recovery → auto-resolve, public status page, logout).

### Frontend Tests (`client/src/__tests__/app.test.jsx`)
Executed with Vitest, `jsdom`, and React Testing Library (API endpoints mocked via `vi.mock`):
- Unauthenticated redirect to `/login` and login flow to Dashboard KPI rendering.
- Registration password validation (`>= 10` characters) and submission.
- Dashboard API error state rendering.
- Create Monitor form validation and submission.
- Incident acknowledge, note addition, and resolve actions.

---

## Manual Verification Checklist (After Configuring MongoDB Atlas `server/.env`)

1. Copy `server/.env.example` to `server/.env` and configure `MONGODB_URI` + a random 32+ char `JWT_SECRET`.
2. Run `npm run seed` and confirm demo workspace and accounts populate cleanly.
3. Run `npm run dev` and open `http://localhost:5173` and `http://localhost:5000/api/health`.
4. Verify zero browser console errors and zero unexpected failed network requests across:
   - Registering a new workspace and logging out/in.
   - Creating a monitor, running `Check Now`, inspecting check history and Recharts analytics.
   - Simulating 3 consecutive failures against `/api/demo/error` (with `ALLOW_PRIVATE_TARGETS=true` in local dev only) to verify automatic incident opening, then switching to `/api/demo/healthy` to verify automatic resolution.
   - Testing responsive sidebar drawer and tables at mobile (`375px`) and desktop (`1280px`) viewports.
   - Opening `/status/<workspace-slug>` in an incognito window without authentication.

---

## Verification Notes & Limitations

- Automated backend integration tests use `mongodb-memory-server` rather than an external MongoDB Atlas cluster so CI and local tests stay deterministic, fast, and credential-free.
- Automated frontend tests use mocked API modules under `jsdom`, complemented by headless Chrome end-to-end verification (desktop `1280×800` and mobile `375×812`) against both the locally seeded Atlas database (`docs/screenshots/`) and the deployed Render production service (`https://statuspulse-4dz5.onrender.com`).
