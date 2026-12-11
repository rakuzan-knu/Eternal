-- CreateEnum
CREATE TYPE "FeatureFlagKind" AS ENUM ('KILL_SWITCH', 'RELEASE', 'OPS');

-- CreateEnum
CREATE TYPE "staff_role" AS ENUM ('admin', 'moderator', 'junior_moderator', 'community_moderator');

-- CreateEnum
CREATE TYPE "role_scope_type" AS ENUM ('platform', 'community');

-- CreateEnum
CREATE TYPE "restriction_type" AS ENUM ('POST', 'COMMENT', 'MESSAGE', 'REEL', 'STORY', 'COMMUNITY_CREATE');

-- CreateEnum
CREATE TYPE "announcement_kind" AS ENUM ('BANNER', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "announcement_tone" AS ENUM ('INFO', 'WARNING', 'CRITICAL');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "banned_until" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Post" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_id" TEXT,
ADD COLUMN     "deletion_reason" TEXT,
ADD COLUMN     "hidden_at" TIMESTAMP(3),
ADD COLUMN     "hidden_by_id" TEXT,
ADD COLUMN     "hidden_reason" TEXT;

-- AlterTable
ALTER TABLE "Comment" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_id" TEXT,
ADD COLUMN     "deletion_reason" TEXT,
ADD COLUMN     "hidden_at" TIMESTAMP(3),
ADD COLUMN     "hidden_by_id" TEXT,
ADD COLUMN     "hidden_reason" TEXT;

-- AlterTable
ALTER TABLE "reels" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "deleted_by_id" TEXT,
ADD COLUMN     "deletion_reason" TEXT,
ADD COLUMN     "hidden_at" TIMESTAMP(3),
ADD COLUMN     "hidden_by_id" TEXT,
ADD COLUMN     "hidden_reason" TEXT;

-- AlterTable
ALTER TABLE "feature_flags" ADD COLUMN     "disabled_message" TEXT,
ADD COLUMN     "kind" "FeatureFlagKind" NOT NULL DEFAULT 'RELEASE',
ADD COLUMN     "updated_by_id" TEXT;

-- CreateTable
CREATE TABLE "user_roles" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "staff_role" NOT NULL,
    "scope_type" "role_scope_type" NOT NULL DEFAULT 'platform',
    "scope_id" TEXT NOT NULL DEFAULT '',
    "granted_by_id" TEXT,
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT,
    "actor_role" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT,
    "reason" TEXT,
    "before" JSONB,
    "after" JSONB,
    "request_id" TEXT,
    "ip_hash" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_restrictions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" "restriction_type" NOT NULL,
    "reason" TEXT NOT NULL,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "revoked_by_id" TEXT,
    "revoke_reason" TEXT,

    CONSTRAINT "user_restrictions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_notes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "author_id" TEXT,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" TEXT NOT NULL,
    "kind" "announcement_kind" NOT NULL DEFAULT 'BANNER',
    "tone" "announcement_tone" NOT NULL DEFAULT 'INFO',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "starts_at" TIMESTAMP(3),
    "ends_at" TIMESTAMP(3),
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_stats" (
    "date" DATE NOT NULL,
    "metric" TEXT NOT NULL,
    "value" BIGINT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "daily_stats_pkey" PRIMARY KEY ("date","metric")
);

-- CreateIndex
CREATE INDEX "user_roles_role_idx" ON "user_roles"("role");

