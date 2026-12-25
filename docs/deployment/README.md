# Deploying ManufacturingOS

One backend (NestJS, `backend`) and one frontend (Next.js,
`frontend`), on PostgreSQL and Redis, with S3-compatible object
storage for uploaded files. Every customer company lives in the same
database, separated by `companyId` (see [tenancy](../../CLAUDE.md)).

Related guides:
[auth cookies and domain layout](./auth-and-domains.md) ·
[backup, restore and disaster recovery](./backup-and-restore.md) ·
[production site on Render](./render-production.md)

## What you need

| Component | Version | Notes |
|---|---|---|
| PostgreSQL | 16 (15+ works) | TLS on, verified. The baseline migration creates the `uuid-ossp` extension, so the migrating user needs that right (managed services allow it). |
| Redis | 7 | Background jobs (Bull). Required in production; use a password, and TLS (`rediss://`) outside a private network. Not a store of record: see the backup guide. |
| Object storage | S3 API | AWS S3, Cloudflare R2, MinIO. Without it files go to `uploads/` on local disk, which must then be a persistent volume. |
| Backend | Node 22 | Image: `docker/backend/Dockerfile`. Port 3001, API under `/api/v1`. |
| Frontend | Node 22 | Image: `frontend/Dockerfile` (standalone) or `docker/frontend/Dockerfile`. Port 3000. `NEXT_PUBLIC_*` values are baked in at build time. |
| Router | any L7 proxy | Serves UI and API on one origin: `/api/` and `/socket.io/` to the backend, the rest to the frontend. |
| SMTP | optional | Notifications and scheduled reports. |
| Web Push (VAPID keys) | optional | Browser push for new notifications. Generate once with `npx web-push generate-vapid-keys`; set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:` contact). Keep the pair: a new pair drops every browser's subscription. |
| Twilio | optional | SMS. `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM_NUMBER` or `TWILIO_MESSAGING_SERVICE_SID`. Recipients need an international number (`+91...`) on their user account. |

## Backend settings

The full list with explanations is `backend/.env.example`. The
minimum for production:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DEPLOYMENT_ENV` | `production` (or `staging`). `demo` only for the public demo. |
| `DB_HOST` `DB_PORT` `DB_USERNAME` `DB_PASSWORD` `DB_DATABASE` (or `DATABASE_URL`) | the database; `DB_SSL=true`. AWS RDS also needs `DB_SSL_CA_FILE` (the RDS CA bundle). |
| `JWT_SECRET`, `JWT_REFRESH_SECRET`, `MFA_ENCRYPTION_KEY` | each `openssl rand -hex 32`, all different. **Keep `MFA_ENCRYPTION_KEY` forever** (changing it makes every user re-enrol two-factor sign-in) and back it up with the database. |
| `REDIS_URL` | `rediss://:password@host:6380/0` |
| `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION` (`S3_ENDPOINT` for R2/MinIO) | object storage |
| `FRONTEND_URL` | the address users open, e.g. `https://erp.acme.com` |
| `TRUST_PROXY` | number of proxies in front of the backend (usually 1) |
| `INITIAL_ADMIN_PASSWORD` | first boot only, then remove it |
| `METRICS_TOKEN` | bearer token for `/api/v1/metrics` (Prometheus) |
| `SMTP_HOST` `SMTP_PORT` `SMTP_SECURE` `SMTP_USER` `SMTP_PASSWORD` `SMTP_FROM` | the platform mail server (companies can use their own on IT Admin > Email). `SMTP_REQUIRE_TLS=true` refuses servers without STARTTLS. |
| `SSO_REDIRECT_URI` | optional: where identity providers send users back after single sign-on. Default `FRONTEND_URL/api/v1/auth/sso/callback` (right when UI and API share one origin). Each company sets its own provider on IT Admin > Security > SSO; the SSO client secret is sealed with `MFA_ENCRYPTION_KEY`. |

The backend checks its configuration at startup and **refuses to start** in
production on weak or missing secrets, a default database password, no
Redis, or contradictory cookie settings. It warns (in the log) about Redis
without a password and missing object storage.

## Health, metrics and logs

| Endpoint | Use |
|---|---|
| `GET /api/v1/health/live` | liveness: the process answers (container health check) |
| `GET /api/v1/health/ready` | readiness: database and Redis reachable (load balancer target) |
| `GET /api/v1/metrics` | Prometheus metrics with `Authorization: Bearer $METRICS_TOKEN` (HTTP requests and latency, background jobs) |

Logs are JSON lines on stdout with a `correlationId` per request (also
returned as `x-correlation-id`); error responses show only that id. Alert on:
`jobs_failed_total` rising, readiness failing, and rows in
`GET /api/v1/finance/ledger-outbox?status=FAILED`,
`GET /api/v1/inventory/stock-movement-outbox?status=FAILED`,
`GET /api/v1/admin/jobs` (system admins).

## Releasing a version

1. **Back up** (or confirm last night's backup and point-in-time recovery are
   healthy): see the backup guide.
