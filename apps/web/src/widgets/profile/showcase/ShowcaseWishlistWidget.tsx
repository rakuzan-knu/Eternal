import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Reorder } from 'framer-motion';
import {
  Bookmark,
  Gamepad2,
  Tv,
  Film,
  Sparkles,
  Plus,
  Edit3,
  Flame,
  Clock,
  Eye,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import {
  ShowcaseMediaType,
  type ProfileShowcaseDto,
  type ShowcaseMediaItemDto,
} from '@backend/common/contracts';
import { useCurrentUser } from '@/entities/profile/model/useCurrentUser';
import { useShowcase } from '@/entities/showcase/model/useShowcase';
import { useMediaDetailModalStore } from '@/entities/showcase/model/useMediaDetailModalStore';
import { chatApi } from '@/features/chat/api/chatApi';
import { useChatDraftsStore } from '@/features/chat/model/useChatDraftsStore';
import { sanitizeImageUrl, sanitizeExternalUrl } from '@/shared/lib/urlSecurity';
import { l10n } from '@/shared/lib/i18n';

interface ShowcaseWishlistWidgetProps {
  showcase: ProfileShowcaseDto;
  isOwner: boolean;
  mediaItems?: ShowcaseMediaItemDto[];
  onMediaReorder?: (newItems: ShowcaseMediaItemDto[]) => void;
  onAddMediaClick?: (type: ShowcaseMediaType) => void;
  onEditClick?: (category?: ShowcaseMediaType) => void;
}

export const ShowcaseWishlistWidget: React.FC<ShowcaseWishlistWidgetProps> = ({
  showcase,
  isOwner,
  mediaItems,
  onMediaReorder,
  onAddMediaClick,
  onEditClick,
}) => {
  const navigate = useNavigate();
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);
  const [activeCategory, setActiveCategory] = useState<ShowcaseMediaType>(ShowcaseMediaType.GAME);

  const handleCardClick = (item: ShowcaseMediaItemDto, e: React.MouseEvent) => {
    if (pointerDownPos.current) {
      const dist = Math.hypot(
        e.clientX - pointerDownPos.current.x,
        e.clientY - pointerDownPos.current.y,
      );
      if (dist > 6) return;
    }
    useMediaDetailModalStore.getState().openMediaDetail(item);
  };

  const { data: currentUser } = useCurrentUser();
  const { data: viewerShowcase } = useShowcase(currentUser?.username);

  const allMediaList = mediaItems || showcase?.mediaItems || [];

  // Filter wishlist items for this profile
  const wishlistItems = allMediaList.filter((item) => item.isWishlist === true);

  if (!isOwner && wishlistItems.length === 0) {
    return null;
  }

  const isCurrentCategory = (item: ShowcaseMediaItemDto) => {
    if (!item.isWishlist) return false;
    if (activeCategory === ShowcaseMediaType.MOVIE) {
      return item.type === ShowcaseMediaType.MOVIE || item.type === ShowcaseMediaType.SERIES;
    }
    return item.type === activeCategory;
  };

  const currentCategoryItems = wishlistItems
    .filter(isCurrentCategory)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

  const handleReorder = (reordered: ShowcaseMediaItemDto[]) => {
    const otherItems = allMediaList.filter((m) => !isCurrentCategory(m));
    const updatedCategory = reordered.map((item, idx) => ({
      ...item,
      position: idx,
    }));
    onMediaReorder?.([...otherItems, ...updatedCategory]);
  };

  // Recommendation Radar: Collect viewer's favorites on board
  const viewerCompletedTitles = new Set<string>();
  if (viewerShowcase) {
    if (viewerShowcase.spotlightMedia?.title) {
      viewerCompletedTitles.add(viewerShowcase.spotlightMedia.title.trim().toLowerCase());
    }
    (viewerShowcase.mediaItems || [])
      .filter((m) => !m.isWishlist)
      .forEach((m) => {
        viewerCompletedTitles.add(m.title.trim().toLowerCase());
      });
  }

  // Handle recommendation click
  const handleRecommendationClick = async (title: string) => {
    if (!showcase.userId || isOwner) return;

    try {
      const conv = await chatApi.createDirectConversation(showcase.userId);
      const draft = `Hey! I noticed you have "${title}" on your wishlist. I already finished it — if you're curious, I can share my thoughts or recommend a build! 🎮`;
      useChatDraftsStore.getState().setDraft(conv.id, draft);
      navigate(`/messages/${conv.id}`);
    } catch {
      navigate('/messages');
    }
  };

  const getTagIcon = (tag: string) => {
    if (/release|anticipated|⏳/i.test(tag)) return <Clock size={11} className="text-amber-400" />;
    if (/want|play|🎮/i.test(tag)) return <Gamepad2 size={11} className="text-emerald-400" />;
    if (/plan|watch|👀/i.test(tag)) return <Eye size={11} className="text-blue-400" />;
    if (/priority|hype|🔥/i.test(tag)) return <Flame size={11} className="text-red-400" />;
    return <Sparkles size={11} className="text-indigo-400" />;
  };

  return (
    <div className="glass-card relative overflow-hidden rounded-3xl border border-white/[0.08] p-4.5 transition-all duration-300 hover:border-white/[0.18] shadow-xl flex flex-col gap-3.5 group">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-300">
            <Bookmark size={15} />
          </div>
          <div>
            <h4 className="text-xs font-bold text-white tracking-wide">Wishlist & Backlog</h4>
            <p className="text-[10px] text-gray-400">Anticipated releases & planned titles</p>
          </div>
        </div>

        {isOwner && onEditClick && (
          <button
            type="button"
            onClick={() => onEditClick?.(activeCategory)}
            className="p-1.5 rounded-xl bg-white/4 hover:bg-white/8 text-gray-400 hover:text-white transition-colors cursor-pointer"
            title={l10n('Edit Wishlist')}
          >
            <Edit3 size={13} />
          </button>
        )}
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-black/40 border border-white/6">
        <button
          type="button"
          onClick={() => setActiveCategory(ShowcaseMediaType.GAME)}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            activeCategory === ShowcaseMediaType.GAME
              ? 'bg-white/10 text-white shadow-sm'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          <Gamepad2 size={13} />
          <span>{l10n('Games')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory(ShowcaseMediaType.ANIME)}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            activeCategory === ShowcaseMediaType.ANIME
              ? 'bg-white/10 text-white shadow-sm'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          <Tv size={13} />
          <span>{l10n('Anime')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory(ShowcaseMediaType.MOVIE)}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            activeCategory === ShowcaseMediaType.MOVIE
              ? 'bg-white/10 text-white shadow-sm'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          <Film size={13} />
          <span>{l10n('Cinema')}</span>
        </button>
      </div>

      {/* Wishlist Items List */}
      {isOwner ? (
        <Reorder.Group
          axis="y"
          values={currentCategoryItems}
          onReorder={handleReorder}
          className="flex flex-col gap-2.5"
        >
          {currentCategoryItems.map((item) => (
            <Reorder.Item
              key={item.id || item.title}
              value={item}
              whileDrag={{
                scale: 1.02,
                opacity: 0.88,
                zIndex: 50,
                boxShadow: '0 16px 40px -10px rgba(0, 0, 0, 0.7)',
              }}
              className="flex flex-col gap-1.5 cursor-grab active:cursor-grabbing"
            >
              {/* Wishlist Card */}
              <div
                onPointerDown={(e) => {
                  pointerDownPos.current = { x: e.clientX, y: e.clientY };
                }}
                onClick={(e) => handleCardClick(item, e)}
                className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/2 hover:bg-white/6 border border-white/6 transition-all cursor-pointer hover:border-indigo-500/40"
              >
                <img
                  src={sanitizeImageUrl(item.posterUrl)}
                  alt={item.title}
                  loading="lazy"
                  decoding="async"
                  crossOrigin="anonymous"
                  draggable={false}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src =
                      'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=500&auto=format&fit=crop&q=80';
                  }}
                  className="w-11 h-15 rounded-xl object-cover shrink-0 border border-white/10 shadow-md select-none pointer-events-none"
                />

                <div className="flex flex-col min-w-0 flex-1 gap-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-white truncate">{item.title}</span>
                    {item.externalUrl && (
                      <a
                        href={sanitizeExternalUrl(item.externalUrl, '#')}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-gray-500 hover:text-gray-300 shrink-0 pointer-events-auto"
                      >
                        <ExternalLink size={11} />
                      </a>
                    )}
                  </div>

                  {item.userComment && (
                    <span className="text-[10px] text-gray-400 line-clamp-1 italic">
                      "{item.userComment}"
                    </span>
                  )}

                  {/* Expectation Tag Chips */}
                  {item.tags && item.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1 mt-0.5">
                      {item.tags.slice(0, 3).map((tag, idx) => (
                        <span
                          key={idx}
                          className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/4 border border-white/8 text-[9px] font-semibold text-gray-300"
                        >
                          {getTagIcon(tag)}
                          <span>{tag}</span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[10px] text-gray-500">
                      {item.releaseYear || 'Planned'}
                    </span>
                  )}
                </div>
              </div>
            </Reorder.Item>
          ))}
        </Reorder.Group>
      ) : (
        <div className="flex flex-col gap-2.5">
          {currentCategoryItems.map((item) => {
            const isCompletedByViewer =
              !isOwner && viewerCompletedTitles.has(item.title.trim().toLowerCase());

            return (
              <div key={item.id || item.title} className="flex flex-col gap-1.5">
                {/* Recommendation Radar Hint */}
                {isCompletedByViewer && (
                  <button
                    type="button"
                    onClick={() => handleRecommendationClick(item.title)}
                    className="w-full text-left p-2 rounded-xl bg-linear-to-r from-indigo-500/20 via-purple-500/20 to-pink-500/20 border border-indigo-400/40 text-[11px] font-bold text-indigo-200 hover:text-white flex items-center justify-between gap-2 transition-all cursor-pointer shadow-sm hover:scale-[1.01]"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                      <span className="truncate">
                        {l10n("You've already completed")} {item.title}
                        {l10n('! Share thoughts')}
                      </span>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-indigo-500/30 shrink-0">
                      {l10n('Chat 💬')}
                    </span>
                  </button>
                )}

                {/* Wishlist Card */}
                <div
                  onClick={(e) => handleCardClick(item, e)}
                  className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/2 hover:bg-white/6 border border-white/6 transition-all cursor-pointer hover:border-indigo-500/40"
                >
                  <img
                    src={sanitizeImageUrl(item.posterUrl)}
                    alt={item.title}
                    loading="lazy"
                    decoding="async"
                    crossOrigin="anonymous"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src =
                        'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=500&auto=format&fit=crop&q=80';
                    }}
                    className="w-11 h-15 rounded-xl object-cover shrink-0 border border-white/10 shadow-md"
                  />

                  <div className="flex flex-col min-w-0 flex-1 gap-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-white truncate">{item.title}</span>
                      {item.externalUrl && (
                        <a
                          href={sanitizeExternalUrl(item.externalUrl, '#')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-gray-500 hover:text-gray-300 shrink-0"
                        >
                          <ExternalLink size={11} />
                        </a>
                      )}
                    </div>

                    {item.userComment && (
                      <span className="text-[10px] text-gray-400 line-clamp-1 italic">
                        "{item.userComment}"
                      </span>
                    )}

                    {/* Expectation Tag Chips */}
                    {item.tags && item.tags.length > 0 ? (
                      <div className="flex flex-wrap gap-1 mt-0.5">
                        {item.tags.slice(0, 3).map((tag, idx) => (
                          <span
                            key={idx}
                            className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/4 border border-white/8 text-[9px] font-semibold text-gray-300"
                          >
                            {getTagIcon(tag)}
                            <span>{tag}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[10px] text-gray-500">
                        {item.releaseYear || 'Planned'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {currentCategoryItems.length === 0 && (
        <div className="py-6 flex flex-col items-center justify-center gap-2 text-center text-gray-500">
          <Bookmark size={20} className="text-gray-600" />
          <span className="text-xs">{l10n('No wishlist items in this category')}</span>
          {isOwner && onAddMediaClick && (
            <button
              type="button"
              onClick={() => onAddMediaClick(activeCategory)}
              className="mt-1 flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus size={13} />
              <span>{l10n('Add to Wishlist')}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
