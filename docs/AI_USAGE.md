# AI Usage & Engineering Review Log

This document provides a transparent, evidence-based record of AI tooling used during the development and final verification of **StatusPulse**, the technical code reviews completed against the source implementation, and the remaining confirmations reserved strictly for the project author.

---

## 1. AI Tooling Used (Truthful Disclosure)

- **Antigravity AI Coding Assistant:** Used for project scaffolding, MERN implementation (backend models/services/middleware/workers and React + Tailwind + Recharts frontend), unit/integration/E2E test creation, Render/GitHub CI troubleshooting, headless Chrome QA, and documentation drafting.
- **Code0 VS Code Extension:** **Not installed / not used.** Inspection of local VS Code extensions (`~/.vscode/extensions`: `dart-code`, `flutter`, `redhat.java`, `vscjava.*`) confirmed Code0 is not present in this environment. No Code0 sessions, prompts, or timestamps were fabricated.

---

## 2. Verified Technical Code Reviews (Inspected Directly Against Source)

The following core security and reliability modules were audited line-by-line against the repository source code:

### A. DNS Pre-Resolution & Pinned Socket Lookup — [`server/src/net/safeLookup.js`](../server/src/net/safeLookup.js)
- **Purpose:** Prevent Server-Side Request Forgery (SSRF) and DNS rebinding (TOCTOU) attacks during monitoring and webhook checks.
- **Control Flow Verified:**
  1. `resolveAndValidateHost()` checks if `hostname` is an IP literal via `normalizeIp()`; if so, it immediately validates it through `isAllowedIp({ allowPrivateTargets })` and rejects blocked ranges with `err.ssrfCode = 'SSRF_BLOCKED_DNS'`.
  2. For domain names, it invokes `dns.promises.lookup(hostname, { all: true, verbatim: true })`, requiring at least one resolved address, and validates **every** returned IPv4/IPv6 record through `isAllowedIp()` before returning any addresses.
  3. `createPinnedLookup(expectedHostname, validatedAddresses)` creates a socket `lookup` function that verifies `hostname` matches `expectedHostname` (case-insensitive) and returns the pre-validated IP(s), ensuring Node opens the TCP socket directly to the checked IP rather than re-resolving DNS.

### B. SSRF-Safe Outbound HTTP Boundary — [`server/src/net/safeHttpClient.js`](../server/src/net/safeHttpClient.js)
- **Purpose:** Act as the **sole** outbound HTTP/HTTPS client (`safeHttpRequest()`) for health checks and webhook deliveries with strict TLS, timeout, redirect, and size protections.
- **Control Flow Verified:**
  1. Validates URL scheme, port, credentials, and host rules via `validateTargetUrl()`, then resolves/validates DNS records via `resolveAndValidateHost()`.
  2. Instantiates dedicated non-pooled (`keepAlive: false`) `http.Agent` and `https.Agent` instances wired with `createPinnedLookup()`, explicitly passing `servername: urlValidation.hostname` on `https.Agent` so HTTPS certificate validation and TLS SNI continue to verify against the original hostname rather than the pinned IP.
  3. Executes `axios.request` with `maxRedirects: 0`, `proxy: false`, `responseType: 'arraybuffer'`, `maxContentLength`/`maxBodyLength` capped at `1 MB`, and an `AbortController` hard deadline (`timeoutMs + 250ms`).
  4. Explicitly rejects `3xx` responses when `rejectRedirects` is enabled, truncates decoded UTF-8 text to `64 KB` for `assertContains` evaluation, normalizes error categories (`DNS_ERROR`, `TIMEOUT`, `INVALID_RESPONSE`, etc.) via `classifyNetworkError()`, and clears timers + destroys HTTP/HTTPS agents in `finally`.

