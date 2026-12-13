# StatusPulse Known Limitations & Roadmap

This document distinguishes completed functionality from deferred enhancements, remaining security considerations, and items requiring external user setup.

---

## 1. Completed Core (P0 & P1)

- Multi-tenant authentication with HTTP-only `sp_token` cookies, bcrypt (cost 12), timing-safe login, and 4 RBAC roles (`owner`, `admin`, `member`, `viewer`).
- SSRF-hardened HTTP/HTTPS monitoring engine (`ipaddr.js`, DNS pre-resolution + pinned socket lookup with TLS SNI, disabled redirects, bounded response size and timeouts).
- Atomic MongoDB-leased background scheduler (`setTimeout` non-overlapping loop, lock expiry recovery, graceful shutdown).
- Automated incident detection and recovery with database-level partial unique index (`isActive: true`), acknowledgements, notes, and manual resolution.
- Real-time MongoDB aggregations, idempotent UTC daily rollups, 24h/7d/30d/90d monitor analytics, and Recharts dashboard.
- Unauthenticated public status pages (`/status/:slug`) with bounded 30-day fallback and zero secret/URL exposure.
- Signed webhook channels (`HMAC-SHA256`, one-time secret reveal, bounded retry backoff, duplicate event protection).

---

## 2. Deferred Features (P2 — Not Implemented in MVP)

The following enhancements were intentionally deferred until all P0/P1 requirements were complete and verified:
- **p95 Latency Percentiles** (avoided `$percentile` per MongoDB compatibility constraints).
- **SSL/TLS Certificate Expiry Monitoring** (days-until-expiry tracking and alerts).
- **Scheduled Maintenance Windows** (suppressing incident alerts during planned downtime).
- **Real-Time WebSocket / Socket.IO Push Updates** (currently uses clean `useApi` polling on Dashboard and Public Status pages).
- **Email Notification Channels** (SMTP/Resend/SendGrid adapter alongside webhooks).
- **Regex Response Assertions** (currently supports exact substring `assertContains` to prevent ReDoS risk).

---

## 3. Security Considerations & Remaining Risks

- **Optional Encryption Key Configuration:** Monitor custom headers and POST bodies now support AES-256-GCM encryption at rest (`server/src/utils/secretCipher.js`) when `MONITOR_ENCRYPTION_KEY` (32+ chars) is set. If `MONITOR_ENCRYPTION_KEY` is omitted in `server/.env`, legacy plaintext storage is preserved for backward compatibility (values remain masked as `********` / `hasBody` in all API responses and redacted from logs). Webhook signing secrets (`Channel.secret`) are revealed once on creation, omitted from `GET /api/channels` responses and logs, and stored unencrypted in MongoDB in the MVP. **Recommendation:** Always configure `MONITOR_ENCRYPTION_KEY` in production.
- **In-Memory Manual Check & Webhook Dedupe Guards:** Concurrency protection for manual `check-now` and recent webhook delivery deduplication use in-memory `Set` caches per Node process. In multi-instance deployments, two instances could theoretically receive simultaneous manual `check-now` requests for the same monitor; moving those locks to MongoDB or Redis is planned future work.
- **Single-Region Probe Origin:** Health checks execute from the hosting region of the Node.js service; transient regional network issues cannot be cross-verified across multiple geographies.
- **Application Not Externally Security-Certified:** While security controls (Helmet, Origin validation, `415` JSON-only enforcement, rate limiting, Zod strict schemas, SSRF protection, and RBAC) have automated tests, an independent third-party penetration test has not been conducted.

---

## 4. Remaining Submission & Cleanup Items

- **Atlas Data Hygiene:** Temporary `Prod E2E` test workspaces created during live production E2E verification remain in Atlas pending local IP allowlisting (`27.61.60.21/32` or current ISP IP) and execution of the read-only + approved delete audit (`atlas_hygiene_audit.mjs`). API-created monitors and channels from the final smoke test run were already deleted via API.
- **Personal AI Review & Code0 Log (`docs/AI_USAGE.md`):** Author review checkboxes and 3–5 genuine Code0 VS Code session records remain to be completed by the author.
- **Pre-Evaluation Manual Walkthrough:** A personal click-through of https://statuspulse-4dz5.onrender.com is recommended prior to the technical interview (note Render Free tier cold-start wake delay of ~30–60s after 15 minutes of inactivity).
