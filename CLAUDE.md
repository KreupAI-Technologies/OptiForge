# ManufacturingOS — Claude Code Configuration

## Project Overview

**ManufacturingOS** (OptiForge) is a multi-tenant SaaS manufacturing ERP. B3 MACBIS (kitchen equipment) is one customer among others. It deploys to Render (demos), Azure or AWS (customers), and on-prem.

## Tech Stack

One backend and one frontend. The former Django platform backend was retired ([ADR-0005](docs/adr/0005-retire-django-backend.md)); it is preserved on the `archive/django-backend` branch. Do not add Python services.

### Backend — NestJS
- **Path:** [`/backend/`](backend/)
- **Stack:** NestJS 10 + TypeORM + PostgreSQL; Prisma client on the same database for modules that already use it (Prisma never migrates: schema changes are hand-written TypeORM migrations)
- **Owns everything:** tenancy (per-company isolation), identity (local JWT + MFA), RBAC, audit trail, workflow and approvals, notifications, background jobs (Bull + Redis), and all business modules (HR, CRM, Sales, CPQ, Procurement, Inventory, Logistics, Finance, Production, Projects, Quality, After-sales, IT-admin, Reports, Support, ...)
- **Port:** 3001, API prefix `/api/v1`

### Frontend — Next.js
- **Path:** [`/frontend/`](frontend/) — the live UI
- **Stack:** Next.js 15 + React 19 + TypeScript + TailwindCSS + shadcn + Radix UI
- **API:** `NEXT_PUBLIC_API_URL` → the NestJS backend (`http://localhost:3001/api/v1` locally); auth is an HttpOnly cookie set by the backend.

## Development Commands

```bash
# Full stack via docker-compose (Postgres, Redis, backend, frontend)
cp .env.example .env         # set the NESTJS_* secrets
docker-compose up -d

# --- or without Docker: both apps with one command (backend :3001, frontend :3000) ---
npm run install:all
npm run dev

# --- or run components individually ---

# Backend
cd backend
npm ci
npm run start:dev            # :3001

# Frontend
cd frontend
npm ci
npm run dev                  # :3000
```

## Key Directories

Frontend and backend are separate apps in one repo, by design ([ADR-0006](docs/adr/0006-root-layout-separate-apps.md)).


- [`/backend/src/modules/`](backend/src/modules/) — business modules
- [`/backend/src/common/`](backend/src/common/) — cross-cutting: tenancy, access policy, audit, jobs, numbering, seeding, metrics, validation
- [`/backend/src/database/migrations/`](backend/src/database/migrations/) — TypeORM migrations (the only way the schema changes)
- [`/backend/test/`](backend/test/) — Jest unit specs and `*.pg.spec.ts` integration specs (run when `TENANT_TEST_DATABASE_URL` is set)
- [`/frontend/src/app/`](frontend/src/app/) — Next.js App Router pages
- [`/frontend/src/services/`](frontend/src/services/) — typed API clients
- [`/frontend/src/lib/api-client.ts`](frontend/src/lib/api-client.ts) — Axios instance for the backend

## Where Things Live — Quick Rules

- **Any new feature, platform or business:** a NestJS module under `backend/src/modules/<module>/`, TypeORM entities with a `companyId` column, and a migration.
- **Cross-cutting concerns** (tenancy, access control, audit, background jobs, numbering): reuse `backend/src/common/`; the ratchet tests under `test/unit/common/` fail when a new table, controller, raw SQL file or job handler skips them.

## Enabled Capabilities

The following Claude capabilities are configured for this project:

| Capability | Description |
|------------|-------------|
| `workflow-manager` | Workflow engine design, state machines, approval processes |
| `ai-automation` | AI features, ML models, predictive analytics |
| `platform-capabilities` | Platform features, modules, user journeys |
| `developer-guidelines` | Coding standards, API conventions, security |
| `business-ops-marketing-manager` | Demos, sales materials, marketing content |
| `linkedin-expert` | Social media content, blog articles |
| `kreupai-solution-architect` | RFP analysis, solution architecture, proposals |
| `landing-page-developer` | High-converting landing pages |
| `backend-engineer` | Database schemas, APIs, frontend-backend wiring |
| `quality-assurance-engineer` | Testing, QA processes, automation |

Detailed capability documentation lives in [`.claude/capabilities/`](.claude/capabilities/).

## Status

Phases 1–6 have merged into `main`. See the PR list for detail: [`feat(phase-1)` … `feat(phase-6)`](https://github.com/KreupAI-Technologies/OptiForge/pulls?q=is%3Apr+phase+merged%3Atrue). The README "Status" table is the source of truth for phase-level progress.

## Further Reading

- [README.md](README.md) — overview + getting-started
- [ADR-0005: One backend](docs/adr/0005-retire-django-backend.md) — why Django was retired
- [docs/deployment/](docs/deployment/README.md) — deploying, auth/domain layout, backup and disaster recovery
- [docs/README.md](docs/README.md) — index of all project documentation
