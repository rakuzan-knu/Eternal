-- DropForeignKey
ALTER TABLE "Post" DROP CONSTRAINT IF EXISTS "Post_authorId_fkey";

-- DropForeignKey
ALTER TABLE "Follow" DROP CONSTRAINT IF EXISTS "Follow_followerId_fkey";

-- DropForeignKey
ALTER TABLE "Follow" DROP CONSTRAINT IF EXISTS "Follow_followingId_fkey";

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FamilySafeguard_updatedByParentId_idx" ON "FamilySafeguard"("updatedByParentId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Comment_replyToUserId_idx" ON "Comment"("replyToUserId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "community_channels_categoryId_idx" ON "community_channels"("categoryId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "community_invites_creatorId_idx" ON "community_invites"("creatorId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ConversationActivityVersion_conversationId_idx" ON "ConversationActivityVersion"("conversationId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Message_replyToId_idx" ON "Message"("replyToId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Message_forwardedFromId_idx" ON "Message"("forwardedFromId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MessageReaction_userId_idx" ON "MessageReaction"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PinnedMessage_messageId_idx" ON "PinnedMessage"("messageId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MessageDeletion_userId_idx" ON "MessageDeletion"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Report_reporterId_idx" ON "Report"("reporterId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PrivacyException_targetId_idx" ON "PrivacyException"("targetId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "push_devices_session_jti_idx" ON "push_devices"("session_jti");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "votes_option_id_idx" ON "votes"("option_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "votes_user_id_idx" ON "votes"("user_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "user_aliases_targetId_idx" ON "user_aliases"("targetId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "notifications_actor_id_idx" ON "notifications"("actor_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "notifications_post_id_idx" ON "notifications"("post_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "notifications_comment_id_idx" ON "notifications"("comment_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "story_poll_votes_user_id_idx" ON "story_poll_votes"("user_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "reel_comments_user_id_idx" ON "reel_comments"("user_id");

-- AddForeignKey
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Post_authorId_fkey') THEN ALTER TABLE "Post" ADD CONSTRAINT "Post_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE; END IF; END $$;

-- AddForeignKey
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Follow_followerId_fkey') THEN ALTER TABLE "Follow" ADD CONSTRAINT "Follow_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE; END IF; END $$;

-- AddForeignKey
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Follow_followingId_fkey') THEN ALTER TABLE "Follow" ADD CONSTRAINT "Follow_followingId_fkey" FOREIGN KEY ("followingId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE; END IF; END $$;
