import React, { useState, useRef } from 'react';
import {
  Smile,
  Reply,
  MoreHorizontal,
  Check,
  CheckCheck,
  Clock,
  Pencil,
  AlertCircle,
  Lock,
} from 'lucide-react';
import Avatar from '../../../shared/ui/Avatar';
import { e2eeManager } from '../../../shared/lib/crypto/e2ee';
import { useDecryptedMessageBody } from '../model/useDecryptedMessageBody';
import { AttachmentView, MessageView } from '../../../entities/chat/model/types';
import { formatMessageTime } from '../lib/groupMessagesByDate';
import MessageReactionPicker from './MessageReactionPicker';
import ExpandedReactionPicker from './ExpandedReactionPicker';
import ReactionBadge from './ReactionBadge';
import { triggerFlyingReaction } from '../lib/reactionBurstEngine';
import MessageContextMenu from './MessageContextMenu';
import DeleteMessageModal from './DeleteMessageModal';
import { DeferredMediaLightbox as MediaLightbox } from './DeferredChatOverlays';
import MessageAttachments from './MessageAttachments';
import { MediaImage } from '@/shared/lib/privateMediaView';
import ChatPollCard from './ChatPollCard';
import { parseChatPoll } from '../lib/chatPoll';
import { PostEmbedCard } from './PostEmbedCard';
import { ReelEmbedCard } from './ReelEmbedCard';
import { LinkPreviewCard } from '@/entities/opengraph';
import MarkdownContent from '../../../shared/ui/MarkdownContent';
import { extractFirstUrl } from '../../../shared/lib/urlUtils';
import { ClusterPosition } from './MessageList';
import { VideoNoteBubble } from './VideoNoteBubble';
import { StoryReplyEmbed } from './StoryReplyEmbed';
import { TelegramAppleEmoji, parseEmojiList, isOnlyEmojis } from './Call/TelegramAppleEmoji';
import { ChatThemeConfig } from '../model/chatTheme';
import { BubbleTail } from './BubbleTail';
import { BubbleDecoration } from './BubbleDecoration';
import {
  getBubbleContrastTheme,
  getBubbleStyle,
  getBubbleShapeStyles,
  getThemeTextStyle,
} from '../lib/themeUtils';
import { isVideoAttachment, isImageAttachment } from '../lib/chatMediaUtils';
import { l10n } from '@/shared/lib/i18n';

interface MessageBubbleProps {
  readOnly?: boolean;
  message: MessageView;
  isOwnMessage: boolean;
  showAvatar: boolean;
  isReadByOther: boolean;
  clusterPosition?: ClusterPosition;
  currentUserId: string | null;
  isSelectionMode?: boolean;
  isSelected?: boolean;
  chatTheme?: ChatThemeConfig;
  onToggleSelect?: (messageId: string, isShift: boolean) => void;
  onReply: (message: MessageView) => void;
  onEdit: (message: MessageView) => void;
  onDelete: (messageId: string, forAll: boolean) => void;
  onForward: (message: MessageView) => void;
  onTogglePin: (message: MessageView) => void;
  onReport: (message: MessageView) => void;
  onReact: (messageId: string, emoji: string) => void;
  onUnreact: (messageId: string, emoji: string) => void;
  onJumpToMessage?: (messageId: string) => void;
  onRetry?: (messageId: string) => void;
  /** 1:1 peer for message-layer E2EE decrypt; null/undefined = groups or unknown (locked label). */
  e2eePeerUserId?: string | null;
  peerName?: string | null;
  onOpenMedia?: (attachment: AttachmentView, rect?: DOMRect, message?: MessageView) => void;
}

