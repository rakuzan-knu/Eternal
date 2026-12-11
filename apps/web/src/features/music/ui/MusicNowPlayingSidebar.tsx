import React, { useState, useRef } from 'react';
import {
  X,
  Music,
  ExternalLink,
  Heart,
  ChevronLeft,
  PanelRightClose,
  MoreHorizontal,
} from 'lucide-react';
import Tooltip from '@/shared/ui/Tooltip';
import { useSpotifyPlayerStore, type SpotifyTrack } from '@/shared/model/useSpotifyPlayerStore';
import { useMusicHubStore } from '../model/useMusicHubStore';
import { SpotifyBrandIcon, SoundCloudBrandIcon } from '@/shared/ui/BrandIcons';
import { getSafeSpotifyTrackUrl, isSoundCloudUrl } from '@/shared/lib/spotifyUrl';
import { useMusicPanelResizer } from '../model/useMusicPanelResizer';
import { TrackActionMenu } from './TrackActionMenu';
import { l10n } from '@/shared/lib/i18n';

export const MusicNowPlayingSidebar: React.FC = () => {
  const currentTrack = useSpotifyPlayerStore((s) => s.currentTrack);
  const queue = useSpotifyPlayerStore((s) => s.queue);
  const playTrack = useSpotifyPlayerStore((s) => s.playTrack);
  const toggleQueue = useSpotifyPlayerStore((s) => s.toggleQueue);
  const isLiked = useSpotifyPlayerStore((s) => s.isLiked);
  const toggleLike = useSpotifyPlayerStore((s) => s.toggleLike);

  const isNowPlayingPanelOpen = useMusicHubStore((s) => s.isNowPlayingPanelOpen);
  const setNowPlayingPanelOpen = useMusicHubStore((s) => s.setNowPlayingPanelOpen);

  const [isHovered, setIsHovered] = useState(false);
  const threeDotsButtonRef = useRef<HTMLButtonElement>(null);

  // Context Menu State
  const [activeMenuState, setActiveMenuState] = useState<{
    track: SpotifyTrack;
    rect: DOMRect;
    triggerRef?: React.RefObject<HTMLElement | null>;
  } | null>(null);

  // Resizer: width ranges from 240px to 340px (default 290px, ~290 ± 50px)
  const {
    width: nowPlayingWidth,
    isResizing: isNowPlayingResizing,
    isHandleHovered: isNowPlayingHandleHovered,
    setIsHandleHovered: setIsNowPlayingHandleHovered,
    handleResizeStart: handleNowPlayingResizeStart,
  } = useMusicPanelResizer({
    min: 240,
    max: 340,
    defaultWidth: 290,
    direction: 'left',
    storageKey: 'eternal_music_now_playing_width',
  });

  const lastTrackRef = useRef<SpotifyTrack | null>(currentTrack);
  if (currentTrack) {
    lastTrackRef.current = currentTrack;
  }
  const displayTrack = currentTrack || lastTrackRef.current;

  if (!displayTrack) return null;

  const isVisible = Boolean(currentTrack);
  const panelWidth = !isVisible ? 0 : isNowPlayingPanelOpen ? nowPlayingWidth : 20;

  const isSoundCloud = Boolean(
    displayTrack.source === 'soundcloud' ||
    displayTrack.id.startsWith('sc-') ||
    displayTrack.id.startsWith('soundcloud-') ||
    isSoundCloudUrl(displayTrack.spotifyUrl),
  );

  const externalLink = isSoundCloud
    ? displayTrack.spotifyUrl || 'https://soundcloud.com'
    : getSafeSpotifyTrackUrl(displayTrack);

  const nextTrack = queue.length > 0 ? queue[0] : null;

  // Handler for context menu via 3-dots button
  const handleThreeDotsClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!threeDotsButtonRef.current) return;
    const rect = threeDotsButtonRef.current.getBoundingClientRect();
    setActiveMenuState({
      track: displayTrack,
      rect,
      triggerRef: threeDotsButtonRef,
    });
  };

  // Handler for right-click context menu on artwork or title
  const handleTrackContextMenu = (
    e: React.MouseEvent,
    targetTrack: SpotifyTrack = displayTrack,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = new DOMRect(e.clientX, e.clientY, 0, 0);
    setActiveMenuState({
      track: targetTrack,
      rect,
    });
  };

  const handlePlayNext = () => {
    if (!nextTrack) return;
    playTrack(nextTrack, queue.slice(1), undefined, true);
  };

  return (
    <>
      <aside
        data-testid={
          isNowPlayingPanelOpen ? 'music-now-playing-sidebar' : 'music-now-playing-collapsed-tab'
        }
        onClick={() => {
          if (isVisible && !isNowPlayingPanelOpen) {
            setNowPlayingPanelOpen(true);
          }
        }}
        style={{
          width: panelWidth,
          transition: isNowPlayingResizing ? 'none' : 'width 300ms cubic-bezier(0.16,1,0.3,1)',
          cursor: isNowPlayingPanelOpen ? 'default' : isVisible ? 'pointer' : 'default',
        }}
        className={`hidden xl:flex h-full flex-shrink-0 flex-col glass-sidebar ${
          panelWidth === 0 ? 'border-l-0 pointer-events-none' : 'border-l border-white/10'
        } select-none z-10 relative overflow-hidden`}
      >
        {/* Closed State Tab*/}
        <div
          onClick={() => {
            if (isVisible) setNowPlayingPanelOpen(true);
          }}
          className={`w-full h-full flex flex-col items-center justify-center hover:bg-[#16161d] transition-opacity duration-300 cursor-pointer group select-none ${
            isNowPlayingPanelOpen || !isVisible
              ? 'opacity-0 pointer-events-none absolute inset-0'
              : 'opacity-100'
          }`}
          title={l10n('Expand Now Playing panel')}
          aria-label={l10n('Expand Now Playing panel')}
        >
          <button
            type="button"
            aria-label={l10n('Expand Now Playing panel')}
            className="w-full h-16 flex items-center justify-center text-gray-400 group-hover:text-white transition-colors cursor-pointer"
          >
            <ChevronLeft
              size={16}
              className="group-hover:-translate-x-0.5 transition-transform duration-200"
            />
          </button>
        </div>

        {/* Expanded Panel Content: smooth slide and fade, fixed width to prevent text wrapping during slide */}
        <div
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          style={{ width: nowPlayingWidth }}
          className={`h-full flex flex-col p-4 pb-4 overflow-y-auto custom-scrollbar relative flex-shrink-0 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isNowPlayingPanelOpen
              ? 'opacity-100 translate-x-0'
              : 'opacity-0 translate-x-4 pointer-events-none'
          }`}
        >
          {/* Resizer Handle on Left Border (cursor: col-resize with thin white line on hover) */}
          <div
            data-testid="now-playing-resizer-handle"
            onMouseDown={handleNowPlayingResizeStart}
            onMouseEnter={() => setIsNowPlayingHandleHovered(true)}
            onMouseLeave={() => setIsNowPlayingHandleHovered(false)}
            className="absolute top-0 left-0 h-full w-2 flex items-center justify-center z-30"
            style={{ cursor: 'col-resize' }}
          >
            <div
              className={`h-full w-px transition-colors duration-150 ${
                isNowPlayingHandleHovered || isNowPlayingResizing ? 'bg-white' : 'bg-transparent'
              }`}
            />
          </div>

          {/* Header Row with Smooth Slide-in Collapse Button and 3-Dots */}
          <div className="flex items-center justify-between mb-4 relative min-h-[32px]">
            {/* Left: Collapse Button + Title (Title smoothly shifts right when button appears) */}
            <div className="flex items-center min-w-0 flex-1 overflow-hidden">
              <div
                className={`flex items-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isHovered
                    ? 'w-7 opacity-100 mr-2 translate-x-0'
                    : 'w-0 opacity-0 mr-0 -translate-x-3 pointer-events-none'
                }`}
              >
                <Tooltip label={l10n('Hide Now Playing panel')} position="bottom">
                  <button
                    type="button"
                    data-testid="now-playing-collapse-btn"
                    onClick={() => setNowPlayingPanelOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    aria-label={l10n('Hide Now Playing panel')}
                  >
                    <PanelRightClose size={18} />
                  </button>
                </Tooltip>
              </div>

              <h3 className="text-sm font-bold text-white tracking-tight truncate transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]">
                {l10n('Now Playing')}
              </h3>
            </div>

            {/* Right Action Cluster: Animated 3-Dots + Close X */}
            <div className="flex items-center gap-1 shrink-0">
              <div
                className={`transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isHovered
                    ? 'w-7 opacity-100 mr-0.5 scale-100'
                    : 'w-0 opacity-0 mr-0 scale-90 pointer-events-none'
                }`}
              >
                <Tooltip label={l10n('More actions')} position="bottom">
                  <button
                    ref={threeDotsButtonRef}
                    type="button"
                    data-menu-trigger="true"
                    data-testid="now-playing-threedots-btn"
                    onClick={handleThreeDotsClick}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    aria-label={l10n('More actions')}
                  >
                    <MoreHorizontal size={18} />
                  </button>
                </Tooltip>
              </div>

              <button
                type="button"
                onClick={() => setNowPlayingPanelOpen(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                title={l10n('Close')}
                aria-label={l10n('Close')}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Large Album Artwork (Right-click opens Context Menu) */}
          <div
            onContextMenu={(e) => handleTrackContextMenu(e, displayTrack)}
            className="relative aspect-square w-full rounded-2xl overflow-hidden border border-white/10 shadow-2xl mb-4 group bg-black/40 cursor-pointer"
            title={l10n('Right-click for options')}
          >
            {displayTrack.albumArt ? (
              <img
                src={displayTrack.albumArt}
                alt={displayTrack.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-600">
                <Music size={48} />
              </div>
            )}

            {/* Ambient Backglow */}
            <div
              className="absolute inset-0 opacity-20 pointer-events-none blur-xl"
              style={{
                backgroundColor: isSoundCloud ? '#FF5500' : '#1DB954',
              }}
            />
          </div>

          {/* Track Info (Green checkmark removed per user instruction) */}
          <div className="flex items-start justify-between gap-2 mb-4">
            <div
              onContextMenu={(e) => handleTrackContextMenu(e, displayTrack)}
              className="min-w-0 cursor-pointer group/title"
              title={l10n('Right-click for options')}
            >
              <h2 className="text-base font-black text-white truncate leading-tight group-hover/title:underline">
                {displayTrack.title}
              </h2>
              <p className="text-xs text-gray-400 truncate mt-0.5">{displayTrack.artist}</p>
            </div>

            {/* Like Heart Button */}
            <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
              <button
                type="button"
                onClick={toggleLike}
                className={`p-1 rounded-full hover:scale-110 active:scale-95 transition-all cursor-pointer ${
                  isLiked ? 'text-emerald-400' : 'text-gray-400 hover:text-white'
                }`}
                title={isLiked ? 'Remove from Liked' : 'Save to Liked'}
              >
                <Heart size={18} className={isLiked ? 'fill-emerald-400' : ''} />
              </button>
            </div>
          </div>

          {/* Track Details / Credits Card */}
          <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3 space-y-3 text-xs mb-3">
            <div className="flex items-center justify-between pb-2 border-b border-white/5">
              <span className="font-bold text-gray-400">{l10n('Credits')}</span>
              <a
                href={externalLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-gray-400 hover:text-white flex items-center gap-1 text-[11px] transition-colors"
              >
                <span>{l10n('Open')}</span>
                <ExternalLink size={12} />
              </a>
            </div>

            <div className="space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between text-gray-400">
                <span>{l10n('Source')}</span>
                <span className="font-bold text-white flex items-center gap-1">
                  {isSoundCloud ? (
                    <>
                      <SoundCloudBrandIcon size={12} />
                      {l10n('SoundCloud')}
                    </>
                  ) : (
                    <>
                      <SpotifyBrandIcon size={12} />
                      {l10n('Spotify')}
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between text-gray-400">
                <span>{l10n('Artist')}</span>
                <span className="text-white truncate max-w-[140px] font-medium">
                  {displayTrack.artist}
                </span>
              </div>

              {displayTrack.contextName && (
                <div className="flex items-center justify-between text-gray-400">
                  <span>{l10n('Context')}</span>
                  <span className="text-white truncate max-w-[140px] font-medium">
                    {displayTrack.contextName}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Next in Queue Card */}
          <div className="rounded-2xl bg-white/[0.04] border border-white/5 p-3.5 select-none mt-auto">
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="text-xs font-bold text-white tracking-tight">
                {l10n('Next in Queue')}
              </h4>
              <button
                type="button"
                onClick={toggleQueue}
                className="text-[11px] font-semibold text-gray-400 hover:text-white transition-colors cursor-pointer hover:underline"
              >
                {l10n('Open Queue')}
              </button>
            </div>

            {nextTrack ? (
              <div
                onClick={handlePlayNext}
                onContextMenu={(e) => handleTrackContextMenu(e, nextTrack)}
                className="flex items-center gap-3 p-1.5 -mx-1.5 rounded-xl hover:bg-white/5 transition-colors cursor-pointer group/next"
                title={`Play: ${nextTrack.title} — ${nextTrack.artist}`}
              >
                <div className="relative w-11 h-11 rounded-lg overflow-hidden bg-black/40 border border-white/10 shrink-0 shadow-md">
                  {nextTrack.albumArt ? (
                    <img
                      src={nextTrack.albumArt}
                      alt={nextTrack.title}
                      className="w-full h-full object-cover group-hover/next:scale-105 transition-transform"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-600">
                      <Music size={16} />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate group-hover/next:underline leading-snug">
                    {nextTrack.title}
                  </p>
                  <p className="text-[11px] text-gray-400 truncate mt-0.5">{nextTrack.artist}</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between py-1.5 text-[11px] text-gray-400">
                <span>{l10n('Playback queue is empty')}</span>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Track Action Menu Portal */}
      {activeMenuState && (
        <TrackActionMenu
          isOpen={Boolean(activeMenuState)}
          onClose={() => setActiveMenuState(null)}
          anchorRect={activeMenuState.rect}
          track={activeMenuState.track}
          triggerRef={activeMenuState.triggerRef}
        />
      )}
    </>
  );
};
