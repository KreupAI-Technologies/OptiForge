# ADR-0005: Retire the Django platform backend; NestJS is the single backend

*Status: Accepted*
*Date: 2026-12-16*
*Deciders: Bosco*
*Supersedes: [ADR-0004](./0004-dual-backend-django-and-nestjs.md). Amends: [ADR-0001](./0001-five-layer-architecture.md), [ADR-0003](./0003-oidc-provider-keycloak.md)*

## Context

ADR-0004 described two backends: an OptiForge platform in Django (`/backend/`) and the b3-erp domain services in NestJS (`/b3-erp/backend/`). Its 2026-07-04 addendum already consolidated all domain functionality on NestJS. The production-readiness review (2026-12-15) confirmed:

- The frontend (`/b3-erp/frontend/`) calls only the NestJS API (`NEXT_PUBLIC_API_URL`); no service reads `NEXT_PUBLIC_PLATFORM_API_URL`.
- Every platform concern the Django code was meant to own now exists in NestJS and is what runs: tenancy and per-company isolation (GAP-19, GAP-32), identity and local JWT with MFA (GAP-05), RBAC (GAP-02), audit trail (GAP-11), workflow, notifications and background jobs (GAP-13), observability (GAP-10).
- The Render demo never deployed Django; docker-compose started it, plus Celery and RabbitMQ that nothing else used.
- Keeping it meant a second language, dependency set, CI pipeline and security surface to patch for code that serves no request.

## Decision

1. The NestJS application in `b3-erp/backend/` is the only backend. New platform and domain work goes there.
2. The Django code is removed from `main`. It is preserved, unchanged, on the `archive/django-backend` branch (the last commit that contained it) and in git history: `git checkout archive/django-backend -- backend`.
3. docker-compose runs Postgres, Redis, the NestJS backend and the frontend. Celery, RabbitMQ and the two-schema Postgres init are gone.
4. ADR-0001's five-layer model (Platform → Core → Modes → Compliance → Packs) remains the target design for industry packs, to be realised as NestJS modules when a second industry is taken on; its `lint-imports` enforcement lived in the Django code and is retired with it.
5. ADR-0003 (Keycloak) stays deferred: login is the NestJS local JWT with MFA. External SSO, when a customer needs it, is added to NestJS as an OIDC client.

## Alternatives considered

- **Keep Django in the repo, unused.** No runtime cost, but it keeps misleading docs and onboarding ("read the dual-backend doc first"), a CI workflow, and dependency alerts for code nobody runs.
- **Port the Django platform design into NestJS first.** The equivalent features already exist in NestJS; porting would duplicate them.
- **Move it to a separate repository.** Possible later; a branch keeps it one command away without new repository administration.

## Consequences

- One stack to run, test, secure and deploy (Render demo, Azure or AWS, on-prem).
- The Django tests (layer seam, tenancy canaries, DR drill) no longer run; their intent is covered by the NestJS ratchet tests (tenancy coverage, access policy, migration drift) and integration specs.
- Docs that describe the dual-backend model (`docs/architecture-dual-backend.md`, `docs/architecture.md`, PRD and plans) are historical; they carry a pointer to this ADR.

## References

- Production-readiness review, GAP-18.
- [ADR-0004](./0004-dual-backend-django-and-nestjs.md) and its 2026-07-04 addendum.
