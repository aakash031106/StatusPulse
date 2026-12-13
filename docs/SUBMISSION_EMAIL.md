# StatusPulse — Submission Email Draft

> Fill in your name, contact details, and send via your assessment portal or official Frigga Cloud Labs submission email address.

**Subject:** Software Developer Intern Assessment Submission — StatusPulse (MERN) — `[Your Name]`

Dear Frigga Cloud Labs Hiring Team,

Please find below my submission for the Software Developer Intern technical assessment: **StatusPulse**, a multi-tenant API Uptime Monitoring and Incident Management platform built with MongoDB Atlas, Express.js, React, and Node.js.

### Key Links
- **GitHub:** https://github.com/aakash031106/StatusPulse
- **Live application:** https://statuspulse-4dz5.onrender.com *(deployed on Render Free tier; an idle instance may take ~30–60 seconds to wake on the first request)*
- **Health endpoint:** https://statuspulse-4dz5.onrender.com/api/health

### Project Overview & Implemented Architecture
- **Multi-Tenant Backend (`server/`):** Express 4 (ES Modules) layered across routes, thin controllers, workspace-scoped services (`404` on cross-tenant access), pure domain rules, and Mongoose schemas with TTL retention (`CheckResult` 30d, `DailyStat` 120d) and UTC aggregations.
- **SSRF-Safe Monitoring Engine (`server/src/net/`):** Pre-resolves and classifies all IPv4/IPv6 DNS records (`ipaddr.js`), pins TCP connections via custom `http.Agent`/`https.Agent` socket lookups preserving TLS SNI, disables redirects (`maxRedirects: 0`), bypasses proxies, and caps response payload size and request timeouts.
- **Atomic Scheduler & Incident Lifecycle (`server/src/jobs/`, `server/src/models/Incident.js`):** Self-scheduling recursive `setTimeout` loop using atomic MongoDB `lockedUntil` leases and bounded concurrency; threshold-based incident opening and auto-resolution protected by a MongoDB unique partial index (`isActive: true`), acknowledgements, investigation notes, and HMAC-SHA256 signed webhooks.
- **Frontend (`client/`):** React 18, Vite 8, Tailwind CSS 3, Recharts 3, Context session hydration via HTTP-only `sp_token` cookies (`Secure`, `SameSite=Lax`), `useApi` hook with `AbortController` cancellation, 4-role RBAC UI (`owner`, `admin`, `member`, `viewer`), and unauthenticated public status pages (`/status/:slug`).
- **Testing & Documentation:** Verified backend Vitest/Supertest/`mongodb-memory-server` suite (`86/86` passing), frontend Vitest/React Testing Library suite (`5/5` passing), `0` ESLint issues, GitHub Actions CI, and complete architecture, API, deployment, security, known-limitations, and AI-disclosure docs in `docs/`.

Thank you for your time and review. I look forward to demonstrating StatusPulse and discussing the implementation during the technical evaluation.

Best regards,  
`[Your Full Name]`  
`[Your Email / Phone]`
