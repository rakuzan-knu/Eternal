import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { getLanguageName, useLocale } from '@/shared/lib/language/locale';
import {
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  Volume2,
  Volume1,
  VolumeX,
  Play,
  Pause,
  Music,
  CheckCircle2,
  Plus,
  Check,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import Avatar from '@/shared/ui/Avatar';
import StyledDisplayName from '@/shared/ui/StyledDisplayName';
import type { ReelItem } from '../api/reelsApi';
import {
  useToggleLikeReel,
  useToggleSaveReel,
  useRecordReelView,
  useNotInterestedReel,
} from '../api/reelsApi';
import { followApi } from '@/entities/user';
import { useAuthStore } from '@/shared/model/useAuthStore';
import { BlurHashImage } from '@/shared/ui/BlurHashImage';
import { useFeatureEnabled } from '@/shared/model/useFeatureSwitchesStore';
import { ReelCommentsDrawer } from './ReelCommentsDrawer';
import { ReelShareModal } from './ReelShareModal';
import type { ReelDirectMessageSender } from './ReelSendFriendsModal';
import { ReelOptionsMenu } from './ReelOptionsMenu';
import { ReelReportModal } from './ReelReportModal';
import { ReelProgressBar } from './ReelProgressBar';
import { ReelSubtitlesOverlay } from './ReelSubtitlesOverlay';
import type { ReelVideoPool } from '../lib/reelVideoPool';
import { usePooledReelVideo } from '../lib/usePooledReelVideo';
import {
  generateCues,
  SUBTITLE_LANGUAGES,
  type SubtitleLanguage,
  translateCaption,
} from '../lib/reelSubtitles';
import { l10n } from '@/shared/lib/i18n';

export interface ReelCardProps {
  sendMessage?: ReelDirectMessageSender;
  reel: ReelItem;
  videoPool: ReelVideoPool;
  isActive: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onNavigateNext?: () => void;
  onRemoveReel?: (reelId: string) => void;
  renderMenuExtras?: (
    reel: ReelItem,
    renderItem: (
      icon: React.ReactNode,
      label: string,
      onClick: () => void,
      variant?: 'default' | 'danger',
    ) => React.ReactNode,
  ) => React.ReactNode;
}

export const ReelCardComponent: React.FC<ReelCardProps> = ({
  sendMessage,
  reel,
  videoPool,
  isActive,
  isMuted,
  onToggleMute,
  onNavigateNext,
  onRemoveReel,
  renderMenuExtras,
}) => {
  const reelLikesOn = useFeatureEnabled('reel_likes');
  const reelCommentsOn = useFeatureEnabled('reel_comments');
  const reelSavesOn = useFeatureEnabled('reel_saves');
  const reelSharesOn = useFeatureEnabled('reel_shares');
  const locale = useLocale();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const captionRef = useRef<HTMLParagraphElement | null>(null);
  const currentUserId = useAuthStore((s) => s.userId);

  const [volume, setVolume] = useState(() => {
    try {
      const saved = localStorage.getItem('reels_volume');
      return saved !== null ? parseFloat(saved) : 1;
    } catch {
      return 1;
    }
  });
  const [isVolumeHovered, setIsVolumeHovered] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [quality, setQuality] = useState('Auto');
  const [subtitleLanguage, setSubtitleLanguage] = useState<SubtitleLanguage>('off');

  const [showHeartAnimation, setShowHeartAnimation] = useState(false);
  const [heartCoords, setHeartCoords] = useState({ x: 0, y: 0 });
  const [showComments, setShowComments] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isCaptionExpanded, setIsCaptionExpanded] = useState(false);
  const [isCaptionOverflowing, setIsCaptionOverflowing] = useState(false);
  const [actionError, setActionError] = useState<'save' | 'hide' | null>(null);

  // Follow state with animation
  const [isFollowing, setIsFollowing] = useState(Boolean(reel.author.isFollowing));
  const [isFollowAnimating, setIsFollowAnimating] = useState(false);
  const isOwnReel = Boolean(currentUserId && currentUserId === reel.author.id);

  const toggleLikeMutation = useToggleLikeReel();
  const toggleSaveMutation = useToggleSaveReel();
  const recordViewMutation = useRecordReelView();
  const notInterestedMutation = useNotInterestedReel();
  const viewRecordedRef = useRef(false);
  const {
    hostRef,
    videoRef,
    videoKey,
    hasVideo,
    isPlaying,
    isLoaded: isVideoLoaded,
    hasError: hasPlaybackError,
    play: playVideo,
    pause: pauseVideo,
    retry: retryVideo,
    seek: seekVideo,
    levels,
    setLevel,
  } = usePooledReelVideo({
    pool: videoPool,
    reelId: reel.id,
    src: reel.videoUrl,
    hlsUrl: reel.hlsUrl,
    poster: reel.thumbnailUrl,
    isActive,
    isMuted,
    volume,
    playbackRate,
    onPlayed: () => {
      if (!viewRecordedRef.current) {
        viewRecordedRef.current = true;
        recordViewMutation.mutate(reel.id);
      }
    },
  });

  const [isTranslated, setIsTranslated] = useState(false);
  const [isOptionsMenuOpen, setIsOptionsMenuOpen] = useState(false);
  const [playPauseEffect, setPlayPauseEffect] = useState<'play' | 'pause' | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2200);
  };

  const triggerPlayPauseAnimation = (type: 'play' | 'pause') => {
    setPlayPauseEffect(type);
    setTimeout(() => setPlayPauseEffect(null), 500);
  };

  // Real-time bidirectional translation
  const translationInfo = useMemo(() => {
    return translateCaption(reel.caption || '');
  }, [reel.caption]);

  // Genuine DOM overflow measurement for "more" button (Requirement 7)
  useEffect(() => {
    const el = captionRef.current;
    if (!el) return;
    const checkOverflow = () => {
      // Check if rendered text exceeds line-clamp container boundaries
      const overflows = el.scrollHeight > el.clientHeight + 1;
      setIsCaptionOverflowing(overflows);
    };
    checkOverflow();
    const ro = new ResizeObserver(checkOverflow);
    ro.observe(el);
    return () => ro.disconnect();
  }, [reel.caption, isTranslated, isCaptionExpanded]);

  // Handle quality level selection for HLS playback
  const handleSelectQuality = useCallback(
    (q: string) => {
      showToast(`🎬 Video quality: ${q}`);
      const levelMap: Record<string, number> = {
        Auto: -1,
        '1080p': 0,
        '720p': 1,
        '480p': 2,
        '360p': 3,
      };
      const level = levelMap[q] ?? -1;
      setLevel?.(level);
    },
    [setLevel],
  );

  const handleTogglePlay = useCallback(() => {
    if (!isPlaying) {
      void playVideo().then((playing) => {
        if (playing) triggerPlayPauseAnimation('play');
      });
    } else {
      pauseVideo();
      triggerPlayPauseAnimation('pause');
    }
  }, [isPlaying, playVideo, pauseVideo]);

  const handleSave = useCallback(() => {
    if (toggleSaveMutation.isPending) return;
    setActionError(null);
    toggleSaveMutation.mutate(
      { reelId: reel.id, saved: !reel.isSaved },
      {
        onSuccess: ({ saved }) => showToast(saved ? 'Saved to favorites' : 'Removed from saved'),
        onError: () => setActionError('save'),
      },
    );
  }, [reel.id, reel.isSaved, toggleSaveMutation]);

  const handleNotInterested = useCallback(() => {
    if (notInterestedMutation.isPending) return;
    setActionError(null);
    notInterestedMutation.mutate(reel.id, {
      onSuccess: () => {
        pauseVideo();
        if (onRemoveReel) onRemoveReel(reel.id);
        else onNavigateNext?.();
      },
      onError: () => setActionError('hide'),
    });
  }, [reel.id, notInterestedMutation, onNavigateNext, onRemoveReel, pauseVideo]);

  // Keyboard shortcuts for enterprise power users
  useEffect(() => {
    if (!isActive) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        toggleLikeMutation.mutate(reel.id);
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        handleSave();
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        setShowComments((prev) => !prev);
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setIsShareModalOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, reel.id, toggleLikeMutation, handleSave, handleTogglePlay]);

  // Sync mute and volume state with localStorage persistence
  useEffect(() => {
    try {
      localStorage.setItem('reels_volume', String(volume));
      localStorage.setItem('reels_muted', String(isMuted));
    } catch {
      // ignore
    }
  }, [isMuted, volume]);

  // Double tap heart gesture with instant single tap play/pause
  const lastTapRef = useRef<number>(0);
  const handleContainerClick = (e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    const now = Date.now();
    const DOUBLE_TAP_DELAY = 280;

    if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
      // Double tap detected -> trigger heart animation & like
      const rect = e.currentTarget.getBoundingClientRect();
      setHeartCoords({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
      setShowHeartAnimation(true);
      setTimeout(() => setShowHeartAnimation(false), 900);

      if (!reel.isLiked) {
        toggleLikeMutation.mutate(reel.id);
      }
      // If the first tap paused, resume playback immediately on double tap
      if (videoRef.current?.paused) {
        void playVideo();
      }
    } else {
      // Single tap -> toggle play/pause immediately!
      handleTogglePlay();
    }
    lastTapRef.current = now;
  };

  // Follow author action with celebratory micro-animation
  const handleFollowAuthor = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (isFollowAnimating || isFollowing) return;

    setIsFollowAnimating(true);
    try {
      await followApi.follow(reel.author.id);
    } catch {
      // Keep optimistic follow state
    }
    setTimeout(() => {
      setIsFollowing(true);
      setIsFollowAnimating(false);
    }, 650);
  };

  // Subtitles generator (memoized cues list)
  const cues = useMemo(() => {
    return generateCues(
      reel.caption,
      reel.audioTitle,
      reel.duration || 15,
      subtitleLanguage,
      reel.id,
    );
  }, [reel.caption, reel.audioTitle, reel.duration, subtitleLanguage, reel.id]);

  const formatCount = (count: number): string => {
    if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
    if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
    return count.toString();
  };

  // Render vertical actions column (both for desktop side rail and mobile overlay)
  const renderActionRail = (isMobile: boolean) => {
    const unselectedBtnClass = isMobile
      ? 'bg-zinc-800/80 hover:bg-zinc-700/80 text-white'
      : 'glass-modal border border-black/10 dark:border-white/15 text-gray-800 dark:text-white hover:bg-black/10 dark:hover:bg-white/20';

    const countBadgeClass = isMobile
      ? 'text-[11px] sm:text-xs font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] tracking-tight mt-1'
      : 'text-[11px] sm:text-xs font-extrabold tracking-tight mt-1 px-2 py-0.5 rounded-full bg-white/80 dark:bg-black/70 backdrop-blur-xl border border-black/10 dark:border-white/15 text-gray-900 dark:text-white shadow-xs select-none';

    return (
      <div className={`flex flex-col items-center ${isMobile ? 'gap-3' : 'gap-4 sm:gap-4.5'}`}>
        {/* 1. Author Avatar with Red "+" Follow Badge */}
        <div className="relative mb-0.5 sm:mb-1 flex flex-col items-center">
          <Link
            to={`/profile/${reel.author.username || reel.author.id}`}
            onClick={(e) => e.stopPropagation()}
            className="block group"
          >
            <Avatar
              src={reel.author.avatar}
              name={reel.author.displayName || reel.author.username}
              userId={reel.author.id}
              decoration={reel.author.activeDecoration}
              size="md"
              className={`w-11 h-11 sm:w-12 sm:h-12 group-hover:scale-105 transition-transform ring-2 ${
                isMobile ? 'ring-white/80' : 'ring-black/15 dark:ring-white/60'
              }`}
            />
          </Link>
          {!isFollowing && !isOwnReel && (
            <button
              type="button"
              onClick={handleFollowAuthor}
              className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full flex items-center justify-center shadow-lg transition-all duration-300 z-30 cursor-pointer ${
                isFollowAnimating
                  ? 'w-5 h-5 bg-emerald-500 scale-125'
                  : 'w-5 h-5 bg-[#fe2c55] hover:scale-110 active:scale-95 text-white'
              }`}
              aria-label={`Follow @${reel.author.username}`}
            >
              {isFollowAnimating ? (
                <Check className="w-3 h-3 text-white stroke-[3]" />
              ) : (
                <Plus className="w-3.5 h-3.5 text-white stroke-[3]" />
              )}
            </button>
          )}
        </div>

        {/* 2. Like Button with Heart and Count */}
        {reelLikesOn && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleLikeMutation.mutate(reel.id);
            }}
            className="flex flex-col items-center group cursor-pointer"
            aria-label={reel.isLiked ? 'Unlike' : 'Like'}
          >
            <div
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center backdrop-blur-md transition-all group-hover:scale-110 active:scale-90 shadow-lg ${
                reel.isLiked
                  ? 'bg-[#fe2c55]/20 text-[#fe2c55] border border-[#fe2c55]/40'
                  : unselectedBtnClass
              }`}
            >
              <Heart
                className={`w-6 h-6 transition-transform duration-200 ${
                  reel.isLiked ? 'fill-[#fe2c55] text-[#fe2c55] scale-110' : 'text-current'
                }`}
              />
            </div>
            <span className={countBadgeClass}>{formatCount(reel.likesCount)}</span>
          </button>
        )}

        {/* 3. Comment Button with Count */}
        {reelCommentsOn && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowComments(true);
            }}
            className="flex flex-col items-center group cursor-pointer"
            aria-label={l10n('View comments')}
          >
            <div
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full backdrop-blur-md flex items-center justify-center transition-all group-hover:scale-110 active:scale-90 shadow-lg ${unselectedBtnClass}`}
            >
              <MessageCircle className="w-6 h-6 text-current fill-current/15" />
            </div>
            <span className={countBadgeClass}>{formatCount(reel.commentsCount)}</span>
          </button>
        )}

        {/* 4. Bookmark / Favorite Button with Count */}
        {reelSavesOn && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleSave();
            }}
            disabled={toggleSaveMutation.isPending}
            aria-busy={toggleSaveMutation.isPending}
            className="flex flex-col items-center group cursor-pointer"
            aria-label={reel.isSaved ? 'Remove from saved' : 'Save to favorites'}
          >
            <div
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center backdrop-blur-md transition-all group-hover:scale-110 active:scale-90 shadow-lg ${
                reel.isSaved
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                  : unselectedBtnClass
              }`}
            >
              <Bookmark
                className={`w-6 h-6 transition-transform duration-200 ${
                  reel.isSaved ? 'fill-amber-400 text-amber-400 scale-110' : 'text-current'
                }`}
              />
            </div>
            <span className={countBadgeClass}>{formatCount(reel.savedCount ?? 0)}</span>
          </button>
        )}

        {/* 5. Share Button with Count */}
        {reelSharesOn && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsShareModalOpen(true);
            }}
            className="flex flex-col items-center group cursor-pointer"
            aria-label={l10n('Share')}
          >
            <div
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full backdrop-blur-md flex items-center justify-center transition-all group-hover:scale-110 active:scale-90 shadow-lg ${unselectedBtnClass}`}
            >
              <Share2 className="w-6 h-6 text-current" />
            </div>
            <span className={countBadgeClass}>{formatCount(reel.sharesCount)}</span>
          </button>
        )}

        {/* 6. Rotating Audio Vinyl Disc */}
        <div className="pt-1.5 flex flex-col items-center">
          <div
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-zinc-950 border-[3px] ${
              isMobile ? 'border-zinc-800' : 'border-black/15 dark:border-zinc-800'
            } p-1 flex items-center justify-center shadow-xl relative overflow-hidden ${
              isPlaying ? 'animate-[spin_4s_linear_infinite]' : ''
            }`}
          >
            <div className="absolute inset-0 rounded-full border border-zinc-700/40 pointer-events-none" />
            <div className="absolute inset-1.5 rounded-full border border-zinc-700/30 pointer-events-none" />
            {reel.author.avatar ? (
              <img
                src={reel.author.avatar}
                alt={l10n('Sound')}
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              <div className="w-full h-full rounded-full bg-linear-to-tr from-emerald-500 to-teal-700 flex items-center justify-center">
                <Music className="w-3.5 h-3.5 text-white" />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className="relative flex flex-row items-end justify-center gap-3 sm:gap-4 md:gap-5 h-full max-h-full w-auto max-w-full mx-auto select-none"
    >
      {/* Vertical Video Frame */}
      <div className="group/card relative aspect-9/16 h-full max-h-full max-w-[calc(100vw-16px)] sm:max-w-[calc(100vw-120px)] bg-black rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-end border border-white/10 shrink-0">
        {/* Background BlurHash placeholder until video frames ready */}
        {reel.blurhash && (
          <div
            className={`absolute inset-0 z-0 transition-opacity duration-700 ${
              isVideoLoaded ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            <BlurHashImage
              blurhash={reel.blurhash}
              src={reel.thumbnailUrl}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* The pool moves one of three physical video nodes into this host. */}
        <div ref={hostRef} data-reel-video-host={reel.id} className="absolute inset-0 z-0" />

        {/* Playback Error Recovery State */}
        {hasPlaybackError && (
          <div className="absolute inset-0 z-35 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-in fade-in">
            <AlertCircle className="w-12 h-12 text-red-400 mb-3" />
            <p className="text-white font-bold text-sm mb-1">{l10n('Video playback error')}</p>
            <p className="text-zinc-400 text-xs mb-4">
              {l10n('Check your connection or try reloading')}
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void retryVideo();
              }}
              className="flex items-center gap-2 px-4 py-2 bg-white/15 hover:bg-white/25 rounded-xl text-white text-xs font-semibold transition-all active:scale-95 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              {l10n('Retry')}
            </button>
          </div>
        )}

        {/* Dedicated Full Video Click Target for immediate play/pause & double tap */}
        <div
          onClick={handleContainerClick}
          className="absolute inset-0 z-10 cursor-pointer"
          aria-label={isPlaying ? 'Pause' : 'Play'}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              handleTogglePlay();
            }
          }}
        />

        {/* Persistent Large Resume Button when paused (NO BLUR per requirement 3, centered per requirement 1) */}
        {!isPlaying && (
          <div className="absolute inset-0 flex items-center justify-center z-25 pointer-events-none bg-black/15 transition-all">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleTogglePlay();
              }}
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-black/65 hover:bg-black/85 border border-white/40 flex items-center justify-center text-white shadow-[0_12px_48px_rgba(0,0,0,0.85)] hover:scale-105 active:scale-95 transition-all duration-200 pointer-events-auto cursor-pointer animate-in zoom-in-75 fade-in duration-200 group/play"
              aria-label={l10n('Resume playback')}
            >
              <div className="flex items-center justify-center w-full h-full">
                <Play className="w-10 h-10 sm:w-12 sm:h-12 fill-white text-white drop-shadow-lg group-hover/play:scale-105 transition-transform" />
              </div>
            </button>
          </div>
        )}

        {/* Momentary Play / Pause Micro-Animation on toggle (Different icons & perfectly centered per requirement 1) */}
        {playPauseEffect && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30 animate-out fade-out zoom-out-50 duration-500">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-black/65 border border-white/40 flex items-center justify-center text-white shadow-2xl">
              {playPauseEffect === 'play' ? (
                <Play className="w-10 h-10 sm:w-12 sm:h-12 fill-white text-white" />
              ) : (
                <Pause className="w-10 h-10 sm:w-12 sm:h-12 fill-white text-white" />
              )}
            </div>
          </div>
        )}

        {/* Floating Action Feedback Toast (Speed, Quality, Subtitles, PiP, Copy, etc.) */}
        {toastMessage && (
          <div
            role="status"
            className="absolute top-14 left-1/2 -translate-x-1/2 z-40 bg-black/90 backdrop-blur-xl border border-white/20 px-4 py-2 rounded-full text-xs sm:text-sm font-bold text-white shadow-2xl animate-in fade-in slide-in-from-top-2 duration-150 flex items-center gap-2 pointer-events-none whitespace-nowrap"
          >
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Double-tap floating heart animation */}
        {showHeartAnimation && (
          <div
            className="absolute z-30 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 animate-bounce"
            style={{ left: heartCoords.x, top: heartCoords.y }}
          >
            <Heart className="w-20 h-20 text-[#fe2c55] fill-[#fe2c55] drop-shadow-lg" />
          </div>
        )}

        {/* Top Controls Overlay: Volume with hover slider on left, Three Dots on right */}
        {/* Smoothly appears on hover on >=880px, stays visible on mobile, or when volume/menu open */}
        <div
          className={`absolute top-0 inset-x-0 h-24 bg-linear-to-b from-black/60 to-transparent z-20 flex items-start justify-between p-3 sm:p-4 transition-opacity duration-300 ${
            isVolumeHovered || isOptionsMenuOpen
              ? 'opacity-100 pointer-events-auto'
              : 'max-[879px]:opacity-100 min-[880px]:opacity-0 min-[880px]:pointer-events-none min-[880px]:group-hover/card:opacity-100 min-[880px]:group-hover/card:pointer-events-auto'
          }`}
        >
          {/* Top-Left: Volume button with expandable hover slider */}
          <div
            className="flex items-center bg-black/40 backdrop-blur-md rounded-full transition-all duration-200 pointer-events-auto p-1.5 shadow-lg group hover:bg-black/70"
            onMouseEnter={() => setIsVolumeHovered(true)}
            onMouseLeave={() => setIsVolumeHovered(false)}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (isMuted) {
                  onToggleMute();
                  if (volume === 0) setVolume(1);
                  showToast('Sound on');
                } else {
                  onToggleMute();
                  showToast('Sound off');
                }
              }}
              className="p-1 rounded-full text-white hover:text-pink-400 transition-colors cursor-pointer"
              aria-label={isMuted ? 'Unmute sound' : 'Mute sound'}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-5 h-5 text-white" />
              ) : volume < 0.5 ? (
                <Volume1 className="w-5 h-5 text-white" />
              ) : (
                <Volume2 className="w-5 h-5 text-white" />
              )}
            </button>
            <div
              className={`overflow-hidden transition-all duration-200 flex items-center ${
                isVolumeHovered ? 'w-16 sm:w-20 px-2 opacity-100' : 'w-0 px-0 opacity-0'
              }`}
            >
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  e.stopPropagation();
                  const newVol = parseFloat(e.target.value);
                  setVolume(newVol);
                  if (newVol > 0 && isMuted) {
                    onToggleMute();
                  } else if (newVol === 0 && !isMuted) {
                    onToggleMute();
                  }
                }}
                className="w-full h-1 bg-white/30 accent-pink-500 rounded-full cursor-pointer appearance-none"
                aria-label={l10n('Volume')}
              />
            </div>
          </div>

          {/* Top-Right: Three Dots Menu (Speed, Quality, PiP, Subtitles, Not Interested, Report) */}
          <ReelOptionsMenu
            onOpenChange={setIsOptionsMenuOpen}
            renderExtraItems={
              renderMenuExtras ? (renderItem) => renderMenuExtras(reel, renderItem) : undefined
            }
            playbackRate={playbackRate}
            onSelectPlaybackRate={(rate) => {
              setPlaybackRate(rate);
              showToast(`⚡ Speed: ${rate}x`);
            }}
            quality={quality}
            availableQualities={levels ?? ['Auto']}
            onSelectQuality={(q) => {
              handleSelectQuality(q);
            }}
            onTogglePictureInPicture={async () => {
              if (videoRef.current) {
                try {
                  if (document.pictureInPictureElement) {
                    await document.exitPictureInPicture();
                    showToast('Floating Player disabled');
                  } else if (videoRef.current.requestPictureInPicture) {
                    await videoRef.current.requestPictureInPicture();
                    showToast('📺 Floating Player enabled');
                  } else {
                    window.open(
                      `/reels?id=${reel.id}&floating=1`,
                      '_blank',
                      'width=380,height=680',
                    );
                    showToast('📺 Window opened');
                  }
                } catch {
                  window.open(`/reels?id=${reel.id}&floating=1`, '_blank', 'width=380,height=680');
                  showToast('📺 Window opened');
                }
              }
            }}
            subtitleLanguage={subtitleLanguage}
            onSelectSubtitleLanguage={(lang) => {
              setSubtitleLanguage(lang);
              const label = SUBTITLE_LANGUAGES.find((l) => l.id === lang)?.label || 'Off';
              showToast(`💬 Subtitles: ${label}`);
            }}
            onNotInterested={handleNotInterested}
            isNotInterestedPending={notInterestedMutation.isPending}
            onOpenReport={() => setIsReportModalOpen(true)}
          />
        </div>

        {/* Synchronized Subtitles (Isolated, compact, only active during spoken dialogue) */}
        {hasVideo && (
          <ReelSubtitlesOverlay
            key={`subtitles-${videoKey}`}
            videoRef={videoRef}
            cues={cues}
            subtitleLanguage={subtitleLanguage}
          />
        )}

        {notInterestedMutation.isPending && (
          <p
            role="status"
            className="absolute top-28 inset-x-4 z-40 rounded-xl bg-black/90 px-4 py-3 text-sm text-white"
          >
            {l10n('Updating your preference...')}
          </p>
        )}
        {actionError && (
          <div
            role="alert"
            className="absolute top-28 inset-x-4 z-40 rounded-xl bg-black/90 px-4 py-3 text-sm text-white"
            onClick={(event) => event.stopPropagation()}
          >
            <p>
              {actionError === 'save'
                ? 'Could not update saved videos.'
                : 'Could not update your preference.'}
            </p>
            <button
              type="button"
              onClick={actionError === 'save' ? handleSave : handleNotInterested}
              className="mt-2 rounded-lg border border-white/30 px-3 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-white"
            >
              {l10n('Try again')}
            </button>
          </div>
        )}

        {/* Bottom Gradient Shadow for legibility */}
        <div className="absolute bottom-0 inset-x-0 h-48 sm:h-56 bg-linear-to-t from-black/90 via-black/40 to-transparent pointer-events-none z-10" />

        {/* Bottom-Left Information (CapCut pill, Author, Caption with 'more', Translation) */}
        <div className="relative z-20 flex flex-col p-4 pb-5 pr-14 sm:pr-4 w-full">
          {/* CapCut / Sound Pill (Omitted if no audio info) */}
          {(reel.audioTitle || reel.audioArtist) && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/60 backdrop-blur-md border border-white/10 text-white/95 text-[11px] font-medium w-fit mb-2 shadow-sm">
              <div className="w-3.5 h-3.5 rounded-xs bg-white flex items-center justify-center text-black font-black text-[9px] leading-none">
                ✂
              </div>
              <span className="truncate max-w-[210px]">
                {reel.audioArtist === 'CapCut' || reel.audioTitle?.includes('CapCut')
                  ? 'CapCut · Editing is easy now'
                  : reel.audioTitle || 'Original Audio'}
              </span>
            </div>
          )}

          {/* Author Name */}
          <div className="flex items-center gap-1.5 mb-1">
            <Link
              to={`/profile/${reel.author.username || reel.author.id}`}
              className="hover:underline truncate drop-shadow tracking-wide"
              onClick={(e) => e.stopPropagation()}
            >
              <StyledDisplayName
                name={reel.author.displayName || reel.author.username || 'User'}
                style={reel.author.displayNameStyle}
                userId={reel.author.id}
                themeMode="dark"
                className="font-black text-white text-base sm:text-lg"
              />
            </Link>
            {reel.author.isVerified && (
              <CheckCircle2 className="w-4 h-4 text-blue-400 fill-blue-400 shrink-0" />
            )}
          </div>

          {/* Caption with genuine DOM overflow "more" (only when caption exists) */}
          {Boolean(reel.caption && reel.caption.trim()) && (
            <div className="text-white text-xs sm:text-sm leading-relaxed drop-shadow font-normal max-w-[95%]">
              <span
                ref={captionRef}
                className={isCaptionExpanded ? 'inline' : 'line-clamp-2 inline'}
              >
                {isTranslated ? translationInfo.translated : reel.caption}
              </span>
              {(isCaptionOverflowing || isCaptionExpanded) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsCaptionExpanded(!isCaptionExpanded);
                  }}
                  className="ml-1.5 font-bold text-white hover:text-zinc-300 inline-block cursor-pointer underline-offset-2 hover:underline"
                >
                  {isCaptionExpanded ? 'less' : 'more'}
                </button>
              )}
            </div>
          )}

          {/* Translation toggle button (only when caption exists) */}
          {Boolean(reel.caption && reel.caption.trim()) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsTranslated(!isTranslated);
              }}
              className="text-[11px] font-medium text-zinc-300 hover:text-white cursor-pointer mt-1 drop-shadow transition-colors block text-left"
            >
              {isTranslated
                ? 'Show original'
                : `Translate to ${getLanguageName(translationInfo.targetLang, locale)}`}
            </button>
          )}
        </div>

        {/* Mobile-Only Action Rail (overlay on bottom-right inside video) */}
        <div
          className={`sm:hidden absolute right-2 bottom-5 ${hasPlaybackError ? 'z-40' : 'z-30'} pointer-events-auto`}
        >
          {renderActionRail(true)}
        </div>

        {/* Scrubber / Progress Bar (Decoupled – zero parent re-renders during playback) */}
        {hasVideo && (
          <ReelProgressBar key={`progress-${videoKey}`} videoRef={videoRef} onSeek={seekVideo} />
        )}
      </div>

      {/* Desktop Action Rail */}
      <div className="hidden sm:flex flex-col items-center pb-2 z-20 shrink-0 pointer-events-auto">
        {renderActionRail(false)}
      </div>

      {/* Lazily-mounted Slide-up Comments Drawer */}
      {showComments && (
        <ReelCommentsDrawer
          reelId={reel.id}
          isOpen={showComments}
          onClose={() => setShowComments(false)}
          commentsCount={reel.commentsCount}
        />
      )}

      {/* Lazily-mounted Share Modal */}
      {isShareModalOpen && (
        <ReelShareModal
          sendMessage={sendMessage}
          reel={reel}
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
        />
      )}

      {/* Lazily-mounted Report Modal */}
      {isReportModalOpen && (
        <ReelReportModal
          reelId={reel.id}
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
        />
      )}
    </div>
  );
};

/**
 * Enterprise React.memo wrapper – prevents re-render unless reel data or active/muted state changes.
 */
export const ReelCard = React.memo(ReelCardComponent, (prev, next) => {
  return (
    prev.reel.id === next.reel.id &&
    prev.reel.videoUrl === next.reel.videoUrl &&
    prev.reel.hlsUrl === next.reel.hlsUrl &&
    prev.reel.thumbnailUrl === next.reel.thumbnailUrl &&
    prev.videoPool === next.videoPool &&
    prev.reel.isLiked === next.reel.isLiked &&
    prev.reel.likesCount === next.reel.likesCount &&
    prev.reel.isSaved === next.reel.isSaved &&
    prev.reel.commentsCount === next.reel.commentsCount &&
    prev.reel.sharesCount === next.reel.sharesCount &&
    prev.isActive === next.isActive &&
    prev.isMuted === next.isMuted &&
    prev.onToggleMute === next.onToggleMute &&
    prev.onNavigateNext === next.onNavigateNext &&
    prev.sendMessage === next.sendMessage &&
    prev.onRemoveReel === next.onRemoveReel &&
    prev.renderMenuExtras === next.renderMenuExtras
  );
});

ReelCard.displayName = 'ReelCard';
