import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Hash } from 'lucide-react';
import Avatar from '@/shared/ui/Avatar';
import { Nameplate } from '@/shared/ui/Nameplate';
import { apiClient as api } from '@/shared/api/httpClient';
import type { AvatarDecorationDto, NameplateDto } from '@social-network/shared-contracts';
import { l10n } from '@/shared/lib/i18n';

interface UserOption {
  id: string;
  username: string;
  displayName: string | null;
  avatar: string | null;
  activeNameplate?: NameplateDto | null;
  activeDecoration?: AvatarDecorationDto | null;
  isVerified?: boolean;
  primaryBadge?: string | null;
  followersCount?: number;
}

interface HashtagOption {
  tag: string;
  count: number;
}

function formatCount(num?: number): string {
  if (!num) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`.replace('.0M', 'M');
  if (num >= 10_000) return `${(num / 1_000).toFixed(1)}K`.replace('.0K', 'K');
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toString();
}

export interface MentionAutocompleteProps {
  text: string;
  cursorPos: number;
  onSelect: (newText: string, newPos: number) => void;
  onClose?: () => void;
}

function MentionAutocompletePopup({
  triggerType,
  queryTerm,
  tokenStartIndex,
  text,
  cursorPos,
  onSelect,
  onClose,
}: {
  triggerType: string;
  queryTerm: string;
  tokenStartIndex: number;
  text: string;
  cursorPos: number;
  onSelect: (newText: string, newPos: number) => void;
  onClose?: () => void;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const popupRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<'top' | 'bottom'>('top');

  // Smart search prioritized by mutuals, following and chats
  const { data: users = [] } = useQuery<UserOption[]>({
    queryKey: ['mentionSearchUsers', queryTerm],
    queryFn: async () => {
      const res = await api.get<UserOption[]>('/users/mention-suggestions', {
        params: { q: queryTerm },
      });
      return Array.isArray(res.data) ? res.data.slice(0, 6) : [];
    },
    enabled: triggerType === '@',
  });

  // Search hashtags with post counters
  const { data: hashtags = [] } = useQuery<HashtagOption[]>({
    queryKey: ['mentionSearchHashtags', queryTerm],
    queryFn: async () => {
      const res = await api.get<HashtagOption[]>('/users/hashtags', { params: { q: queryTerm } });
      return Array.isArray(res.data) ? res.data.slice(0, 6) : [];
    },
    enabled: triggerType === '#',
  });

  const items = triggerType === '@' ? users : hashtags;

  // Responsive position calculation based on viewport boundaries
  useEffect(() => {
    const updatePosition = () => {
      if (!popupRef.current) return;
      const parent = popupRef.current.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dropdownEstimatedHeight = 240;

      const spaceAbove = rect.top;
      const spaceBelow = window.innerHeight - rect.bottom;

      // If not enough room above the composer, flip to bottom
      if (spaceAbove < dropdownEstimatedHeight && spaceBelow >= 140) {
        setPlacement('bottom');
      } else {
        setPlacement('top');
      }
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [items.length]);

  const handleSelectItem = useCallback(
    (item: UserOption | HashtagOption) => {
      if (tokenStartIndex < 0) return;

      const insertText = 'username' in item ? `@${item.username} ` : `#${item.tag} `;
      const textAfterCursor = text.slice(cursorPos);
      const wordTailMatch = textAfterCursor.match(/^[a-zA-Z0-9._]*/);
      const wordTailLength = wordTailMatch ? wordTailMatch[0].length : 0;

      const before = text.slice(0, tokenStartIndex);
      const after = text.slice(cursorPos + wordTailLength);
      const newText = before + insertText + after;
      const newPos = before.length + insertText.length;

      onSelect(newText, newPos);
    },
    [cursorPos, onSelect, text, tokenStartIndex],
  );

  const [prevTerm, setPrevTerm] = useState({ queryTerm, triggerType });
  if (prevTerm.queryTerm !== queryTerm || prevTerm.triggerType !== triggerType) {
    setPrevTerm({ queryTerm, triggerType });
    setSelectedIndex(0);
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (items.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % items.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + items.length) % items.length);
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        if (items[selectedIndex]) {
          e.preventDefault();
          handleSelectItem(items[selectedIndex]);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [handleSelectItem, items, onClose, selectedIndex]);

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      ref={popupRef}
      role="listbox"
      aria-label={triggerType === '@' ? 'User mention suggestions' : 'Hashtag suggestions'}
      className={`absolute z-50 left-0 w-full max-w-sm bg-[#121215]/95 backdrop-blur-2xl border border-white/[0.1] rounded-2xl shadow-2xl overflow-hidden animate-fadeIn py-1 max-h-64 overflow-y-auto custom-scrollbar ${
        placement === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2'
      }`}
    >
      {triggerType === '@'
        ? (items as UserOption[]).map((user, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <button
                key={user.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => handleSelectItem(user)}
                className={`nameplate-row w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors cursor-pointer ${
                  isSelected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                }`}
              >
                <Nameplate nameplate={user.activeNameplate} alwaysPlay={true} />
                <Avatar
                  src={user.avatar}
                  decoration={user.activeDecoration}
                  userId={user.id}
                  size="sm"
                />
                <div data-nameplate-text className="flex flex-col min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 truncate">
                    <span
                      data-nameplate-label
                      className="font-semibold text-xs text-white truncate"
                    >
                      {user.displayName || user.username}
                    </span>
                    {user.isVerified && (
                      <span
                        title={l10n('Verified Profile')}
                        className="w-3.5 h-3.5 inline-flex items-center justify-center shrink-0"
                      >
                        <svg viewBox="0 0 24 24" fill="#0095F6" className="w-full h-full">
                          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
                        </svg>
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-gray-400 truncate">@{user.username}</span>
                </div>
              </button>
            );
          })
        : (items as HashtagOption[]).map((hash, idx) => {
            const isSelected = idx === selectedIndex;
            return (
              <button
                key={hash.tag}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => handleSelectItem(hash)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors cursor-pointer ${
                  isSelected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                }`}
              >
                <div className="w-8 h-8 rounded-full bg-white/[0.06] flex items-center justify-center text-sky-400">
                  <Hash size={16} />
                </div>
                <div className="flex items-center justify-between min-w-0 flex-1 gap-2">
                  <span className="font-semibold text-xs text-white truncate">#{hash.tag}</span>
                  <span className="text-[11px] text-gray-400 font-medium shrink-0">
                    {formatCount(hash.count)} {l10n('posts')}
                  </span>
                </div>
              </button>
            );
          })}
    </div>
  );
}

export function MentionAutocomplete({
  text,
  cursorPos,
  onSelect,
  onClose,
}: MentionAutocompleteProps) {
  const textBeforeCursor = text.slice(0, cursorPos);
  const match = textBeforeCursor.match(/(?:^|\s)([@#][a-zA-Z0-9._]*)$/);

  if (!match) return null;

  const fullMatchedToken = match[1];
  const triggerType = fullMatchedToken[0];
  const queryTerm = fullMatchedToken.slice(1);
  const tokenStartIndex = cursorPos - fullMatchedToken.length;

  return (
    <MentionAutocompletePopup
      triggerType={triggerType}
      queryTerm={queryTerm}
      tokenStartIndex={tokenStartIndex}
      text={text}
      cursorPos={cursorPos}
      onSelect={onSelect}
      onClose={onClose}
    />
  );
}

export default MentionAutocomplete;
