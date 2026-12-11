import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  Volume2,
  VolumeX,
  User,
  Users,
  Heart,
  Check,
  X,
  MessageSquare,
  Repeat,
  UserPlus,
  AtSign,
  Award,
  Moon,
  BellOff,
  ChevronDown,
  ChevronUp,
  Play,
} from 'lucide-react';
import {
  NotificationPosition,
  useNotificationSettingsStore,
  playPreviewNotificationSound,
  fetchNotificationSettings,
} from '@/entities/notification';
import { requestPushNotificationPermission } from '@/shared/lib/browserPushNotifications';
import Avatar from '@/shared/ui/Avatar';
import ScreenLocationMonitor from './ScreenLocationMonitor';
import { l10n } from '@/shared/lib/i18n';

const Toggle = ({ checked, onChange }: { checked: boolean; onChange: () => void }) => (
  <button
    type="button"
    onClick={onChange}
    className={`w-11 h-6 rounded-full flex items-center px-1 transition-colors duration-200 cursor-pointer ${
      checked ? 'bg-white' : 'bg-[#333]'
    }`}
  >
    <div
      className={`w-4 h-4 rounded-full transition-transform duration-200 ${
        checked ? 'bg-black translate-x-5' : 'bg-gray-400 translate-x-0'
      }`}
    />
  </button>
);

