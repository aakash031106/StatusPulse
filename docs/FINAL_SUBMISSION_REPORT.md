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
| **GitHub Repository URL** | **Pending User Push** | Local `master` branch has full clean history; no remote configured (`git remote -v` empty, GitHub CLI not installed). |
| **Live Production App URL** | **Pending Render Deploy** | Render Blueprint (`render.yaml`) and deployment docs are ready; requires your GitHub repo link and Render authentication. |
| **Backend Health URL** | **Verified Locally / Pending Prod** | Local: `http://localhost:5000/api/health` verified HTTP `200` (`database: "connected"`). Production `/api/health` pending Render deploy. |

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

- **Live Atlas Verification:** Connected and authenticated cleanly to `cluster0.vtigvfw.mongodb.net` (`statuspulse` database) via `server/a.env` (excluded from Git).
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
- **Secret Protection:** Optional AES-256-GCM encryption at rest (`MONITOR_ENCRYPTION_KEY`) for monitor headers/bodies, API secret masking, Pino redaction, one-time webhook secret reveal, and demo seed refusal when `NODE_ENV=production`.
- **Web & Query Hardening:** Helmet CSP/headers, `100 KB` JSON cap, `415` JSON-only enforcement, Origin validation, rate limiting, strict Zod schemas rejecting `$`/`.` keys, regex escaping, and strict `req.user.workspaceId` multi-tenant isolation.

---

## 7. Automated Test Results

All checks executed against the codebase:
- **Backend Tests (`npm --prefix server test`):** **15/15 test files passed, 86/86 tests passed** (unit + Supertest/`mongodb-memory-server` integration + live HTTP single-origin E2E).
- **Frontend Tests (`npm --prefix client test`):** **1/1 test file passed, 5/5 tests passed** (Vitest + React Testing Library + `jsdom`).
- **ESLint (`npm run lint`):** **0 errors, 0 warnings** (`server` and `client`).
- **Production Build (`npm run build`):** Built `client/dist` cleanly.
- **SSRF Spike & Scheduler Benchmark:** `spike.js` passed; `benchmark.js` checked 25 monitors with concurrency `5` in `558ms` (`45 checks/sec`).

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

- **Render Blueprint:** [render.yaml](../render.yaml)
- **Build Command:** `npm run install:all && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Production Variables in `render.yaml`:** `NODE_ENV=production`, `PORT=5000`, `TRUST_PROXY=1`, `RATE_LIMIT_ENABLED=true`, `ALLOW_PRIVATE_TARGETS=false`, `MAX_MONITORS_PER_WORKSPACE=25`
- **Secret Variables to Enter in Render Dashboard:** `MONGODB_URI`, `JWT_SECRET`, `MONITOR_ENCRYPTION_KEY`, `PUBLIC_BASE_URL`, `CLIENT_ORIGIN`
- **Atlas Production Networking:** Configure Render static outbound IPs or VPC Peering / PrivateLink in Atlas Network Access (avoid unrestricted `0.0.0.0/0` in production).

---

## 10. Remaining Known Limitations

See [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) for full details (deferred P2 features such as p95 latency, SSL expiry checks, maintenance windows, Socket.IO, email alerts, regex assertions; single-region probe origin; in-memory manual check / webhook dedupe sets).

---

## 11. Personal Tasks Requiring Your Completion

1. Complete your personal review checklist and 3–5 Code0 VS Code activities in [AI_USAGE.md](AI_USAGE.md).
2. Create a GitHub repository, add the `origin` remote, and push `master`.
3. Deploy the Render Web Service using [render.yaml](render.yaml), configure the 5 production secret variables in Render, allowlist Render's outbound IPs in Atlas Network Access, and verify the live production `/api/health` and UI click-through.
