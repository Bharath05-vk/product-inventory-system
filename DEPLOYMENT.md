# StockFlow — Dual-Mode Deployment Guide

StockFlow uses a **single codebase** that supports both localhost development
and free-tier online deployment (separately hosted frontend and backend).

| Component | Localhost | Online (Production) |
|---|---|---|
| React Frontend | Vite dev server (`http://127.0.0.1:5173`) | Vercel (static build + `/api/*` rewrite) |
| Express Backend | Node.js (`http://127.0.0.1:3000`) | Render Web Service (`npm run start:prod`) |
| MySQL Database | Local MySQL 8 (`127.0.0.1:3306`) | Cloud MySQL 8 with verified TLS |
| Email Transport | Gmail SMTP (`EMAIL_MODE=smtp`) | Brevo HTTPS REST API (`EMAIL_MODE=brevo`) |

*(Combined single-container Docker hosting via `Dockerfile` is also preserved.)*

---

## 1. Localhost Setup (Existing Workflow Unchanged)

Keep your existing `.env` file (do not replace it with `.env.example` or commit it).

**Terminal 1 — Backend (project root):**
```powershell
npm start
# equivalent to: node --env-file=.env server.js
```

**Terminal 2 — Frontend:**
```powershell
cd frontend
npm run dev
```

Open `http://127.0.0.1:5173` (use `127.0.0.1` consistently; cookies differ between `localhost` and `127.0.0.1`).
Vite proxies `/api/*` to `http://127.0.0.1:3000`.
In SMTP mode (`EMAIL_MODE=smtp`, default when unset), `EMAIL_FROM` falls back to `EMAIL_USER` if left blank.

---

## 2. Cloud MySQL Preparation

1. Provision a managed MySQL 8 database (e.g., Aiven or TiDB Cloud Serverless).
2. Back up your local database and import the trusted SQL dump into the cloud schema using provider tools or MySQL Workbench (sessions are excluded; StockFlow creates the `sessions` table at startup).
3. Create a least-privilege app database user with read/write access to application tables and permission to create the `sessions` table at first startup. Do not expose a public `root` account.
4. Configure **verified TLS** (StockFlow always sets `rejectUnauthorized: true` and never disables certificate verification):
   - Use **`DB_SSL=true`** if the provider uses a certificate signed by a public CA in Node's trust store.
   - Use **`DB_SSL_CA=/path/to/ca.pem`** if you mount a CA certificate file.
   - Use **`DB_SSL_CA_PEM`** if you paste the provider's PEM certificate directly into Render's environment variable (escaped `\n` newlines are automatically converted).
5. Test connectivity on non-production data before going live.

### Backup & Restore in Cloud Hosting
- The built-in web backup route (`GET /api/backup`) is **disabled by default in production** (`ENABLE_DB_BACKUP=false`, returns `403`).
- Cloud hosts generally do not ship `mysqldump`/`mysql` CLI tools or allow arbitrary `CREATE DATABASE` privileges, so `restore-db.js` is intended for local recovery only.
- Use your cloud database provider's native automated backups and snapshots online.

---

## 3. Render Backend Deployment (API-Only)

Use the included [render.yaml](render.yaml) Blueprint, or configure a Node Web Service manually with:

- **Plan**: Free
- **Build Command**: `npm ci --omit=dev`
- **Start Command**: `npm run start:prod` *(runs `node server.js` — no `.env` file needed)*
- **Health Check Path**: `/healthz`

Set these environment variables in Render (never commit secrets):

```dotenv
NODE_ENV=production
SERVE_FRONTEND=false
TRUST_PROXY=1
APP_ORIGIN=https://your-app.vercel.app
# Optional comma-separated additional HTTPS origins (e.g. custom domain):
# TRUSTED_ORIGINS=https://inventory.yourdomain.com
DB_HOST=your-cloud-mysql-host
DB_PORT=3306
DB_USER=your-app-db-user
DB_PASSWORD=your-private-password
DB_NAME=your-cloud-schema
# Choose the TLS option required by your MySQL provider:
DB_SSL=true
# DB_SSL_CA=/etc/secrets/ca.pem
# DB_SSL_CA_PEM=-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----
SESSION_SECRET=generate_at_least_32_random_characters
ENABLE_SIGNUP=false
ENABLE_DB_BACKUP=false
EMAIL_MODE=brevo
EMAIL_FROM_NAME=StockFlow
EMAIL_FROM=verified-sender@yourdomain.com
BREVO_API_KEY=your-brevo-api-key
ADMIN_EMAIL=admin@yourdomain.com
EMAIL_WORKER_ENABLED=false
```

Generate a strong `SESSION_SECRET` locally:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Keep `EMAIL_WORKER_ENABLED=false` during initial deployment until login, orders, and your Brevo sender address are verified.

---

## 4. Vercel Frontend Deployment

