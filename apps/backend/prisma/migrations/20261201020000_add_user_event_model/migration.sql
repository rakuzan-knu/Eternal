-- Additive-only: unified viewer-action log for analytics and feed affinity.
-- No foreign keys on purpose (ModerationAction precedent) so the log survives
-- account/post deletion and never cascades. Safe to apply on core before web release.
CREATE TYPE "UserEventType" AS ENUM ('LIKE', 'UNLIKE', 'VIEW', 'FOLLOW', 'UNFOLLOW', 'REPOST', 'UNREPOST', 'SHARE');

CREATE TABLE IF NOT EXISTS "UserEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "type" "UserEventType" NOT NULL,
  "targetUserId" TEXT,
  "targetPostId" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "UserEvent_userId_createdAt_id_idx" ON "UserEvent"("userId", "createdAt", "id");
CREATE INDEX IF NOT EXISTS "UserEvent_type_createdAt_id_idx" ON "UserEvent"("type", "createdAt", "id");
CREATE INDEX IF NOT EXISTS "UserEvent_targetPostId_createdAt_id_idx" ON "UserEvent"("targetPostId", "createdAt", "id");
CREATE INDEX IF NOT EXISTS "UserEvent_targetUserId_createdAt_id_idx" ON "UserEvent"("targetUserId", "createdAt", "id");