export default function NotificationsTab() {
  const {
    enableNotifications,
    allowSound,
    volume,
    showName,
    showText,
    privateChats,
    groups,
    reactions,
    likes,
    comments,
    reposts,
    followers,
    mentions,
    system,
    dndUntil,
    mutedActors,
    mutedActorIds,
    maxToasts,
    setEnableNotifications,
    setAllowSound,
    setVolume,
    setShowName,
    setShowText,
    setPrivateChats,
    setGroups,
    setReactions,
    setLikes,
    setComments,
    setReposts,
    setFollowers,
    setMentions,
    setSystem,
    setDoNotDisturb,
    unmuteAuthor,
    setAllSettings,
  } = useNotificationSettingsStore();

  const [hoveredCorner, setHoveredCorner] = useState<NotificationPosition | null>(null);
  const [isMutedAccordionOpen, setIsMutedAccordionOpen] = useState(false);
  const isDebouncingSoundRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    fetchNotificationSettings()
      .then((data) => {
        if (data && typeof data === 'object') {
          setAllSettings(data);
        }
      })
      .catch(() => {});
  }, [setAllSettings]);

  const handleToggleEnableNotifications = async () => {
    const nextVal = !enableNotifications;
    setEnableNotifications(nextVal);
    if (nextVal) {
      await requestPushNotificationPermission();
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setVolume(val);

    if (!allowSound) return;

    if (isDebouncingSoundRef.current) {
      clearTimeout(isDebouncingSoundRef.current);
    }
    isDebouncingSoundRef.current = setTimeout(() => {
      playPreviewNotificationSound(val);
    }, 150);
  };

  const isDndActive = Boolean(dndUntil && new Date(dndUntil).getTime() > Date.now());
  const formatDndTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const previewAvatar = (
    <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-tr from-sky-400 to-indigo-500 font-semibold text-white shadow-md">
      {l10n('CB')}
    </div>
  );

  const previewTitle = showName ? 'Cool Bunny' : 'Eternal';
  const previewBody = showName
    ? showText
      ? "It's morning in Tokyo 😎"
      : 'You have a new message'
    : 'You have a new message';

  return (
    <div className="animate-fadeIn flex flex-col gap-6 text-gray-950 dark:text-white pb-6">
      {/* Do Not Disturb (Quick Pause) */}
      <section>
        <div className="flex items-center justify-between px-1 mb-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {l10n('Do Not Disturb')}
          </h3>
          {isDndActive && (
            <span className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 flex items-center gap-1">
              <Moon size={12} />
              <span>
                {l10n('Paused until')} {formatDndTime(dndUntil!)}
              </span>
            </span>
          )}
        </div>
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.02] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`w-9 h-9 flex items-center justify-center rounded-xl border transition-colors ${
                  isDndActive
                    ? 'bg-purple-600/20 border-purple-500/40 text-purple-600 dark:text-purple-300'
                    : 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10 text-gray-950 dark:text-white'
                }`}
              >
                <Moon size={17} className="text-gray-950 dark:text-white" />
              </span>
              <div>
                <h4 className="text-sm font-medium text-gray-950 dark:text-white">
                  {l10n('Quick pause alerts')}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {isDndActive
                    ? `Muted until ${formatDndTime(dndUntil!)}. All sounds and toasts paused.`
                    : 'Temporarily silence all push notifications and sound alerts'}
                </p>
              </div>
            </div>

            {isDndActive && (
              <button
                type="button"
                onClick={() => setDoNotDisturb('off')}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-950 text-white hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-white/90 transition-all shadow-sm cursor-pointer"
              >
                <Play size={12} fill="currentColor" />
                <span>{l10n('Resume')}</span>
              </button>
            )}
          </div>

          {/* DND Presets */}
          <div className="grid grid-cols-4 gap-2 pt-1">
            {[
              { key: 'off', label: 'Off' },
              { key: '1h', label: '1 hour' },
              { key: '8h', label: '8 hours' },
              { key: 'tomorrow', label: 'Tomorrow' },
            ].map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setDoNotDisturb(key as any)}
                className={`py-2 px-2 text-center rounded-xl text-xs font-medium border transition-all duration-200 cursor-pointer ${
                  key === 'off' && !isDndActive
                    ? 'bg-black/10 dark:bg-white/10 text-gray-950 dark:text-white border-black/20 dark:border-white/20 shadow-xs'
                    : key !== 'off' && isDndActive
                      ? 'bg-purple-600/20 text-purple-700 dark:text-purple-200 border-purple-500/30 hover:bg-purple-600/30'
                      : 'bg-black/5 dark:bg-white/5 text-gray-600 dark:text-gray-400 border-black/5 dark:border-white/5 hover:bg-black/10 dark:hover:bg-white/10 hover:text-gray-950 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Global Settings */}
      <section>
        <h3 className="px-1 mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {l10n('Global settings')}
        </h3>
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.02] divide-y divide-black/5 dark:divide-white/5 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 flex items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
                <Bell size={17} className="text-gray-950 dark:text-white" />
              </span>
              <div>
                <h4 className="text-sm font-medium text-gray-950 dark:text-white">
                  {l10n('Enable notifications')}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {l10n('Receive push notifications on site')}
                </p>
              </div>
            </div>
            <Toggle checked={enableNotifications} onChange={handleToggleEnableNotifications} />
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 flex items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
                {allowSound ? (
                  <Volume2 size={17} className="text-gray-950 dark:text-white" />
                ) : (
                  <VolumeX size={17} className="text-gray-950 dark:text-white" />
                )}
              </span>
              <div>
                <h4 className="text-sm font-medium text-gray-950 dark:text-white">
                  {l10n('Audio signals')}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {l10n('Play sound notifications')}
                </p>
              </div>
            </div>
            <Toggle checked={allowSound} onChange={() => setAllowSound(!allowSound)} />
          </div>
        </div>
      </section>

      {/* Volume Control */}
      <section>
        <div className="flex items-center justify-between px-1 mb-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {l10n('Volume')}
          </h3>
          <span className="text-xs font-semibold text-gray-950 dark:text-white">{volume}%</span>
        </div>
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.02] p-4 flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              const nextAllow = !allowSound;
              setAllowSound(nextAllow);
              if (nextAllow) playPreviewNotificationSound(volume);
            }}
            className="text-gray-600 hover:text-gray-950 dark:text-gray-400 dark:hover:text-white transition-colors cursor-pointer"
          >
            {volume === 0 || !allowSound ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <input
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={handleVolumeChange}
            disabled={!allowSound}
            className={`w-full h-1.5 rounded-lg appearance-none cursor-pointer transition-opacity ${
              allowSound
                ? 'accent-gray-950 dark:accent-white bg-black/10 dark:bg-white/20'
                : 'bg-black/5 dark:bg-white/10 opacity-40 cursor-not-allowed'
            }`}
          />
        </div>
      </section>

      {/* Live Preview Card */}
      <section>
        <h3 className="px-1 mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {l10n('Push Message Preview')}
        </h3>
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-black/40 p-4 backdrop-blur-md shadow-2xl">
          {/* Toast Card Mock */}
          <div className="flex items-center gap-3 rounded-[20px] border border-black/10 dark:border-white/10 bg-white/95 dark:bg-[#171b22]/95 px-4 py-3 shadow-lg">
            <div className="flex-shrink-0">{previewAvatar}</div>
            <div className="min-w-0 flex-1 pr-6 relative">
              <p className="truncate text-sm font-semibold text-gray-950 dark:text-white">
                {previewTitle}
              </p>
              <p className="truncate text-[13px] leading-5 text-gray-700 dark:text-gray-300">
                {previewBody}
              </p>
            </div>
            <span className="text-gray-400 hover:text-gray-950 dark:hover:text-white transition-colors cursor-pointer">
              <X size={15} />
            </span>
          </div>

          {/* Interactive Checkboxes (Pills) */}
          <div className="flex items-center justify-center gap-3 mt-4">
            <button
              type="button"
              onClick={() => setShowName(!showName)}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold border transition-all duration-200 cursor-pointer ${
                showName
                  ? 'bg-gray-950 text-white border-gray-950 dark:bg-white dark:text-black dark:border-white shadow-xs'
                  : 'bg-black/5 dark:bg-white/5 text-gray-600 dark:text-gray-400 border-black/10 dark:border-white/10 hover:bg-black/10 dark:hover:bg-white/10 hover:text-gray-950 dark:hover:text-white'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  showName
                    ? 'bg-white text-black dark:bg-black dark:text-white border-transparent'
                    : 'border-gray-400 dark:border-gray-500'
                }`}
              >
                {showName && <Check size={10} strokeWidth={3} />}
              </span>
              <span>{l10n('Name')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!showName) {
                  setShowName(true);
                  setShowText(true);
                } else {
                  setShowText(!showText);
                }
              }}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold border transition-all duration-200 cursor-pointer ${
                showText
                  ? 'bg-gray-950 text-white border-gray-950 dark:bg-white dark:text-black dark:border-white shadow-xs'
                  : 'bg-black/5 dark:bg-white/5 text-gray-600 dark:text-gray-400 border-black/10 dark:border-white/10 hover:bg-black/10 dark:hover:bg-white/10 hover:text-gray-950 dark:hover:text-white'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  showText
                    ? 'bg-white text-black dark:bg-black dark:text-white border-transparent'
                    : 'border-gray-400 dark:border-gray-500'
                }`}
              >
                {showText && <Check size={10} strokeWidth={3} />}
              </span>
              <span>{l10n('Text')}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Notifications for Chats */}
      <section>
        <h3 className="px-1 mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {l10n('Notifications for chats')}
        </h3>
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.02] divide-y divide-black/5 dark:divide-white/5 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 flex items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
                <User size={17} className="text-gray-950 dark:text-white" />
              </span>
              <div>
                <h4 className="text-sm font-medium text-gray-950 dark:text-white">
                  {l10n('Private chats')}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {l10n('Direct 1-on-1 messages')}
                </p>
              </div>
            </div>
            <Toggle checked={privateChats} onChange={() => setPrivateChats(!privateChats)} />
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 flex items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
                <Users size={17} className="text-gray-950 dark:text-white" />
              </span>
              <div>
                <h4 className="text-sm font-medium text-gray-950 dark:text-white">
                  {l10n('Groups')}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {l10n('Group chat messages')}
                </p>
              </div>
            </div>
            <Toggle checked={groups} onChange={() => setGroups(!groups)} />
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 flex items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
                <Heart size={17} className="text-gray-950 dark:text-white" />
              </span>
              <div>
                <h4 className="text-sm font-medium text-gray-950 dark:text-white">
                  {l10n('Reactions')}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {l10n('Reactions to your messages')}
                </p>
              </div>
            </div>
            <Toggle checked={reactions} onChange={() => setReactions(!reactions)} />
          </div>
        </div>
      </section>

      {/* Notifications for Posts & Activity */}
      <section>
        <h3 className="px-1 mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {l10n('Activity notifications')}
        </h3>
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.02] divide-y divide-black/5 dark:divide-white/5 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 flex items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
                <Heart size={17} className="text-gray-950 dark:text-white" />
              </span>
              <div>
                <h4 className="text-sm font-medium text-gray-950 dark:text-white">
                  {l10n('Likes')}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {l10n('When someone likes your posts')}
                </p>
              </div>
            </div>
            <Toggle checked={likes} onChange={() => setLikes(!likes)} />
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 flex items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
                <MessageSquare size={17} className="text-gray-950 dark:text-white" />
              </span>
              <div>
                <h4 className="text-sm font-medium text-gray-950 dark:text-white">
                  {l10n('Comments')}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {l10n('When someone comments on your posts')}
                </p>
              </div>
            </div>
            <Toggle checked={comments} onChange={() => setComments(!comments)} />
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 flex items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
                <Repeat size={17} className="text-gray-950 dark:text-white" />
              </span>
              <div>
                <h4 className="text-sm font-medium text-gray-950 dark:text-white">
                  {l10n('Reposts')}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {l10n('When someone reposts your publications')}
                </p>
              </div>
            </div>
            <Toggle checked={reposts} onChange={() => setReposts(!reposts)} />
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 flex items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
                <UserPlus size={17} className="text-gray-950 dark:text-white" />
              </span>
              <div>
                <h4 className="text-sm font-medium text-gray-950 dark:text-white">
                  {l10n('Followers')}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {l10n('When someone subscribes or sends a follow request')}
                </p>
              </div>
            </div>
            <Toggle checked={followers} onChange={() => setFollowers(!followers)} />
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 flex items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
                <AtSign size={17} className="text-gray-950 dark:text-white" />
              </span>
              <div>
                <h4 className="text-sm font-medium text-gray-950 dark:text-white">
                  {l10n('Mentions')}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {l10n('When someone mentions you in a post or comment')}
                </p>
              </div>
            </div>
            <Toggle checked={mentions} onChange={() => setMentions(!mentions)} />
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 flex items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
                <Award size={17} className="text-gray-950 dark:text-white" />
              </span>
              <div>
                <h4 className="text-sm font-medium text-gray-950 dark:text-white">
                  System & Verified
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {l10n('Verification badges, milestones, and system updates')}
                </p>
              </div>
            </div>
            <Toggle checked={system} onChange={() => setSystem(!system)} />
          </div>
        </div>
      </section>

      {/* Muted Accounts Accordion */}
      <section>
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.02] overflow-hidden">
          <button
            type="button"
            onClick={() => setIsMutedAccordionOpen(!isMutedAccordionOpen)}
            className="flex items-center justify-between w-full px-4 py-3.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.02] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 flex items-center justify-center rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
                <BellOff size={17} className="text-gray-950 dark:text-white" />
              </span>
              <div className="text-left">
                <h4 className="text-sm font-medium text-gray-950 dark:text-white flex items-center gap-2">
                  <span>{l10n('Muted Accounts')}</span>
                  {mutedActorIds.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-black/10 dark:bg-white/20 text-gray-950 dark:text-white border border-black/20 dark:border-white/30">
                      {mutedActorIds.length}
                    </span>
                  )}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {l10n('Manage accounts whose notifications you muted')}
                </p>
              </div>
            </div>
            <div className="text-gray-500 dark:text-gray-400">
              {isMutedAccordionOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </div>
          </button>

          {isMutedAccordionOpen && (
            <div className="border-t border-black/5 dark:border-white/5 p-4 divide-y divide-black/5 dark:divide-white/5">
              {mutedActors.length === 0 && mutedActorIds.length === 0 ? (
                <div className="py-4 text-center text-xs text-gray-500 dark:text-gray-400">
                  {l10n(
                    'No muted accounts. When you mute notifications from an author, they will appear here.',
                  )}
                </div>
              ) : (
                (mutedActors.length > 0
                  ? mutedActors
                  : mutedActorIds.map((id) => ({
                      id,
                      username: id,
                      displayName: null as string | null,
                      avatar: null as string | null,
                    }))
                ).map((actor) => (
                  <div
                    key={actor.id}
                    className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        size="sm"
                        src={actor.avatar}
                        name={actor.displayName || actor.username}
                      />
                      <div>
                        <p className="text-xs font-semibold text-gray-950 dark:text-white">
                          {actor.displayName || actor.username}
                        </p>
                        <p className="text-[11px] text-gray-600 dark:text-gray-400">
                          @{actor.username}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => unmuteAuthor(actor.id)}
                      className="px-3 py-1 text-xs font-semibold rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 text-gray-950 dark:text-white border border-black/10 dark:border-white/10 transition-colors cursor-pointer"
                    >
                      {l10n('Unmute')}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </section>

      {/* Screen Location & Toast Count */}
      <ScreenLocationMonitor hoveredCorner={hoveredCorner} onHoverCorner={setHoveredCorner} />

      {/* Floating Screen Corner Live Hover Preview Portal */}
      {hoveredCorner &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`fixed z-[100000] flex flex-col gap-2 w-[min(380px,calc(100vw-2.5rem))] pointer-events-none transition-all duration-300 animate-fadeIn ${
              hoveredCorner === 'top-left'
                ? 'top-5 left-5'
                : hoveredCorner === 'top-right'
                  ? 'top-5 right-5'
                  : hoveredCorner === 'bottom-left'
                    ? 'bottom-5 left-5 flex-col-reverse'
                    : 'bottom-5 right-5 flex-col-reverse'
            }`}
          >
            {Array.from({ length: maxToasts }).map((_, index) => (
              <div
                key={index}
                className="relative flex min-h-[76px] items-center gap-3 rounded-[22px] border border-white/10 bg-[#171b22]/95 px-4 py-3 shadow-[0_18px_50px_rgba(0,0,0,0.5)] backdrop-blur-2xl transition-all duration-300"
              >
                <div className="flex-shrink-0">{previewAvatar}</div>
                <div className="min-w-0 flex-1 pr-6">
                  <p className="truncate text-sm font-semibold text-white">{previewTitle}</p>
                  <p className="truncate text-[13px] leading-5 text-gray-300">
                    {showName
                      ? showText
                        ? index === 0
                          ? "It's morning in Tokyo 😎"
                          : 'This is a sample notification'
                        : 'You have a new message'
                      : 'You have a new message'}
                  </p>
                </div>
                <div className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full text-gray-500 hover:text-white hover:bg-white/10 transition-colors">
                  <X size={14} />
                </div>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