-- CreateIndex
CREATE INDEX "user_roles_scope_type_scope_id_idx" ON "user_roles"("scope_type", "scope_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_roles_user_id_role_scope_type_scope_id_key" ON "user_roles"("user_id", "role", "scope_type", "scope_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_id_idx" ON "audit_logs"("created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_target_type_target_id_created_at_idx" ON "audit_logs"("target_type", "target_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_action_created_at_idx" ON "audit_logs"("action", "created_at" DESC);

-- CreateIndex
CREATE INDEX "user_restrictions_user_id_revoked_at_expires_at_idx" ON "user_restrictions"("user_id", "revoked_at", "expires_at");

-- CreateIndex
CREATE INDEX "user_restrictions_created_at_id_idx" ON "user_restrictions"("created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "user_restrictions_expires_at_idx" ON "user_restrictions"("expires_at");

-- CreateIndex
CREATE INDEX "admin_notes_user_id_created_at_idx" ON "admin_notes"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "announcements_is_active_starts_at_ends_at_idx" ON "announcements"("is_active", "starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "daily_stats_metric_date_idx" ON "daily_stats"("metric", "date" DESC);

-- CreateIndex
CREATE INDEX "Post_deleted_at_idx" ON "Post"("deleted_at");

-- CreateIndex
CREATE INDEX "Comment_deleted_at_idx" ON "Comment"("deleted_at");

-- CreateIndex
CREATE INDEX "reels_deleted_at_idx" ON "reels"("deleted_at");

-- CreateIndex
CREATE INDEX "feature_flags_kind_idx" ON "feature_flags"("kind");

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_restrictions" ADD CONSTRAINT "user_restrictions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_notes" ADD CONSTRAINT "admin_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


CREATE OR REPLACE FUNCTION "audit_logs_block_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('eternal.audit_retention', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'audit_logs is append-only' USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER "audit_logs_append_only"
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION "audit_logs_block_mutation"();

CREATE TRIGGER "audit_logs_no_truncate"
  BEFORE TRUNCATE ON "audit_logs"
  FOR EACH STATEMENT EXECUTE FUNCTION "audit_logs_block_mutation"();

CREATE OR REPLACE FUNCTION "audit_logs_purge"(cutoff TIMESTAMP(3)) RETURNS INTEGER
LANGUAGE plpgsql AS $$
DECLARE
  removed INTEGER;
BEGIN
  IF cutoff > (CURRENT_TIMESTAMP - INTERVAL '730 days') THEN
    RAISE EXCEPTION 'audit retention window is two years' USING ERRCODE = '42501';
  END IF;
  PERFORM set_config('eternal.audit_retention', 'on', true);
  DELETE FROM "audit_logs" WHERE "created_at" < cutoff;
  GET DIAGNOSTICS removed = ROW_COUNT;
  PERFORM set_config('eternal.audit_retention', 'off', true);
  RETURN removed;
END;
$$;

INSERT INTO "audit_logs" ("id", "actor_id", "actor_role", "action", "target_type", "target_id", "reason", "after", "created_at")
SELECT
  'legacy-' || ma."id",
  ma."moderatorId",
  'legacy',
  CASE ma."actionType"
    WHEN 'REPORT_DISMISSED' THEN 'report.dismiss'
    WHEN 'BAN' THEN 'user.ban'
    WHEN 'UNBAN' THEN 'user.unban'
    WHEN 'CONTENT_DELETED' THEN 'post.delete'
  END,
  CASE
    WHEN ma."actionType" = 'CONTENT_DELETED' AND ma."targetPostId" IS NOT NULL THEN 'post'
    WHEN ma."targetUserId" IS NOT NULL THEN 'user'
    WHEN ma."reportId" IS NOT NULL THEN 'report'
    ELSE 'post'
  END,
  CASE
    WHEN ma."actionType" = 'CONTENT_DELETED' AND ma."targetPostId" IS NOT NULL THEN ma."targetPostId"
    ELSE COALESCE(ma."targetUserId", ma."reportId", ma."targetPostId")
  END,
  ma."reason",
  jsonb_strip_nulls(jsonb_build_object(
    'legacyModerationActionId', ma."id",
    'reportId', ma."reportId",
    'targetUserId', ma."targetUserId",
    'targetPostId', ma."targetPostId"
  )),
  ma."createdAt"
FROM "ModerationAction" ma
ON CONFLICT ("id") DO NOTHING;

CREATE UNIQUE INDEX "user_roles_one_platform_role" ON "user_roles"("user_id") WHERE "scope_type" = 'platform';

CREATE TABLE "staff_passkeys" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "credential_id" TEXT NOT NULL,
    "public_key" BYTEA NOT NULL,
    "counter" BIGINT NOT NULL DEFAULT 0,
    "transports" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMP(3),

    CONSTRAINT "staff_passkeys_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "staff_passkeys_credential_id_key" ON "staff_passkeys"("credential_id");

CREATE INDEX "staff_passkeys_user_id_idx" ON "staff_passkeys"("user_id");

ALTER TABLE "staff_passkeys" ADD CONSTRAINT "staff_passkeys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
