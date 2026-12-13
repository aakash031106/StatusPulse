# AI Usage & Engineering Review Log

This file records the actual AI assistance used during the development and finalization of **StatusPulse**, along with areas verified by automated checks and items requiring personal review/confirmation before submission.

---

## AI Tools Used

- **Antigravity AI Coding Assistant** — Used to scaffold the StatusPulse MERN codebase, implement pure domain policies, write backend services/controllers/middleware, build the React + Tailwind + Recharts frontend, create unit/integration/frontend test suites, and draft project documentation.
- **Code0 VS Code Extension** — _[Pending your confirmation: document 3–5 specific sessions you personally perform inside VS Code using Code0 before final submission.]_

---

## What AI Assisted With

1. **Architecture & Database Design:** Mongoose schemas and indexes (`User`, `Workspace`, `Monitor`, `CheckResult`, `Incident`, `DailyStat`, `Channel`), including the partial unique index preventing duplicate active incidents and TTL retention indexes.
2. **SSRF & Outbound Networking Layer:** `server/src/domain/urlPolicy.js`, `server/src/domain/ipClassify.js`, `server/src/net/safeLookup.js`, and `server/src/net/safeHttpClient.js` implementing pre-resolved pinned DNS lookups, TLS SNI preservation, and redirect/private-IP blocking.
3. **Scheduler & Incident Lifecycle:** Atomic MongoDB `lockedUntil` claims in `server/src/jobs/scheduler.js`, check execution in `server/src/jobs/checker.js`, idempotent UTC rollups in `server/src/jobs/rollup.js`, and incident state transitions in `server/src/services/incident.js`.
4. **Security Hardening:** AES-256-GCM optional encryption at rest (`server/src/utils/secretCipher.js`), Zod strict input validation, Pino log redaction, Origin checks, rate limiting, and HMAC-SHA256 webhook signing.
5. **Frontend & Testing:** 16 React pages under `client/src/pages/`, reusable `useApi` hook with `AbortController`, Vitest/Supertest/`mongodb-memory-server` integration tests, and React Testing Library tests.

---

## Verification Status & Personal Review Checklist

> **For your final submission review:** Replace the checkboxes below after you personally inspect, test, and understand each area.

- [ ] Reviewed `server/src/net/safeLookup.js` and `server/src/net/safeHttpClient.js` and can explain how DNS rebinding is prevented while preserving HTTPS SNI.
- [ ] Reviewed `server/src/jobs/scheduler.js` and `server/src/models/Incident.js` and can explain multi-instance claim locking and the partial unique incident index.
- [x] Configured local `server/a.env` with MongoDB Atlas (`statuspulse`), ran `npm run seed` idempotently, and verified `npm run dev` health & smoke flows against Atlas.
- [ ] Performed a personal visual browser walkthrough across registration, monitor creation, failure-to-incident-to-recovery flow, and public status page.
- [ ] Recorded 3–5 personal Code0 VS Code activities below (if required by the assessment brief).

---

## Personal Code0 Activities (To Be Completed by Author)

### Activity 1: _[Title]_
- **Date / Time:** YYYY-MM-DD HH:MM
- **Target File(s):**
- **Prompt / Goal:**
- **What I Reviewed, Changed & Tested:**

### Activity 2: _[Title]_
- **Date / Time:** YYYY-MM-DD HH:MM
- **Target File(s):**
- **Prompt / Goal:**
- **What I Reviewed, Changed & Tested:**

### Activity 3: _[Title]_
- **Date / Time:** YYYY-MM-DD HH:MM
- **Target File(s):**
- **Prompt / Goal:**
- **What I Reviewed, Changed & Tested:**
