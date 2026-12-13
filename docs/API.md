# StatusPulse API Documentation

All endpoints are served under `/api` on the same origin as the frontend in production.

## Authentication & Conventions

- **Session Cookie:** `sp_token` (HTTP-only, `SameSite=Lax`, `Secure` in production, 1-day expiry, HS256 JWT containing only `sub`).
- **Content-Type:** State-changing requests with bodies (`POST`, `PUT`, `PATCH`, `DELETE`) require `Content-Type: application/json`; otherwise `415 Unsupported Media Type` is returned.
- **Origin Check:** State-changing requests with an `Origin` header must match `PUBLIC_BASE_URL` (or `CLIENT_ORIGIN` in development); otherwise `403 ORIGIN_NOT_ALLOWED`.
- **Error Envelope:**
  ```json
  {
    "error": {
      "code": "ERROR_CODE",
      "message": "Readable error message",
      "details": {}
    }
  }
  ```

---

## Health & Demo

### `GET /api/health`
Returns server and MongoDB connectivity status (`200 ok` or `503 degraded`).

### `GET /api/demo/*` & `POST /api/demo/echo`
Controlled local development fixtures (disabled in production unless `ENABLE_DEMO_ENDPOINTS=true`):
- `GET /api/demo/healthy` — 200 JSON `{ status: "ok" }`
- `GET /api/demo/error` — 500 error
- `GET /api/demo/slow?delayMs=2500` — delayed 200 response
- `GET /api/demo/unavailable` — 503 error
- `GET /api/demo/mismatch` — 200 JSON with `status: "degraded"`
- `POST /api/demo/echo` — echoes JSON body key names

---

## Auth (`/api/auth`)

Rate limit: **10 requests / 15 min / IP** on `/register` and `/login`.

| Method | Path | Auth | Body / Notes |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | `{ name, email, password (10-72), workspaceName }` — creates workspace + `owner` + cookie |
| `POST` | `/api/auth/login` | Public | `{ email, password }` — constant-time verification |
| `POST` | `/api/auth/logout` | Public | Clears `sp_token` cookie |
| `GET` | `/api/auth/me` | Cookie | Returns current user + workspace |
| `PATCH` | `/api/auth/profile` | Cookie | `{ name?, currentPassword?, newPassword? }` |

---

## Workspace & Members (`/api/workspace`)

| Method | Path | Role | Description |
|---|---|---|---|
| `GET` | `/api/workspace` | All | Workspace details & status page settings |
| `PATCH` | `/api/workspace` | `owner`, `admin` | Update `name` and `statusPage: { enabled, title, description }` |
| `GET` | `/api/workspace/members` | All | List workspace members |
| `POST` | `/api/workspace/members` | `owner`, `admin` | Add member (`owner` can add `admin`/`member`/`viewer`; `admin` adds `member`/`viewer`) |
| `PATCH` | `/api/workspace/members/:userId` | `owner`, `admin` | Update role (cannot modify `owner` or own role) |
| `DELETE` | `/api/workspace/members/:userId` | `owner`, `admin` | Remove member (`owner` cannot be removed) |

---

## Monitors (`/api/monitors`)

Max **25** monitors per workspace. Header values are masked as `********` and request body is exposed only as `hasBody: boolean`.

| Method | Path | Role | Description |
|---|---|---|---|
| `POST` | `/api/monitors` | `owner`, `admin`, `member` | Create monitor (`GET`/`HEAD`/`POST`, up to 10 headers, 10 KB body, interval `60`/`300`/`900`) |
| `GET` | `/api/monitors` | All | Paginated list (`page`, `limit`, `search`, `status`, `lastStatus`, `sortBy`, `sortOrder`) |
| `GET` | `/api/monitors/:id` | All | Monitor detail (404 across workspaces) |
| `PATCH` | `/api/monitors/:id` | `owner`, `admin`, `member` | Update monitor; empty/`********` header values retain stored values |
| `DELETE` | `/api/monitors/:id` | `owner`, `admin` | Delete monitor and its checks, stats, and incidents |
| `POST` | `/api/monitors/:id/pause` | `owner`, `admin`, `member` | Pause monitor |
| `POST` | `/api/monitors/:id/resume` | `owner`, `admin`, `member` | Resume monitor and schedule immediate check |
| `POST` | `/api/monitors/:id/check-now` | `owner`, `admin`, `member` | Execute immediate check (10 req/min/user; blocks concurrent duplicate checks) |
| `GET` | `/api/monitors/:id/checks` | All | Paginated check history (`page`, `limit`, `period`, `ok`) |
| `GET` | `/api/monitors/:id/stats` | All | Uptime (24h/7d/30d/90d), avg latency, daily uptime, latency history, status buckets |

---

## Incidents (`/api/incidents`)

| Method | Path | Role | Description |
|---|---|---|---|
| `GET` | `/api/incidents` | All | Paginated incidents (`page`, `limit`, `status`, `monitorId`, `search`) |
| `GET` | `/api/incidents/:id` | All | Incident details and timeline |
| `POST` | `/api/incidents/:id/acknowledge` | `owner`, `admin`, `member` | `open` → `acknowledged` |
| `POST` | `/api/incidents/:id/notes` | `owner`, `admin`, `member` | Append timeline note (`{ message }`, max 200 entries) |
| `POST` | `/api/incidents/:id/resolve` | `owner`, `admin`, `member` | `open`/`acknowledged` → `resolved` (`autoResolved: false`) |

---

## Overview (`/api/overview`)

| Method | Path | Role | Description |
|---|---|---|---|
| `GET` | `/api/overview` | All | Monitor counts, open incidents, 24h uptime/latency, recent incidents & activity |
| `GET` | `/api/overview/stats` | All | Uptime trends, hourly latency trends, and status distribution (`period=24h\|7d\|30d`) |

---

## Webhook Channels (`/api/channels`)

Max **5** channels per workspace. Signing secret is returned **only once** upon creation.

| Method | Path | Role | Description |
|---|---|---|---|
| `GET` | `/api/channels` | `owner`, `admin`, `member` | List channels (secrets omitted) |
| `POST` | `/api/channels` | `owner`, `admin`, `member` | Create webhook channel (`{ name, url, events, enabled }`) |
| `PATCH` | `/api/channels/:id` | `owner`, `admin`, `member` | Update channel |
| `DELETE` | `/api/channels/:id` | `owner`, `admin`, `member` | Delete channel |

### Webhook Verification Headers
- `X-StatusPulse-Event`: `incident.opened` or `incident.resolved`
- `X-StatusPulse-Delivery`: UUID event identifier
- `X-StatusPulse-Timestamp`: ISO-8601 UTC timestamp
- `X-StatusPulse-Signature`: `sha256=<hmac-sha256-hex-of-raw-json-body>`

Verify on the receiver by computing `crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex')` and comparing with `crypto.timingSafeEqual`.

---

## Public Status Page (`/api/public`)

Rate limit: **60 requests / min / IP**.

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/public/status/:slug` | Public | Public monitors (`isPublic: true` only), overall status, 90-day uptime history (with 30-day raw fallback), recent incidents |