1. Import the GitHub repository in Vercel and set **Root Directory** to `frontend`.
2. **Framework Preset**: Vite (Build command: `npm run build`, Output directory: `dist`).
3. Edit [frontend/vercel.json](frontend/vercel.json) and replace `REPLACE_WITH_RENDER_BACKEND_URL` with your actual Render backend hostname (without a trailing slash):
   ```json
   {
     "rewrites": [
       {
         "source": "/api/(.*)",
         "destination": "https://your-stockflow-backend.onrender.com/api/$1"
       },
       {
         "source": "/(.*)",
         "destination": "/index.html"
       }
     ]
   }
   ```
   *(The `/api/(.*)` rewrite MUST stay before `/(.*)` so API requests, PDF downloads, and CSV imports reach Render while React Router deep links like `/invoice/42` resolve to `index.html`.)*
4. **Do NOT add any backend secrets as `VITE_*` variables on Vercel.** The frontend uses only relative `/api/...` URLs and requires zero secrets.

---

## 5. How Proxy, Cookies & Security Work

Traffic flows: `Browser → Vercel (HTTPS) → Render (HTTPS) → Cloud MySQL (TLS)`.

- **First-party cookies**: Because the browser only calls `https://your-app.vercel.app/api/...`, the `stockflow.sid` cookie stays **first-party and same-origin**. `HttpOnly`, `Secure`, and `SameSite=Strict` all remain enabled with zero weakening and no CORS wildcards.
- **Origin / CSRF protection**: The browser sends `Origin: https://your-app.vercel.app` and `Sec-Fetch-Site: same-origin`, matching `APP_ORIGIN` in `security.js`. Non-HTTPS origins are rejected in production.
- **Logout cookie cleanup**: `res.clearCookie` mirrors `path`, `httpOnly`, `secure`, and `sameSite` attributes so strict browsers clear the cookie reliably over HTTPS.
- **`TRUST_PROXY=1` & rate limiting**: `TRUST_PROXY=1` trusts Render's TLS-terminating proxy so Express recognizes HTTPS (`req.secure === true`) and emits `Secure` cookies. Because requests traverse Vercel before Render, `req.ip` may reflect Vercel's egress IP rather than individual visitor IPs — meaning login/signup rate limits (`30 / 15 min`) could be shared across concurrent users. Do not raise `TRUST_PROXY` blindly without verifying exact `X-Forwarded-For` hops on your host.

---

## 6. Dual-Mode Email (`EMAIL_MODE`)

| Mode | Use Case | Required Env Vars |
|---|---|---|
| `smtp` *(default)* | Localhost (Gmail SMTP) | `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS` (`EMAIL_FROM` optional — falls back to `EMAIL_USER`) |
| `brevo` | Online hosting (HTTPS API) | `BREVO_API_KEY`, **provider-verified `EMAIL_FROM`** (`EMAIL_FROM_NAME` optional, defaults to `StockFlow`) |

- Brevo uses Node's built-in `fetch()` against `https://api.brevo.com/v3/smtp/email` (no extra npm packages required).
- PDF attachments stored in `email_history` are sent as base64 in Brevo's `attachment` array; retries send the exact original PDF bytes.
- Verify your sender email inside Brevo before setting `EMAIL_WORKER_ENABLED=true`.

---

## 7. Free Hosting Limitations

- **Render Free Tier sleep**: Web services spin down after ~15 minutes of inactivity; the first request incurs a ~30–60s cold start. While asleep, `setInterval(email.tick, 60000)` pauses — queued emails stay safely in MySQL `email_history` and process after wake-up. If a restart interrupts a job mid-send, a row stuck in `sending` status must be reset manually.
- **SMTP blocked on free hosts**: Use `EMAIL_MODE=brevo` (HTTPS port 443) online instead of Gmail SMTP.
- **Vercel rewrite timeouts**: Large requests can hit proxy timeouts; keep online database backups disabled and use cloud provider snapshots instead.
- **Vercel Preview URLs**: Dynamic preview deployment URLs will not match `APP_ORIGIN` unless explicitly listed in `TRUSTED_ORIGINS` (HTTPS only).
- **Brevo Free Plan**: Daily send quota applies (check current Brevo limits) and total email + PDF size must stay well below 20 MB.

---

## 8. Combined Docker Hosting (Optional Alternative)

For single-container hosting (both React build and Express served from one origin):
```sh
docker build -t stockflow .
docker run -p 3000:3000 --env-file .env stockflow
```
Because `frontend/dist/index.html` exists inside the Docker image, `server.js` automatically enables static serving and SPA fallback unless `SERVE_FRONTEND=false` is explicitly set.

---

## 9. Post-Deployment Verification Checklist

1. `GET https://your-backend.onrender.com/healthz` returns `{"status":"ok"}`.
2. Open `https://your-app.vercel.app` and verify Admin login, Staff login, refresh persistence, role restrictions, and logout.
3. Open a direct invoice route (`https://your-app.vercel.app/invoice/<id>`) and download the PDF through the Vercel proxy.
4. Confirm `GET /api/backup` returns `403` in production.
5. Verify a Brevo test email and an invoice PDF attachment before enabling `EMAIL_WORKER_ENABLED=true`.
6. Never deploy `.env`, backups, `node_modules`, or live customer data to GitHub.
