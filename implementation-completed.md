## Phase 1 Backend Implementation Summary

### Objectives Met
- ✅ PostgreSQL-native search (posts, users, hashtags, messages)
- ✅ Content moderation (reports queue, user bans, moderation log)
- ✅ Full ban semantics (block login/refresh/HTTP tokens, revoke sessions)
- ✅ No unified `/search` endpoint; search per surface
- ✅ No web admin UI; backend + shared contracts only
- ✅ Modern, optimized, secure search stack

### Search Stack
- **Post content**: PostgreSQL FTS via generated `tsvector` column + GIN index 
  - `to_tsvector('simple'::regconfig, "content") @@ websearch_to_tsquery('simple'::regconfig, ...)`
  - `ts_rank_cd` for relevance ranking
  - Combined with `similarity()` for fallback keyword matching
- **User search**: `pg_trgm` GIN indexes on `username`/`displayName` with `contains` operator
  - Insensitive `contains` + prefix/substring/typo tolerance
  - Filters `isBanned: false`, reserved usernames, blocked IDs
- **Hashtag search**: Existing `getPostsByHashtag` endpoint (messenger role, not core)
- **Custom ranked cursor**: `post-search-cursor.ts` with base64url-encoded offset

### Ban Enforcement
- Columns added: `isBanned BOOLEAN`, `bannedAt TIMESTAMP`, `bannedReason TEXT`
- Effects: reject in `login`, `refresh`, `JwtStrategy.validate`
- Token revocation: `revokeOtherSessions(userId, '')` + `revokeAllUserTokens(userId)`
- `changePassword` also revokes all other sessions + tokens

### Moderation Module (new)
- **Repository**: `ModerationRepository` with Prisma transactions
- **Service**: `ModerationService` with `applyReportAction`, `banUser`, `unbanUser`, `listActions`
- **Controller**: `ModerationController` with admin endpoints
  - `GET /admin/reports`, `POST /admin/reports/:id/action`
  - `POST /admin/users/:id/ban`, `POST /admin/users/:id/unban`
  - `GET /admin/moderation/actions`
- **Module**: `ModerationModule` registered in `AppModule`
- Reuses `PlatformAdminGuard` for admin authorization

### Migration (20261201000000_search_and_moderation)
- Safe, additive only:
  - `User`: `is_banned`, `banned_at`, `banned_reason`
  - `Report`: `reviewed_by_id`, `reviewed_at`, `resolution_note`
  - `ModerationAction` table + `ModerationActionType` enum
  - GIN indexes: `pg_trgm`, `Post_content_fts`, `Post_content_trgm`, `User_username_trgm`, `User_displayName_trgm`, `Message_body_search_trgm`
  - All use `IF NOT EXISTS` / no-drop/rename pattern

### Files Changed/Created (50+ files)
- Prisma schema + new migration
- Shared contracts (moderation.ts in both contract barrels)
- Repository/service/controller/module for moderation
- Updated search in posts.repository.ts and users.repository.ts
- Ban checks in auth.service.ts and jwt.strategy.ts
- Search cursor utility
- Test updates for new signatures

### Key Design Decisions
- **Additive only**: No `DROP COLUMN`, `RENAME`, `SET NOT NULL` without default
- **No unified search**: Per-surface search endpoints only
- **Full ban**: Blocks login/refresh/tokens + hides banned content from queries
- **Moderation reuses guards**: `PlatformAdminGuard` + existing token revocation services
- **Audit preserving**: `ModerationAction` has no cascading FKs, preserves history