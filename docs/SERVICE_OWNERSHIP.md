# Service ownership and deployment

Read this before adding or changing a backend module, API route, queue processor, cron job, WebSocket event, or client transport.

## Ownership

| Service role | HTTP namespaces | Background work |
|---|---|---|
| core (Workspace 1) | Everything else: auth, users, posts, stories, notifications, decorations, Family Center, nameplates and future ordinary features | Media previews, search indexing, story retention |
| messenger (Workspace 2) | conversations, calls, crypto/prekeys, e2ee, messenger, soundboard, watch-together | Message and notification workers; outbox publication; calls CDC; auto-delete; presence and Steam/Spotify presence polling |
| reels (Workspace 3) | reels | Video transcode worker |
| music (Workspace 4) | integrations, spotify, auth/spotify | No queue workers; music catalogue/library HTTP |
| all | Legacy monolith; use only for local development or a staged migration | Legacy ownership of every task |
| API gateway (own Render workspace, not a backend role) | Edge only: `/api/v1/*` routing, token verification, rate limiting | None |

Health and metrics exist on every service. Jam uses the messenger WebSocket, including from Music Hub. API requests and their responses must go directly to the owning service, or through Vercel's matching rewrite. Do not put a core proxy in front of the other APIs: that would consume core bandwidth again.

Both Fastify bootstrap paths accept trailing slashes. Preserve this compatibility: an empty Vercel wildcard can append `/` to a namespace-root request, including Spotify OAuth start. The role smoke test checks both URL forms without weakening ownership or authentication.

GitHub OAuth belongs to core, including `/integrations/github/callback`. This exception must precede general `/integrations` routing. Clients start GitHub connections with authenticated POST `/auth/github/oauth/start` on Core. First-party popup launch sets the callback cookie on its owning origin. Provider callback URLs must be registered in the provider dashboard; never copy localhost callbacks into production.

## API gateway

`infrastructure/gateway` is an optional fifth deployment that fronts all four roles with nginx. It is not core and must not be deployed into the core service or the core workspace. Its contract lives in [GATEWAY.md](GATEWAY.md). It is unrelated to the Socket.IO presence gateway in point 6 below.

- It only terminates the edge: path routing, access-token verification, coarse rate limiting and `X-User-Id` annotation. It owns no domain logic, no database and no refresh secret.
- `X-User-Id` is never an authorization decision. Every service still verifies the JWT, loads the user and checks revocation. Do not add a guard that trusts gateway headers until signing moves to an asymmetric algorithm.
- The namespace map duplicates `packages/shared/api-client/src/service-routing.ts`. Change both together and run `scripts/deploy/smoke-gateway.cjs`; it asserts the `X-Service-Role` header each namespace must return.
- Direct role origins remain supported. Clients select the gateway only through `VITE_*` / `EXPO_PUBLIC_*` origins, so each namespace can be rolled back independently.

## Add a feature

1. Ordinary features belong to core. The global ServiceRoleGuard defaults unmarked controllers to core, so a new decorations/family/nameplates controller cannot accidentally serve requests from all deployments.
2. In its Nest module, use `controllers: roleControllers('core', [DecorationsController])`. For channels/bots use `roleControllers('messenger', [ChannelsController, BotsController])` and place routes below `/messenger/channels` and `/messenger/bots`. For Reels use `/reels/...`; for Music Hub use `/integrations/...`.
3. Shared providers may still be instantiated on other roles because existing DI imports are interconnected. **Controller ownership does not isolate lifecycle side effects.** Before creating timers, CDC listeners, workers or executing a cron handler, check `runsBackground(owner)` from `apps/backend/src/config/service-role.ts`. A non-owner must remain passive and shutdown must tolerate that state.
4. Add new namespace exceptions only in `packages/shared/api-client/src/service-routing.ts`, with route regression tests. Its fallback is core. Update `vercel.json` rewrites if a new namespace is introduced, and the matching location in `infrastructure/gateway/nginx/templates/default.conf.template` when the gateway is enabled. Do not hardcode feature origins in components or services.
5. Keep auth/refresh on core. JWT access signing uses ES256 with a core‑held private key; verification uses a shared public key (`JWT_ACCESS_PUBLIC_KEY`) deployed to all five services (core, messenger, reels, music, gateway). The gateway never sees the private key and never holds a shared secret. `JWT_ACCESS_SECRET` (HS256) is retained only as a fallback for existing tokens during rollout; it must not be exposed on the gateway. Access and refresh secrets differ from one another. Service routing does not replace authorization, validation, tenant/privacy checks or transaction boundaries.
6. Gateway instances outside messenger are emitters only; they reject incoming clients. Semantic presence updates use Socket.IO serverSideEmit to messenger, where audience/privacy is resolved. Do not broadcast a presence event from a non-owner's local onlineUsers map, or disconnect remote sockets during shutdown.
7. Preserve queue job IDs, retries, outbox transaction integrity and client cache updates. Do not enable the same periodic task on every role.

