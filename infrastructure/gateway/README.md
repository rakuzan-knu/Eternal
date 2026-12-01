# Gateway deployment assets

nginx + njs entry point for core, messenger, reels and music. The routing,
authentication and rollout contract lives in [docs/GATEWAY.md](../../docs/GATEWAY.md);
this file only covers building and running the image.

## Layout

| Path | Purpose |
|---|---|
| `Dockerfile` | Alpine image with `nginx` and `nginx-module-njs` from the same repository, so module and server versions always match. |
| `docker-entrypoint.sh` | Validates required variables, renders the template, runs `nginx -t`, then execs nginx. |
| `nginx/nginx.conf` | Main context: njs module, log format, rate-limit zones, temp paths. |
| `nginx/templates/default.conf.template` | Upstreams, routing, health endpoints. Rendered with `envsubst` at start. |
| `nginx/snippets/` | Shared proxy directives for HTTP and WebSocket. |
| `nginx/njs/jwt.js` | HS256 verification, `X-User-Id` derivation, client IP, rate-limit key. |
| `render.yaml` | Blueprint for a dedicated Render workspace. |

## Build and run

```sh
docker build -t eternal-gateway .

docker run --rm -p 8080:10000 \
  -e PORT=10000 \
  -e UPSTREAM_SCHEME=http \
  -e CORE_HOST=host.docker.internal \
  -e CORE_PORT=3000 \
  -e MESSENGER_HOST=host.docker.internal \
  -e MESSENGER_PORT=3000 \
  -e REELS_HOST=host.docker.internal \
  -e REELS_PORT=3000 \
  -e MUSIC_HOST=host.docker.internal \
  -e MUSIC_PORT=3000 \
  -e JWT_ACCESS_SECRET=dev-secret \
  eternal-gateway
```

`curl http://localhost:8080/healthz` must return `200` before the first request
is proxied. The entrypoint runs `nginx -t` on every start, so a broken template
fails the deploy instead of serving a half-configured gateway.

## Verify

```sh
node scripts/deploy/smoke-gateway.cjs http://localhost:8080
```

## Deploy

Apply `render.yaml` from a Render workspace that does not host core, messenger,
reels or music. One Free workspace covers a single always-on service. Set
`JWT_ACCESS_SECRET` in the dashboard; it must match the four roles exactly.
