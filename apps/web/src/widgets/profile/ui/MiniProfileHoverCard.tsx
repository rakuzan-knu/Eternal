import React, { useState, useRef, useEffect, useCallback, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Send, Play, FileText, AtSign } from 'lucide-react';
import { ProfileEffect } from '@/shared/ui/ProfileEffect';
import { ProfileFrame } from '@/shared/ui/ProfileFrame';
import Avatar from '@/shared/ui/Avatar';
import StyledDisplayName from '@/shared/ui/StyledDisplayName';
import SkeletonBone from '@/shared/ui/SkeletonBone';
import { apiClient as api } from '@/shared/api/httpClient';
import { postsApi } from '@/entities/post/api/postsApi';
import { PostType } from '@/entities/post/model/types';
import { useAuthStore } from '@/shared/model/useAuthStore';
import { useFollowMutation } from '@/features/follow/model/useFollowMutation';
import { chatApi } from '@/entities/chat';
import { useUIStore } from '@/shared/model/useUIStore';
import { VerifiedCheckmark } from '@/entities/profile/ui/VerifiedCheckmark';
import { l10n } from '@/shared/lib/i18n';

interface MiniProfileData {
  id: string;
  username: string;
  displayName: string | null;
  avatar: string | null;
  activeProfileEffect?: import('@social-network/shared-contracts').ProfileEffectDto | null;
  activeProfileFrame?: import('@social-network/shared-contracts').ProfileFrameDto | null;
  activeDecoration?: import('@social-network/shared-contracts').AvatarDecorationDto | null;
  displayNameStyle?: import('@social-network/shared-contracts').DisplayNameStyleDto | null;
  profileTheme?: import('@social-network/shared-contracts').ProfileThemeDto | null;
  banner?: string | null;
  bannerPosition?: number;
  bio: string | null;
  isVerified?: boolean;
  primaryBadge?: string | null;
  followersCount: number;
  followingCount: number;
  postsCount?: number;
  isFollowing: boolean;
  followsYou?: boolean;
  isFriend?: boolean;
}

