# StatusPulse — Submission Email Draft

- **To:** `Frigga Cloud Labs <career@frigga.cloud>`
- **Thread / Message ID:** `1a264b512869c93b` (`Fri, 11 Dec 2026 10:45:16 +0000`)
- **Subject:** `Re: Technical Assessment – Software Developer Intern | Frigga Cloud`

---

Dear Arushi Sharma and the Frigga Cloud Labs Hiring Team,

Please find below my submission for the **Software Developer Intern** technical assessment: **StatusPulse**, an API Uptime Monitoring and Incident Management platform built with MongoDB Atlas, Express.js, React, and Node.js.

### Submission Links
- **GitHub Repository:** https://github.com/aakash031106/StatusPulse
- **Live Production Application:** https://statuspulse-4dz5.onrender.com *(hosted on Render Free tier; initial wake from idle may take ~30–60 seconds)*
- **Health Endpoint:** https://statuspulse-4dz5.onrender.com/api/health

### Project Overview & Implemented Architecture
- **Backend (`server/`):** Express 4 (ES Modules) structured into routes, thin `asyncHandler` controllers, workspace-scoped multi-tenant services (`404` on cross-tenant access), pure domain rules, and Mongoose schemas (`User`, `Workspace`, `Monitor`, `CheckResult` with 30-day TTL, `Incident`, `DailyStat` with 120-day TTL, `Channel`) connected to MongoDB Atlas.
- **SSRF-Safe Monitoring Engine (`server/src/net/`):** Validates URLs and classifies IPv4/IPv6 addresses via `ipaddr.js`, resolves DNS upfront and pins TCP connections to validated IPs via custom `http.Agent`/`https.Agent` socket lookups preserving TLS SNI, disables HTTP redirects (`maxRedirects: 0`), bypasses proxies, and caps timeouts and response payloads.
- **Atomic Distributed Scheduler & Incident Lifecycle (`server/src/jobs/`, `server/src/models/Incident.js`):** Non-overlapping recursive `setTimeout` loop using atomic MongoDB `lockedUntil` leases and bounded concurrency; threshold-based incident opening and auto-resolution enforced by a MongoDB unique partial index (`isActive: true`), acknowledgements, timeline notes, and HMAC-SHA256 signed webhook deliveries.
- **Frontend (`client/`):** React 18, Vite 8, Tailwind CSS 3, Recharts 3, Context session hydration via HTTP-only `Secure` `SameSite=Lax` cookies (`sp_token`), `useApi` hook with `AbortController` cancellation, 4-role RBAC UI (`owner`, `admin`, `member`, `viewer`), and unauthenticated public status pages (`/status/:slug`).
- **Testing & Documentation:** Verified `86/86` backend unit/integration tests (`15/15` suites), `5/5` frontend React Testing Library tests, `0` ESLint errors/warnings, passing GitHub Actions CI, headless Chrome desktop (`1280×800`) and mobile (`375×812`) walkthroughs, and complete setup, architecture, API, deployment, security, known-limitations, and AI-disclosure docs in `docs/` (including `12` live screenshots in `docs/screenshots/`).

Thank you for your time and review. I look forward to discussing StatusPulse and walking through the implementation during the evaluation.

Best regards,  
AAKASH E  
aakashmaara03@gmail.com
