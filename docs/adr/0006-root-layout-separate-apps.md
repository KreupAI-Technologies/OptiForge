# ADR-0006: Root layout — `backend/` and `frontend/` at the repo root, kept as separate apps

*Status: Accepted*
*Date: 2026-12-21*
*Deciders: Bosco*
*Amends: [ADR-0005](./0005-retire-django-backend.md) (paths only)*

## Context

After ADR-0005 the repo held one product, OptiForge, but its code still sat under `b3-erp/`, the name of the first customer project (B3 MACBIS). That folder also carried a second `package.json`, a Makefile, two compose files and a dozen launcher scripts (`start.*`, `ui.*`, `dev-start.sh`, `verify.sh`) that the root `package.json` and `docker-compose.yml` had already replaced, several of them pointing at services that no longer exist.

The question was also raised whether the frontend and backend should be combined into one application.

## Decision

1. The NestJS backend lives at `backend/`, the Next.js frontend at `frontend/`, and their Dockerfiles and the edge nginx config at `docker/`. The `b3-erp/` folder and its stale scripts are removed. "B3 MACBIS" stays only where it names the customer (seed data, the KitchenEquipment pack).
2. The two stay **separate applications** with their own `package.json`, lockfile, Dockerfile and deploy. One command starts both for development: `npm run dev` at the root (or `docker-compose up -d` for the full stack).
3. The Render service names (`b3-erp-backend`, `b3-erp-frontend`) were kept at first, because renaming a Render service changes its public `onrender.com` URL. *Update 2026-12-22:* a new Render blueprint "OptiForge" replaces them with `optiforge-backend` and `optiforge-frontend` (frontend image built on GitHub Actions); the old services are suspended once the new ones are live.

## Why not merge frontend and backend into one app

- **They scale and deploy differently.** The frontend build needs about 7 GB of RAM and is built on GitHub Actions into an image; the backend builds on a small Render instance. Customers on Azure, AWS or on-prem may run several backend replicas behind one frontend, or put the frontend on a CDN.
- **Different runtimes and toolchains.** NestJS (CommonJS, TypeORM, Bull workers) and Next.js 15 (ESM, React Server Components) do not share a build. Serving one from the other (a custom Next server inside Nest, or Nest routes inside Next API routes) is possible but fragile and unsupported by both frameworks.
- **Security boundary.** The API is the only thing that touches the database and secrets; keeping it a separate process keeps secrets out of the frontend bundle and image.
- **What a merge would buy is already there:** one repo, one start command, one compose file, one CI pipeline.

npm workspaces (one root lockfile) were also considered and deferred: the Dockerfiles and Render build each app from its own folder and lockfile, and the gain is small.

## Consequences

- Paths in CI, `render.yaml`, `docker-compose.yml` and docs changed from `b3-erp/<app>` to `<app>`.
- **Render:** if the `b3-erp-backend` service does not sync from `render.yaml`, set its Root Directory to `backend` in the Render dashboard before the next deploy.
- Restoring the archived Django code (ADR-0005) now collides with `backend/`; restore it elsewhere, e.g. `git archive archive/django-backend backend | tar -x -C /tmp/django`.
- Open branches created before this change need a rebase; git follows the renames.
