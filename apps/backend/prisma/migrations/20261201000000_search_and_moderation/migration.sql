ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "is_banned" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "banned_at" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "banned_reason" TEXT;

ALTER TABLE "Report" ADD COLUMN IF NOT EXISTS "reviewed_by_id" TEXT;
ALTER TABLE "Report" ADD COLUMN IF NOT EXISTS "reviewed_at" TIMESTAMP(3);
ALTER TABLE "Report" ADD COLUMN IF NOT EXISTS "resolution_note" TEXT;
CREATE INDEX IF NOT EXISTS "Report_status_createdAt_idx" ON "Report"("status", "createdAt");

CREATE TYPE "ModerationActionType" AS ENUM ('REPORT_DISMISSED', 'BAN', 'UNBAN', 'CONTENT_DELETED');

CREATE TABLE IF NOT EXISTS "ModerationAction" (
  "id" TEXT NOT NULL,
  "moderatorId" TEXT NOT NULL,
  "targetUserId" TEXT,
  "targetPostId" TEXT,
  "reportId" TEXT,
  "actionType" "ModerationActionType" NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ModerationAction_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ModerationAction_moderatorId_createdAt_idx" ON "ModerationAction"("moderatorId", "createdAt");
CREATE INDEX IF NOT EXISTS "ModerationAction_targetUserId_createdAt_idx" ON "ModerationAction"("targetUserId", "createdAt");
CREATE INDEX IF NOT EXISTS "ModerationAction_targetPostId_createdAt_idx" ON "ModerationAction"("targetPostId", "createdAt");
CREATE INDEX IF NOT EXISTS "ModerationAction_actionType_createdAt_idx" ON "ModerationAction"("actionType", "createdAt");

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "Post_content_fts_idx" ON "Post" USING GIN (to_tsvector('simple'::regconfig, "content"));
CREATE INDEX IF NOT EXISTS "Post_content_trgm_idx" ON "Post" USING GIN ("content" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "User_username_trgm_idx" ON "User" USING GIN ("username" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "User_displayName_trgm_idx" ON "User" USING GIN ("displayName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Message_body_search_trgm_idx" ON "Message" USING GIN ("body_search" gin_trgm_ops);
