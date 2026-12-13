# Architectural Decision Records (ADRs)

## ADR-001: Single-Origin Express Deployment with HTTP-Only Cookie JWT
- **Decision:** Serve `client/dist` and `/api/*` from one Express process, storing the HS256 JWT (`{ sub: userId }`) in an HTTP-only `SameSite=Lax` cookie (`sp_token`).
- **Rationale:** Eliminates CORS complexity in production, prevents XSS JavaScript access to tokens (`localStorage` avoided), and simplifies deployment to a single Render Web Service.

## ADR-002: Pre-Resolved Pinned Socket Lookup for SSRF Protection
- **Decision:** Resolve DNS once via `dns.promises.lookup(..., { all: true })`, validate every returned IP with `ipaddr.js`, and pass a custom `lookup` callback to `http.Agent`/`https.Agent` with `servername` preserved.
- **Rationale:** Prevents DNS rebinding (TOCTOU between DNS check and TCP connect) without breaking TLS certificate verification or SNI for HTTPS monitors.

## ADR-003: Self-Scheduling `setTimeout` + Atomic MongoDB Lease Instead of `node-cron`
- **Decision:** Claim due monitors via `Monitor.findOneAndUpdate` with a `lockedUntil` lease inside a non-overlapping `setTimeout` loop.
- **Rationale:** Guarantees no overlapping ticks in a single process, supports safe horizontal scaling across multiple instances without external Redis queues, and recovers automatically from crashed worker leases.

## ADR-004: Partial Unique Index for Active Incidents
- **Decision:** Create a MongoDB partial unique index on `Incident` (`{ monitorId: 1 }`, `{ unique: true, partialFilterExpression: { isActive: true } }`).
- **Rationale:** Enforces the invariant "at most one active incident per monitor" at the database layer rather than relying solely on application-level read-then-write checks.

## ADR-005: Plaintext Monitor Secrets in MVP with Response Masking
- **Decision:** Store monitor custom header values and request bodies in MongoDB (masked as `********` and `hasBody` in all API responses) without envelope encryption in the MVP.
- **Rationale:** Keeps MVP key management simple while ensuring secrets never leak over the API or in Pino logs. Envelope encryption at rest (AES-256-GCM with KMS/master key) is documented as future work.
