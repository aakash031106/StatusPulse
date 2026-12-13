# StatusPulse Deployment Guide (MongoDB Atlas + Render)

StatusPulse deploys as a **single-origin Node.js service**: Express serves both the API (`/api/*`) and the built React application (`client/dist`), eliminating production CORS complexity and enabling `Secure`, `SameSite=Lax`, HTTP-only authentication cookies.

---

## 1. MongoDB Atlas Setup

1. Create a free (M0) or dedicated cluster in **MongoDB Atlas**.
2. Create a database user with `readWrite` permissions on the `statuspulse` database (avoid special characters that break URL parsing, or URL-encode them).
3. Configure **Network Access** in Atlas to allow connections from your Render service outbound IPs (or `0.0.0.0/0` if using dynamic Render free-tier IPs, paired with strong Atlas credentials).
4. Copy the connection string (`mongodb+srv://<user>:<password>@<cluster>.mongodb.net/statuspulse?retryWrites=true&w=majority`).

---

## 2. Render Web Service Configuration

A Render Blueprint is provided in [render.yaml](../render.yaml). You can deploy either via Blueprint or manually as a **Web Service**:

- **Root Directory:** _(leave empty / repository root)_
- **Runtime:** `Node`
- **Build Command:**
  ```bash
  npm run install:all && npm run build
  ```
- **Start Command:**
  ```bash
  npm start
  ```
- **Health Check Path:**
  ```text
  /api/health
  ```

---

## 3. Production Environment Variables

Configure these environment variables in the Render dashboard (**never** commit secrets to Git):

| Variable | Required Value / Guidance |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `5000` (or Render's injected `PORT`) |
| `MONGODB_URI` | Your MongoDB Atlas `mongodb+srv://...` URI |
| `JWT_SECRET` | Cryptographically random string, **minimum 32 characters** |
| `PUBLIC_BASE_URL` | Exact deployed Render origin, e.g. `https://statuspulse.onrender.com` (no trailing slash) |
| `CLIENT_ORIGIN` | Same as `PUBLIC_BASE_URL` in single-origin production |
| `TRUST_PROXY` | `1` (Render terminates TLS behind a reverse proxy) |
| `RATE_LIMIT_ENABLED` | `true` |
| `ALLOW_PRIVATE_TARGETS` | `false` (**mandatory** — startup refuses `true` in production) |
| `MAX_MONITORS_PER_WORKSPACE` | `25` |
| `MONITOR_ENCRYPTION_KEY` | Optional (recommended): random 32+ character key for AES-256-GCM encryption of monitor headers/bodies at rest |

> **Note:** `/api/demo/*` endpoints are automatically disabled when `NODE_ENV=production`.

---

## 4. Startup Validation & Graceful Shutdown

At startup, `server/src/config/env.js` validates every environment variable with Zod and immediately exits if:
- `JWT_SECRET` is shorter than 32 characters in production.
- `ALLOW_PRIVATE_TARGETS` is `true` in production.
- Required variables are missing or malformed.

On `SIGTERM` (sent by Render during redeploys), `server/src/index.js` stops scheduling new monitor checks, waits up to 10 seconds for active checks to settle, closes the HTTP server, and disconnects Mongoose cleanly.

---

## 5. Post-Deployment Verification

After Render finishes building and deploying:

1. Check `GET https://<your-app>.onrender.com/api/health` → expect HTTP `200` with `{"status":"ok","database":"connected"}`.
2. Open `https://<your-app>.onrender.com` in a browser and register your production workspace.
3. Confirm cookies in DevTools show `HttpOnly`, `SameSite=Lax`, and `Secure`.
4. Create a monitor targeting a public HTTPS health endpoint and run **Check Now**.
5. Verify private IP rejection by attempting to register `http://127.0.0.1/` or `http://169.254.169.254/` (expect `400 INVALID_MONITOR_URL`).
