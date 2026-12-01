# API gateway

The gateway is a single public entry point in front of the four Render roles. It is
a separate deployment, not part of core: [SERVICE_OWNERSHIP.md](SERVICE_OWNERSHIP.md)
still forbids proxying feature traffic through the core service.

Source: [`infrastructure/gateway`](../infrastructure/gateway). Health probes,
routing, JWT rejection and coarse rate limiting live there.

## Routing

| Public path | Owning role | Upstream path |
|---|---|---|
| `/api/v1/core/*` | core | `/v1/*` |
| `/api/v1/messenger/*`, `/api/v1/conversations/*`, `/api/v1/calls/*`, `/api/v1/crypto/*`, `/api/v1/e2ee/*`, `/api/v1/soundboard/*`, `/api/v1/watch-together/*` | messenger | `/v1/*` |
| `/api/v1/reels/*` | reels | `/v1/reels/*` |
| `/api/v1/integrations/*` except GitHub | music | `/v1/integrations/*` |
| `/api/v1/spotify/*`, `/api/v1/auth/spotify/*` | music | `/v1/*` |
| `/api/v1/integrations/github/*` | core | `/v1/integrations/github/*` |
| `/api/v1/*` (default) | core | `/v1/*` |
| `/socket.io/*` | messenger | WebSocket upgrade |
| `/uploads/*` | core | legacy local static |
| `/healthz`, `/health/liveness`, `/health/ready` | gateway | local |

`/v1/*` is rewritten to `/api/v1/*` for clients built before the gateway.

The namespace list mirrors `packages/shared/api-client/src/service-routing.ts`.
Change both together and run `scripts/deploy/smoke-gateway.cjs`; it asserts the
`X-Service-Role` response header each namespace must return.

## Authentication

The gateway verifies `Authorization: Bearer <access token>` with `JWT_ACCESS_PUBLIC_KEY`
(ES256, `exp`, `type=access`) and then:

- rejects an invalid or expired token with `401` before it reaches a service;
- passes requests without an `Authorization` header through, so login, refresh,
  registration and OAuth callbacks keep working without an allowlist;
- forwards the original `Authorization` header unchanged;
- sets `X-User-Id` from the token subject and removes any client-supplied value;
- exposes the verified subject to nginx for per-user rate limiting.

**`X-User-Id` is not an authorization decision.** Each service still verifies the
JWT, loads the user and checks revocation. The header exists for rate limiting,
logging and future audit work. With ES256 the gateway holds only the public key;
no shared secret ever touches the perimeter.

The gateway holds only the public key. `JWT_REFRESH_SECRET` must never be
configured on it.

## Rate limiting

| Zone | Key | Rate | Burst |
|---|---|---|---|
| `gateway_ip` | client IP | 240 r/m | 60 |
| `gateway_user` | `sub` when authenticated, client IP otherwise | 600 r/m | 100 |
| `gateway_conn` | client IP | 20 concurrent (40 for WebSocket) | - |

Rejections return `429`. Endpoint-level throttling stays in the Nest throttler,
which knows route cost and uses Redis. The gateway limits are deliberately looser
so they never shadow the application limits.

The client IP is the last `X-Forwarded-For` entry, because Render appends the real
address to whatever the client sent. The first entry is attacker-controlled.

## Health

| Endpoint | Meaning |
|---|---|
| `/healthz` | Render health check. Process is serving. |
| `/health/liveness` | Process is alive. |
| `/health/ready` | Gateway configuration loaded. |

The gateway does not probe upstream readiness. Each role keeps its own
`/health/ready` and its own Render `healthCheckPath`, so a gateway probe can never
mask or keep awake a failing dependency.

## Environment

| Variable | Required | Notes |
|---|---|---|
| `PORT` | no | Defaults to `10000`; Render injects the port to listen on. |
| `UPSTREAM_SCHEME` | no | `https` in production, `http` for local Docker. |
| `CORE_HOST`, `CORE_PORT` | yes | Host only, no scheme. |
| `MESSENGER_HOST`, `MESSENGER_PORT` | yes | Host only, no scheme. |
| `REELS_HOST`, `REELS_PORT` | yes | Host only, no scheme. |
| `MUSIC_HOST`, `MUSIC_PORT` | yes | Host only, no scheme. |
| `JWT_ACCESS_PUBLIC_KEY` | yes | ES256 public key (PEM), shared across all 5 services. Never secret; can be committed to repo or stored in Render dashboard as a public variable. |

The container refuses to start when a required variable is missing.

## Deployment

Render Free grants 750 instance hours per workspace per month and one always-on
service consumes about 730. The gateway therefore needs **its own fifth
workspace**; adding it next to core, messenger, reels or music would exhaust that
workspace's free hours. Use `infrastructure/gateway/render.yaml` as the blueprint.

Bandwidth is billed per workspace as well. Every proxied response counts against
the gateway workspace's 5 GB monthly allowance, on top of the role's own egress.
The gateway is not free capacity; it is a second copy of the response path.

`autoDeploy` is off. Deploy the gateway deliberately, after the four roles are up.

## Rollout

Clients pick their backend through `VITE_*` / `EXPO_PUBLIC_*` origins, so each
namespace can move independently.

1. Deploy the gateway. Point nothing at it yet. Run
   `node scripts/deploy/smoke-gateway.cjs https://<gateway-origin>`.
2. Set `VITE_API_URL=https://<gateway-origin>/api` on Vercel and
   `EXPO_PUBLIC_API_URL` for mobile. Keep the three feature origin variables, so
   messenger, reels and music still go direct while core moves behind the gateway.
3. Remove `VITE_MESSENGER_API_URL` / `EXPO_PUBLIC_MESSENGER_API_URL`, verify chat,
   calls and Jam. Repeat for `REELS` and `MUSIC`.
4. Run the smoke script with `--token=<access token>` and `--rate-limit` against
   production.

`/api` in step 2 is required: the shared client appends `/v1` to the base URL.

## Rollback

Restore the removed `VITE_*` / `EXPO_PUBLIC_*` variables. The client routes each
namespace back to its direct origin; no backend change is needed. If the gateway
itself is the problem, restore all four feature origins and set
`VITE_API_URL` to the core origin.

## Local development

```sh
docker compose -f docker-compose.dev.yml --profile gateway up gateway
```

The profile points every upstream at `host.docker.internal:3000`, so it works
against a single `SERVICE_ROLE=all` backend started with `pnpm dev`. The gateway
listens on `http://localhost:8080` and requires `JWT_ACCESS_SECRET` in the shell
or in `.env`.