function extractMediaInfo(body: string): {
  displayText: string;
  postId: string | null;
  reelId: string | null;
} {
  if (!body) return { displayText: '', postId: null, reelId: null };

  const reelMatch = body.match(
    /(?:https?:\/\/[^\s]+)?(?:\/reels\?id=|\/reels\/|#reel-)([a-zA-Z0-9_-]+)/i,
  );
  if (reelMatch) {
    const reelId = reelMatch[1];
    const urlRegex = /(?:https?:\/\/[^\s]+)?(?:\/reels\?id=|\/reels\/|#reel-)[a-zA-Z0-9_-]+/gi;
    const cleanText = body.replace(urlRegex, '').trim();
    return { displayText: cleanText, postId: null, reelId };
  }

  const postMatch = body.match(/(?:https?:\/\/[^\s]+)?(?:#post-|\/post\/)([a-zA-Z0-9_-]+)/i);
  if (postMatch) {
    const postId = postMatch[1];
    const urlRegex = /(?:https?:\/\/[^\s]+)?(?:#post-|\/post\/)[a-zA-Z0-9_-]+/gi;
    const cleanText = body.replace(urlRegex, '').trim();
    return { displayText: cleanText, postId, reelId: null };
  }

  return { displayText: body, postId: null, reelId: null };
}

export default function MessageBubble({
  message,
  isOwnMessage,
  showAvatar,
  isReadByOther,
  clusterPosition = 'single',
  currentUserId,
  readOnly = false,
  isSelectionMode = false,
  isSelected = false,
  chatTheme,
  onToggleSelect,
  onReply,
  onEdit,
  onDelete,
  onForward,
  onTogglePin,
  onReport,
  onReact,
  onUnreact,
  onJumpToMessage,
  onRetry,
  e2eePeerUserId = null,
  peerName = null,
  onOpenMedia,
}: MessageBubbleProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isPickerOpen, setPickerOpen] = useState(false);
  const [isExpandedPickerOpen, setExpandedPickerOpen] = useState(false);
  const [expandedPickerCoords, setExpandedPickerCoords] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [isMenuOpen, setMenuOpen] = useState(false);
  const [menuCoords, setMenuCoords] = useState<{ x: number; y: number } | null>(null);
  const [isDeleteModalOpen, setDeleteModalOpen] = useState(false);
  const [localLightboxState, setLocalLightboxState] = useState<{
    index: number;
    originRect: DOMRect | null;
  } | null>(null);
  const reactionsContainerRef = useRef<HTMLDivElement | null>(null);
  const bubbleContainerRef = useRef<HTMLDivElement | null>(null);
  const smileBtnRef = useRef<HTMLButtonElement | null>(null);

  const [targetAttachment, setTargetAttachment] = useState<AttachmentView | null>(null);

  const handleContextMenu = (e: React.MouseEvent, attachment?: AttachmentView) => {
    if (isSelectionMode) return;
    e.preventDefault();
    e.stopPropagation();
    setMenuCoords({ x: e.clientX, y: e.clientY });
    setTargetAttachment(attachment || message.attachments?.[0] || null);
    setMenuOpen(true);
  };

  const handleOpenMedia = (attachment: AttachmentView, rect?: DOMRect) => {
    if (onOpenMedia) {
      onOpenMedia(attachment, rect, message);
    } else {
      const mediaList = (message.attachments || []).filter(
        (a) =>
          a.type === 'IMAGE' ||
          a.type === 'GIF' ||
          a.type === 'VIDEO' ||
          isVideoAttachment(a) ||
          isImageAttachment(a),
      );
      const foundIdx = mediaList.findIndex(
        (a) => a.id === attachment.id || a.url === attachment.url,
      );
      setLocalLightboxState({
        index: foundIdx >= 0 ? foundIdx : 0,
        originRect: rect ?? null,
      });
    }
  };

  const resolvedSenderId =
    message.sender?.id || message.senderId || (isOwnMessage ? currentUserId : null);
  const displaySource = useDecryptedMessageBody(
    message.body,
    e2eePeerUserId,
    message.conversationId,
    resolvedSenderId,
  );
  // Same dialog, same peer: quoted envelopes decrypt like the body itself.
  // NOTE: hooks must stay above the early returns below (deleted/leave/system).
  const replyResolvedSenderId = message.replyTo?.sender?.id || message.replyTo?.senderId || null;
  const replyDisplaySource = useDecryptedMessageBody(
    message.replyTo?.body ?? null,
    e2eePeerUserId,
    message.replyTo?.conversationId ?? message.conversationId,
    replyResolvedSenderId,
  );
  const {
    displayText,
    postId: embeddedPostId,
    reelId: embeddedReelId,
  } = extractMediaInfo(displaySource);
  const isE2ee = Boolean(message.body && e2eeManager.isEncrypted(message.body));
  const resolvedDisplayText = displayText;
  const firstExternalUrl =
    !embeddedPostId && !embeddedReelId ? extractFirstUrl(displaySource) : null;
  const hasLinkPreview = Boolean(firstExternalUrl);

  const [swipeOffset, setSwipeOffset] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastTapRef = useRef<number>(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (isSelectionMode) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
    setIsSwiping(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || isSelectionMode) return;
    const deltaX = e.touches[0].clientX - touchStartRef.current.x;
    const deltaY = Math.abs(e.touches[0].clientY - touchStartRef.current.y);

    // 15-degree gesture lock threshold: deltaX > deltaY * 2
    if (deltaX > 8 && deltaX > deltaY * 2) {
      const clamped = Math.min(deltaX * 0.55, 65);
      setSwipeOffset(clamped);
    } else if (deltaY > deltaX) {
      setSwipeOffset(0);
    }
  };

  const handleTouchEnd = () => {
    if (isSelectionMode || readOnly) return;
    const now = Date.now();
    const DOUBLE_TAP_DELAY = 300;

    if (swipeOffset >= 42) {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(15);
      }
      onReply(message);
      lastTapRef.current = 0;
    } else if (Math.abs(swipeOffset) < 8 && now - lastTapRef.current < DOUBLE_TAP_DELAY) {
      // Double-tap on mobile touch screen
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(15);
      }
      onReply(message);
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;
    }

    setSwipeOffset(0);
    setIsSwiping(false);
    touchStartRef.current = null;
  };

  if (message.isDeleted) {
    return (
      <div className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'} px-4 py-0.5`}>
        <p className="text-xs italic text-gray-500 bg-white/5 border border-white/5 px-3 py-1 rounded-xl">
          {l10n('This message was deleted')}
        </p>
      </div>
    );
  }

  const isLeaveMessage =
    (message as unknown as { messageType?: string }).messageType === 'SYSTEM' &&
    Boolean(
      message.body?.includes('left the group') || message.body?.includes('left the conversation'),
    );

  if (isLeaveMessage) {
    return (
      <div className="flex justify-center my-2.5 px-4 select-none">
        <span className="text-center text-xs text-gray-400 font-normal leading-relaxed">
          {message.body}
        </span>
      </div>
    );
  }

  const isSystem =
    (message as unknown as { messageType?: string }).messageType === 'SYSTEM' ||
    message.body?.startsWith('User ');

  if (isSystem) {
    const timeString = formatMessageTime(message.createdAt);
    return (
      <div className="flex justify-center my-2.5 px-4 select-none">
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#181926]/95 border border-white/10 text-xs text-gray-300 shadow-[0_4px_16px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)]">
          <Pencil size={12} className="text-purple-400 shrink-0" />
          <span className="leading-relaxed">
            {message.body}{' '}
            <button
              type="button"
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent('open-edit-group', {
                    detail: { conversationId: message.conversationId },
                  }),
                );
              }}
              className="text-sky-400 hover:text-sky-300 font-medium hover:underline ml-1 cursor-pointer transition-colors"
            >
              {l10n('Edit group')}
            </button>
          </span>
          <span className="text-[10px] text-gray-500 ml-1.5 shrink-0">{timeString}</span>
        </div>
      </div>
    );
  }

  const handleReactionPick = (emoji: string, origin?: { x: number; y: number }) => {
    if (readOnly) return;
    const existing = message.reactions.find((r) => r.emoji === emoji);
    if (existing?.selfReacted) {
      onUnreact(message.id, emoji);
      return;
    }

    if (origin) {
      const targetEl = reactionsContainerRef.current || bubbleContainerRef.current;
      if (targetEl) {
        const rect = targetEl.getBoundingClientRect();
        const targetPoint = {
          x: rect.left + Math.min(rect.width / 2, 45),
          y: rect.top + rect.height / 2,
        };
        triggerFlyingReaction(origin, targetPoint, emoji, () => {
          if (!readOnly) onReact(message.id, emoji);
        });
        return;
      }
    }

    if (!readOnly) onReact(message.id, emoji);
  };

  const isDynamicBg = Boolean(
    chatTheme?.backgroundType === 'shader' || chatTheme?.bgImageUrl || chatTheme?.audioReactive,
  );

  const contrast = chatTheme ? getBubbleContrastTheme(chatTheme, isOwnMessage) : null;
  const bubbleStyles = chatTheme
    ? getBubbleStyle(chatTheme, isOwnMessage, isDynamicBg)
    : {
        style: {},
        className: isOwnMessage
          ? 'bg-gradient-to-br from-[#7c3aed]/90 to-[#6d28d9]/90 border border-purple-400/25 text-white shadow-[0_4px_20px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.18)]'
          : 'bg-[#161722]/92 border border-white/[0.08] text-white/95 shadow-[0_4px_16px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.06)]',
      };

  const isSending =
    message.status === 'SENDING' ||
    Boolean((message as unknown as { isPending?: boolean }).isPending);
  const isError = message.status === 'ERROR';

  const statusLabel = isError
    ? 'Failed to send. Click to retry'
    : isSending
      ? 'Sending...'
      : isReadByOther
        ? 'Read'
        : message.status === 'SENT'
          ? 'Sent'
          : 'Delivered';

  const statusIcon = isError ? (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onRetry?.(message.id);
      }}
      className="text-red-400 hover:text-red-300 transition-colors inline-flex items-center gap-0.5 cursor-pointer"
      title={l10n('Failed to send. Click to retry')}
    >
      <AlertCircle size={12} className="stroke-[2.2]" />
      <span className="text-[10px] underline font-medium">{l10n('Retry')}</span>
    </button>
  ) : isSending ? (
    <Clock size={11} className="animate-spin opacity-70" style={{ color: contrast?.statusColor }} />
  ) : isReadByOther ? (
    <CheckCheck
      size={13}
      className="stroke-[2.2]"
      style={{ color: contrast?.statusColor || '#c084fc' }}
    />
  ) : message.status === 'SENT' ? (
    <Check
      size={13}
      className="stroke-2"
      style={{ color: contrast?.timeColor || 'rgba(156, 163, 175, 1)' }}
    />
  ) : (
    <CheckCheck
      size={13}
      className="stroke-2"
      style={{ color: contrast?.timeColor || 'rgba(156, 163, 175, 0.7)' }}
    />
  );

  const bubbleShape = chatTheme?.bubbleShape || 'telegram-modern';
  const shapeStyles = getBubbleShapeStyles(bubbleShape, isOwnMessage, clusterPosition);
  const roundingClass = shapeStyles.roundingClass;
  const isClusterEnd = clusterPosition === 'last' || clusterPosition === 'single';

  const themeTextStyle = chatTheme
    ? getThemeTextStyle(chatTheme, isOwnMessage, contrast?.textColor)
    : { style: {}, className: '' };

  const tailColor = isOwnMessage
    ? chatTheme?.bubbleType === 'solid'
      ? chatTheme.bubbleColor || '#9333ea'
      : chatTheme?.bubbleGradientColors && chatTheme.bubbleGradientColors.length > 0
        ? chatTheme.bubbleGradientColors[chatTheme.bubbleGradientColors.length - 1]
        : '#6366f1'
    : chatTheme?.incomingBubbleColor || '#12131b';

  // Solo Emoji Detection (uses displaySource so decrypted/cached emoji messages render large)
  const effectiveBody = (displaySource || message.body || '').trim();
  const isSoloEmoji =
    Boolean(effectiveBody) &&
    isOnlyEmojis(effectiveBody, 3) &&
    (!message.attachments || message.attachments.length === 0) &&
    !message.replyTo &&
    !message.forwardedFrom &&
    !embeddedPostId &&
    !firstExternalUrl;

  const pollData = parseChatPoll(message.body);

  const isSingleVideoNote =
    !pollData &&
    !isSoloEmoji &&
    !message.body &&
    message.attachments?.length === 1 &&
    isVideoAttachment(message.attachments[0]) &&
    (message.attachments[0].fileName?.includes('video_note') ||
      message.attachments[0].mimeType?.includes('video_note') ||
      (message.attachments[0].width &&
        message.attachments[0].height &&
        message.attachments[0].width === message.attachments[0].height));

  const hasVisualMedia = Boolean(
    message.attachments?.some(
      (a) =>
        a.type === 'IMAGE' ||
        a.type === 'GIF' ||
        a.type === 'VIDEO' ||
        isVideoAttachment(a) ||
        isImageAttachment(a),
    ),
  );

  const isMediaOnly =
    !pollData &&
    !isSoloEmoji &&
    !isSingleVideoNote &&
    !message.body &&
    !message.replyTo &&
    Boolean(
      message.attachments?.length &&
      message.attachments.every(
        (a) =>
          a.type === 'IMAGE' ||
          a.type === 'GIF' ||
          a.type === 'VIDEO' ||
          isVideoAttachment(a) ||
          isImageAttachment(a),
      ),
    );

  const verticalSpacingClass = isSingleVideoNote
    ? 'py-1 sm:py-1.5'
    : isClusterEnd
      ? 'pb-1.5 pt-0.5'
      : 'py-0.5';

  const showHoverBar = (isHovered || isPickerOpen || isMenuOpen) && !isSelectionMode;

  // Reply message snippet & thumbnail extraction
  const replySenderName = message.replyTo
    ? (message.replyTo.sender.displayName ?? message.replyTo.sender.username ?? 'User')
    : '';

  const replyAttachment = message.replyTo?.attachments?.[0];
  const replyThumbnail = replyAttachment?.thumbnailUrl || replyAttachment?.url;
  const isReplyMedia = Boolean(
    replyThumbnail &&
    (replyAttachment?.type === 'IMAGE' ||
      replyAttachment?.type === 'VIDEO' ||
      replyAttachment?.type === 'STICKER' ||
      replyAttachment?.type === 'GIF' ||
      replyAttachment?.mimeType?.startsWith('image/') ||
      replyAttachment?.mimeType?.startsWith('video/')),
  );

  const getReplySnippet = () => {
    if (!message.replyTo) return '';
    // Same dialog, same peer: quoted envelopes decrypt like the body itself.
    if (message.replyTo.body) return replyDisplaySource;
    if (!replyAttachment) return 'Message';
    if (replyAttachment.type === 'STICKER') return '⭐ Sticker';
    if (replyAttachment.type === 'IMAGE') return '🖼️ Photo';
    if (replyAttachment.type === 'VIDEO') return '📹 Video';
    if (replyAttachment.type === 'VOICE' || replyAttachment.type === 'AUDIO')
      return '🎙️ Voice message';
    if (replyAttachment.type === 'VIDEO_NOTE') return '⭕ Video message';
    if (replyAttachment.type === 'FILE') return `📄 ${replyAttachment.fileName || 'Document'}`;
    return 'Attachment';
  };

  return (
    <div
      id={`msg-${message.id}`}
      className={`group relative w-full flex items-center gap-2 px-1 sm:px-1.5 ${verticalSpacingClass} ${
        isOwnMessage ? 'justify-end' : 'justify-start'
      } ${showHoverBar ? 'z-20' : 'z-0'}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onDoubleClick={(e) => {
        if (isSelectionMode || readOnly) return;
        e.preventDefault();
        onReply(message);
      }}
    >
      {/* Selection Mode Checkbox */}
      {isSelectionMode && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect?.(message.id, e.shiftKey);
          }}
          className="shrink-0 cursor-pointer self-center mr-1 focus:outline-none"
        >
          <div
            className={`w-5 h-5 rounded-full border flex items-center justify-center transition-all ${
              isSelected
                ? 'bg-purple-500 border-purple-400 text-white shadow-[0_0_8px_rgba(168,85,247,0.5)]'
                : 'border-white/30 hover:border-white/60 bg-white/5'
            }`}
          >
            {isSelected && <Check size={12} className="stroke-[2.5]" />}
          </div>
        </button>
      )}

      {/* Swipe to reply indicator */}
      {swipeOffset > 0 && (
        <div
          className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center justify-center w-7 h-7 rounded-full bg-purple-500/20 border border-purple-400/40 text-purple-300 pointer-events-none transition-transform duration-75"
          style={{
            transform: `translateY(-50%) scale(${Math.min(swipeOffset / 42, 1.15)})`,
            opacity: Math.min(swipeOffset / 25, 1),
          }}
        >
          <Reply size={15} />
        </div>
      )}

      <div
        className={`flex items-end gap-2 max-w-full relative ${
          isOwnMessage ? 'justify-end ml-auto' : 'justify-start mr-auto'
        } ${isSwiping ? '' : 'transition-transform duration-200 ease-out'}`}
        style={{
          transform: swipeOffset > 0 ? `translateX(${swipeOffset}px)` : undefined,
        }}
      >
        {!isOwnMessage && (
          <div className="w-8 shrink-0 self-end flex items-end justify-center mb-0.5">
            {showAvatar ? (
              <Avatar
                size="sm"
                src={message.sender.avatar}
                decoration={message.sender.activeDecoration}
                userId={message.sender.id}
              />
            ) : (
              <div className="w-8 h-8 pointer-events-none" />
            )}
          </div>
        )}

        {/* Bubble Body with Multi-Selection Click Handling */}
        <div
          ref={bubbleContainerRef}
          className={`relative w-fit max-w-full select-text transition-all ${
            isSelectionMode ? 'cursor-pointer' : ''
          } ${isOwnMessage ? 'ml-auto' : 'mr-auto'}`}
          onContextMenu={handleContextMenu}
          onClick={(e) => {
            if (isSelectionMode) {
              e.stopPropagation();
              onToggleSelect?.(message.id, e.shiftKey);
            }
          }}
        >
          {/* Floating Hover Action Bar (Instagram style: left of bubble for own messages, right of bubble for others, centered vertically) */}
          {showHoverBar && (
            <div
              className={`absolute top-1/2 -translate-y-1/2 ${
                isOwnMessage ? 'right-full mr-2' : 'left-full ml-2'
              } z-30 flex items-center gap-0.5 bg-[#14151f] border border-white/[0.14] rounded-full px-1.5 py-0.5 shadow-[0_8px_32px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.08)] animate-popIn whitespace-nowrap`}
            >
              <button
                disabled={readOnly}
                ref={smileBtnRef}
                type="button"
                onClick={() => setPickerOpen((v) => !v)}
                className="w-6 h-6 flex items-center justify-center rounded-full text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                title={l10n('React')}
              >
                <Smile size={14} className="shrink-0 stroke-[2]" />
              </button>
              <button
                type="button"
                disabled={readOnly}
                onClick={() => onReply(message)}
                className="w-6 h-6 flex items-center justify-center rounded-full text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                title={l10n('Reply')}
              >
                <Reply size={14} className="shrink-0 stroke-[2]" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  setMenuCoords({
                    x: isOwnMessage ? Math.max(12, rect.right - 280) : rect.left,
                    y: rect.bottom + 4,
                  });
                  setMenuOpen((v) => !v);
                }}
                className="w-6 h-6 flex items-center justify-center rounded-full text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                title={l10n('More actions')}
              >
                <MoreHorizontal size={14} className="shrink-0 stroke-[2]" />
              </button>
            </div>
          )}

          {/* Context Menu (Telegram style, positioned at click coordinates or 3-dots button) */}
          {isMenuOpen && (
            <MessageContextMenu
              readOnly={readOnly}
              message={message}
              isOwnMessage={isOwnMessage}
              isReadByOther={isReadByOther}
              coords={menuCoords}
              targetAttachment={targetAttachment}
              onClose={() => {
                setMenuOpen(false);
                setMenuCoords(null);
                setTargetAttachment(null);
              }}
              onReply={() => {
                setMenuOpen(false);
                setMenuCoords(null);
                setTargetAttachment(null);
                onReply(message);
              }}
              onEdit={() => {
                setMenuOpen(false);
                setMenuCoords(null);
                setTargetAttachment(null);
                onEdit(message);
              }}
              onDelete={() => {
                setMenuOpen(false);
                setMenuCoords(null);
                setDeleteModalOpen(true);
              }}
              onForward={() => {
                setMenuOpen(false);
                setMenuCoords(null);
                onForward(message);
              }}
              onTogglePin={() => {
                setMenuOpen(false);
                setMenuCoords(null);
                onTogglePin(message);
              }}
              onReport={() => {
                setMenuOpen(false);
                setMenuCoords(null);
                onReport(message);
              }}
              onSelectMessage={() => {
                setMenuOpen(false);
                setMenuCoords(null);
                onToggleSelect?.(message.id, false);
              }}
              onReact={(emoji, origin) => {
                setMenuOpen(false);
                setMenuCoords(null);
                handleReactionPick(emoji, origin);
              }}
              onOpenExpandedPicker={(coords) => {
                setMenuOpen(false);
                setMenuCoords(null);
                setExpandedPickerCoords(coords || null);
                setExpandedPickerOpen(true);
              }}
              onOpenFullPicker={() => {
                setMenuOpen(false);
                setMenuCoords(null);
                setExpandedPickerCoords(menuCoords);
                setExpandedPickerOpen(true);
              }}
              align={isOwnMessage ? 'right' : 'left'}
            />
          )}

          {/* Hover Bar Reaction Picker Dock */}
          {isPickerOpen && (
            <MessageReactionPicker
              anchorEl={smileBtnRef.current || bubbleContainerRef.current}
              align={isOwnMessage ? 'right' : 'left'}
              onPick={(emoji, origin) => handleReactionPick(emoji, origin)}
              onClose={() => setPickerOpen(false)}
            />
          )}

          {/* Full Expanded Reaction Picker (opened from Context Menu arrow or hover dock expand) */}
          {isExpandedPickerOpen && (
            <ExpandedReactionPicker
              anchorEl={bubbleContainerRef.current}
              coords={expandedPickerCoords}
              align={isOwnMessage ? 'right' : 'left'}
              onPick={(emoji, origin) => {
                setExpandedPickerOpen(false);
                setExpandedPickerCoords(null);
                handleReactionPick(emoji, origin);
              }}
              onClose={() => {
                setExpandedPickerOpen(false);
                setExpandedPickerCoords(null);
              }}
            />
          )}

          {pollData ? (
            <div className="flex flex-col">
              <ChatPollCard
                readOnly={readOnly}
                messageId={message.id}
                poll={pollData}
                isOwnMessage={isOwnMessage}
              />
              <span className="inline-flex items-center gap-1 self-end mt-1 px-2 py-0.5 rounded-full bg-black/40 text-[10px] text-gray-400 select-none">
                {formatMessageTime(message.createdAt)}
                {isOwnMessage && statusIcon}
              </span>
            </div>
          ) : isSoloEmoji ? (
            /* Solo Emoji Large Transparent Display - Telegram Style */
            <div className="relative p-1 select-text inline-flex flex-col items-end">
              <div className="relative flex items-center gap-2">
                {(() => {
                  const rawList = parseEmojiList(effectiveBody);
                  const emojis = rawList.length > 0 ? rawList : [effectiveBody];
                  const isSingle = emojis.length === 1;
                  const emojiSize = isSingle ? 116 : emojis.length === 2 ? 64 : 52;
                  return (
                    <>
                      {emojis.map((emojiChar, idx) => (
                        <TelegramAppleEmoji
                          key={`${emojiChar}-${idx}`}
                          emoji={emojiChar}
                          size={emojiSize}
                          playOnce={true}
                          durationMs={2400}
                          className="drop-shadow-[0_4px_18px_rgba(0,0,0,0.55)] transition-transform hover:scale-105 active:scale-95"
                        />
                      ))}
                      {/* Telegram-style floating time and read badge in bottom-right corner */}
                      <span
                        className={`absolute ${
                          isSingle ? '-bottom-1.5 -right-1.5' : '-bottom-2 -right-1'
                        } flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/75 border border-white/10 text-[10px] text-white/90 select-none shadow-md pointer-events-none`}
                      >
                        {formatMessageTime(message.createdAt)}
                        {isOwnMessage && statusIcon}
                      </span>
                    </>
                  );
                })()}
              </div>
            </div>
          ) : isSingleVideoNote ? (
            /* Circular Telegram-style Video Note without outer box */
            <div className="relative select-none">
              <VideoNoteBubble
                attachment={message.attachments[0]}
                senderName={
                  isOwnMessage ? 'You' : message.sender.displayName || message.sender.username
                }
                sentAt={formatMessageTime(message.createdAt)}
                conversationId={message.conversationId}
              />
              <div className="absolute bottom-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 border border-white/10 text-white select-none pointer-events-none shadow-md z-10">
                <span className="text-[10px] font-medium tracking-tight">
                  {formatMessageTime(message.createdAt)}
                </span>
                {isOwnMessage && statusIcon}
              </div>
            </div>
          ) : (
            /* Liquid Glass Bubble with Custom Chat Theme */
            <div className="relative inline-block max-w-full">
              <BubbleDecoration shape={bubbleShape} isOwnMessage={isOwnMessage} />
              <div
                ref={bubbleContainerRef}
                data-chat-bubble="true"
                style={{
                  ...bubbleStyles.style,
                  color: contrast ? contrast.textColor : undefined,
                  ...shapeStyles.extraStyle,
                }}
                className={`relative transition-all overflow-hidden ${
                  isMediaOnly
                    ? message.forwardedFrom
                      ? 'pt-2.5 px-2.5 pb-1.5'
                      : 'p-1'
                    : hasVisualMedia
                      ? 'p-1 pb-2'
                      : 'px-3.5 py-2'
                } ${
                  isOwnMessage
                    ? hasLinkPreview
                      ? 'w-full max-w-115 sm:max-w-125 min-w-65'
                      : hasVisualMedia
                        ? 'w-fit min-w-[260px] sm:min-w-[320px] max-w-[440px] sm:max-w-[480px]'
                        : message.replyTo
                          ? 'w-fit min-w-52.5 sm:min-w-60 max-w-[88%] sm:max-w-130'
                          : 'w-fit min-w-18.75 sm:min-w-21.25 max-w-[88%] sm:max-w-130'
                    : hasLinkPreview
                      ? 'w-full max-w-105 sm:max-w-115 min-w-65'
                      : hasVisualMedia
                        ? 'w-fit min-w-[260px] sm:min-w-[320px] max-w-[440px] sm:max-w-[480px]'
                        : message.replyTo
                          ? 'w-fit min-w-52.5 sm:min-w-60 max-w-[82%] sm:max-w-110'
                          : 'w-fit min-w-18.75 sm:min-w-21.25 max-w-[82%] sm:max-w-110'
                } ${roundingClass} ${bubbleStyles.className} ${shapeStyles.extraClass}`}
              >
                {/* Telegram-style Forwarded From Header inside bubble */}
                {message.forwardedFrom && (
                  <div className="mb-2 select-none">
                    <p
                      style={{ color: contrast ? contrast.quoteAuthorColor : undefined }}
                      className={`text-[12px] leading-tight font-normal ${
                        !contrast ? 'text-white/80' : ''
                      }`}
                    >
                      {l10n('Forwarded from')}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <Avatar
                        src={message.forwardedFrom.sender?.avatar}
                        name={
                          message.forwardedFrom.sender?.displayName ??
                          message.forwardedFrom.sender?.username ??
                          'User'
                        }
                        size="xs"
                        decoration={(message.forwardedFrom.sender as any)?.activeDecoration}
                        userId={message.forwardedFrom.sender?.id}
                        className="w-5 h-5 rounded-full object-cover shrink-0 border border-white/10"
                      />
                      <span
                        style={{ color: contrast ? contrast.textColor : undefined }}
                        className={`text-[13px] font-semibold leading-tight truncate ${
                          !contrast ? 'text-white' : ''
                        }`}
                      >
                        {message.forwardedFrom.sender?.displayName ??
                          message.forwardedFrom.sender?.username}
                      </span>
                    </div>
                  </div>
                )}

                {/* Interactive Quoted Message */}
                {message.replyTo && (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      onJumpToMessage?.(message.replyTo!.id);
                    }}
                    style={{
                      backgroundColor: contrast ? contrast.quoteBg : undefined,
                      borderLeftColor: contrast ? contrast.quoteBorder : undefined,
                    }}
                    className={`group/reply relative flex items-center mb-1.5 px-2.5 py-1.5 rounded-lg text-left cursor-pointer transition-all duration-150 select-none overflow-hidden min-w-47.5 sm:min-w-55 max-w-full ${
                      !contrast
                        ? isOwnMessage
                          ? 'bg-black/20 hover:bg-black/35 border border-purple-400/25'
                          : 'bg-black/25 hover:bg-black/40 border border-white/8'
                        : 'border-l-2'
                    }`}
                    title={l10n('Jump to original message')}
                  >
                    {/* Left colored vertical bar */}
                    {!contrast && (
                      <div
                        className={`w-0.75 self-stretch rounded-full mr-2.5 shrink-0 ${
                          isOwnMessage ? 'bg-purple-300' : 'bg-sky-400'
                        }`}
                      />
                    )}

                    {/* Media Thumbnail (if image, video or sticker) */}
                    {isReplyMedia && replyThumbnail && (
                      <MediaImage
                        src={replyThumbnail}
                        alt={l10n('Attachment preview')}
                        className="w-9 h-9 rounded-md object-cover shrink-0 mr-2.5 bg-black/40 border border-white/10"
                        onError={(e) => {
                          (e.currentTarget as HTMLElement).style.display = 'none';
                        }}
                      />
                    )}

                    {/* Text Details (Author name + snippet) */}
                    <div className="min-w-0 flex-1 flex flex-col justify-center py-0.5">
                      <p
                        style={{ color: contrast ? contrast.quoteAuthorColor : undefined }}
                        className={`text-[12.5px] font-semibold leading-tight truncate ${
                          !contrast ? (isOwnMessage ? 'text-purple-300' : 'text-sky-400') : ''
                        }`}
                      >
                        {replySenderName}
                      </p>
                      <p
                        style={{ color: contrast ? contrast.quoteSnippetColor : undefined }}
                        className={`text-[11.5px] leading-tight truncate mt-0.5 whitespace-nowrap ${
                          !contrast ? 'text-white/80' : ''
                        }`}
                      >
                        {getReplySnippet()}
                      </p>
                    </div>
                  </div>
                )}

                {/* Story Reply Rich Frame Header */}
                {((message as any).type === 'STORY_REPLY' ||
                  (message as any).messageType === 'STORY_REPLY') && (
                  <StoryReplyEmbed
                    attachment={message.attachments?.[0]}
                    createdAt={message.createdAt}
                    isOwnMessage={isOwnMessage}
                  />
                )}

                {message.attachments &&
                  message.attachments.length > 0 &&
                  (message as any).type !== 'STORY_REPLY' &&
                  (message as any).messageType !== 'STORY_REPLY' && (
                    <div className="relative mb-0.5">
                      <MessageAttachments
                        attachments={message.attachments}
                        isOwnMessage={isOwnMessage}
                        senderName={
                          isOwnMessage
                            ? 'You'
                            : message.sender.displayName || message.sender.username
                        }
                        sentAt={formatMessageTime(message.createdAt)}
                        conversationId={message.conversationId}
                        statusIcon={isOwnMessage ? statusIcon : null}
                        chatTheme={chatTheme}
                        contrast={contrast}
                        onOpenMedia={handleOpenMedia}
                        onContextMenuAttachment={handleContextMenu}
                      />
                      {!message.body &&
                        !message.attachments.every((a) => a.type === 'AUDIO') &&
                        !message.attachments.every((a) => a.type === 'FILE') && (
                          <div
                            className="absolute bottom-1.5 right-1.5 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/75 backdrop-blur-sm border border-white/10 text-white select-none shadow-md z-10"
                            title={statusLabel}
                          >
                            <span className="text-[10px] font-normal tracking-tight">
                              {formatMessageTime(message.createdAt)}
                            </span>
                            {isOwnMessage && statusIcon}
                          </div>
                        )}
                      {!message.body &&
                        !message.attachments.every((a) => a.type === 'AUDIO') &&
                        message.attachments.every((a) => a.type === 'FILE') && (
                          <div className="flex items-center justify-end gap-1 mt-1 px-1 select-none text-gray-400">
                            <span className="text-[10px] font-normal tracking-tight">
                              {formatMessageTime(message.createdAt)}
                            </span>
                            {isOwnMessage && statusIcon}
                          </div>
                        )}
                    </div>
                  )}

                {message.body && (
                  <div
                    className={`relative text-[14.5px] leading-[1.38] wrap-anywhere w-full ${
                      hasVisualMedia ? 'px-2 pt-1' : ''
                    }`}
                  >
                    {resolvedDisplayText && (
                      <div
                        className={`font-normal ${themeTextStyle.className}`}
                        style={{
                          color: contrast ? contrast.textColor : undefined,
                          ...themeTextStyle.style,
                        }}
                      >
                        <MarkdownContent content={resolvedDisplayText} />
                      </div>
                    )}

                    {embeddedPostId && (
                      <PostEmbedCard postId={embeddedPostId} isOwnMessage={isOwnMessage} />
                    )}

                    {embeddedReelId && (
                      <ReelEmbedCard reelId={embeddedReelId} isOwnMessage={isOwnMessage} />
                    )}

                    {firstExternalUrl && (
                      <LinkPreviewCard
                        url={firstExternalUrl}
                        autoExpandAudio={true}
                        className="w-full max-w-full mt-1.5"
                      />
                    )}

                    <span
                      className={`float-right inline-flex items-center gap-1 ml-2.5 select-none whitespace-nowrap text-[11px] leading-none ${
                        hasLinkPreview ? 'mt-1.5' : 'mt-0.5'
                      }`}
                      style={{ color: contrast ? contrast.timeColor : undefined }}
                    >
                      {isE2ee && (
                        <span
                          className="inline-flex items-center text-emerald-400 opacity-90 mr-0.5"
                          title={l10n('End-to-End Encrypted (AES-GCM-256)')}
                        >
                          <Lock size={10} className="stroke-[2.5]" />
                        </span>
                      )}
                      {message.isEdited && (
                        <span className="text-[10px] opacity-75 font-normal">{l10n('edited')}</span>
                      )}
                      <span className="text-[11px] font-normal tracking-tight">
                        {formatMessageTime(message.createdAt)}
                      </span>

                      {isOwnMessage && (
                        <span
                          className="relative group/status inline-flex items-center cursor-default"
                          title={statusLabel}
                        >
                          {statusIcon}
                          <span className="absolute bottom-full mb-1.5 right-1/2 translate-x-1/2 hidden group-hover/status:flex items-center px-2 py-0.5 rounded-md bg-black/90 text-white text-[10px] font-medium whitespace-nowrap shadow-lg border border-white/10 z-30 pointer-events-none animate-fadeIn">
                            {statusLabel}
                          </span>
                        </span>
                      )}
                    </span>
                  </div>
                )}
              </div>

              {/* Bubble Tail for iOS / Telegram */}
              {shapeStyles.showTail && (
                <BubbleTail
                  tailType={shapeStyles.tailType!}
                  isOwnMessage={isOwnMessage}
                  color={tailColor}
                />
              )}
            </div>
          )}

          {message.reactions.length > 0 && (
            <div
              ref={reactionsContainerRef}
              className="flex flex-wrap gap-1.5 mt-1 px-1 select-none"
            >
              {message.reactions.map((r) => (
                <ReactionBadge
                  key={r.emoji}
                  reaction={r}
                  currentUserId={currentUserId}
                  chatTheme={chatTheme}
                  onToggle={(emoji, selfReacted) => {
                    if (selfReacted) {
                      onUnreact(message.id, emoji);
                    } else {
                      if (!readOnly) onReact(message.id, emoji);
                    }
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {isDeleteModalOpen && (
        <DeleteMessageModal
          isOwnMessage={isOwnMessage}
          peerName={
            peerName ||
            (!isOwnMessage ? message.sender?.displayName || message.sender?.username : null)
          }
          canDeleteForAll={true}
          onClose={() => setDeleteModalOpen(false)}
          onConfirm={(forAll) => {
            onDelete(message.id, forAll);
            setDeleteModalOpen(false);
          }}
        />
      )}

      {localLightboxState !== null && (
        <MediaLightbox
          items={(message.attachments || [])
            .filter((a) => a.type === 'IMAGE' || a.type === 'GIF' || a.type === 'VIDEO')
            .map((a) => ({ message, attachment: a }))}
          index={localLightboxState.index}
          onIndexChange={(idx) =>
            setLocalLightboxState((prev) => (prev ? { ...prev, index: idx } : null))
          }
          onClose={() => setLocalLightboxState(null)}
          onDelete={onDelete}
          onForward={onForward}
          onJumpToMessage={onJumpToMessage}
          originRect={localLightboxState.originRect}
          currentUserId={currentUserId}
        />
      )}
    </div>
  );
}
