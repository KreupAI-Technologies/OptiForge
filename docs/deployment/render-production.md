# Production site on Render

The blueprint is [`render.production.yaml`](../../render.production.yaml). It is
a second site beside the demo (`render.yaml`, optiforge.kreup.ai) and shares
nothing with it: own database, Redis, secrets, services and image tag. Setting
it up does not change the demo or its data.

General settings, health checks and release steps are in the
[deployment guide](./README.md); this page is only what is specific to Render.

## What it creates

Prices from render.com/pricing on 2026-12-25, per month, before tax and any
workspace plan.

| Piece | Size | USD |
|---|---|---|
| `optiforge-prod-web` (frontend) | 1 CPU, 2 GB | 25 |
| `optiforge-prod-api` (backend, private) | 1 CPU, 2 GB | 25 |
| `optiforge-prod-db` (PostgreSQL 16) | 1 CPU, 2 GB | 40 |
| Database storage | 10 GB at 0.30 | 3 |
| `optiforge-prod-redis` | 256 MB | 10 |
| Disk for uploaded files | 10 GB at 0.25 | 2.50 |
| **Total** | | **105.50** |

Point-in-time recovery covers 3 days on Render's Hobby workspace plan and 7
days on Pro. That is below the 35 days in the
[backup guide](./backup-and-restore.md), so also take the dumps described there.

## Setting it up

1. **Choose the region** in `render.production.yaml` (every `region:` line, all
   the same). It can't be changed afterwards.
2. **Create the backend, database and Redis.** Render > New > Blueprint, this
   repository, path `render.production.yaml`. Enter `FRONTEND_URL` (the address
   users will open) and the `INITIAL_ADMIN_*` values. The password needs 12 or
   more characters. The frontend can't start yet: its image does not exist.
3. **Copy `MFA_ENCRYPTION_KEY`** from the backend's environment page to a
   password manager.
4. **Build the frontend image.** The backend's private address is on its page
   under Connect > Internal; Render may have added a suffix to the name. Run the
   `frontend-image-production` workflow with `http://<that address>`. The
   address is baked into the image, so rebuild if it ever changes.
5. **Deploy `optiforge-prod-web`**, then add the domain to it and create the DNS
   record Render shows.
6. **Sign in** as the first administrator: enrol an authenticator app, store the
   recovery codes, set a new password. Then delete `INITIAL_ADMIN_PASSWORD`.
7. **Check client addresses.** Sign in from two networks and compare IT Admin >
   Security > Sessions with the real public addresses. If both show the same address, raise
   `TRUST_PROXY` by one and repeat. Until it is right, everyone shares one
   sign-in limit.
8. **Create the company**, choose it in the company switcher, then add users and
   roles, and load items, customers, vendors and opening balances.
9. **Practise a restore** on the real database before go-live (backup guide).

## Releasing

Deploys are manual. Merge to `main`, check the demo, then deploy
`optiforge-prod-api` (its migrations run first) and, for frontend changes, run
the image workflow and deploy `optiforge-prod-web`.

## Growing

- More users: raise the instance and database plans first.
- More than one backend instance: move uploads to object storage (`S3_*`) and
  remove the `disk` block. A service with a disk can only run once, and has a
  short interruption on each deploy.

## What was tested (2026-12-25)

On one machine, not on Render: production settings, an empty database, the
backend held to one CPU core, 5,000 customers in one company. Each simulated
user opened a screen (3 or 4 requests) about every 5 seconds, and saved a record
on one screen in six.

| Users active at once | Requests/s | Median | 95% within | Server errors |
|---|---|---|---|---|
| 25 | 21 | 23 ms | 53 ms | 0 |
| 100 | 83 | 18 ms | 78 ms | 0 |
| 200 | 161 | 32 ms | 1.4 s | 0 |

So the sizes above suit about 100 people working at the same moment; at 200 the
backend needs a second CPU. Backend memory peaked near 500 MB, too close to a
512 MB instance. One of the requests in the test used a path that does not
exist (about 8% of calls); it is counted in the figures. Repeat the
test on the real site before go-live: Render's CPU and network differ.

Restore drill on the same test database: dump 0.6 s, restore 3 s, same row
count, no pending migrations, and the administrator signed in on the copy with
the same authenticator. Real data will take longer.
