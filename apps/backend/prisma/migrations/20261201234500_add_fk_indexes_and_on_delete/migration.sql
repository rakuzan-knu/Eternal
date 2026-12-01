-- DropForeignKey
ALTER TABLE "Post" DROP CONSTRAINT "Post_authorId_fkey";

-- DropForeignKey
ALTER TABLE "Follow" DROP CONSTRAINT "Follow_followerId_fkey";

-- DropForeignKey
ALTER TABLE "Follow" DROP CONSTRAINT "Follow_followingId_fkey";

-- CreateIndex
CREATE INDEX "FamilySafeguard_updatedByParentId_idx" ON "FamilySafeguard"("updatedByParentId");

-- CreateIndex
CREATE INDEX "Comment_replyToUserId_idx" ON "Comment"("replyToUserId");

-- CreateIndex
CREATE INDEX "community_channels_categoryId_idx" ON "community_channels"("categoryId");

-- CreateIndex
CREATE INDEX "community_invites_creatorId_idx" ON "community_invites"("creatorId");

-- CreateIndex
CREATE INDEX "ConversationActivityVersion_conversationId_idx" ON "ConversationActivityVersion"("conversationId");

-- CreateIndex
CREATE INDEX "Message_replyToId_idx" ON "Message"("replyToId");

-- CreateIndex
CREATE INDEX "Message_forwardedFromId_idx" ON "Message"("forwardedFromId");

-- CreateIndex
CREATE INDEX "MessageReaction_userId_idx" ON "MessageReaction"("userId");

-- CreateIndex
CREATE INDEX "PinnedMessage_messageId_idx" ON "PinnedMessage"("messageId");

-- CreateIndex
CREATE INDEX "MessageDeletion_userId_idx" ON "MessageDeletion"("userId");

-- CreateIndex
CREATE INDEX "Report_reporterId_idx" ON "Report"("reporterId");

-- CreateIndex
CREATE INDEX "PrivacyException_targetId_idx" ON "PrivacyException"("targetId");

-- CreateIndex
CREATE INDEX "push_devices_session_jti_idx" ON "push_devices"("session_jti");

-- CreateIndex
CREATE INDEX "votes_option_id_idx" ON "votes"("option_id");

-- CreateIndex
CREATE INDEX "votes_user_id_idx" ON "votes"("user_id");

-- CreateIndex
CREATE INDEX "user_aliases_targetId_idx" ON "user_aliases"("targetId");

-- CreateIndex
CREATE INDEX "notifications_actor_id_idx" ON "notifications"("actor_id");

-- CreateIndex
CREATE INDEX "notifications_post_id_idx" ON "notifications"("post_id");

-- CreateIndex
CREATE INDEX "notifications_comment_id_idx" ON "notifications"("comment_id");

-- CreateIndex
CREATE INDEX "story_poll_votes_user_id_idx" ON "story_poll_votes"("user_id");

-- CreateIndex
CREATE INDEX "reel_comments_user_id_idx" ON "reel_comments"("user_id");

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Follow" ADD CONSTRAINT "Follow_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Follow" ADD CONSTRAINT "Follow_followingId_fkey" FOREIGN KEY ("followingId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
