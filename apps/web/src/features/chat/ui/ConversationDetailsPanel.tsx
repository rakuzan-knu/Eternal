import { useFeatureEnabled } from '@/shared/model/useFeatureSwitchesStore';
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  UserRound,
  Bell,
  BellOff,
  Search,
  ChevronRight,
  Palette,
  Pencil,
  Archive,
  Trash2,
  Users,
  LogOut,
  Link2Off,
  Sparkles,
  Music,
} from 'lucide-react';
import { chatApi } from '../api/chatApi';
import Avatar from '../../../shared/ui/Avatar';
import GroupAvatarCollage from '../../../shared/ui/GroupAvatarCollage';
import OnlineStatusIndicator from '../../../shared/ui/OnlineStatusIndicator';
import {
  isMusicActivity,
  isGamingActivity,
  getActivityGameIcon,
  getActivityMusicCover,
  formatActivityText,
} from '../../../shared/ui/activityIcons';
import { useMediaDetailModalStore } from '@/entities/showcase/model/useMediaDetailModalStore';
import { ShowcaseMediaType } from '@backend/common/contracts';
import { useMusicHubStore } from '@/features/music/model/useMusicHubStore';
import { useQueryOnlineStatus } from '../model/usePresence';
import { usePresenceStore } from '@/shared/model/usePresenceStore';
import { useAuthStore } from '@/shared/model/useAuthStore';
import { ConversationView, MessageView, MuteLevel } from '../../../entities/chat/model/types';
import { ConversationDisplay } from '../lib/getConversationDisplay';
import { VerifiedCheckmark } from '@/entities/profile/ui/VerifiedCheckmark';
import NicknamesModal from './NicknamesModal';
import PinnedMessagesModal from './PinnedMessagesModal';
import MuteOptionsModal from './MuteOptionsModal';
import MediaFilesLinksModal from './MediaFilesLinksModal';
import EditGroupModal from './EditGroupModal';
import GroupParticipantsModal from './GroupParticipantsModal';
import AddMembersModal from './AddMembersModal';
import GroupMemberDetailView from './GroupMemberDetailView';
import GroupMembersSection from './details/GroupMembersSection';
import ChatInfoSection from './details/ChatInfoSection';
import { extractMediaItems, extractFileItems, extractLinkItems } from '../lib/extractChatMedia';
import PrivacySupportSection from './details/PrivacySupportSection';
import { SectionButton } from './details/SectionButton';
import SelectThemeModal from './SelectThemeModal';
import MessagePermissionsModal from './MessagePermissionsModal';
import RestrictUserModal from './RestrictUserModal';
import ReportConversationModal from './ReportConversationModal';
import DeleteChatModal from './DeleteChatModal';
import { useMessageActions } from '../model/useMessageActions';
import {
  useArchiveConversation,
  useBlockUser,
  useMuteConversation,
  useLeaveConversation,
  useDeleteConversation,
} from '../model/useConversationMutations';
import { l10n } from '@/shared/lib/i18n';

interface ConversationDetailsPanelProps {
  conversation: ConversationView;
  display: ConversationDisplay;
  otherUserId: string | null;
  messages: MessageView[];
  onClose: () => void;
  onOpenSearch: () => void;
  onJumpToMessage: (messageId: string) => void;
}

type DetailsModal =
  | 'nicknames'
  | 'pinned'
  | 'mute'
  | 'editGroup'
  | 'participants'
  | 'admins'
  | 'addMembers'
  | 'theme'
  | 'permissions'
  | 'restrict'
  | 'report'
  | 'delete';