2. **Build** both images from the same commit. Tag them with the commit SHA.
3. **Migrate** the database once, before the new backend takes traffic:
   `npm run migration:run:dist` in a one-off container of the new backend
   image (or set `DB_MIGRATIONS_RUN=true` on a single instance only;
   TypeORM does not lock against two instances migrating at once).
   `npm run migration:status:dist` lists what has run. Migrations are
   written to be additive; a migration that drops or rewrites data says so in
   its PR.
4. **Roll out** the backend, then the frontend. Wait for `/health/ready`.
5. **Smoke test**: sign in, open the dashboard, create and delete a draft
   document in a test company.

Rollback: redeploy the previous images. If the release's migrations must be
undone, `typeorm migration:revert -d dist/database/data-source.js` reverts
one at a time (each migration has a `down`); otherwise restore the pre-release
backup (see the backup guide). Prefer fixing forward when no data was lost.

## Hosting recipes

### docker-compose / on-prem

`docker-compose.yml` at the repo root runs Postgres, Redis, the backend, the
frontend and an nginx edge on one host.

```bash
cp .env.example .env        # set NESTJS_* secrets, POSTGRES_PASSWORD, PUBLIC_URL
docker compose up -d --build
```

- Put TLS in front (nginx `listen 443 ssl` in `docker/edge/nginx.conf`,
  or a corporate load balancer). Production cookies are Secure.
- Volumes: `postgres-data`, `uploads-data` (files, when S3 is not set) and
  `redis-data`. Back up the first two.
- For more than one host, move Postgres to a managed or replicated server
  and use object storage.

### Azure

| Piece | Service |
|---|---|
| Backend, frontend | Azure Container Apps (or App Service for Containers), images in Azure Container Registry |
| Router | Front Door or Application Gateway: `/api/*`, `/socket.io/*` to the backend, `/*` to the frontend |
| Database | Azure Database for PostgreSQL Flexible Server 16, zone-redundant HA for production |
| Redis | Azure Cache for Redis (TLS port 6380, `rediss://`) |
| Files | Azure Blob has no S3 API. Use an S3-compatible store (Cloudflare R2, or MinIO in front of Blob), or the local `uploads/` path on an Azure Files mount shared by every backend replica |
| Secrets | Key Vault references in the container app's settings |

`DB_SSL=true` works as is (public CA). `TRUST_PROXY=1` behind Front Door or
Application Gateway alone; add one per extra hop.

### AWS

| Piece | Service |
|---|---|
| Backend, frontend | ECS Fargate (or App Runner), images in ECR |
| Router | Application Load Balancer rules: `/api/*`, `/socket.io/*` to the backend target group, default to the frontend; CloudFront in front optional |
| Database | RDS for PostgreSQL 16 Multi-AZ (or Aurora PostgreSQL); `DB_SSL_CA_FILE` = RDS CA bundle baked into the image or mounted |
| Redis | ElastiCache for Redis with in-transit encryption and AUTH |
| Files | S3 bucket with versioning; access through a task role is not supported yet, so use an IAM user's keys from Secrets Manager |
| Secrets | Secrets Manager / SSM Parameter Store injected as environment variables |

Target-group health check: `/api/v1/health/ready`. `TRUST_PROXY=1` behind the
ALB alone, 2 with CloudFront in front.

### Render (demo only)

`render.yaml` deploys the demo at https://optiforge.kreup.ai with sample
data, behind username and password sign-in: `DEPLOYMENT_ENV=demo`, free
Postgres on Neon. It is not a production layout: no Redis, no two-factor
sign-in for administrators, two sites (cookies need the frontend proxy, see
[auth-and-domains](./auth-and-domains.md)). To open it without a login, set
`DEMO_MODE=true` on the backend and build the frontend image with
`NEXT_PUBLIC_DEMO_MODE=true`.

A real site on Render uses a different blueprint, `render.production.yaml`: see
[render-production](./render-production.md).

## New customer company

Sign in as a system admin and `POST /api/v1/companies` with `name`, `taxId`
and `registrationNumber`. The company gets its chart of accounts, taxes,
statuses and approval chains at once. Then create its users and roles from
the IT admin screens; send `x-company-id` (the UI does) when a system admin
works inside a company.

## Pre-production checklist

- [ ] Secrets generated for this environment, stored in the platform's secret store; `MFA_ENCRYPTION_KEY` backed up separately.
- [ ] Database: TLS verified, automated backups + point-in-time recovery on, a restore drill done (backup guide).
- [ ] Redis with a password; object storage bucket with versioning.
- [ ] One origin for UI and API; `FRONTEND_URL` and `TRUST_PROXY` set.
- [ ] Initial admin signed in, two-factor enrolled, `INITIAL_ADMIN_PASSWORD` removed.
- [ ] Metrics scraped, alerts on readiness, failed jobs and failed outbox rows.
- [ ] Any credential that has ever been committed to the repository (e.g. the old Neon password) rotated.
