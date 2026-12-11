import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Search,
  Film,
  Music2,
  MessageSquare,
  Bell,
  PlusSquare,
  Store,
  ChevronRight,
  FileText,
  Zap,
  Users,
  Menu,
  X,
  Pin,
  PanelLeftClose,
} from 'lucide-react';
import { useUIStore } from '../../../shared/model/useUIStore';
import { useCurrentUser } from '@/entities/profile/model/useCurrentUser';
import { useStoryEditorStore } from '@/features/stories/model/useStoryEditorStore';
import { ProfileMenu } from './SidebarMenu';
import Avatar from '../../../shared/ui/Avatar';
import StyledDisplayName from '@/shared/ui/StyledDisplayName';
import OnlineStatusIndicator from '../../../shared/ui/OnlineStatusIndicator';
import { useQueryOnlineStatus } from '@/features/chat/model/usePresence';
import { useUnreadMessagesCount } from '@/features/chat/model/useUnreadMessagesCount';
import { useUnreadNotificationsCount } from '../model/useUnreadNotificationsCount';
import { Nameplate } from '@/shared/ui/Nameplate';
import { useActiveDecorationStore } from '@/shared/model/useActiveDecorationStore';
import { useVisibleNavItems } from '@/shared/model/useFeatureSwitchesStore';
import { l10n } from '@/shared/lib/i18n';

const menuItems = [
  { to: '/', icon: <Home size={24} />, label: 'Home' },
  { to: '/search', icon: <Search size={24} />, label: 'Search' },
  { to: '/reels', icon: <Film size={24} />, label: 'Reels' },
  { to: '/music', icon: <Music2 size={24} />, label: 'Music Hub' },
  { to: '/messages', icon: <MessageSquare size={24} />, label: 'Message' },
  { to: '/communities', icon: <Users size={24} />, label: 'Communities' },
  { to: '/notifications', icon: <Bell size={24} />, label: 'Notifications' },
  { to: '/create', icon: <PlusSquare size={24} />, label: 'Create', isAction: true },
  { to: '/shop', icon: <Store size={24} />, label: 'Shop' },
];

