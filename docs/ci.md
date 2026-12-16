# CI / workflows — trigger matrix and required checks

GitHub Actions workflows for `main` and pull requests. This page documents what each job is for and which ones should be branch-protection `required` checks.

> GitHub Actions is currently switched off for this repository on purpose; tests run locally before each merge. These notes describe the pipeline for when it is turned back on.

## Workflows

| Workflow | File | Scope | Triggers |
|---|---|---|---|
| **CI Pipeline** | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | NestJS backend and Next.js UI at `/b3-erp/` | push/PR to `main`, `develop`, `feature/*`, `claude/*` |

The former OptiForge CI workflow for the Django backend was removed with that backend (ADR-0005).

## CI Pipeline (b3-erp) — jobs

| Job | What it does | Should be `required`? |
|---|---|---|
| `backend-test` | Jest unit tests against a Postgres service container | ✅ Yes |
| `backend-build` | Compiles NestJS | ✅ Yes |
| `frontend-lint` | ESLint + typecheck | ✅ Yes |
| `frontend-test` | Jest unit tests | ✅ Yes |
| `frontend-build` | Builds `.next/` | ✅ Yes |
| `e2e-tests` | Playwright E2E (main/develop only) | 🟡 Optional — gate on nightly, not every PR |
| `security-audit` | `npm audit --audit-level=high` | ✅ Yes |
| `docker-build-scan` | Builds images + Trivy vuln scan | ✅ Yes |
| `ci-summary` | Aggregates results | Informational |

## Branch-protection recommendations

For the `main` branch, require these checks to pass:

```
backend-test
backend-build
frontend-lint
frontend-test
frontend-build
security-audit
docker-build-scan
```

## Coverage

NestJS and Next.js coverage is already uploaded to Codecov via `codecov/codecov-action@v3` in `ci.yml`.

## When to edit a workflow

- Adding a database-backed test → name it `*.pg.spec.ts`; it runs when `TENANT_TEST_DATABASE_URL` is set (the workflow's Postgres service).
- Adding a new long-running or browser-based test → put it in a separate Playwright project and exclude it from the gating workflow; wire it to a nightly cron instead.

## Adding a new required check

1. Add the job to the workflow.
2. Push the workflow and run it once on `main` so GitHub sees the check name.
3. In the repo's branch-protection rules for `main`, toggle the new check to `required`.

## See also

- [ADR-0005](./adr/0005-retire-django-backend.md) — why there is one backend and one pipeline.
