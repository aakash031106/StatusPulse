# StatusPulse — Final Submission & Deployment Report

> **Submission Target:** Frigga Cloud Labs — Software Developer Intern Technical Assessment  
> **Project Root:** `D:\developer project`  
> **Git Branch:** `master`

---

## 1. Project Overview

**StatusPulse** is a full-stack MERN (MongoDB, Express.js, React, Node.js) API Uptime Monitoring and Incident Management Platform. Engineering teams can register HTTP/HTTPS endpoints, configure intervals and assertions, execute SSRF-safe health checks on a distributed background scheduler, automatically open and resolve incidents, track 24h/7d/30d/90d uptime and latency analytics, send HMAC-SHA256 signed webhooks, and publish unauthenticated public status pages.

---

## 2. Repository & Live Service URLs

| Resource | Status | Value / Notes |
|---|---|---|
| **GitHub Repository URL** | **Published (`master`)** | [https://github.com/aakash031106/StatusPulse](https://github.com/aakash031106/StatusPulse) |
| **Live Production App URL** | **Live on Render** | [https://statuspulse-4dz5.onrender.com](https://statuspulse-4dz5.onrender.com) (`srv-dcfd7hivcj2c73crf0jg`, deploy `dep-dcfdbutg1s2s73a8jce0` live at `2026-12-13T17:30:36Z` from commit `0284672`) |
| **Backend Health URL** | **Verified HTTP `200`** | [https://statuspulse-4dz5.onrender.com/api/health](https://statuspulse-4dz5.onrender.com/api/health) (`{"status":"ok","service":"statuspulse","database":"connected"}`) |

---

## 3. Technology Stack

- **Backend:** Node.js (`v24.13.1`), Express.js 4 (ES Modules), Mongoose 9, Zod 3, bcryptjs, jsonwebtoken, cookie-parser, helmet, express-rate-limit, Axios, ipaddr.js, Pino
- **Frontend:** React 18, Vite 8, React Router v6, Axios, Recharts 3, Tailwind CSS 3, Lucide React
- **Database:** MongoDB Atlas (`statuspulse`)
- **Testing & CI:** Vitest, Supertest, `mongodb-memory-server`, React Testing Library, ESLint, Prettier, Concurrently, GitHub Actions (`.github/workflows/ci.yml`)

---

## 4. Implemented Features

- Multi-tenant workspace registration, HTTP-only `sp_token` JWT authentication, constant-time login, and 4 RBAC roles (`owner`, `admin`, `member`, `viewer`).
- Monitor CRUD (`GET`, `HEAD`, `POST`), masked custom headers (`********`), masked POST bodies (`hasBody`), pause/resume, and rate-limited manual `Check Now`.
- SSRF-safe monitoring client (`urlPolicy.js`, `ipClassify.js`, `safeLookup.js`, `safeHttpClient.js`) preventing private/loopback/link-local/metadata requests and DNS rebinding while preserving TLS SNI.
- Self-scheduling `setTimeout` background scheduler with atomic `lockedUntil` MongoDB claims and graceful shutdown.
- Automated incident detection and recovery with MongoDB partial unique index (`isActive: true`), acknowledgements, timeline notes (up to 200 entries), and manual resolution.
- MongoDB aggregation analytics, idempotent UTC daily rollups (`DailyStat`), Recharts dashboard visualizations, unauthenticated public status pages (`/status/:slug`), and HMAC-SHA256 signed webhook channels.

---

## 5. Database Integration

- **Live Atlas Verification:** Connected and authenticated cleanly from both local setup (`server/a.env`, excluded from Git) and the deployed Render Web Service (`cluster0.vtigvfw.mongodb.net`, database `statuspulse`). Render Oregon outbound CIDRs (`74.220.48.0/24` and `74.220.56.0/24`) are allowlisted in Atlas Network Access.
- **Collections & Key Indexes:**
  - `users` (`{ email: 1 }` unique)
  - `workspaces` (`{ slug: 1 }` unique)
  - `monitors` (`{ workspaceId: 1, createdAt: -1 }`, `{ status: 1, nextCheckAt: 1 }`)
  - `checkresults` (`{ monitorId: 1, checkedAt: -1 }`, `{ workspaceId: 1, checkedAt: 1 }`, 30-day TTL on `checkedAt`)
  - `incidents` (`{ workspaceId: 1, startedAt: -1 }`, `{ monitorId: 1 }` unique partial index on `{ isActive: true }`)
  - `dailystats` (`{ monitorId: 1, date: 1 }` unique, 120-day TTL on `date`)
  - `channels` (`{ workspaceId: 1 }`)
- **Idempotent Seed Verified:** `npm run seed` ran twice against Atlas producing `1` workspace (`acme-cloud-demo`), `4` users, `5` monitors, `430` check results, `2` incidents, and `75` daily stats.

---

## 6. Security Measures

- **Startup Env Guards (`server/src/config/env.js`):** Zod validation refuses production startup if `JWT_SECRET < 32` characters, `ALLOW_PRIVATE_TARGETS=true`, or required variables are missing.
- **Secret Protection:** Optional AES-256-GCM encryption at rest (`MONITOR_ENCRYPTION_KEY`) for monitor headers/bodies, API secret masking, Pino redaction, one-time webhook secret reveal (`Channel.secret` is omitted on `GET /api/channels` and logs, stored plaintext in MongoDB in MVP per [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)), and demo seed refusal when `NODE_ENV=production`.
- **Web & Query Hardening:** Helmet CSP/headers, `100 KB` JSON cap, `415` JSON-only enforcement, Origin validation, rate limiting, strict Zod schemas rejecting `$`/`.` keys, regex escaping, and strict `req.user.workspaceId` multi-tenant isolation.

---

## 7. Automated Test & Live Verification Results

All automated checks executed cleanly:
- **Backend Tests (`npm --prefix server test`):** **15/15 test files passed, 86/86 tests passed** (unit + Supertest/`mongodb-memory-server` integration + live HTTP single-origin E2E).
- **Frontend Tests (`npm --prefix client test`):** **1/1 test file passed, 5/5 tests passed** (Vitest + React Testing Library + `jsdom`).
- **ESLint (`npm run lint`):** **0 errors, 0 warnings** (`server` and `client`).
- **Production Build (`npm run build`):** Built `client/dist` cleanly (`vite build`).
- **SSRF Spike & Scheduler Benchmark:** `spike.js` passed; `benchmark.js` checked 25 monitors with concurrency `5` in `590ms` (`42 checks/sec`).
- **Headless Chrome Full UI Walkthrough (`verify_full_ui_qa.mjs`):**
  - *Live Production (`https://statuspulse-4dz5.onrender.com`):* Unauthenticated redirect (`/` → `/login`), `/register`, 404 route, public status error/unavailable state, desktop (`1280×800`), and mobile (`375×812`) checks passed with `0` horizontal overflow, `0` console errors, and `0` unexpected failed network requests.
  - *Interactive Single-Origin Walkthrough (`client/dist` + ephemeral `mongodb-memory-server`):* Verified registration, empty states, monitor create/edit/Check Now/history/delete, 2-failure incident open → acknowledge → note → auto-resolve, member add/role-change/remove, webhook one-time secret + reload masking, public status page, `375×812` mobile overflow checks, and UI `Sign out`.
- **Live Production E2E Smoke Verification (`https://statuspulse-4dz5.onrender.com`, `2026-12-13T18:05:00Z`):**
  - `GET /api/health` returned HTTP `200` with `database: "connected"`.
  - Frontend root HTML served cleanly (`HTTP 200`); `/api/demo/healthy` returned `404` in production.
  - Registration & login set `sp_token` with `HttpOnly`, `Secure`, `SameSite=Lax`.
  - Production SSRF protections rejected loopback and metadata URLs with HTTP `400`.
  - Multi-tenant isolation (`404` across workspaces), webhook creation (one-time secret, masked on subsequent `GET`), manual `Check Now` + check history + overview metrics, 2-failure incident opening and 2-success automatic resolution, public status page (`isPublic: true` only, private URLs hidden), and logout cookie expiry all passed. *(Note: API-created monitors and channels from the live smoke test were deleted via API immediately after completion; temporary `Prod E2E` test workspaces/users remain in Atlas pending local IP allowlisting for cleanup.)*

---

## 8. Screenshot Inventory (`docs/screenshots/`)

12 genuine desktop (`1280×800`) and mobile (`375×812`) screenshots captured from `http://localhost:5173` connected to MongoDB Atlas with 0 console errors and 0 HTTP `>= 400` failures:

- `01-login-desktop.png`
- `02-dashboard-desktop.png`
- `03-monitors-desktop.png`
- `04-monitor-details-desktop.png`
- `05-incidents-desktop.png`
- `06-incident-details-desktop.png`
- `07-members-desktop.png`
- `08-workspace-settings-desktop.png`
- `09-webhooks-desktop.png`
- `10-public-status-desktop.png`
- `11-dashboard-mobile.png`
- `12-public-status-mobile.png`

---

## 9. Deployment Configuration

- **Render Blueprint:** [render.yaml](../render.yaml) (`srv-dcfd7hivcj2c73crf0jg`, Oregon region, live at [https://statuspulse-4dz5.onrender.com](https://statuspulse-4dz5.onrender.com))
- **Build Command:** `npm run install:all && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Production Environment Variables Configured on Render:** `NODE_ENV=production`, `PORT=5000`, `TRUST_PROXY=1`, `RATE_LIMIT_ENABLED=true`, `ALLOW_PRIVATE_TARGETS=false`, `MAX_MONITORS_PER_WORKSPACE=25`, `PUBLIC_BASE_URL=https://statuspulse-4dz5.onrender.com`, `CLIENT_ORIGIN=https://statuspulse-4dz5.onrender.com`, plus private `MONGODB_URI`, CSPRNG `JWT_SECRET`, and CSPRNG `MONITOR_ENCRYPTION_KEY`.
- **Atlas Production Networking:** Render Oregon outbound CIDRs (`74.220.48.0/24` and `74.220.56.0/24`) allowlisted as Active in MongoDB Atlas Network Access (no unrestricted `0.0.0.0/0`).

---

## 10. Remaining Known Limitations

See [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) for full details (deferred P2 features such as p95 latency, SSL expiry checks, maintenance windows, Socket.IO, email alerts, regex assertions; single-region probe origin; in-memory manual check / webhook dedupe sets).

---

## 11. Personal Tasks Requiring Your Completion

1. Confirm your personal code review understanding and perform a brief manual browser walkthrough of [https://statuspulse-4dz5.onrender.com](https://statuspulse-4dz5.onrender.com) as tracked in [AI_USAGE.md](AI_USAGE.md) (note: Render Free tier instances spin down after 15 minutes of inactivity and take ~30–60s to wake on the first cold request).
2. *(Optional Atlas Hygiene)* Allowlist your current IP (`27.61.60.21/32`) temporarily in MongoDB Atlas Network Access so the temporary `Prod E2E` test workspaces can be inspected in read-only mode and removed cleanly.
3. Use [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md) and [SUBMISSION_EMAIL.md](SUBMISSION_EMAIL.md) to deliver your final assessment submission to Frigga Cloud Labs.
