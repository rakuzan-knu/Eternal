import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, Video, Info, Radio, Search, ArrowLeft } from 'lucide-react';
import Avatar from '../../../shared/ui/Avatar';
import GroupAvatarCollage from '../../../shared/ui/GroupAvatarCollage';
import OnlineStatusIndicator from '../../../shared/ui/OnlineStatusIndicator';
import { ConversationDisplay } from '../lib/getConversationDisplay';
import { VerifiedCheckmark } from '@/entities/profile/ui/VerifiedCheckmark';
import { useCallPrewarmer } from '../lib/webrtc/webrtcPrewarmer';
import { usePresenceStore } from '@/shared/model/usePresenceStore';
import { useMediaDetailModalStore } from '@/entities/showcase/model/useMediaDetailModalStore';
import { ShowcaseMediaType } from '@backend/common/contracts';
import { useMusicHubStore } from '@/features/music/model/useMusicHubStore';
import {
  isMusicActivity,
  isGamingActivity,
  getActivityGameIcon,
  getActivityMusicCover,
  formatActivityText,
} from '../../../shared/ui/activityIcons';
import { l10n } from '@/shared/lib/i18n';

interface ChatThreadHeaderProps {
  readOnly?: boolean;
  onBack?: () => void;
  communityName?: string;
  conversationId?: string;
  display: ConversationDisplay;
  otherUserId: string | null;
  isOtherTyping: boolean;
  isDetailsOpen: boolean;
  onToggleDetails: () => void;
  isSearchOpen?: boolean;
  onToggleSearch?: () => void;
  isGroup?: boolean;
  memberAvatars?: (string | null)[];
  memberCount?: number;
  onStartCall?: (type: 'audio' | 'video') => void;
  onStartVoiceMesh?: () => void;
  isVoiceMeshActive?: boolean;
}

