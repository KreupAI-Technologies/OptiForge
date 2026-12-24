# Auth cookies and domain layout

Sign-in puts the session in two HttpOnly cookies set by the backend:
`access_token` (1 hour) and `refresh_token` (7 days, renews the access token).
JavaScript can't read them, so an XSS bug can't steal a session. The price is
that the browser must treat the API as **first-party** to the app, or it
won't send the cookies.

## Recommended: one origin for UI and API

Serve both from the address users open, for example `https://erp.acme.com`:

| Path | Goes to |
|---|---|
| `/api/` | NestJS backend (port 3001) |
| `/socket.io/` | NestJS backend (websockets) |
| everything else | Next.js frontend (port 3000) |

Settings:

- Frontend build: `NEXT_PUBLIC_API_URL=https://erp.acme.com/api/v1`
- Backend: `FRONTEND_URL=https://erp.acme.com`, `TRUST_PROXY=<number of proxies in front of the backend>`
- Cookie settings: leave the defaults (SameSite=Lax, Secure, no Domain).

How to get the path routing on each host:

| Host | Router |
|---|---|
| docker-compose / on-prem | the `edge` nginx service (`docker/edge/nginx.conf`). Set `PUBLIC_URL`, and terminate TLS at nginx or in front of it. `TRUST_PROXY=1`, or 2 with another load balancer in front. |
| Azure | Front Door or Application Gateway with path-based rules. |
| AWS | ALB listener rules (path `/api/*` and `/socket.io/*` to the backend target group), optionally CloudFront in front. |
| A host without path routing (Render) | the frontend's built-in proxy, below. |

## Fallback: the frontend proxies the API

Build the frontend with `API_PROXY_TARGET=<backend base URL, without /api/v1>`
and `NEXT_PUBLIC_API_URL=/api/v1` (a path, so the same build works on every
address the frontend is served from). Next.js then forwards
`/api/v1/*` to the backend (`next.config.js` rewrites, timeout
`API_PROXY_TIMEOUT_MS`, default 120 s).

Caveat on client IPs: the Next.js proxy passes `X-Forwarded-For` through
without adding its own hop. Behind a load balancer that sets the header
(Render, any PaaS) the backend needs `TRUST_PROXY` = hops in front of
Next.js + hops in front of the backend, and the backend should not be
reachable directly, or a direct caller could choose its own IP for rate
limits. With the frontend exposed directly, use the nginx edge instead.

## Two subdomains (app.acme.com + api.acme.com)

These are the same *site*, so SameSite=Lax cookies still flow. The cookies
belong to `api.acme.com`, which the frontend's route guard can't see; set
`AUTH_COOKIE_DOMAIN=acme.com` so it can. Backend `FRONTEND_URL` must be the
app's origin (CORS and CSRF checks).

## What not to do: two different sites

`app.onrender.com` and `api.onrender.com` are **different sites**
(`onrender.com` is on the public suffix list), as are `app.acme.com` and
`api.acme-cloud.net`. Cookies there are third-party: they need
`AUTH_COOKIE_SAMESITE=none` + Secure, and Safari and many browser setups
block them anyway. Use one of the layouts above.

## Backend settings

| Variable | Default | Notes |
|---|---|---|
| `AUTH_COOKIE_SECURE` | true in production or when `FRONTEND_URL` is https | `false` in production refuses to start. |
| `AUTH_COOKIE_SAMESITE` | `lax` | `strict` also works on one origin. `none` needs Secure and is warned about. |
| `CSRF_ALLOWED_ORIGINS` | unset | Extra UI origins that may save, comma-separated, when the UI answers on more than the `FRONTEND_URL` address (for example during a domain change). |
| `AUTH_COOKIE_DOMAIN` | unset (host-only) | Must contain the `FRONTEND_URL` host. |

The startup check (`src/common/config/secrets-check.ts`) refuses invalid
combinations. Logout clears the cookies with the same attributes they were
set with. A refresh fails, and clears the cookies, once an account is
Inactive, Suspended or Locked, so a deactivated user loses access within an
hour.

## Token size

Browsers drop any cookie over 4096 bytes. The access token carries the
user's permission codes, cut to `*` for administrators; the refresh token
carries only the user id and name. nginx's header buffers are raised to
16 KB for headroom.