## Feature kill switches and staff access

- `packages/shared/features` is the single registry of switchable features: API patterns, web routes, BullMQ queues, socket events and background tasks per feature, plus parent/child lineage. A disabled parent disables its children. Auth, profile, `/me`, `/flags`, `/admin`, health, metrics and `/announcements` are core paths that are never gated.
- Switches are `FeatureFlag` rows with key `feature.<key>` and kind `KILL_SWITCH`; a missing row means enabled. Only core writes them (`PATCH /admin/features/:key`, permission `flags.write` plus a fresh step-up). Every role reads the snapshot from the existing Redis connection (`GET ff:ks:snapshot` every 5 s, database refresh every 60 s). No new Redis connection, pub/sub channel or queue is created, so the Redis budget above is unchanged.
- When a feature is off: the Fastify `onRequest` hook answers its API routes with `404 {code: "feature_disabled"}` before guards run, its BullMQ workers pause, its timers and crons skip work, and its socket events are refused with a `feature:disabled` event. Add new routes, queues, sockets or timers of a feature to the registry in the same change.
- Staff roles live in `UserRole` (platform roles admin, moderator, junior_moderator, and community-scoped community_moderator). Owners come only from `PLATFORM_ADMIN_USER_IDS`. Every `/admin` route declares `@RequirePermission` and uses `PermissionsGuard`; a test fails otherwise. Every staff mutation writes `AuditLog` in the same transaction; the table is append-only in PostgreSQL and is purged only after two years by the core retention cron. Soft-deleted posts, comments and reels are hard-deleted after 30 days by the same cron.
- Admin, moderation, retention, stats and ban-expiry crons run only where `runsBackground('core')` is true.

## Environment

Every Render service: SERVICE_ROLE, NODE_ENV=production, PORT=3000, DATABASE_URL, REDIS_URL, existing shared JWT secrets and TTLs, DATABASE_POOL_LIMIT=5, SENTRY_TRACES_SAMPLE_RATE=0.1, CORS_ORIGIN containing the actual frontend origin. Use REDIS_MAXMEMORY_POLICY=noeviction to protect BullMQ and upload allowance keys. The Free profile sets NODE_OPTIONS=--max-old-space-size=256 --expose-gc, COMPUTE_WORKER_POOL_SIZE=1, SHARP_CONCURRENCY=1 and SHARP_CACHE_MEMORY_MB=16, leaving memory for native buffers. These are resource ceilings, not a capacity guarantee; verify RSS under real traffic. Only core applies migrations (AUTO_MIGRATE=true); specialty services use false. BACKGROUND_ENABLED defaults to true; false is a temporary staged-rollout switch and must not remove HTTP controllers.

Admin panel variables (core only): AUDIT_IP_SALT, ADMIN_WEBAUTHN_RP_ID (the admin host name), ADMIN_WEBAUTHN_ORIGINS (comma-separated exact admin origins), STAFF_PASSKEY_REQUIRED, ADMIN_ALERT_ACTIONS_PER_HOUR. Add the admin origin to core's CORS_ORIGIN only; other roles never serve `/admin`. Admin build variable: VITE_API_URL (core).

Use the existing R2 account with R2_ENDPOINT ending in `.r2.cloudflarestorage.com` (without a bucket path), R2_BUCKET=social-network-media and the configured R2_PUBLIC_URL. STORAGE_DRIVER=r2. Credentials must be object-only and bucket-scoped; keep them out of Git, logs, screenshots and frontend EXPO_PUBLIC_/VITE_ variables. The legacy MINIO aliases, when retained, must point to the same R2 configuration, never localhost in production.

Web build variables: VITE_API_URL (core), VITE_MESSENGER_API_URL, VITE_REELS_API_URL, VITE_MUSIC_API_URL. VITE_WS_URL may explicitly select messenger; otherwise the messenger API variable is used. Origins can include a trailing `/v1`; socket code removes it.

