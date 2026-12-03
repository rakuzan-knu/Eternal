# Stage 1: Builder
FROM node:24-alpine@sha256:da569d43a16b0fb87cfd57abdbf55e8bf7175a19683ebca4328bbddb68061a4c AS builder

RUN apk update && apk upgrade --no-cache \
    && apk add --no-cache libc6-compat

RUN corepack enable && corepack prepare pnpm@10.5.2 --activate

WORKDIR /app

# Copy monorepo manifests and package manifests only (for maximum layer caching)
COPY pnpm-lock.yaml package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY patches ./patches/
COPY apps/web/package.json ./apps/web/
COPY apps/desktop/package.json ./apps/desktop/
COPY packages ./packages/
COPY scripts ./scripts/

# Install dependencies strictly for frontend and its workspace dependencies
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    ELECTRON_SKIP_BINARY_DOWNLOAD=1 pnpm install --frozen-lockfile --filter frontend... --filter @eternal/desktop

# Copy packages source code
COPY packages ./packages

# Copy only backend contracts, types and events required by frontend
COPY apps/backend/src/common/contracts ./apps/backend/src/common/contracts
COPY apps/backend/src/messenger/events/ws-events.ts ./apps/backend/src/messenger/events/ws-events.ts
COPY apps/backend/tsconfig.json ./apps/backend/tsconfig.json
COPY apps/desktop/src/shared ./apps/desktop/src/shared
COPY apps/desktop/src/main/deepLinks.ts ./apps/desktop/src/main/deepLinks.ts

# Copy frontend source code
COPY apps/web ./apps/web

ENV NODE_ENV=production
RUN --mount=type=cache,target=/app/apps/web/node_modules/.vite \
    --mount=type=cache,target=/root/.cache \
    pnpm --filter frontend build

# Stage 2: Production (Nginx)
FROM nginx:alpine-slim@sha256:c293b28729906d97fa5302fce3bd79bd27a3ea9a5d9604e21c6ff0ebf14549fc AS production

RUN apk update && apk upgrade --no-cache \
    && apk add --no-cache --upgrade 'busybox>=1.37.0-r32' 'ssl_client>=1.37.0-r32' 'libssl3>=3.5.10-r0' 'libcrypto3>=3.5.10-r0' \
    && (apk del --no-cache tiff libtiff libtiffxx 2>/dev/null || true) \
    && rm -rf /var/cache/apk/*

RUN rm -rf /usr/share/nginx/html/*

COPY --from=builder /app/apps/web/dist /usr/share/nginx/html
COPY apps/web/docker/nginx.conf /etc/nginx/conf.d/default.conf

RUN chown -R nginx:nginx /usr/share/nginx/html \
    && chown -R nginx:nginx /var/cache/nginx \
    && chown -R nginx:nginx /var/log/nginx \
    && touch /var/run/nginx.pid \
    && chown nginx:nginx /var/run/nginx.pid

USER nginx
EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -q -O - http://127.0.0.1/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
