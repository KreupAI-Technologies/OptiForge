# OptiForge / ManufacturingOS

**A layered multi-industry manufacturing ERP.** OptiForge is structured as five layers — Platform → Core → Modes → Compliance → Industry Packs — with a strict core/pack seam: every layer depends only on layers below it, and industry-specific logic lives exclusively in packs. B3 MACBIS kitchen equipment is the first customer and the KitchenEquipment pack is the only industry pack shipping in v1.

This repo holds the monorepo:

- **Backend (NestJS 10 + TypeORM + PostgreSQL)** at [`/b3-erp/backend/`](b3-erp/backend/) — the only backend: multi-company tenancy, identity (JWT + MFA), access control, audit trail, workflow, background jobs, and every business module (HR, CRM, Sales, CPQ, Procurement, Inventory, Finance, Production, Logistics, Projects, Quality, After-sales, ...).
- **Frontend (Next.js 15 + React 19 + TypeScript + shadcn)** at [`/b3-erp/frontend/`](b3-erp/frontend/) — the UI, which calls the backend through `NEXT_PUBLIC_API_URL`.

An earlier Django platform backend was retired in [ADR-0005](docs/adr/0005-retire-django-backend.md); it is kept on the `archive/django-backend` branch.

---

## For a new developer: read these, in order

1. [`CLAUDE.md`](./CLAUDE.md) — stack, directories and where new code goes.
2. [`docs/adr/README.md`](./docs/adr/README.md) — decisions log, ADR-0005 first. Read before making an architectural choice; add an ADR before committing one.
3. [`docs/README.md`](./docs/README.md) — index of all project documentation.
4. [`docs/deployment/`](./docs/deployment/README.md) — deploying (on-prem, Azure, AWS), backup and disaster recovery.
5. [`docs/ci.md`](./docs/ci.md) — the test pipeline and required checks.

The brainstorm, PRD and plan for the layered multi-industry design (in `docs/brainstorms`, `docs/prds`, `docs/plans`) describe the original Django-based design and are kept as history.

---

## The Five-Layer Architecture

OptiForge is structured as **five explicit layers**, each depending only on layers below it:

1. **Layer 1: Platform** — Identity, Tenancy, Audit, API Gateway, Extensions Framework.
2. **Layer 2: Core Modules** — 21 industry-agnostic modules across 12 domains.
3. **Layer 3: Mode Extensions** — Discrete, Process, Job-Shop, ETO, Repetitive modes.
4. **Layer 4: Compliance Packs** — 21 CFR Part 11, IATF 16949, AS9100.
5. **Layer 5: Industry Packs** — KitchenEquipment, Pharma, Automotive, etc.

### The Strict Seam Rule
The load-bearing architectural contract is: **add an extension point, don't patch core.**
A pack may *read* core entities, *extend* them via declared extension points, and *observe* core events — but it may not write directly to core tables, override core logic, or fork core code. If a pack needs something core doesn't expose, you must add an extension point to core.

Cross-layer import violations are strictly forbidden and enforced by CI linters.
- Core cannot import from Packs
- Packs cannot import from other Packs
- Platform cannot import from Core, Modes, Compliance, or Packs

---

## Getting started

Preferred path: docker-compose brings up Postgres, Redis, the backend and the frontend.

```bash
git clone https://github.com/KreupAI-Technologies/OptiForge.git
cd OptiForge

cp .env.example .env          # set the NESTJS_* secrets (openssl rand -hex 32)
docker-compose up -d

# Frontend:  http://localhost:3000
# Backend:   http://localhost:3001/api/v1  (health: /api/v1/health)
```

### Without Docker

```bash
npm run install:all   # root + backend + frontend dependencies
npm run dev           # backend (3001) + frontend (3000)

# or one at a time
npm run dev:domain    # backend  — port 3001
npm run dev:web       # frontend — port 3000
```

The backend reads its settings from `b3-erp/backend/.env` (see `b3-erp/backend/.env.example`): database, JWT secrets, Redis. With `DB_MIGRATIONS_RUN=true` it applies its migrations at start.

---

## Where to ask questions

- **Architectural question:** open a GitHub Discussion under the "Architecture" category, or an ADR draft in `docs/adr/`.
- **Bug in an existing module:** file a GitHub issue with the relevant `module:*` or `pack:*` label.
- **Scope dispute on an existing issue:** comment on the issue. If the dispute is about cutting scope from Phase 1, the default answer is "no, add it to Phase 2+."

---

## Status

| Phase | Status |
|---|---|
| **Phase 1 (Tracer Bullet)** | ✅ Merged ([#106](https://github.com/KreupAI-Technologies/OptiForge/pull/106)) |
| **Phase 2 (Platform Depth)** | ✅ Merged ([#107](https://github.com/KreupAI-Technologies/OptiForge/pull/107)) |
| **Phase 3 (Demand + Design Half)** | ✅ Merged ([#108](https://github.com/KreupAI-Technologies/OptiForge/pull/108)) |
| **Phase 4 (Execution Half + Migration)** | ✅ Merged ([#109](https://github.com/KreupAI-Technologies/OptiForge/pull/109)) |
| **Phase 5 (Hardening + Go-Live)** | ✅ Merged ([#110](https://github.com/KreupAI-Technologies/OptiForge/pull/110)) |
| **Phase 6 (Celery publisher + BOQ upload UI)** | ✅ Merged ([#111](https://github.com/KreupAI-Technologies/OptiForge/pull/111)) |
| **Backend-improvement milestone** | 🔄 In progress ([milestone 2](https://github.com/KreupAI-Technologies/OptiForge/milestone/2)) — docs, soft-delete/audit, pagination, compose, CI across both backends |
