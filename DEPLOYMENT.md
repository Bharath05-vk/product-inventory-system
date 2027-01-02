# Online deployment preparation

You may continue running completely offline locally (email delivery needs internet).
For online use, deploy the React build and Node/Express server as one HTTPS web
service, with a separate managed MySQL 8 database. Do not publish the development
ports 3000/5173 directly, and do not use a publicly exposed MySQL root account.

## Prepare your database
Back up the existing Stage 4 database. Import the trusted SQL dump into the
new managed schema using provider-supported MySQL tools (the dump excludes
sessions; the application creates them). Set up a least-privilege account
permitted to read/write application tables and create the session table at
first startup, ideally restricting database network access to the backend.
Use verified TLS and provide the database CA certificate to the backend
when required by the provider (DB_SSL_CA=/path/to/provider-ca.pem).
Test the database and import using non-production data first.

## Environment on the host
Set these as secure environment variables, never commit them to Git:
```dotenv
NODE_ENV=production
PORT=3000
HOST=0.0.0.0
APP_ORIGIN=https://your-real-domain.example
TRUST_PROXY=1
DB_HOST=your-managed-mysql-host
DB_PORT=3306
DB_USER=your-app-database-user
DB_PASSWORD=your-private-password
DB_NAME=your-managed-schema
DB_SSL_CA=/path/to/provider-ca.pem
SESSION_SECRET=generate_a_random_secret_at_least_32_characters
ENABLE_SIGNUP=false
EMAIL_WORKER_ENABLED=false
ENABLE_DB_BACKUP=false
```
TRUST_PROXY=1 is appropriate ONLY when exactly one trusted HTTPS-terminating
reverse proxy is in front of Express and direct access is blocked. Otherwise
configure the proxy architecture before enabling it. Use HTTPS only.
Generate a secret locally: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
Existing accounts continue to work. Admin can create staff accounts from
Manage users; public signup is disabled unless ENABLE_SIGNUP=true and private
invitation codes are configured. Configure SMTP credentials only when you
are ready; enable EMAIL_WORKER_ENABLED=true after checking restored settings.
Use provider-managed database backups online; the local web backup route is
disabled by default in production.

## Build and run
For a Docker-capable host, use the included Dockerfile.
For a Node-capable host without Docker, use:
```sh
npm ci --omit=dev
cd frontend && npm ci && npm run build && cd ..
node server.js
```
The host injects environment variables. Express serves frontend/dist and
supports deep links, so UI and API share one HTTPS origin. Health endpoint
/healthz indicates the running process. Set up HTTPS and route all traffic
through the host's trusted reverse proxy. Verify login, staff access,
order transactions and a direct /invoice/:id link.

Do not deploy .env, backups, old products.json, node_modules or your live
customer records to GitHub. Keep production and demo credentials separate.
This package is deployment-ready source/configuration, not a hosted service;
choose your actual server/database provider before going live.