### C. Atomic Multi-Instance Scheduler — [`server/src/jobs/scheduler.js`](../server/src/jobs/scheduler.js)
- **Purpose:** Execute due endpoint checks periodically with bounded concurrency, zero overlapping ticks, and multi-instance lock safety.
- **Control Flow Verified:**
  1. `claimDueMonitor(now, lockLeaseMs)` atomically acquires one monitor via `Monitor.findOneAndUpdate` matching `status: 'active'`, `nextCheckAt <= now`, and expired/free locks (`$or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }]`), sorting oldest `nextCheckAt` first and setting a `45s` `lockedUntil` lease (`returnDocument: 'after'`).
  2. `createScheduler()` uses a self-scheduling recursive `setTimeout` (`runTick` with `tickInFlight` guard and `timer.unref?.()`), claiming up to `concurrency` (`5`) monitors per tick and awaiting `Promise.allSettled(batch)` before scheduling the next tick.
  3. Unexpected errors inside `processMonitor()` trigger `releaseMonitorLock()` with a fallback `nextCheckAt`; `stop({ timeoutMs: 10000 })` halts new ticks and awaits active jobs up to 10 seconds before shutdown.

### D. Incident Schema & Duplicate-Prevention Index — [`server/src/models/Incident.js`](../server/src/models/Incident.js)
- **Purpose:** Maintain immutable-style incident state transitions (`open` → `acknowledged` → `resolved`) and guarantee at most one active incident per monitor under concurrent workers.
- **Control Flow Verified:**
  1. Embeds `timelineEntrySchema` (`detected`, `acknowledged`, `note`, `recovered`, `resolved`, `authorId` ref, `at`) inside `incidentSchema`, enforcing a maximum of `200` timeline entries at the Mongoose schema validation layer.
  2. Defines `{ workspaceId: 1, startedAt: -1 }` for workspace incident history queries and a **unique partial index** on `{ monitorId: 1 }` with `partialFilterExpression: { isActive: true }`, delegating duplicate-active-incident enforcement to MongoDB itself across concurrent scheduler/manual-check processes.

---

## 3. Automated & Headless Browser Verification Summary

- **Backend Automated Suite (`npm --prefix server test`):** Verified `15/15` test files (`86/86` tests) passing across unit and Supertest/`mongodb-memory-server` integration tests, plus `spike` and `benchmark`.
- **Frontend Automated Suite (`npm --prefix client test`):** Verified `1/1` test file (`5/5` tests) passing under Vitest + React Testing Library.
- **Automated Headless Chrome Walkthrough:**
  - Verified against locally seeded MongoDB Atlas (`docs/screenshots/`, `12` desktop `1280×800` & mobile `375×812` captures).
  - Verified against live Render production (`https://statuspulse-4dz5.onrender.com`) and the built single-origin server covering registration, login/logout, dashboard, monitor CRUD + `Check Now`, check history, incident open/acknowledge/note/auto-resolve, member management, webhook secret masking, and public status pages with `0` console errors, `0` unexpected failed requests, and `0` horizontal overflow.

---

## 4. Pending Owner Confirmations (Must Be Completed by Project Author)

> **Important:** The automated checks and technical reviews above were verified by AI/tooling and do **not** substitute for the author's personal review prior to interview evaluation.

- [x] **Local Atlas Setup (Completed Earlier by Owner):** Configured `server/a.env` with MongoDB Atlas (`statuspulse`), allowlisted Atlas IPs, verified `npm run seed`, and authorized GitHub (`aakash031106`) + Render CLI sessions.
- [ ] **Owner Code Review Confirmation:** Personally read [`safeLookup.js`](../server/src/net/safeLookup.js), [`safeHttpClient.js`](../server/src/net/safeHttpClient.js), [`scheduler.js`](../server/src/jobs/scheduler.js), and [`Incident.js`](../server/src/models/Incident.js) so you can explain DNS pinning/SNI, atomic `lockedUntil` leases, and the partial unique index during the live technical interview.
- [ ] **Owner Live Browser Click-Through:** Open `https://statuspulse-4dz5.onrender.com` personally in your own browser and click through registration/login, monitor creation, `Check Now`, incidents, and `/status/:slug` ahead of your Frigga Cloud Labs demonstration.
- [ ] **Optional Code0 Session Log:** Only if you subsequently install and run Code0 in VS Code, append genuine session records here; otherwise leave Code0 disclosed as unused.
