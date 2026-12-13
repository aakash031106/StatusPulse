# StatusPulse Architecture

## Overview

StatusPulse is structured as a modular MERN application deployed as a single-origin Node.js service:

```text
Browser (React 18 + Vite + Tailwind + Recharts)
   │  Same-origin HTTP + sp_token HTTP-only Cookie
   ▼
Express 4 API & Static Server (server/src/app.js)
   ├── Middleware (Helmet, Pino, OriginCheck, JsonOnly, RateLimit, Auth, RBAC, Zod)
   ├── Routes -> Controllers -> Services -> Mongoose Models (MongoDB Atlas)
   ├── Pure Domain Layer (urlPolicy, ipClassify, evaluateResponse, deriveState, roles, uptime)
   ├── Outbound Net Layer (safeLookup + safeHttpClient — sole outbound HTTP boundary)
   └── Background Workers (self-scheduling scheduler, checker, daily rollup)
```

## Layer Separation

1. **Routes (`server/src/routes/`)**: Define URL paths, HTTP methods, rate limits, permissions, and Zod validation schemas. Zero business logic.
2. **Controllers (`server/src/controllers/`)**: Thin `asyncHandler` adapters translating `req` into service calls and HTTP status codes.
3. **Services (`server/src/services/`)**: Multi-tenant application operations. Every query scopes strictly by `req.user.workspaceId` and returns `404` on cross-workspace access.
4. **Domain (`server/src/domain/`)**: Pure, deterministic functions with zero database or network side effects.
5. **Network (`server/src/net/`)**: The **only** module allowed to execute outbound HTTP requests (for both endpoint checks and webhook notifications).

## SSRF Defense-in-Depth

1. **URL Policy (`domain/urlPolicy.js`)**: Allows only `http:` and `https:`, rejects embedded credentials, malformed URLs, metadata hostnames, and localhost/private IP literals (unless `ALLOW_PRIVATE_TARGETS=true` in local dev).
2. **IP Classification (`domain/ipClassify.js`)**: Uses `ipaddr.js` to normalize IPv4-mapped IPv6 (`::ffff:127.0.0.1`) and reject loopback, private, link-local, unique-local, CGNAT, multicast, unspecified, reserved, and cloud metadata ranges.
3. **DNS Rebinding Prevention (`net/safeLookup.js` + `net/safeHttpClient.js`)**: Resolves all A/AAAA records upfront, validates **every** returned IP, and injects a custom `lookup` function into per-request `http.Agent` / `https.Agent` instances. The TCP socket connects to the pre-validated IP while preserving the original hostname for TLS SNI and certificate verification. Redirects (`3xx`) are rejected (`maxRedirects: 0`), proxies are disabled (`proxy: false`), and response size + timeouts are bounded.

## Background Scheduler & Multi-Instance Safety

- Uses a recursive `setTimeout` loop (`jobs/scheduler.js`) rather than `setInterval` or `node-cron`, preventing overlapping ticks.
- Atomically claims due active monitors via `Monitor.findOneAndUpdate` checking `nextCheckAt <= now` and `lockedUntil == null || lockedUntil <= now`, setting a 45-second lease.
- Always clears `lockedUntil` in `finally`/error paths and implements graceful shutdown on `SIGINT`/`SIGTERM`.

## Incident State Machine & Concurrency

- `deriveMonitorState` tracks `consecutiveFailures` and `consecutiveSuccesses` against configurable `failureThreshold` and `recoveryThreshold`.
- MongoDB enforces a partial unique index `{ monitorId: 1 }` with `{ unique: true, partialFilterExpression: { isActive: true } }` on `Incident`, making duplicate active incidents impossible even under concurrent workers (`11000` duplicate key errors are handled idempotently).
- State transitions (`open` -> `acknowledged` -> `resolved`, or automatic recovery `resolved`) use atomic `findOneAndUpdate` filters.