export default function ConversationDetailsPanel({
  conversation,
  display,
  otherUserId,
  messages,
  onClose,
  onOpenSearch,
  onJumpToMessage,
}: ConversationDetailsPanelProps) {
  const chatThemesOn = useFeatureEnabled('chat_themes');
  const navigate = useNavigate();
  const currentUserId = useAuthStore((s) => s.userId);
  const isGroup = conversation.type === 'GROUP';

  useQueryOnlineStatus(otherUserId ? [otherUserId] : []);

  const isOnline = usePresenceStore((s) =>
    otherUserId ? s.onlineUserIds.has(otherUserId) : false,
  );
  const otherActivity = usePresenceStore((s) =>
    otherUserId ? s.userActivities[otherUserId] : null,
  );
  const isOtherListening = Boolean(!isGroup && otherUserId && isMusicActivity(otherActivity));
  const isOtherGaming = Boolean(!isGroup && otherUserId && isGamingActivity(otherActivity));
  const formattedActivity = formatActivityText(otherActivity, 26, 18);

  const handleTrackClick = (e: React.MouseEvent, activity: any) => {
    e.stopPropagation();
    if (!activity) return;

    let trackId = activity.trackId;
    if (!trackId && activity.externalUrl) {
      const match = String(activity.externalUrl).match(/\/(?:music\/)?track\/([^/?#]+)/i);
      if (match) {
        trackId = match[1];
      }
    }

    if (trackId || activity.title) {
      const resolvedId =
        trackId ||
        `trk-${encodeURIComponent(
          String(activity.title)
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, '-'),
        )}`;

      useMusicHubStore.getState().cacheTrack({
        id: resolvedId,
        title: activity.title || 'Unknown Track',
        artist: activity.subtitle || activity.artist || 'Unknown Artist',
        albumArt: activity.imageUrl || activity.albumArt || activity.coverUrl || '',
        durationMs: activity.durationMs || 180000,
        previewUrl: activity.previewUrl || null,
        spotifyUrl: `/music/track/${resolvedId}`,
        source: (activity.source as any) || 'platform',
      });
      navigate(`/music/track/${resolvedId}`);
    } else {
      navigate('/music');
    }
  };

  const handleGameClick = (e: React.MouseEvent, activity: any) => {
    e.stopPropagation();
    if (!activity?.title) return;
    useMediaDetailModalStore.getState().openMediaDetail({
      title: activity.title,
      type: ShowcaseMediaType.GAME,
      posterUrl: activity.imageUrl || '',
    });
  };

  const muteConversation = useMuteConversation();
  const archiveConversation = useArchiveConversation();
  const blockUser = useBlockUser();
  const leaveConversation = useLeaveConversation();
  const deleteConversation = useDeleteConversation();
  const messageActions = useMessageActions(conversation.id);

  const [isInfoOpen, setInfoOpen] = useState(true);
  const [isPrivacyOpen, setPrivacyOpen] = useState(false);
  const [activeModal, setModal] = useState<DetailsModal | null>(null);
  const setActiveModal = (modal: DetailsModal | null) => {
    if (
      conversation.communityId &&
      modal &&
      ['editGroup', 'addMembers', 'participants', 'admins', 'permissions', 'delete'].includes(modal)
    ) {
      navigate(`/communities/${conversation.communityId}`);
      return;
    }
    setModal(modal);
  };
  const [viewedMemberId, setViewedMemberId] = useState<string | null>(null);
  const [galleryTab, setGalleryTab] = useState<'media' | 'files' | 'links' | null>(null);
  const [isClosing, setIsClosing] = useState(false);

  const requestClose = () => {
    onClose();
  };

  const otherUsername = conversation.participants?.find((p) => p.userId === otherUserId)?.user
    ?.username;
  const myParticipant = conversation.participants?.find((p) => p.userId === currentUserId);

  const isMuted = conversation.myMuteLevel !== 'NONE';
  const pinnedCount = conversation.pinnedMessages?.length ?? 0;

  const mediaCount = useMemo(() => extractMediaItems(messages).length, [messages]);
  const fileCount = useMemo(() => extractFileItems(messages).length, [messages]);
  const linkCount = useMemo(() => extractLinkItems(messages).length, [messages]);

  const handleToggleMute = () => {
    if (isMuted) {
      muteConversation.mutate({ conversationId: conversation.id, muteLevel: 'NONE' });
    } else {
      setActiveModal('mute');
    }
  };

  const handleConfirmMute = (muteLevel: MuteLevel) => {
    muteConversation.mutate({ conversationId: conversation.id, muteLevel });
    setActiveModal(null);
  };

  const handleLeaveGroup = () => {
    if (conversation.communityId) {
      navigate(`/communities/${conversation.communityId}`);
      return;
    }
    if (!window.confirm('Leave this group?')) return;
    leaveConversation.mutate(conversation.id, {
      onSuccess: () => {
        navigate('/messages');
        requestClose();
      },
    });
  };

  const handleDeleteChat = (forAll: boolean) => {
    deleteConversation.mutate(
      { conversationId: conversation.id, forAll },
      {
        onSuccess: () => {
          navigate('/messages');
          requestClose();
        },
      },
    );
    setActiveModal(null);
  };

  const viewedParticipant = conversation.participants.find((p) => p.userId === viewedMemberId);
  const canManageMembers = myParticipant?.role === 'OWNER';

  if (viewedParticipant) {
    return (
      <div className="h-full w-[340px] flex-shrink-0 flex flex-col glass-panel border-l border-white/10">
        <GroupMemberDetailView
          conversation={conversation}
          participant={viewedParticipant}
          canManage={canManageMembers}
          onBack={() => setViewedMemberId(null)}
        />
      </div>
    );
  }

  return (
    <div className="h-full w-[340px] flex-shrink-0 flex flex-col glass-panel border-l border-white/10">
      <div className="flex items-center justify-between px-5 h-16 flex-shrink-0 border-b border-white/5">
        <h2 className="text-base font-bold text-white">{l10n('Chat details')}</h2>
        <button
          onClick={requestClose}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-white/10 hover:text-white transition-colors active:scale-90"
        >
          <X size={16} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar px-4 py-5">
        {conversation.communityId && (
          <button
            type="button"
            onClick={() => navigate(`/communities/${conversation.communityId}`)}
            className="mb-4 w-full min-h-11 rounded-xl border border-purple-500/25 bg-purple-500/10 px-3 text-sm font-semibold text-purple-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-purple-500"
          >
            {l10n('Open community · channels and members')}
          </button>
        )}
        <div className="flex flex-col items-center text-center mb-4">
          <div className="relative w-28 h-28 mx-auto mb-3 shrink-0 flex items-center justify-center">
            {isGroup ? (
              display.avatar ? (
                <Avatar size="xl" src={display.avatar} />
              ) : (
                <GroupAvatarCollage
                  avatars={conversation.participants.map((p) => p.user.avatar)}
                  size={80}
                />
              )
            ) : (
              <>
                <Avatar
                  size="xl"
                  src={display.avatar}
                  decoration={display.activeDecoration}
                  userId={otherUserId}
                />
                {otherUserId && (
                  <OnlineStatusIndicator userId={otherUserId} variant="dot" size="xl" />
                )}
              </>
            )}
          </div>
          <div className="flex items-center justify-center gap-1.5 min-w-0">
            <p className="text-lg font-bold text-white truncate">{display.title}</p>
            <VerifiedCheckmark
              isVerified={display.isVerified}
              primaryBadge={display.primaryBadge}
              size="md"
            />
          </div>
          {isGroup ? (
            <p className="text-sm mt-0.5 text-gray-500">
              {conversation.participants.length} {l10n('members')}
            </p>
          ) : isOtherListening ? (
            <div
              className="inline-flex items-center justify-center gap-1.5 text-sm mt-0.5 text-gray-300 font-medium max-w-full px-2"
              title={`Listening to ${formattedActivity.fullText}`}
            >
              <span
                onClick={(e) => handleTrackClick(e, otherActivity)}
                className="cursor-pointer hover:scale-110 transition-transform shrink-0"
                title={`Open track: ${formattedActivity.title}`}
              >
                {getActivityMusicCover(otherActivity, 16)}
              </span>
              <span className="truncate max-w-[260px] text-center">
                {l10n('Listening to')}{' '}
                <span
                  onClick={(e) => handleTrackClick(e, otherActivity)}
                  className="text-white font-semibold hover:underline cursor-pointer"
                  title={`Open track: ${formattedActivity.title}`}
                >
                  {formattedActivity.title}
                </span>
                {formattedActivity.subtitle ? (
                  <span className="text-gray-400 font-normal"> — {formattedActivity.subtitle}</span>
                ) : null}
              </span>
            </div>
          ) : isOtherGaming ? (
            <div
              className="inline-flex items-center justify-center gap-1.5 text-sm mt-0.5 text-gray-300 font-medium max-w-full px-2"
              title={`Playing ${formattedActivity.fullText}`}
            >
              <span
                onClick={(e) => handleGameClick(e, otherActivity)}
                className="cursor-pointer hover:scale-110 transition-transform shrink-0"
                title={`View ${formattedActivity.title}`}
              >
                {getActivityGameIcon(otherActivity, 16)}
              </span>
              <span className="truncate max-w-[260px] text-center">
                {l10n('Playing')}{' '}
                <span
                  onClick={(e) => handleGameClick(e, otherActivity)}
                  className="text-white font-semibold hover:underline cursor-pointer"
                  title={`View ${formattedActivity.title}`}
                >
                  {formattedActivity.title}
                </span>
              </span>
            </div>
          ) : (
            <p
              className={`inline-flex items-center gap-1.5 text-sm mt-0.5 ${isOnline ? 'text-emerald-400' : 'text-gray-500'}`}
            >
              {isOnline ? 'Active now' : 'Offline'}
            </p>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 mb-5">
          {!isGroup && otherUserId && otherUsername && (
            <a
              href={`/${otherUsername}`}
              className="flex flex-col items-center gap-1.5 px-4 py-2 rounded-2xl text-gray-300 hover:bg-white/5 transition-colors"
            >
              <span className="w-9 h-9 flex items-center justify-center rounded-full bg-white/10">
                <UserRound size={17} />
              </span>
              <span className="text-[11px] font-medium">{l10n('Profile')}</span>
            </a>
          )}
          {isGroup && (
            <button
              onClick={() => setActiveModal('participants')}
              className="flex flex-col items-center gap-1.5 px-4 py-2 rounded-2xl text-gray-300 hover:bg-white/5 transition-colors"
            >
              <span className="w-9 h-9 flex items-center justify-center rounded-full bg-white/10">
                <Users size={17} />
              </span>
              <span className="text-[11px] font-medium">{l10n('Members')}</span>
            </button>
          )}
          <button
            onClick={handleToggleMute}
            className="flex flex-col items-center gap-1.5 px-4 py-2 rounded-2xl text-gray-300 hover:bg-white/5 transition-colors"
          >
            <span className="w-9 h-9 flex items-center justify-center rounded-full bg-white/10">
              {isMuted ? <BellOff size={17} /> : <Bell size={17} />}
            </span>
            <span className="text-[11px] font-medium">{isMuted ? 'Unmute' : 'Mute'}</span>
          </button>
          <button
            onClick={onOpenSearch}
            className="flex flex-col items-center gap-1.5 px-4 py-2 rounded-2xl text-gray-300 hover:bg-white/5 transition-colors"
          >
            <span className="w-9 h-9 flex items-center justify-center rounded-full bg-white/10">
              <Search size={17} />
            </span>
            <span className="text-[11px] font-medium">{l10n('Search')}</span>
          </button>
        </div>

        {isGroup && (
          <GroupMembersSection
            conversation={conversation}
            onAddMembers={() => setActiveModal('addMembers')}
            onSelectMember={(userId) =>
              conversation.communityId
                ? navigate(`/communities/${conversation.communityId}`)
                : setViewedMemberId(userId)
            }
            onViewAll={() => setActiveModal('participants')}
          />
        )}

        <div className="h-px bg-white/5 my-2" />

        <p className="px-3 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-gray-500">
          {l10n('Chat settings')}
        </p>

        <ChatInfoSection
          isOpen={isInfoOpen}
          onToggle={() => setInfoOpen((v) => !v)}
          pinnedCount={pinnedCount}
          mediaCount={mediaCount}
          fileCount={fileCount}
          linkCount={linkCount}
          onOpenPinned={() => setActiveModal('pinned')}
          onOpenGallery={(tab) => setGalleryTab(tab)}
        />

        {chatThemesOn && (
          <button
            onClick={() => setActiveModal('theme')}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-gray-200 hover:bg-white/5 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 text-sm font-medium">
              <Palette size={17} className="text-purple-400" /> {l10n('Change theme')}
            </span>
            <ChevronRight size={16} className="text-gray-500" />
          </button>
        )}

        {conversation.sharedTheme && (
          <div className="mx-1 my-1 px-3 py-2.5 rounded-xl bg-gradient-to-r from-purple-500/10 via-pink-500/10 to-indigo-500/10 border border-purple-500/20 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-purple-200">
              <Sparkles className="w-4 h-4 text-purple-400 animate-pulse" />
              <span>{l10n('Paired theme active')}</span>
            </div>
            <button
              type="button"
              onClick={async () => {
                if (window.confirm('Unlink paired theme and return to your personal theme?')) {
                  try {
                    await chatApi.unlinkSharedTheme(conversation.id);
                  } catch (err) {
                    console.error('Failed to unlink shared theme:', err);
                  }
                }
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white/10 hover:bg-rose-500/20 text-white/70 hover:text-rose-300 border border-white/10 hover:border-rose-500/30 transition-all flex items-center gap-1 cursor-pointer"
              title={l10n('Unlink paired theme')}
            >
              <Link2Off size={13} />
              <span>{l10n('Unlink')}</span>
            </button>
          </div>
        )}

        {isGroup ? (
          <button
            onClick={() => setActiveModal('editGroup')}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-gray-200 hover:bg-white/5 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 text-sm font-medium">
              <Pencil size={17} className="text-gray-400" /> {l10n('Edit group')}
            </span>
            <ChevronRight size={16} className="text-gray-500" />
          </button>
        ) : (
          <button
            onClick={() => setActiveModal('nicknames')}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-gray-200 hover:bg-white/5 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 text-sm font-medium">
              <Pencil size={17} className="text-gray-400" /> {l10n('Edit nickname')}
            </span>
            <ChevronRight size={16} className="text-gray-500" />
          </button>
        )}

        <div className="h-px bg-white/5 my-2" />

        <p className="px-3 pt-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-gray-500">
          Privacy &amp; support
        </p>

        <PrivacySupportSection
          isOpen={isPrivacyOpen}
          onToggle={() => setPrivacyOpen((v) => !v)}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          isGroup={isGroup}
          otherUserId={otherUserId}
          onOpenPermissions={() => setActiveModal('permissions')}
          onOpenRestrict={() => setActiveModal('restrict')}
          onBlock={(userId) => blockUser.mutate(userId)}
          onOpenReport={() => setActiveModal('report')}
        />

        <div className="h-px bg-white/5 my-2" />

        {isGroup ? (
          <SectionButton
            icon={<LogOut size={17} />}
            label={l10n('Leave group')}
            danger
            onClick={handleLeaveGroup}
          />
        ) : (
          <>
            <SectionButton
              icon={<Archive size={17} />}
              label={conversation.isArchived ? 'Unarchive chat' : 'Archive chat'}
              danger
              onClick={() =>
                archiveConversation.mutate({
                  conversationId: conversation.id,
                  archived: !conversation.isArchived,
                })
              }
            />
            <SectionButton
              icon={<Trash2 size={17} />}
              label={l10n('Delete chat')}
              danger
              onClick={() => setActiveModal('delete')}
            />
          </>
        )}
      </div>

      {activeModal === 'nicknames' && (
        <NicknamesModal conversation={conversation} onClose={() => setActiveModal(null)} />
      )}

      {activeModal === 'pinned' && (
        <PinnedMessagesModal
          pinnedMessages={conversation.pinnedMessages}
          onClose={() => setActiveModal(null)}
          onJumpToMessage={(messageId) => {
            setActiveModal(null);
            onJumpToMessage(messageId);
          }}
          onUnpin={(messageId) => messageActions.unpinMessage(messageId).catch(() => {})}
        />
      )}

      {activeModal === 'mute' && (
        <MuteOptionsModal onClose={() => setActiveModal(null)} onConfirm={handleConfirmMute} />
      )}

      {galleryTab && (
        <MediaFilesLinksModal
          messages={messages}
          initialTab={galleryTab}
          onClose={() => setGalleryTab(null)}
          onJumpToMessage={onJumpToMessage}
        />
      )}

      {activeModal === 'editGroup' && (
        <EditGroupModal
          conversation={conversation}
          onClose={() => setActiveModal(null)}
          onOpenParticipants={() => setActiveModal('participants')}
          onOpenAdmins={() => setActiveModal('admins')}
        />
      )}

      {(activeModal === 'participants' || activeModal === 'admins') && (
        <GroupParticipantsModal
          conversation={conversation}
          currentUserId={currentUserId}
          roleFilter={activeModal === 'admins' ? 'ADMINS' : 'ALL'}
          onClose={() => setActiveModal(null)}
          onSelectMember={(userId) => setViewedMemberId(userId)}
        />
      )}

      {activeModal === 'addMembers' && (
        <AddMembersModal
          conversationId={conversation.id}
          existingMemberIds={conversation.participants.map((p) => p.userId)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'theme' && chatThemesOn && (
        <SelectThemeModal
          conversationId={conversation.id}
          currentTheme={conversation.myTheme}
          sharedTheme={conversation.sharedTheme}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'permissions' && (
        <MessagePermissionsModal onClose={() => setActiveModal(null)} />
      )}

      {activeModal === 'restrict' && otherUserId && (
        <RestrictUserModal userId={otherUserId} onClose={() => setActiveModal(null)} />
      )}

      {activeModal === 'report' && otherUserId && (
        <ReportConversationModal
          userId={otherUserId}
          conversationId={conversation.id}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'delete' && (
        <DeleteChatModal
          onClose={() => setActiveModal(null)}
          onConfirm={handleDeleteChat}
          conversationName={display.title}
          avatarUrl={display.avatar}
          decoration={display.activeDecoration}
          userId={display.otherUserId}
          isGroup={isGroup}
          otherUserName={display.title}
        />
      )}
    </div>
  );
}