export default function Sidebar() {
  const visibleMenuItems = useVisibleNavItems(menuItems);
  const isSidebarExpanded = useUIStore((s) => s.isSidebarExpanded);
  const setSidebarExpanded = useUIStore((s) => s.setSidebarExpanded);
  const isSidebarPinned = useUIStore((s) => s.isSidebarPinned);
  const toggleSidebarPin = useUIStore((s) => s.toggleSidebarPin);
  const openCreateReel = useUIStore((s) => s.openCreateReel);
  const isEditProfileOpen = useUIStore((s) => s.isEditProfileOpen);
  const isShareModalOpen = useUIStore((s) => s.isShareModalOpen);
  const isCommentModalOpen = useUIStore((s) => s.isCommentModalOpen);
  const isCreateReelOpen = useUIStore((s) => s.isCreateReelOpen);
  const isStoryEditorOpen = useStoryEditorStore((s) => s.isOpen);
  const { data: currentUser } = useCurrentUser();
  const openStoryEditor = useStoryEditorStore((s) => s.openEditor);
  const location = useLocation();
  const navigate = useNavigate();
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const [createMenuPos, setCreateMenuPos] = useState<{ top: number; left: number } | null>(null);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const createMenuRef = useRef<HTMLDivElement>(null);
  const createMenuPopupRef = useRef<HTMLDivElement>(null);

  const enterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastMousePosRef = useRef<{ x: number; time: number } | null>(null);

  useEffect(() => {
    return () => {
      if (enterTimerRef.current) clearTimeout(enterTimerRef.current);
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    };
  }, []);

  const triggerExpand = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setSidebarExpanded(true);
  };

  const handleMouseEnter = (e: React.MouseEvent) => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (isSidebarExpanded) return;

    const isTest =
      (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') ||
      import.meta.env?.MODE === 'test';
    if (isTest) {
      setSidebarExpanded(true);
      return;
    }

    lastMousePosRef.current = { x: e.clientX, time: performance.now() };

    // Deliberate hover dwell timer: 70ms
    enterTimerRef.current = setTimeout(() => {
      triggerExpand();
      enterTimerRef.current = null;
    }, 70);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isSidebarExpanded) return;
    const now = performance.now();
    if (lastMousePosRef.current) {
      const dt = now - lastMousePosRef.current.time;
      const dx = Math.abs(e.clientX - lastMousePosRef.current.x);
      if (dt > 0) {
        const speed = dx / dt; // px/ms
        // If moving rapidly across (> 1.0 px/ms = 1000px/s), cancel pending expansion to prevent sweep jitter
        if (speed > 1.0) {
          if (enterTimerRef.current) {
            clearTimeout(enterTimerRef.current);
            enterTimerRef.current = null;
          }
        } else {
          // Cursor has decelerated or paused inside sidebar — ready to expand quickly
          if (!enterTimerRef.current) {
            enterTimerRef.current = setTimeout(() => {
              triggerExpand();
              enterTimerRef.current = null;
            }, 50);
          }
        }
      }
    }
    lastMousePosRef.current = { x: e.clientX, time: now };
  };

  const handleMouseLeave = () => {
    if (enterTimerRef.current) {
      clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    lastMousePosRef.current = null;
    if (isCreateMenuOpen || isMoreMenuOpen || isSidebarPinned) return;
    if (!isSidebarExpanded) return;

    const isTest =
      (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') ||
      import.meta.env?.MODE === 'test';
    const delay = isTest ? 0 : 120;

    if (delay === 0) {
      setSidebarExpanded(false);
    } else {
      leaveTimerRef.current = setTimeout(() => {
        setSidebarExpanded(false);
        leaveTimerRef.current = null;
      }, delay);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        createMenuRef.current &&
        !createMenuRef.current.contains(target) &&
        createMenuPopupRef.current &&
        !createMenuPopupRef.current.contains(target)
      ) {
        setIsCreateMenuOpen(false);
      }
    };
    if (isCreateMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isCreateMenuOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsCreateMenuOpen(false);
      }
    };
    if (isCreateMenuOpen) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isCreateMenuOpen]);

  // Close menus when navigation happens or modals open
  useEffect(() => {
    setIsCreateMenuOpen(false);
    setIsMoreMenuOpen(false);
    if (window.innerWidth < 768) setSidebarExpanded(false);
  }, [
    location.pathname,
    isEditProfileOpen,
    isShareModalOpen,
    isCommentModalOpen,
    isCreateReelOpen,
    isStoryEditorOpen,
    setSidebarExpanded,
  ]);

  const handleCreatePost = () => {
    setIsCreateMenuOpen(false);
    if (window.innerWidth < 768) setSidebarExpanded(false);
    navigate('/');
    setTimeout(() => {
      const textarea = document.getElementById('create-post-textarea');
      if (textarea) {
        textarea.focus();
        textarea.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);
  };

  const handleCreateStory = () => {
    setIsCreateMenuOpen(false);
    openStoryEditor();
  };

  const handleCreateReel = () => {
    setIsCreateMenuOpen(false);
    openCreateReel();
  };
  const profilePath = currentUser?.username ? `/${currentUser.username}` : null;
  const isProfileActive = Boolean(profilePath && location.pathname === profilePath);
  const activeConversationId = location.pathname.startsWith('/messages/')
    ? location.pathname.split('/')[2] || null
    : null;
  const isAuthRoute = ['/login', '/register', '/forgot-password'].includes(location.pathname);
  const showPushNotifications = Boolean(currentUser?.id) && !isAuthRoute;
  const unreadMessagesCount = useUnreadMessagesCount(activeConversationId, {
    showPushNotifications,
  });
  const unreadMessagesLabel = unreadMessagesCount > 99 ? '99+' : String(unreadMessagesCount);
  const unreadNotificationsCount = useUnreadNotificationsCount();
  const unreadNotificationsLabel =
    unreadNotificationsCount > 99 ? '99+' : String(unreadNotificationsCount);
  const isReels = location.pathname.startsWith('/reels');
  const isNotificationsPage = location.pathname.startsWith('/notifications');
  useQueryOnlineStatus(currentUser?.id ? [currentUser.id] : []);

  const storeNameplate = useActiveDecorationStore((s) => s.activeNameplate);
  const activeNameplate =
    storeNameplate !== undefined && storeNameplate !== null
      ? storeNameplate
      : currentUser?.activeNameplate;

  return (
    <>
      {!isReels && (
        <nav
          aria-label={l10n('Mobile navigation')}
          className="glass-sidebar md:hidden fixed top-0 inset-x-0 h-16 flex items-center justify-around border-b border-black/10 dark:border-white/10 z-[60]"
        >
          <NavLink
            to="/"
            aria-label={l10n('Home')}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-gray-700 dark:text-gray-300"
          >
            <Home size={24} />
          </NavLink>
          <NavLink
            to="/search"
            aria-label={l10n('Search')}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-gray-700 dark:text-gray-300"
          >
            <Search size={24} />
          </NavLink>
          <NavLink
            to="/messages"
            aria-label={l10n('Message')}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-gray-700 dark:text-gray-300"
          >
            <MessageSquare size={24} />
          </NavLink>
          <button
            type="button"
            aria-label={isSidebarExpanded ? 'Close navigation' : 'Open navigation'}
            aria-expanded={isSidebarExpanded}
            aria-controls="app-navigation"
            onClick={() => setSidebarExpanded(!isSidebarExpanded)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-gray-700 dark:text-gray-300"
          >
            {isSidebarExpanded ? <X size={24} /> : <Menu size={24} />}
          </button>
        </nav>
      )}
      <aside
        id="app-navigation"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !isSidebarPinned) setSidebarExpanded(false);
        }}
        onMouseEnter={handleMouseEnter}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className={`sidebar-navigation-shell group/sidebar glass-sidebar fixed top-4 left-4 h-[calc(100vh-2rem)] border border-black/10 dark:border-white/8 flex flex-col justify-between py-6 z-50 ease-out transition-[width,padding,border-radius,background-color] duration-200 motion-reduce:transition-none ${
          isSidebarExpanded ? 'w-[256px] px-4 rounded-4xl' : 'w-20 px-0 rounded-[2.5rem]'
        } ${isReels || !isSidebarExpanded ? 'max-md:hidden' : 'max-md:top-20 max-md:h-[calc(100vh-6rem)] max-md:overflow-y-auto scrollbar-none'}`}
      >
        <div className="flex flex-col w-full h-full min-h-0">
          <div
            className={`flex items-center sidebar-navigation-brand h-12 mb-6 overflow-hidden w-full transition-all duration-200 shrink-0 ${
              isSidebarExpanded ? 'px-2 justify-between' : 'justify-center'
            }`}
          >
            <span
              className={`font-sans font-bold text-2xl text-gray-950 dark:text-white tracking-wider transition-all duration-150 ${
                isSidebarExpanded
                  ? 'opacity-100 translate-x-0'
                  : 'opacity-0 scale-90 -translate-x-2 absolute pointer-events-none duration-100'
              }`}
            >
              {l10n('Eternal')}
            </span>
            {isSidebarExpanded && (
              <div className="hidden md:flex items-center">
                <button
                  type="button"
                  onClick={toggleSidebarPin}
                  aria-label={l10n('Keep sidebar open')}
                  aria-pressed={isSidebarPinned}
                  title={isSidebarPinned ? 'Sidebar stays open' : 'Keep sidebar open'}
                  className="flex items-center justify-center size-11 rounded-xl cursor-pointer text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 aria-pressed:text-purple-500 aria-pressed:bg-purple-500/10"
                >
                  <Pin size={17} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={l10n('Collapse navigation')}
                  title={l10n('Collapse navigation')}
                  onClick={() => {
                    if (isSidebarPinned) toggleSidebarPin();
                    setSidebarExpanded(false);
                  }}
                  className="flex items-center justify-center size-11 rounded-xl cursor-pointer text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500"
                >
                  <PanelLeftClose size={18} aria-hidden="true" />
                </button>
              </div>
            )}
            {!isSidebarExpanded && (
              <button
                type="button"
                aria-label={l10n('Expand navigation')}
                onClick={() => setSidebarExpanded(true)}
                className="size-11 flex items-center justify-center rounded-xl cursor-pointer font-sans font-bold text-xl text-gray-950 dark:text-white opacity-80 hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500"
              >
                E
              </button>
            )}
          </div>

          <div className="relative flex-1 min-h-0 w-full flex flex-col">
            <nav className="flex flex-col gap-2 w-full px-2 flex-1 min-h-0 overflow-y-auto overflow-x-hidden sidebar-scrollbar sidebar-nav relative py-1">
              {visibleMenuItems.map((item) => {
                if (item.isAction) {
                  return (
                    <div key={item.label} className="relative shrink-0" ref={createMenuRef}>
                      <NavLink
                        to="/create"
                        aria-label={item.label}
                        title={item.label}
                        onClick={(e) => {
                          e.preventDefault();
                          if (isCreateMenuOpen) {
                            setIsCreateMenuOpen(false);
                          } else {
                            const rect = createMenuRef.current?.getBoundingClientRect();
                            if (rect) {
                              setCreateMenuPos({
                                top: Math.max(16, Math.min(rect.top, window.innerHeight - 180)),
                                left:
                                  window.innerWidth < 768
                                    ? Math.max(16, Math.min(rect.left, window.innerWidth - 226))
                                    : rect.right + 12,
                              });
                            } else {
                              setCreateMenuPos({ top: 200, left: 100 });
                            }
                            setIsCreateMenuOpen(true);
                          }
                        }}
                        className={`flex items-center rounded-2xl transition-all duration-200 ease-out group relative h-12 text-gray-600 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/5 hover:text-gray-950 dark:hover:text-white cursor-pointer ${
                          isCreateMenuOpen
                            ? 'bg-black/8 dark:bg-white/10 text-gray-950 dark:text-white font-bold'
                            : ''
                        } ${
                          isSidebarExpanded
                            ? 'w-full px-4 gap-4 justify-start'
                            : 'w-12 justify-center mx-auto'
                        }`}
                      >
                        <div className="shrink-0 flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
                          <span className="relative flex items-center justify-center text-purple-500 dark:text-purple-400 group-hover:text-purple-600 dark:group-hover:text-purple-300">
                            {item.icon}
                          </span>
                        </div>
                        <span
                          className={`text-[15px] font-medium transition-all duration-150 ease-out whitespace-nowrap ${
                            isSidebarExpanded
                              ? 'opacity-100 translate-x-0'
                              : 'opacity-0 -translate-x-2 absolute pointer-events-none duration-100'
                          }`}
                        >
                          {item.label}
                        </span>
                      </NavLink>
                    </div>
                  );
                }

                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    aria-label={item.label}
                    title={item.label}
                    className={({ isActive }) =>
                      `flex items-center rounded-2xl transition-all duration-300 ease-out group relative h-12 shrink-0 ${
                        isActive
                          ? 'bg-black/8 dark:bg-white/10 text-gray-950 dark:text-white font-bold shadow-xs'
                          : 'text-gray-600 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/5 hover:text-gray-950 dark:hover:text-white'
                      } ${
                        isSidebarExpanded
                          ? 'w-full px-4 gap-4 justify-start'
                          : 'w-12 justify-center mx-auto'
                      }`
                    }
                  >
                    <div className="shrink-0 flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
                      <span className="relative flex items-center justify-center">
                        {item.icon}
                        {!isSidebarExpanded &&
                          item.to === '/messages' &&
                          unreadMessagesCount > 0 && (
                            <span className="absolute left-4.5 top-1/2 -translate-y-1/2 min-w-4.5 h-4.5 px-1 rounded-full bg-gray-900 text-white dark:bg-white dark:text-black border-2 border-white dark:border-[#16161a] text-[10px] font-bold leading-none flex items-center justify-center animate-badgeCollapse pointer-events-none">
                              {unreadMessagesLabel}
                            </span>
                          )}
                        {!isSidebarExpanded &&
                          item.to === '/notifications' &&
                          !isNotificationsPage &&
                          unreadNotificationsCount > 0 && (
                            <span className="absolute left-4.5 top-1/2 -translate-y-1/2 min-w-4.5 h-4.5 px-1 rounded-full bg-purple-500 text-white border-2 border-white dark:border-[#16161a] text-[10px] font-bold leading-none flex items-center justify-center animate-badgeCollapse pointer-events-none">
                              {unreadNotificationsLabel}
                            </span>
                          )}
                      </span>
                    </div>
                    <span
                      className={`text-[15px] font-medium transition-all duration-150 ease-out whitespace-nowrap ${
                        isSidebarExpanded
                          ? 'opacity-100 translate-x-0'
                          : 'opacity-0 -translate-x-2 absolute pointer-events-none duration-100'
                      }`}
                    >
                      {item.label}
                    </span>
                    {isSidebarExpanded && item.to === '/messages' && unreadMessagesCount > 0 && (
                      <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-gray-900 text-white dark:bg-white dark:text-black text-[11px] font-bold leading-none flex items-center justify-center animate-badgeExpand select-none">
                        {unreadMessagesLabel}
                      </span>
                    )}
                    {isSidebarExpanded &&
                      item.to === '/notifications' &&
                      !isNotificationsPage &&
                      unreadNotificationsCount > 0 && (
                        <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-purple-500 text-white text-[11px] font-bold leading-none flex items-center justify-center animate-badgeExpand select-none">
                          {unreadNotificationsLabel}
                        </span>
                      )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="w-full shrink-0 mt-auto pt-2 flex flex-col">
            <div className="w-full px-4">
              <div className="h-px w-full bg-black/10 dark:bg-white/10 my-2"></div>
            </div>

            <div className="w-full px-2 mt-2">
              <ProfileMenu isSidebarExpanded={isSidebarExpanded} onOpenChange={setIsMoreMenuOpen} />
            </div>

            <div className="w-full px-2 mt-2">
              <NavLink
                to={profilePath ?? location.pathname}
                className={`nameplate-row flex items-center rounded-2xl transition-all duration-200 h-12 w-full relative overflow-hidden ${
                  isProfileActive
                    ? 'bg-black/8 dark:bg-white/10 text-gray-950 dark:text-white font-bold'
                    : 'hover:bg-black/5 dark:hover:bg-white/5 text-gray-600 dark:text-gray-400 hover:text-gray-950 dark:hover:text-white'
                } ${isSidebarExpanded ? 'px-3 gap-3' : 'justify-center mx-auto w-12'}`}
              >
                {isSidebarExpanded && activeNameplate && <Nameplate nameplate={activeNameplate} />}
                <div className="relative shrink-0 z-10">
                  <Avatar
                    size="sm"
                    src={currentUser?.avatar}
                    decoration={currentUser?.activeDecoration}
                    userId={currentUser?.id}
                  />
                  {currentUser?.id && (
                    <OnlineStatusIndicator userId={currentUser.id} variant="dot" />
                  )}
                </div>

                <div
                  data-nameplate-text
                  className={`flex items-center justify-between flex-1 transition-all duration-150 overflow-hidden min-w-0 z-10 ${
                    isSidebarExpanded
                      ? 'opacity-100 translate-x-0'
                      : 'opacity-0 -translate-x-4 hidden duration-100'
                  }`}
                >
                  <StyledDisplayName
                    name={currentUser?.displayName || currentUser?.username || 'Profile'}
                    style={currentUser?.displayNameStyle}
                    userId={currentUser?.id}
                    className="text-sm font-semibold whitespace-nowrap truncate text-gray-900 dark:text-white"
                  />
                  <ChevronRight
                    size={18}
                    className="text-gray-500 dark:text-gray-400 shrink-0 ml-1"
                  />
                </div>
              </NavLink>
            </div>
          </div>
        </div>

        {/* Glassmorphism Popup Menu rendered via Portal */}
        {isCreateMenuOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={createMenuPopupRef}
              style={{
                top: createMenuPos ? `${createMenuPos.top}px` : '200px',
                left: createMenuPos ? `${createMenuPos.left}px` : '100px',
              }}
              className="fixed z-[100] min-w-[210px] glass-menu border border-black/10 dark:border-white/10 rounded-2xl p-2 shadow-[0_20px_50px_rgba(0,0,0,0.15)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.8)] backdrop-blur-2xl animate-popIn before:absolute before:-left-4 before:top-0 before:bottom-0 before:w-4"
            >
              <button
                type="button"
                onClick={handleCreatePost}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold text-gray-800 dark:text-gray-200 hover:text-gray-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-left cursor-pointer"
              >
                <FileText size={16} className="text-purple-500 dark:text-purple-400" />
                <span>{l10n('Create Post')}</span>
              </button>
              <button
                type="button"
                onClick={handleCreateStory}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold text-gray-800 dark:text-gray-200 hover:text-gray-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-left cursor-pointer mt-1"
              >
                <Zap size={16} className="text-pink-500 dark:text-pink-400" />
                <span>{l10n('Create Story')}</span>
              </button>
              <button
                type="button"
                onClick={handleCreateReel}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold text-gray-800 dark:text-gray-200 hover:text-gray-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-left cursor-pointer mt-1"
              >
                <Film size={16} className="text-cyan-500 dark:text-cyan-400" />
                <span>{l10n('Create Reel')}</span>
              </button>
            </div>,
            document.body,
          )}
      </aside>
    </>
  );
}
