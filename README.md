# StatusPulse — API Uptime Monitoring and Incident Management Platform

StatusPulse is a production-oriented MERN stack platform that helps engineering teams monitor HTTP/HTTPS endpoints, measure latency, track uptime percentages, detect consecutive failures automatically, manage incident timelines, send HMAC-SHA256 signed webhook notifications, and publish public status pages.

---

## Table of Contents

1. [Problem & Solution](#problem--solution)
2. [Features](#features)
3. [Technology Stack](#technology-stack)
4. [Architecture](#architecture)
5. [Folder Structure](#folder-structure)
6. [Database Schema & Indexes](#database-schema--indexes)
7. [Prerequisites & Installation](#prerequisites--installation)
8. [Environment Configuration](#environment-configuration)
9. [Running Locally](#running-locally)
10. [Demo Accounts & Demo Endpoints](#demo-accounts--demo-endpoints)
11. [Testing & Linting](#testing--linting)
12. [API Documentation](#api-documentation)
13. [Deployment (Render + MongoDB Atlas)](#deployment-render--mongodb-atlas)
14. [Security Considerations](#security-considerations)
15. [Known Limitations & Future Improvements](#known-limitations--future-improvements)
16. [Screenshots](#screenshots)

---

## Problem & Solution

Engineering teams often learn about API outages from customer complaints or wrestle with expensive, complex monitoring suites. StatusPulse provides a focused, multi-tenant platform with:

- **SSRF-safe HTTP/HTTPS monitoring** (`GET`, `HEAD`, `POST`) with custom headers, body payloads, status range checks, and response-content assertions.
- **Atomic background scheduler** that scales safely across multiple Node.js instances without overlapping checks.
- **Automated incident lifecycle** with configurable failure/recovery thresholds, partial unique index protection against duplicate active incidents, acknowledgements, investigation notes, and auto-resolution.
- **Real analytics & 90-day history** powered by MongoDB aggregation pipelines and idempotent UTC daily rollups.
- **Public status pages & signed webhooks** for transparent customer communication and automated team alerting.

---

## Features

- **Authentication & RBAC:** HTTP-only `sp_token` JWT cookies, bcrypt (cost 12) password hashing, timing-safe login, and 4 workspace roles (`owner`, `admin`, `member`, `viewer`).
- **Workspace Multi-Tenancy:** Every query is strictly scoped to the authenticated user's `workspaceId`; cross-workspace resource access returns `404`.
- **Monitor Management:** CRUD with pagination, search, filters, sorting, pause/resume, manual `check-now`, and masked header/body secrets.
- **SSRF Protection:** URL policy validation, `ipaddr.js` IPv4/IPv6 classification, pre-resolved pinned DNS socket lookups (`http.Agent`/`https.Agent` with TLS SNI), disabled redirects, and bounded response sizes/timeouts.
- **Incident Management:** Automatic opening/recovery, acknowledgement, timeline notes (up to 200 entries), and manual resolution.
- **Analytics Dashboard:** Real-time counts, 24h/7d/30d/90d uptime, average latency, and Recharts visualizations.
- **Public Status Pages:** Unauthenticated `/status/:slug` view exposing only `isPublic: true` monitors without leaking internal URLs or credentials.
- **Signed Webhooks:** HMAC-SHA256 signatures over the exact raw JSON body, one-time secret display, bounded retry backoff, and duplicate event protection.

---

## Technology Stack

- **Backend:** Node.js 20+, Express.js 4 (ES Modules), Mongoose, Zod, bcryptjs, jsonwebtoken, cookie-parser, helmet, express-rate-limit, Axios, ipaddr.js, Pino
- **Frontend:** React 18, Vite, React Router v6, Axios, Recharts, Tailwind CSS 3, Lucide React
- **Database:** MongoDB 6+ / MongoDB Atlas
- **Testing & Tooling:** Vitest, Supertest, mongodb-memory-server, React Testing Library, ESLint, Prettier, Concurrently, GitHub Actions

---

## Architecture

StatusPulse follows a strict layered architecture (`routes -> controllers -> services -> domain / net / models`) and deploys as a **single-origin Node.js service** where Express serves both `/api/*` and the built React bundle from `client/dist`.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DECISIONS.md](docs/DECISIONS.md) for full architectural diagrams and ADRs.

---

## Folder Structure

```text
.
├── .github/workflows/ci.yml
├── docs/
│   ├── API.md
│   ├── ARCHITECTURE.md
│   ├── DECISIONS.md
│   ├── AI_USAGE.md
│   └── postman_collection.json
├── package.json
├── README.md
├── server/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── config/       # Zod env validation, MongoDB, Pino redaction logger
│   │   ├── models/       # Mongoose schemas & explicit indexes
│   │   ├── routes/       # Express route definitions
│   │   ├── controllers/  # Thin asyncHandler request/response handlers
│   │   ├── services/     # Workspace-scoped business operations
│   │   ├── domain/       # Pure rules (URL/IP policy, roles, uptime, state machine)
│   │   ├── net/          # Sole outbound HTTP layer (safeLookup, safeHttpClient)
│   │   ├── jobs/         # Self-scheduling scheduler, checker, daily rollup
│   │   ├── middleware/   # Auth, RBAC, Zod validate, originCheck, jsonOnly, rateLimit
│   │   ├── validators/   # Strict Zod request schemas
│   │   ├── utils/        # AppError, asyncHandler, HMAC helpers
│   │   └── scripts/      # seed.js, spike.js, benchmark.js
│   └── tests/            # Unit & Supertest/MongoMemoryServer integration tests
└── client/
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    └── src/
        ├── api/          # Axios client & endpoint functions
        ├── hooks/        # Reusable useApi hook with AbortController & polling
        ├── context/      # AuthContext & ToastContext
        ├── components/   # Layout, UI primitives, Recharts charts, MonitorForm
        ├── pages/        # All 16 application pages
        └── __tests__/    # Vitest + React Testing Library tests
```

---

## Database Schema & Indexes

7 MongoDB collections:

| Collection | Key Indexes | Purpose |
|---|---|---|
| `users` | `{ email: 1 }` (`unique`) | Unique user emails and constant-time login lookup |
| `workspaces` | `{ slug: 1 }` (`unique`) | Public status page lookup by workspace slug |
| `monitors` | `{ workspaceId: 1, createdAt: -1 }`, `{ status: 1, nextCheckAt: 1 }` | Paginated listing and due-monitor scheduler claims |
| `checkresults` | `{ monitorId: 1, checkedAt: -1 }`, `{ workspaceId: 1, checkedAt: 1 }`, `{ checkedAt: 1 }` (30d TTL) | Check history, aggregations, and automatic raw data expiration |
| `incidents` | `{ workspaceId: 1, startedAt: -1 }`, `{ monitorId: 1 }` (`unique`, `partialFilterExpression: { isActive: true }`) | Incident listing and database-enforced single active incident per monitor |
| `dailystats` | `{ monitorId: 1, date: 1 }` (`unique`), `{ date: 1 }` (120d TTL) | Idempotent UTC daily rollups and 90-day uptime history |
| `channels` | `{ workspaceId: 1 }` | Workspace webhook lookup |

---

## Prerequisites & Installation

- **Node.js** 20 or newer (`v24.13.1` verified locally)
- **npm** 10+
- **Git**
- **MongoDB Atlas** cluster (or local MongoDB 6+ instance)

```bash
git clone <your-repository-url>
cd "developer project"
npm run install:all
```

---

## Environment Configuration

Copy `server/.env.example` to `server/.env` (or `server/a.env` for local development — `server/src/config/env.js` supports `a.env` and `.env` in non-production):

```bash
cp server/.env.example server/.env
```

Edit `server/.env` and set your MongoDB Atlas URI and a strong `JWT_SECRET` (at least 32 characters).

| Variable | Description | Production Rule |
|---|---|---|
| `NODE_ENV` | `development`, `test`, or `production` | Must be `production` in prod |
| `PORT` | Express HTTP port (e.g. `5000`) | Provided by host (Render sets `PORT`) |
| `MONGODB_URI` | MongoDB connection string | Required |
| `JWT_SECRET` | HS256 signing key | Required, **>= 32 chars** in prod |
| `PUBLIC_BASE_URL` | Public origin URL (e.g. `https://your-app.onrender.com`) | Required |
| `CLIENT_ORIGIN` | Dev frontend origin (`http://localhost:5173`) | Required |
| `TRUST_PROXY` | Reverse proxy hops (`0` local, `1` on Render) | `1` behind Render/reverse proxy |
| `RATE_LIMIT_ENABLED` | `true` or `false` | `true` |
| `ALLOW_PRIVATE_TARGETS` | Allow localhost/private check targets in dev only | **Must be `false` in production** |
| `MAX_MONITORS_PER_WORKSPACE` | Workspace monitor cap (default `25`) | Required |
| `MONITOR_ENCRYPTION_KEY` | Optional 32+ char key for AES-256-GCM encryption of monitor headers/bodies at rest | Recommended in prod |

> **Startup Guard:** `server/src/config/env.js` validates all variables with Zod at startup and refuses to boot in `production` if `JWT_SECRET` is shorter than 32 characters, `ALLOW_PRIVATE_TARGETS` is `true`, or required variables are missing.

---

## Running Locally

### 1. Seed Demo Data (Optional, Recommended for Local Demo)

```bash
npm run seed
```

### 2. Start Backend & Frontend Together

```bash
npm run dev
```

- **Frontend (Vite):** http://localhost:5173
- **Backend API:** http://localhost:5000/api/health

### Separate Commands

```bash
# Backend only
npm --prefix server run dev

# Frontend only
npm --prefix client run dev

# Production build + single-origin server start
npm run build
npm start
```

---

## Demo Accounts & Demo Endpoints

Running `npm run seed` creates an idempotent demo workspace (`acme-cloud-demo`) with synthetic monitors, checks, daily rollups, and incidents:

| Role | Email | Password |
|---|---|---|
| Owner | `owner@demo.statuspulse.dev` | `DemoPassword123!` |
| Admin | `admin@demo.statuspulse.dev` | `DemoPassword123!` |
| Member | `member@demo.statuspulse.dev` | `DemoPassword123!` |
| Viewer | `viewer@demo.statuspulse.dev` | `DemoPassword123!` |

> **Note:** Demo accounts and `/api/demo/*` endpoints are strictly for local evaluation. Set `ALLOW_PRIVATE_TARGETS=true` in `server/.env` **only in local development** if you want monitors to target `http://localhost:5000/api/demo/*`. Never enable private targets or seed demo credentials in production.

Available local demo endpoints (when `NODE_ENV !== 'production'`):
- `GET /api/demo/healthy` — returns HTTP 200 JSON
- `GET /api/demo/error` — returns HTTP 500
- `GET /api/demo/slow?delayMs=2500` — delayed HTTP 200
- `GET /api/demo/unavailable` — returns HTTP 503
- `GET /api/demo/mismatch` — returns HTTP 200 with degraded payload
- `POST /api/demo/echo` — echoes JSON body keys

---

## Testing & Linting

```bash
# Run all backend + frontend tests
npm test

# Run backend tests only (unit + Supertest/MongoMemoryServer integration)
npm --prefix server test

# Run frontend tests only (Vitest + React Testing Library)
npm --prefix client test

# Run ESLint across server & client
npm run lint

# Run SSRF spike check & scheduler benchmark
npm --prefix server run spike
npm --prefix server run benchmark
```

---

## Documentation & Deployment

- API Reference & Webhook Verification: [docs/API.md](docs/API.md)
- System Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Architectural Decisions: [docs/DECISIONS.md](docs/DECISIONS.md)
- Testing Guide & Observed Coverage: [docs/TESTING.md](docs/TESTING.md)
- MongoDB Atlas & Render Deployment Guide: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [render.yaml](render.yaml)
- Known Limitations & Roadmap: [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)
- AI Usage & Review Log: [docs/AI_USAGE.md](docs/AI_USAGE.md)
- Postman Collection: [docs/postman_collection.json](docs/postman_collection.json)

---

## Deployment (Render + MongoDB Atlas)

StatusPulse is designed for **single-origin deployment** as one Render Web Service:

1. **MongoDB Atlas:** Create a cluster, allowlist your Render service's **static outbound IP addresses** (or configure VPC Peering / PrivateLink on dedicated tiers — avoid unrestricted `0.0.0.0/0` in production), create a least-privilege `readWrite` database user for `statuspulse`, and copy the `mongodb+srv://...` connection string.
2. **Render Web Service:**
   - **Build Command:** `npm run install:all && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. **Environment Variables on Render:**
   - `NODE_ENV=production`
   - `MONGODB_URI=<your-atlas-uri>`
   - `JWT_SECRET=<random-32+-char-secret>`
   - `PUBLIC_BASE_URL=https://<your-service>.onrender.com`
   - `CLIENT_ORIGIN=https://<your-service>.onrender.com`
   - `TRUST_PROXY=1`
   - `RATE_LIMIT_ENABLED=true`
   - `ALLOW_PRIVATE_TARGETS=false`
   - `MAX_MONITORS_PER_WORKSPACE=25`

Express serves `client/dist` and `/api/*` from the same origin, enabling `Secure` `SameSite=Lax` HTTP-only cookies automatically.

---

## Security Considerations

- **SSRF Mitigation:** Validates URL scheme, strips/forbids credentials, classifies IPv4/IPv6 + mapped IPv6 via `ipaddr.js`, resolves DNS upfront and pins the TCP socket to the validated IP while preserving TLS SNI, disables redirects, and caps response size and timeout.
- **HTTP Hardening:** Helmet CSP/headers, `100 KB` JSON limit, `415` enforcement for non-JSON bodies, Origin validation on mutations, rate limiting on auth, `check-now`, and public endpoints, and Pino redaction of cookies/passwords/headers/bodies/secrets.
- **NoSQL Injection Prevention:** Strict Zod schemas reject unknown properties, `$` prefixes, and `.` keys; regex search strings are escaped and capped at 60 characters.

---

## Known Limitations & Future Improvements

- **Optional Secret Encryption Key:** Monitor custom headers and POST request bodies support AES-256-GCM encryption at rest when `MONITOR_ENCRYPTION_KEY` is configured (falling back to plaintext compatibility when unset, and always masked as `********` / `hasBody` in API responses).
- **Single-Region Probing:** Checks run from the application host region. Future work: multi-region distributed probe workers.
- **Deferred P2 Enhancements:** SSL certificate expiry checks, p95 latency percentiles, maintenance windows, Socket.IO real-time updates, email channels, and regex assertions.

See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) for the complete breakdown.

---

## Screenshots & Submission Capture Checklist

Capture and embed screenshots from your live browser walkthrough (save under `docs/screenshots/` and link below) before final submission:

- [ ] **1. Login & Registration (`1280×800`)** — Clean SaaS auth view (`/login` or `/register`).
- [ ] **2. Overview Dashboard (`1280×800`)** — KPI cards (Operational/Degraded/Down/Open Incidents/24h Uptime/Avg Latency), Recharts Uptime & Latency charts, and recent activity.
- [ ] **3. Monitors List & Create Form (`1280×800`)** — Search/filter/sort table with status badges and masked header configuration.
- [ ] **4. Monitor Details & Check History (`1280×800`)** — Multi-window uptime (`24h`/`7d`/`30d`/`90d`), `Check Now` button, response distribution chart, and check log table.
- [ ] **5. Incident Details & Timeline (`1280×800`)** — Active or resolved incident showing root cause, timestamps, investigation notes, and timeline audit trail.
- [ ] **6. Public Status Page (`1280×800`)** — Unauthenticated `/status/acme-cloud-demo` banner, 90-day uptime bars, and public service list (verifying internal URLs are hidden).
- [ ] **7. Webhook Channels & Member Management (`1280×800`)** — RBAC member roles table and HMAC webhook delivery status.
- [ ] **8. Mobile Responsive View (`375×812`)** — Mobile drawer navigation and stacked KPI/monitor layout.