Mobile push is registered on core (`/notifications/push-devices`) and delivered by the messenger notification and message workers through Expo Push. Messenger may set PUSH_ENABLED=false to pause delivery and EXPO_ACCESS_TOKEN when Expo enhanced push security is on; neither belongs in any client variable. Native builds need an EAS projectId with FCM and APNs credentials configured in EAS.

Mobile build variables: EXPO_PUBLIC_API_URL (core), EXPO_PUBLIC_MESSENGER_API_URL, EXPO_PUBLIC_REELS_API_URL, EXPO_PUBLIC_MUSIC_API_URL. Mobile Jam uses exported messengerOrigin, not apiOrigin. Missing feature origins preserve the monolith fallback for development and older builds.

Deploy the existing desktop web app and Expo Web as separate Vercel projects. The desktop project uses the repository root and root vercel.json. The Expo project uses Root Directory=apps/mobile, includes files outside that directory, and reads apps/mobile/vercel.json; build with `pnpm build:web` and serve dist. Its EXPO_PUBLIC_WEB_URL points to the desktop website. Expo Web is a browser build; Android and iOS need separate native builds and distribution. Never deploy backend workers or databases to Vercel. Keep production domains in all services' CORS_ORIGIN.

## Rollout and verification

- Production endpoints and the current deployment procedure are listed in [DEPLOYMENTS.md](DEPLOYMENTS.md).
- Retain the old working revision for rollback. Stage an all-role core with BACKGROUND_ENABLED=false before starting specialty workers, so four complete worker sets do not exceed Redis Cloud's connection limit. Start specialty roles, deploy matching frontend routing, then restrict core to SERVICE_ROLE=core with background work enabled.
- Current steady-state estimate: core8 + messenger8 + reels4 + music4 =24 Redis connections. Core and Messenger rolling deployments can add eight connections temporarily; stage Core with background work disabled before either update, then restore it after old instances have stopped. Stagger changes and verify actual connections rather than treating this estimate as a guarantee.
- Run meaningful role routing/auth/privacy/worker/shutdown tests, affected lint/typecheck/build and the Docker CI matrix. It starts all four roles with one isolated PostgreSQL/Redis, 512MiB per role, no swap and0.1CPU each, and asserts at most30 Redis connections including the probe.
- `scripts/deploy/smoke-service-split.cjs <core-origin> <messenger-origin> <reels-origin> <music-origin>` is read-only and verifies role headers, dependencies, correct routes, wrong-role404 and non-messenger WebSocket rejection. Verify the live frontend after login as well.
- The split itself adds no schema migration; the coordinated 1.8.0 release includes migrations and requires a fresh verified backup. For future schema changes, apply compatible additive migrations on core before enabling dependent specialty releases.
- Rollback must coordinate client routing and backend role: specialty origins cannot point at a core-only service. Temporarily restore all role if returning to the monolith.

## Free-tier limits

Each Hobby workspace has its own5GB monthly outbound allowance and750 free instance hours. Without a payment method, exceeding quotas can suspend services. No card or paid compute is required by this deployment. Render Free sleeps when idle, so splitting does not guarantee instant cold starts or future heavy Reels processing.

Media is uploaded directly from web/Expo clients to R2 using short-lived, exact-size signed PUTs. Core owns the authenticated `/uploads/direct` metadata API; the feature owner consumes the completed proof. See [DIRECT_MEDIA_UPLOADS.md](DIRECT_MEDIA_UPLOADS.md) before adding upload callers. Set DIRECT_UPLOADS_REQUIRED=true in production to reject legacy file bodies before buffering. Playback uses R2/provider URLs directly; SoundCloud `/audio` redirects by default and proxies only when SOUNDCLOUD_AUDIO_PROXY_ENABLED=true. R2 storage and operation quotas still apply.

R2 public development URLs are rate-limited and lack custom-domain caching features. A custom domain requires an existing domain in the account; do not purchase one under a zero-dollar budget. VIDEO_TRANSCODE_ENABLED defaults to false, so Free deployments neither create nor consume heavy Reels transcode jobs. Existing bounded worker logic remains opt-in for suitable compute; direct playback does not create adaptive HLS.

Official references: https://render.com/docs/outbound-bandwidth, https://render.com/docs/team-members, https://render.com/docs/free, https://developers.cloudflare.com/r2/pricing/.

