import React, { useRef, useState, useEffect } from 'react';
import { Plus, ChevronLeft, ChevronRight } from 'lucide-react';
import { useCurrentUser } from '@/entities/profile/model/useCurrentUser';
import { useStoriesFeed } from '@/features/stories/model/useStories';
import { useStoryEditorStore } from '@/features/stories/model/useStoryEditorStore';
import { useStoryViewerStore } from '@/features/stories/model/useStoryViewerStore';
import Avatar from '@/shared/ui/Avatar';
import SkeletonBone from '@/shared/ui/SkeletonBone';
import type { UserStoriesGroup } from '@/features/stories/model/types';
import { l10n } from '@/shared/lib/i18n';

export function StoriesBar() {
  const { data: currentUser } = useCurrentUser();
  const { data: feed = [], isLoading, isError, isFetching, refetch } = useStoriesFeed();
  const openEditor = useStoryEditorStore((s) => s.openEditor);
  const openViewer = useStoryViewerStore((s) => s.openViewer);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Check if current user has active stories in feed
  const ownGroup = currentUser ? feed.find((g) => g.user.id === currentUser.id) : null;
  const hasOwnStories = Boolean(ownGroup && ownGroup.stories.length > 0);

  // Other users' stories
  const otherGroups = currentUser ? feed.filter((g) => g.user.id !== currentUser.id) : feed;

  const checkScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 10);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 10);
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener('resize', checkScroll);
    return () => window.removeEventListener('resize', checkScroll);
  }, [feed]);

  const handleScroll = (direction: 'left' | 'right') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const scrollAmount = 320;
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    });
  };

  const handleOwnAvatarClick = () => {
    if (hasOwnStories) {
      const ownGroupIndex = feed.findIndex((g) => g.user.id === currentUser?.id);
      if (ownGroupIndex !== -1) {
        openViewer(feed, ownGroupIndex);
      }
    } else {
      openEditor();
    }
  };

  const handleGroupClick = (group: UserStoriesGroup) => {
    const groupIndex = feed.findIndex((g) => g.user.id === group.user.id);
    if (groupIndex !== -1) {
      openViewer(feed, groupIndex);
    }
  };

  if (isLoading && feed.length === 0) {
    return (
      <div
        role="status"
        aria-label={l10n('Loading stories')}
        className="glass-card w-full border border-white/5 rounded-3xl p-3.5 flex items-center gap-4 overflow-hidden"
      >
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5 shrink-0">
            <SkeletonBone className="w-16 h-16 rounded-full border border-white/10" />
            <SkeletonBone className="w-12 h-2.5 rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (!isError && feed.length === 0) {
    return (
      <div
        role="region"
        aria-label={l10n('Stories')}
        className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-1 py-2"
      >
        <span className="text-sm text-gray-500 dark:text-gray-400">
          {l10n('Share a moment with your followers')}
        </span>
        <button
          type="button"
          onClick={() => openEditor()}
          aria-label={l10n('Add story')}
          className="shrink-0 flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-4 text-sm font-semibold text-gray-900 dark:text-white hover:bg-black/5 dark:hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-current"
        >
          <Plus size={16} aria-hidden="true" />
          {l10n('Add story')}
        </button>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label={l10n('Stories')}
      className="glass-card relative w-full border border-white/5 rounded-3xl p-3.5 shadow-xl select-none group/bar transition-colors duration-200"
    >
      {isError && (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center gap-3 text-sm text-gray-700 dark:text-gray-300"
        >
          <p>{l10n('Stories could not load')}</p>
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="rounded-xl bg-purple-600 px-3 py-2 text-white disabled:opacity-50"
          >
            {l10n('Retry stories')}
          </button>
        </div>
      )}
      {/* Scroll Left Button */}
      {canScrollLeft && (
        <button
          type="button"
          onClick={() => handleScroll('left')}
          aria-label={l10n('Scroll left')}
          className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-[#16161a]/90 backdrop-blur-md border border-white/15 text-white flex items-center justify-center shadow-lg hover:scale-110 hover:bg-purple-600 transition-all"
        >
          <ChevronLeft size={18} />
        </button>
      )}

      {/* Scroll Right Button */}
      {canScrollRight && (
        <button
          type="button"
          onClick={() => handleScroll('right')}
          aria-label={l10n('Scroll right')}
          className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-[#16161a]/90 backdrop-blur-md border border-white/15 text-white flex items-center justify-center shadow-lg hover:scale-110 hover:bg-purple-600 transition-all"
        >
          <ChevronRight size={18} />
        </button>
      )}

      {/* Left / Right Fade Gradients */}
      {canScrollLeft && (
        <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-[#121216] to-transparent pointer-events-none z-10 rounded-l-3xl" />
      )}
      {canScrollRight && (
        <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-[#121216] to-transparent pointer-events-none z-10 rounded-r-3xl" />
      )}

      {/* Horizontal Story Items List */}
      <div
        ref={scrollContainerRef}
        onScroll={checkScroll}
        className="flex items-center gap-4 overflow-x-auto no-scrollbar py-0.5 px-1 scroll-smooth"
      >
        {/* Current User Item */}
        <div className="relative flex flex-col items-center gap-1.5 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={handleOwnAvatarClick}
              aria-label={hasOwnStories ? 'View your story' : 'Add story'}
              className="group relative flex items-center justify-center rounded-full p-[2.5px] transition-transform duration-200 active:scale-95 cursor-pointer"
              style={
                hasOwnStories
                  ? {
                      background: ownGroup?.hasCloseFriendsStory
                        ? 'linear-gradient(135deg, #10b981 0%, #22c55e 50%, #14b8a6 100%)'
                        : 'linear-gradient(135deg, #8b5cf6 0%, #d946ef 50%, #6366f1 100%)',
                      filter: 'drop-shadow(0 0 8px rgba(139, 92, 246, 0.45))',
                    }
                  : undefined
              }
            >
              <div className="rounded-full bg-[#09090b] p-[2px]">
                <Avatar
                  src={currentUser?.avatar}
                  alt={currentUser?.displayName || 'Your story'}
                  suppressDecoration={true}
                  userId={currentUser?.id}
                  className="w-14 h-14"
                />
              </div>
            </button>

            {/* Bottom-right Plus Icon Badge (Click directly creates story) */}
            <button
              type="button"
              onClick={() => openEditor()}
              aria-label={l10n('Create story')}
              title={l10n('Create story')}
              className={`absolute bottom-0 right-0 w-6 h-6 rounded-full flex items-center justify-center border-2 border-[#121216] shadow-md transition-all duration-200 hover:scale-115 active:scale-90 cursor-pointer z-10 ${
                hasOwnStories
                  ? 'bg-purple-600 text-white hover:bg-purple-500'
                  : 'bg-gradient-to-tr from-purple-600 to-indigo-500 text-white hover:brightness-110'
              }`}
            >
              <Plus size={12} className="stroke-[3]" />
            </button>
          </div>

          <span className="text-[11px] font-medium text-gray-700 dark:text-gray-200 truncate max-w-[70px] text-center">
            {hasOwnStories ? 'Your story' : 'Add'}
          </span>
        </div>

        {/* Followed Users' Active Stories */}
        {otherGroups.map((group) => {
          const author = group.user;
          const isUnviewed = group.hasUnviewed;
          const isCloseFriendStory = group.hasCloseFriendsStory;

          return (
            <button
              key={author.id}
              type="button"
              aria-label={`View ${author.displayName || author.username}'s story`}
              onClick={() => handleGroupClick(group)}
              className="group flex flex-col items-center gap-1.5 shrink-0 cursor-pointer transition-transform duration-200 active:scale-95 rounded-xl focus-visible:outline-2 focus-visible:outline-purple-400"
            >
              <div
                className={`relative rounded-full p-[2.5px] transition-all duration-300 group-hover:scale-105 ${
                  isUnviewed
                    ? isCloseFriendStory
                      ? 'shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                      : 'shadow-[0_0_12px_rgba(139,92,246,0.45)]'
                    : 'opacity-70 group-hover:opacity-100'
                }`}
                style={
                  isUnviewed
                    ? {
                        background: isCloseFriendStory
                          ? 'linear-gradient(135deg, #10b981 0%, #22c55e 50%, #14b8a6 100%)'
                          : 'linear-gradient(135deg, #8b5cf6 0%, #d946ef 50%, #6366f1 100%)',
                      }
                    : {
                        background: 'rgba(255, 255, 255, 0.15)',
                      }
                }
              >
                <div className="rounded-full bg-[#09090b] p-[2px]">
                  <Avatar
                    src={author.avatar}
                    alt={author.displayName || author.username}
                    suppressDecoration={true}
                    userId={author.id}
                    className="w-14 h-14"
                  />
                </div>

                {/* Close friend green badge */}
                {isCloseFriendStory && (
                  <div
                    className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-emerald-500 text-black rounded-full border-2 border-[#121216] flex items-center justify-center text-[9px] font-black shadow-sm"
                    title={l10n('Close Friends Story')}
                  >
                    ★
                  </div>
                )}
              </div>

              <span className="text-[11px] font-medium text-gray-700 dark:text-gray-200 group-hover:text-gray-950 dark:group-hover:text-white transition-colors truncate max-w-[70px] text-center">
                {author.displayName || author.username}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