function formatCount(num?: number): string {
  if (!num) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`.replace('.0M', 'M');
  if (num >= 10_000) return `${(num / 1_000).toFixed(1)}K`.replace('.0K', 'K');
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toString();
}

interface MiniProfileHoverCardProps {
  username: string;
  children: React.ReactNode;
  className?: string;
  align?: 'left' | 'center' | 'right';
  side?: 'top' | 'bottom' | 'left' | 'right';
}

export function MiniProfileHoverCard({
  username,
  children,
  className = '',
  align = 'left',
  side = 'top',
}: MiniProfileHoverCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isHoveredFollow, setIsHoveredFollow] = useState(false);
  const [isStartingChat, setIsStartingChat] = useState(false);

  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  } | null>(null);

  const triggerRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const enterTimerRef = useRef<NodeJS.Timeout | null>(null);
  const leaveTimerRef = useRef<NodeJS.Timeout | null>(null);

  const currentUserId = useAuthStore((s) => s.userId);
  const openCommentModal = useUIStore((s) => s.openCommentModal);
  const navigate = useNavigate();

  const cleanUsername = (username || '').replace(/^@+/, '').trim();

  // Dynamic viewport space calculation
  const updatePlacement = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const cardHeight = 390;
    const cardWidth = 350;
    const gap = 10;

    let nextSide = side;
    let nextAlign = align;

    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceLeft = rect.left;
    const spaceRight = window.innerWidth - rect.right;

    if (side === 'top' || side === 'bottom') {
      if (side === 'top' && spaceAbove < cardHeight && spaceBelow > spaceAbove) {
        nextSide = 'bottom';
      } else if (side === 'bottom' && spaceBelow < cardHeight && spaceAbove > spaceBelow) {
        nextSide = 'top';
      }

      // Horizontal edge safety
      if (align === 'left' && rect.left + cardWidth > window.innerWidth - 16) {
        nextAlign = 'right';
      } else if (align === 'right' && rect.right - cardWidth < 16) {
        nextAlign = 'left';
      }
    } else if (side === 'left' || side === 'right') {
      if (side === 'left' && spaceLeft < cardWidth && spaceRight > spaceLeft) {
        nextSide = 'right';
      } else if (side === 'right' && spaceRight < cardWidth && spaceLeft > spaceRight) {
        nextSide = 'left';
      }
    }

    const newCoords: { top?: number; bottom?: number; left?: number; right?: number } = {};

    if (nextSide === 'top') {
      newCoords.bottom = Math.max(10, window.innerHeight - rect.top + gap);
    } else if (nextSide === 'bottom') {
      newCoords.top = Math.max(10, rect.bottom + gap);
    } else {
      newCoords.top = Math.max(12, Math.min(rect.top, window.innerHeight - cardHeight - 12));
    }

    if (nextSide === 'top' || nextSide === 'bottom') {
      if (nextAlign === 'center') {
        newCoords.left = Math.max(
          12,
          Math.min(rect.left + rect.width / 2 - cardWidth / 2, window.innerWidth - cardWidth - 12),
        );
      } else if (nextAlign === 'right') {
        newCoords.right = Math.max(
          12,
          Math.min(window.innerWidth - rect.right, window.innerWidth - cardWidth - 12),
        );
      } else {
        newCoords.left = Math.max(12, Math.min(rect.left, window.innerWidth - cardWidth - 12));
      }
    } else if (nextSide === 'left') {
      newCoords.right = Math.max(12, window.innerWidth - rect.left + gap);
    } else if (nextSide === 'right') {
      newCoords.left = Math.max(12, rect.right + gap);
    }

    setCoords(newCoords);
  }, [side, align]);

  // Fetch User Profile
  const { data: profile, isLoading: isProfileLoading } = useQuery<MiniProfileData>({
    queryKey: ['miniProfile', cleanUsername],
    queryFn: async () => {
      const res = await api.get<MiniProfileData>(`/users/by-username/${cleanUsername}`);
      return res.data;
    },
    enabled: isOpen && !!cleanUsername,
    staleTime: 60 * 1000,
  });

  // Fetch 3 most recent posts
  const { data: userPostsData, isLoading: isPostsLoading } = useQuery({
    queryKey: ['miniProfilePosts', profile?.id],
    queryFn: async () => {
      if (!profile?.id) return [];
      const res = await postsApi.getUserPosts(profile.id, undefined);
      return res.posts.slice(0, 3);
    },
    enabled: isOpen && !!profile?.id,
    staleTime: 60 * 1000,
  });

  const recentPosts: PostType[] = userPostsData ?? [];

  const isFollowing = profile?.isFollowing ?? false;
  const followMutation = useFollowMutation(profile?.id ?? '', isFollowing);

  const handleMouseEnter = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (!isOpen) {
      enterTimerRef.current = setTimeout(() => {
        updatePlacement();
        setIsOpen(true);
      }, 180);
    }
  };

  const handleMouseLeave = () => {
    if (enterTimerRef.current) {
      clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    // Safe zone close delay to allow moving cursor across gap into card
    leaveTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 250);
  };

  useLayoutEffect(() => {
    if (isOpen) {
      updatePlacement();
    }
  }, [isOpen, updatePlacement]);

  useEffect(() => {
    if (!isOpen) return;
    const handleReposition = () => updatePlacement();
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [isOpen, updatePlacement]);

  useEffect(() => {
    return () => {
      if (enterTimerRef.current) clearTimeout(enterTimerRef.current);
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    };
  }, []);

  const handleMessageClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!profile?.id) return;
    try {
      setIsStartingChat(true);
      const conv = await chatApi.createDirectConversation(profile.id);
      if (conv?.id) {
        navigate(`/messages/${conv.id}`);
      } else {
        navigate('/messages');
      }
    } catch {
      navigate('/messages');
    } finally {
      setIsStartingChat(false);
    }
  };

  const handleFollowClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    followMutation.mutate();
  };

  return (
    <span
      ref={triggerRef}
      className={`relative inline-flex items-center ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {children}

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={cardRef}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            style={{
              position: 'fixed',
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              left: coords.left !== undefined ? `${coords.left}px` : undefined,
              right: coords.right !== undefined ? `${coords.right}px` : undefined,
              ...(profile?.profileTheme?.primary && profile?.profileTheme?.accent
                ? {
                    backgroundColor: profile.profileTheme.accent,
                    backgroundImage: `linear-gradient(180deg, ${profile.profileTheme.primary} 0%, ${profile.profileTheme.accent} 100%)`,
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: '100% 100%',
                  }
                : {}),
            }}
            className={`z-[9999] w-[330px] sm:w-[350px] max-w-[calc(100vw-24px)] rounded-[26px] overflow-hidden shadow-[0_25px_60px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.18)] border animate-fadeIn text-left select-none ${
              profile?.profileTheme?.primary && profile?.profileTheme?.accent
                ? 'border-white/20'
                : 'border-white/[0.14] bg-[#090a0f]/85 backdrop-blur-2xl'
            }`}
          >
            {/* Safe Hover Area Bridge to prevent premature closing */}
            <div className="absolute -inset-3 pointer-events-auto -z-20" />

            {/* 1. Linux Rice Frosted Background Banner Overlay with Deep Blur */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-[26px]">
              {profile?.banner ? (
                <img
                  src={profile.banner}
                  alt={l10n('Banner')}
                  className={`w-full h-full object-cover filter blur-xl ${
                    profile?.profileTheme?.primary && profile?.profileTheme?.accent
                      ? 'opacity-20 scale-110'
                      : 'opacity-35 scale-110'
                  }`}
                  style={{
                    objectPosition: `center ${profile.bannerPosition ?? 50}%`,
                  }}
                />
              ) : profile?.avatar ? (
                <img
                  src={profile.avatar}
                  alt={l10n('Ambient')}
                  className={`w-full h-full object-cover filter blur-2xl ${
                    profile?.profileTheme?.primary && profile?.profileTheme?.accent
                      ? 'opacity-15 scale-125'
                      : 'opacity-25 scale-125'
                  }`}
                />
              ) : !(profile?.profileTheme?.primary && profile?.profileTheme?.accent) ? (
                <div className="w-full h-full bg-gradient-to-br from-purple-950/30 via-indigo-950/20 to-[#090a0f]" />
              ) : null}
              <div
                className={`absolute inset-0 ${
                  profile?.profileTheme?.primary && profile?.profileTheme?.accent
                    ? 'bg-gradient-to-b from-black/10 via-transparent to-black/30'
                    : 'bg-gradient-to-b from-black/40 via-[#090a0f]/75 to-[#090a0f]/95'
                }`}
              />
            </div>

            {/* 2. Card Content */}
            <ProfileFrame frame={profile?.activeProfileFrame} priority compact />
            <ProfileEffect effect={profile?.activeProfileEffect} priority />
            <div className="relative z-10 p-4 sm:p-5 flex flex-col gap-3.5">
              {isProfileLoading ? (
                <div role="status" aria-label={l10n('Loading profile')} className="space-y-4">
                  <span className="sr-only">{l10n('Loading profile...')}</span>
                  <div className="flex items-center gap-3.5">
                    <SkeletonBone className="h-14 w-14 shrink-0 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <SkeletonBone className="h-4 w-36 rounded-md" />
                      <SkeletonBone className="h-3 w-24 rounded-md" />
                    </div>
                  </div>
                  <SkeletonBone className="h-3 w-full rounded-md" />
                  <SkeletonBone className="h-3 w-3/4 rounded-md" />
                  <SkeletonBone className="h-14 w-full rounded-2xl" />
                  <div className="grid grid-cols-3 gap-1.5">
                    {Array.from({ length: 3 }, (_, index) => (
                      <SkeletonBone key={index} className="aspect-square rounded-xl" />
                    ))}
                  </div>
                </div>
              ) : profile ? (
                <>
                  {/* Header: Clean Avatar using Avatar component + Names */}
                  <div className="flex items-center gap-3.5">
                    <Link
                      to={`/profile/${profile.username}`}
                      onClick={(e) => e.stopPropagation()}
                      data-profile-effect-avatar
                      className="relative shrink-0 group/avatar cursor-pointer"
                    >
                      <Avatar
                        src={profile.avatar}
                        name={profile.displayName || profile.username}
                        size="lg"
                        decoration={profile.activeDecoration}
                        userId={profile.id}
                        className="w-13 h-13 sm:w-14 sm:h-14 shadow-lg group-hover/avatar:scale-105 transition-transform duration-200"
                      />
                    </Link>

                    <div className="flex flex-col min-w-0 flex-1">
                      <Link
                        to={`/profile/${profile.username}`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5 group/name"
                      >
                        <StyledDisplayName
                          name={profile.displayName || profile.username}
                          style={profile.displayNameStyle}
                          userId={profile.id}
                          className="font-bold text-base text-white group-hover/name:underline truncate"
                        />
                        <VerifiedCheckmark
                          isVerified={profile.isVerified}
                          primaryBadge={profile.primaryBadge}
                          size="sm"
                        />
                      </Link>

                      {/* Threads / Handle pill */}
                      <div className="mt-1">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/30 backdrop-blur-xl border border-white/15 text-[11px] text-white/90 font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                          <AtSign size={11} className="text-white/70" />
                          <span className="truncate max-w-[140px]">{profile.username}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bio text with liquid glass container */}
                  {profile.bio && (
                    <div className="bg-black/30 backdrop-blur-xl rounded-2xl border border-white/15 px-3.5 py-2.5 shadow-[0_6px_20px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.15)]">
                      <p className="text-xs text-white/95 line-clamp-2 leading-relaxed">
                        {profile.bio}
                      </p>
                    </div>
                  )}

                  {/* 3. Liquid Glass Statistics Bar */}
                  <div className="grid grid-cols-3 gap-2 bg-black/30 backdrop-blur-xl rounded-2xl border border-white/15 p-2.5 sm:p-3 text-center shadow-[0_8px_24px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.2)]">
                    <div className="flex flex-col items-center">
                      <span className="font-extrabold text-sm text-white tracking-tight drop-shadow-sm">
                        {formatCount(profile.postsCount ?? recentPosts.length)}
                      </span>
                      <span className="text-[11px] text-white/70 font-medium">{l10n('posts')}</span>
                    </div>
                    <div className="flex flex-col items-center border-x border-white/15">
                      <span className="font-extrabold text-sm text-white tracking-tight drop-shadow-sm">
                        {formatCount(profile.followersCount)}
                      </span>
                      <span className="text-[11px] text-white/70 font-medium">
                        {l10n('followers')}
                      </span>
                    </div>
                    <div className="flex flex-col items-center">
                      <span className="font-extrabold text-sm text-white tracking-tight drop-shadow-sm">
                        {formatCount(profile.followingCount)}
                      </span>
                      <span className="text-[11px] text-white/70 font-medium">
                        {l10n('following')}
                      </span>
                    </div>
                  </div>

                  {/* 4. Three Most Recent Posts Preview */}
                  {isPostsLoading ? (
                    <div
                      role="status"
                      aria-label={l10n('Loading recent posts')}
                      className="grid grid-cols-3 gap-1.5"
                    >
                      <span className="sr-only">{l10n('Loading recent posts...')}</span>
                      {Array.from({ length: 3 }, (_, index) => (
                        <SkeletonBone key={index} className="aspect-square rounded-xl" />
                      ))}
                    </div>
                  ) : recentPosts.length > 0 ? (
                    <div className="grid grid-cols-3 gap-1.5 rounded-2xl overflow-hidden border border-white/15 bg-black/30 backdrop-blur-xl p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.15)]">
                      {recentPosts.map((post) => {
                        const mediaItem =
                          post.media?.[0] ??
                          (post.image ? { type: 'image' as const, url: post.image } : null);
                        const isVideo =
                          mediaItem?.type === 'video' ||
                          mediaItem?.type === 'VIDEO' ||
                          Boolean(
                            mediaItem?.url && mediaItem.url.match(/\.(mp4|webm|mov)(\?.*)?$/i),
                          );

                        return (
                          <div
                            key={post.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              openCommentModal(post);
                            }}
                            className="aspect-square relative rounded-xl overflow-hidden bg-[#111115] border border-white/[0.08] group/thumb cursor-pointer select-none transition-transform hover:scale-[1.03]"
                          >
                            {mediaItem?.url ? (
                              <>
                                {isVideo ? (
                                  <video
                                    src={mediaItem.url}
                                    poster={mediaItem.poster ?? undefined}
                                    className="w-full h-full object-cover"
                                    muted
                                    playsInline
                                    preload="metadata"
                                  />
                                ) : (
                                  <img
                                    src={mediaItem.url}
                                    alt={post.text || 'Post preview'}
                                    className="w-full h-full object-cover"
                                    loading="lazy"
                                  />
                                )}

                                {isVideo && (
                                  <div className="absolute top-1.5 right-1.5 bg-black/60 backdrop-blur-sm rounded-md p-0.5 text-white shadow-sm">
                                    <Play size={10} className="fill-white" />
                                  </div>
                                )}
                              </>
                            ) : (
                              /* Liquid glass text card preview */
                              <div className="w-full h-full bg-gradient-to-br from-white/[0.12] to-white/[0.03] p-2 flex flex-col justify-between text-left">
                                <FileText size={12} className="text-purple-300 opacity-90" />
                                <p className="text-[10px] text-white/85 line-clamp-3 leading-tight font-medium">
                                  {post.text || 'Post'}
                                </p>
                              </div>
                            )}

                            {/* Hover Overlay */}
                            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center gap-2 text-white text-[11px] font-bold">
                              <span className="flex items-center gap-1">
                                ❤️ {formatCount(post.likes)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}

                  {/* 5. Action Buttons: Message & Follow */}
                  {currentUserId !== profile.id && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {/* Message Button */}
                      <button
                        type="button"
                        onClick={handleMessageClick}
                        disabled={isStartingChat}
                        className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs shadow-lg shadow-blue-500/25 border border-white/15 active:scale-95 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer disabled:opacity-50 select-none whitespace-nowrap"
                      >
                        <Send size={13} className="fill-white" />
                        <span>{l10n('Message')}</span>
                      </button>

                      {/* Follow / Following / Friends Button */}
                      <button
                        type="button"
                        onClick={handleFollowClick}
                        onMouseEnter={() => setIsHoveredFollow(true)}
                        onMouseLeave={() => setIsHoveredFollow(false)}
                        disabled={followMutation.isPending}
                        className={`w-full min-w-[94px] whitespace-nowrap flex items-center justify-center py-2 px-3 rounded-2xl font-semibold text-xs border transition-all duration-200 ease-out cursor-pointer disabled:opacity-50 select-none active:scale-95 hover:-translate-y-0.5 ${
                          isFollowing
                            ? isHoveredFollow
                              ? 'bg-red-500/25 text-red-300 border-red-500/40 backdrop-blur-xl shadow-[0_6px_20px_rgba(239,68,68,0.25)]'
                              : profile?.isFriend || (isFollowing && profile?.followsYou)
                                ? 'bg-blue-500/25 text-blue-200 border-blue-500/40 backdrop-blur-xl shadow-[0_6px_20px_rgba(59,130,246,0.3)]'
                                : 'bg-black/30 text-white border-white/20 backdrop-blur-xl hover:bg-black/40 shadow-[0_6px_20px_rgba(0,0,0,0.2)]'
                            : 'bg-white text-black border-transparent hover:bg-white/90 shadow-md hover:shadow-[0_6px_20px_rgba(255,255,255,0.2)]'
                        }`}
                      >
                        {isFollowing
                          ? isHoveredFollow
                            ? 'Unfollow'
                            : profile?.isFriend || (isFollowing && profile?.followsYou)
                              ? 'Friends'
                              : 'Following'
                          : 'Follow'}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-xs text-gray-400 py-6 text-center">
                  {l10n('User not found')}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}