export default function ChatThreadHeader({
  readOnly = false,
  onBack,
  communityName,
  conversationId: _conversationId,
  display,
  otherUserId,
  isOtherTyping,
  isDetailsOpen,
  onToggleDetails,
  isSearchOpen = false,
  onToggleSearch,
  isGroup,
  memberAvatars = [],
  memberCount = 0,
  onStartCall,
  onStartVoiceMesh,
  isVoiceMeshActive = false,
}: ChatThreadHeaderProps) {
  const navigate = useNavigate();
  const callKey = otherUserId || 'default';
  const prewarmer = useCallPrewarmer(callKey);

  const otherActivity = usePresenceStore((s) =>
    otherUserId ? s.userActivities[otherUserId] : null,
  );
  const isOtherListening = Boolean(!isGroup && otherUserId && isMusicActivity(otherActivity));
  const isOtherGaming = Boolean(!isGroup && otherUserId && isGamingActivity(otherActivity));
  const formattedActivity = formatActivityText(otherActivity, 28, 18);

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

  return (
    <div className="flex flex-wrap gap-y-2 items-center justify-between px-5 max-md:px-3 min-h-16 py-2 border-b border-white/10 shrink-0 glass-panel z-10">
      <div className="flex items-center gap-3 min-w-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={l10n('Back to community channels')}
            title={l10n('Back to channels')}
            className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-gray-300 cursor-pointer hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[var(--app-accent-color)]"
          >
            <ArrowLeft size={19} />
          </button>
        )}
        <div className="relative">
          {isGroup ? (
            display.avatar ? (
              <Avatar size="sm" src={display.avatar} />
            ) : (
              <GroupAvatarCollage avatars={memberAvatars} size={36} />
            )
          ) : (
            <>
              <Avatar
                size="sm"
                src={display.avatar}
                decoration={display.activeDecoration}
                userId={otherUserId}
              />
              {otherUserId && <OnlineStatusIndicator userId={otherUserId} variant="dot" />}
            </>
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <p className="text-sm font-semibold text-white truncate">{display.title}</p>
            <VerifiedCheckmark
              isVerified={display.isVerified}
              primaryBadge={display.primaryBadge}
              size="sm"
            />
          </div>
          {isOtherTyping ? (
            <p className="text-[12px] truncate text-blue-400">{l10n('Typing…')}</p>
          ) : isGroup ? (
            <p className="text-[12px] truncate text-gray-400" title={communityName}>
              {communityName ? `${communityName} · ` : ''}
              {memberCount} {l10n('members')}
            </p>
          ) : isOtherListening ? (
            <div
              className="flex items-center gap-1.5 min-w-0 text-[12px] text-gray-300 font-medium"
              title={`Listening to ${formattedActivity.fullText}`}
            >
              <span
                onClick={(e) => handleTrackClick(e, otherActivity)}
                className="cursor-pointer hover:scale-110 transition-transform shrink-0"
                title={`Open track: ${formattedActivity.title}`}
              >
                {getActivityMusicCover(otherActivity, 14)}
              </span>
              <span className="truncate max-w-[280px] sm:max-w-[420px]">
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
              className="flex items-center gap-1.5 min-w-0 text-[12px] text-gray-300 font-medium"
              title={`Playing ${formattedActivity.fullText}`}
            >
              <span
                onClick={(e) => handleGameClick(e, otherActivity)}
                className="cursor-pointer hover:scale-110 transition-transform shrink-0"
                title={`View ${formattedActivity.title}`}
              >
                {getActivityGameIcon(otherActivity, 14)}
              </span>
              <span className="truncate max-w-[280px] sm:max-w-[420px]">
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
            otherUserId && (
              <OnlineStatusIndicator
                userId={otherUserId}
                variant="text"
                showIcon={false}
                className="text-[12px] truncate block"
              />
            )
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {onStartVoiceMesh && (
          <button
            type="button"
            disabled={readOnly && !isVoiceMeshActive}
            onClick={onStartVoiceMesh}
            title={isVoiceMeshActive ? 'Voice Channel Active' : 'Join Voice Channel'}
            aria-label={l10n('Join Voice Channel')}
            className={`w-9 h-9 max-md:w-[44px] max-md:h-[44px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
              isVoiceMeshActive
                ? 'bg-emerald-500/20 text-emerald-400'
                : 'text-gray-400 hover:bg-white/5 hover:text-emerald-400'
            }`}
          >
            <Radio size={19} className={isVoiceMeshActive ? 'animate-pulse' : ''} />
          </button>
        )}

        <button
          disabled={readOnly}
          onClick={() => {
            prewarmer.prewarmImmediately();
            onStartCall?.('audio');
          }}
          onMouseEnter={prewarmer.onMouseEnter}
          onMouseLeave={prewarmer.onMouseLeave}
          onTouchStart={prewarmer.onTouchStart}
          title={l10n('Audio call')}
          aria-label={l10n('Start audio call')}
          className="w-9 h-9 max-md:w-[44px] max-md:h-[44px] flex items-center justify-center rounded-full text-gray-400 hover:bg-white/5 hover:text-white transition-colors"
        >
          <Phone size={19} />
        </button>

        <button
          disabled={readOnly}
          onClick={() => {
            prewarmer.prewarmImmediately();
            onStartCall?.('video');
          }}
          onMouseEnter={prewarmer.onMouseEnter}
          onMouseLeave={prewarmer.onMouseLeave}
          onTouchStart={prewarmer.onTouchStart}
          title={l10n('Video call')}
          aria-label={l10n('Start video call')}
          className="w-9 h-9 max-md:w-[44px] max-md:h-[44px] flex items-center justify-center rounded-full text-gray-400 hover:bg-white/5 hover:text-white transition-colors"
        >
          <Video size={19} />
        </button>

        {onToggleSearch && (
          <button
            onClick={onToggleSearch}
            title={l10n('Search messages (Ctrl+F)')}
            aria-label={l10n('Search messages')}
            className={`w-9 h-9 max-md:w-[44px] max-md:h-[44px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
              isSearchOpen
                ? 'bg-white/10 text-white'
                : 'text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Search size={18} />
          </button>
        )}

        <button
          onClick={onToggleDetails}
          title={l10n('Conversation info')}
          className={`w-9 h-9 max-md:w-[44px] max-md:h-[44px] flex items-center justify-center rounded-full transition-colors ${
            isDetailsOpen
              ? 'bg-white/10 text-white'
              : 'text-gray-400 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Info size={19} />
        </button>
      </div>
    </div>
  );
}
