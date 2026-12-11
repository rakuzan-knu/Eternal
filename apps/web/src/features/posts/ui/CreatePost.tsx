import { useFeatureEnabled } from '@/shared/model/useFeatureSwitchesStore';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { isAxiosError } from 'axios';
import { X, Loader2, AlertCircle, Eye, Edit3 } from 'lucide-react';
import Avatar from '../../../shared/ui/Avatar';
import { PollCreator } from './PollCreator';
import { AddFileButton } from './AddFileButton';
import { AddEmojiButton } from '../../../shared/ui/AddEmojiButton';
import { AddGifButton } from '../../../shared/ui/AddGifButton';
import { AddPollButton } from './AddPollButton';
import { MentionAutocomplete } from './MentionAutocomplete';
import { useCurrentUser } from '@/entities/profile/model/useCurrentUser';
import { PollOptionDraft, MediaDraft } from '../model/types';
import { compressMediaFiles } from '@/shared/lib/compressImage';
import { MediaUploadError, validateMediaUpload } from '@/shared/lib/mediaUploadValidation';
import { PostType, PostMedia } from '@/entities/post/model/types';
import MarkdownContent from '@/shared/ui/MarkdownContent';
import {
  SmartCodePasteBanner,
  FloatingSelectionToolbar,
  type SelectionFormatType,
} from '@/shared/ui/editor';
import {
  detectCodeSnippet,
  type DetectedCodeSnippet,
  getTextareaSelectionCoordinates,
} from '@/shared/lib/editor';
import { l10n } from '@/shared/lib/i18n';

const MAX_MEDIA = 5;

const emptyPollOptions = (): PollOptionDraft[] => [
  { id: crypto.randomUUID(), text: '' },
  { id: crypto.randomUUID(), text: '' },
];

const WRAP_PAIRS: Record<string, [string, string]> = {
  '"': ['"', '"'],
  "'": ["'", "'"],
  '`': ['`', '`'],
  '(': ['(', ')'],
  '[': ['[', ']'],
  '{': ['{', '}'],
  '<': ['<', '>'],
};

interface CreatePostProps {
  onSubmitFormData: (fd: FormData, optimisticPost?: Partial<PostType>) => void | Promise<unknown>;
  isPending?: boolean;
  draft?: {
    text: string;
    setText: React.Dispatch<React.SetStateAction<string>>;
    onSubmitSuccess?: () => void;
  };
}

export default function CreatePost({
  onSubmitFormData,
  isPending = false,
  draft,
}: CreatePostProps) {
  const pollsOn = useFeatureEnabled('polls');
  const postVideoOn = useFeatureEnabled('post_video');
  const { data: currentUser } = useCurrentUser();
  const [localText, setLocalText] = useState('');
  const text = draft?.text ?? localText;
  const setText = draft?.setText ?? setLocalText;
  const [cursorPos, setCursorPos] = useState(0);
  const [media, setMedia] = useState<MediaDraft[]>([]);
  const [activeMenu, setActiveMenu] = useState<'emoji' | 'gif' | null>(null);
  const [activeTab, setActiveTab] = useState<'write' | 'preview'>('write');
  const [showPoll, setShowPoll] = useState(false);
  const [pollOptions, setPollOptions] = useState<PollOptionDraft[]>(emptyPollOptions());
  const [isCompressing, setIsCompressing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [detectedSnippet, setDetectedSnippet] = useState<DetectedCodeSnippet | null>(null);
  const [floatingToolbarPos, setFloatingToolbarPos] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mediaRef = useRef(media);
  mediaRef.current = media;
  const isSelectingMedia = useRef(false);
  const isMounted = useRef(true);

  const canAddMore = media.length < MAX_MEDIA;
  const isBusy = isPending || isCompressing;

  const handleFilesSelect = async (files: File[]) => {
    if (isSelectingMedia.current || isPending) return false;
    const room = MAX_MEDIA - media.length;
    if (files.length > room) {
      setErrorMessage('You can attach up to 5 media files per post.');
      return false;
    }
    const selected = files;
    if (selected.length === 0) return false;

    isSelectingMedia.current = true;
    try {
      setIsCompressing(true);
      setErrorMessage(null);
      if (!postVideoOn && selected.some((file) => file.type.startsWith('video'))) {
        setErrorMessage('Video in posts is temporarily unavailable.');
        return false;
      }
      for (const file of selected) await validateMediaUpload(file, 'post');
      const compressed = await compressMediaFiles(selected);
      for (let i = 0; i < compressed.length; i++) {
        if (compressed[i] !== selected[i]) await validateMediaUpload(compressed[i]!, 'post');
      }
      if (!isMounted.current) return false;
      const accepted = compressed.map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      setMedia((prev) => [...prev, ...accepted]);
      return true;
    } catch (error) {
      if (isMounted.current)
        setErrorMessage(
          error instanceof MediaUploadError
            ? error.message
            : 'Could not process this media. Choose another file.',
        );
      return false;
    } finally {
      isSelectingMedia.current = false;
      if (isMounted.current) setIsCompressing(false);
    }
  };

  const handleGifSelect = (gifUrl: string) => {
    if (!canAddMore || isBusy) return;
    setMedia((prev) => [...prev, { gifUrl, previewUrl: gifUrl }]);
    setActiveMenu(null);
  };

  const removeMedia = (idx: number) => {
    setMedia((prev) => {
      const removed = prev[idx];
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      mediaRef.current.forEach((m) => {
        if (m.previewUrl) URL.revokeObjectURL(m.previewUrl);
      });
    };
  }, []);

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value);
    setCursorPos(e.target.selectionStart || 0);
    if (errorMessage) setErrorMessage(null);
  };

  const handleCursorMove = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const target = e.target as HTMLTextAreaElement;
    setCursorPos(target.selectionStart || 0);
    updateSelectionToolbar();
  };

  const updateSelectionToolbar = useCallback(() => {
    const el = textareaRef.current;
    if (!el) {
      setFloatingToolbarPos(null);
      return;
    }
    const coords = getTextareaSelectionCoordinates(el);
    setFloatingToolbarPos(coords);
  }, []);

  useEffect(() => {
    const handleSelectionChange = () => {
      const el = textareaRef.current;
      if (!el) return;
      if (document.activeElement !== el) {
        setFloatingToolbarPos(null);
        return;
      }
      if (el.selectionStart === el.selectionEnd) {
        setFloatingToolbarPos(null);
        return;
      }
      updateSelectionToolbar();
    };

    const handleScrollOrResize = () => {
      if (floatingToolbarPos) {
        updateSelectionToolbar();
      }
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [floatingToolbarPos, updateSelectionToolbar]);

  const handleFormattingHotkey = (prefix: string, suffix: string, defaultPlaceholder = '') => {
    const el = textareaRef.current;
    if (!el) return;

    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const selected = text.slice(start, end);
    const content = selected || defaultPlaceholder;
    const replacement = `${prefix}${content}${suffix}`;
    const nextText = text.slice(0, start) + replacement + text.slice(end);

    setText(nextText);
    setCursorPos(start + replacement.length);

    requestAnimationFrame(() => {
      el.focus();
      if (selected) {
        el.setSelectionRange(start + prefix.length, start + prefix.length + content.length);
      } else {
        el.setSelectionRange(
          start + prefix.length,
          start + prefix.length + defaultPlaceholder.length,
        );
      }
    });
  };

  const handleSelectionFormat = (type: SelectionFormatType, linkUrl?: string) => {
    switch (type) {
      case 'bold':
        handleFormattingHotkey('**', '**', 'bold');
        break;
      case 'italic':
        handleFormattingHotkey('*', '*', 'italic');
        break;
      case 'underline':
        handleFormattingHotkey('__', '__', 'underline');
        break;
      case 'strike':
        handleFormattingHotkey('~~', '~~', 'strikethrough');
        break;
      case 'spoiler':
        handleFormattingHotkey('||', '||', 'spoiler');
        break;
      case 'quote':
        handleFormattingHotkey('> ', '', 'quote');
        break;
      case 'code':
        handleFormattingHotkey('`', '`', 'code');
        break;
      case 'link':
        if (linkUrl) {
          handleFormattingHotkey('[', `](${linkUrl})`, 'link');
        }
        break;
    }
    setFloatingToolbarPos(null);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedText = e.clipboardData.getData('text');
    if (pastedText) {
      const snippet = detectCodeSnippet(pastedText);
      if (snippet.isCode) {
        setDetectedSnippet(snippet);
      }
    }
  };

  const handleFormatSnippetAsMarkdown = () => {
    if (!detectedSnippet) return;
    const lang = detectedSnippet.language || '';
    const formatted = `\`\`\`${lang}\n${detectedSnippet.rawCode}\n\`\`\``;

    if (text.includes(detectedSnippet.rawCode)) {
      setText((prev) => prev.replace(detectedSnippet.rawCode, formatted));
    } else {
      setText((prev) => (prev ? `${prev}\n${formatted}` : formatted));
    }
    setDetectedSnippet(null);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleAttachSnippetAsFile = async () => {
    if (!detectedSnippet) return;
    const extension = detectedSnippet.extension || 'txt';
    const file = new File([detectedSnippet.rawCode], `snippet.${extension}`, {
      type: 'text/plain;charset=utf-8',
    });
    const accepted = await handleFilesSelect([file]);
    if (!accepted) return;

    if (text.includes(detectedSnippet.rawCode)) {
      setText((prev) => prev.replace(detectedSnippet.rawCode, '').trim());
    } else if (text.trim() === detectedSnippet.rawCode.trim()) {
      setText('');
    }
    setDetectedSnippet(null);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = textareaRef.current;

    // Auto-Wrap Brackets & Quotes on selection
    if (
      el &&
      el.selectionStart !== null &&
      el.selectionEnd !== null &&
      el.selectionStart !== el.selectionEnd
    ) {
      const pair = WRAP_PAIRS[e.key];
      if (pair && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleFormattingHotkey(pair[0], pair[1]);
        return;
      }
    }

    const isCmdOrCtrl = e.ctrlKey || e.metaKey;

    if (isCmdOrCtrl) {
      const key = e.key.toLowerCase();
      if (key === 'b' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        handleFormattingHotkey('**', '**', 'bold');
        return;
      }
      if (key === 'i' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        handleFormattingHotkey('*', '*', 'italic');
        return;
      }
      if (key === 'u' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        handleFormattingHotkey('__', '__', 'underline');
        return;
      }
      if (e.shiftKey && key === 'x') {
        e.preventDefault();
        handleFormattingHotkey('~~', '~~', 'strikethrough');
        return;
      }
      if ((e.shiftKey && key === 'c') || (e.altKey && key === 'c')) {
        e.preventDefault();
        handleFormattingHotkey('```\n', '\n```', 'code');
        return;
      }
      if (key === 'k' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        const start = el?.selectionStart ?? 0;
        const end = el?.selectionEnd ?? 0;
        const selected = text.slice(start, end);
        if (selected.startsWith('http://') || selected.startsWith('https://')) {
          handleFormattingHotkey('[link](', ')', '');
        } else {
          handleFormattingHotkey('[', '](https://)', selected ? '' : 'text');
        }
        return;
      }
    }
  };

  const handleMentionSelect = (newText: string, newPos: number) => {
    setText(newText);
    setCursorPos(newPos);
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newPos, newPos);
      }
    });
  };

  const handleSubmit = async () => {
    if ((!text.trim() && media.length === 0) || isBusy) return;

    setErrorMessage(null);

    const fd = new FormData();
    fd.append('content', text.trim());

    const optimisticMedia: PostMedia[] = [];

    media.forEach((m) => {
      if (m.file) {
        fd.append('media', m.file);
        optimisticMedia.push({
          type: m.file.type.startsWith('video') ? 'video' : 'image',
          url: m.previewUrl,
        });
      } else if (m.gifUrl) {
        fd.append('gifUrls', m.gifUrl);
        optimisticMedia.push({
          type: 'image',
          url: m.gifUrl,
        });
      }
    });

    const validOptions = pollOptions.map((o) => o.text.trim()).filter(Boolean);
    let optimisticPoll = null;

    if (pollsOn && showPoll && validOptions.length >= 2) {
      fd.append('poll', JSON.stringify(validOptions));
      optimisticPoll = {
        id: `poll-temp-${Date.now()}`,
        totalVotes: 0,
        myVoteOptionId: null,
        options: validOptions.map((optText, i) => ({
          id: `opt-${i}`,
          text: optText,
          votes: 0,
        })),
      };
    }

    try {
      await onSubmitFormData(fd, {
        media: optimisticMedia,
        poll: optimisticPoll,
      });

      // A remounted feed can already contain a newer draft when this request
      // completes. Only clear the text that was actually submitted.
      if (draft?.onSubmitSuccess) draft.onSubmitSuccess();
      else setText((current) => (current === text ? '' : current));
      media.forEach((item) => {
        if (item.file) URL.revokeObjectURL(item.previewUrl);
      });
      setMedia([]);
      setShowPoll(false);
      setActiveMenu(null);
      setPollOptions(emptyPollOptions());
      setActiveTab('write');
    } catch (error) {
      const message = isAxiosError<{ message?: unknown }>(error)
        ? error.response?.data?.message
        : undefined;
      const detail =
        typeof message === 'string' ? message : error instanceof Error ? error.message : '';
      setErrorMessage(
        detail || 'Failed to publish post. Please check your connection and try again.',
      );
    }
  };

  return (
    <div className="glass-card w-full border border-white/[0.05] rounded-3xl p-4 flex flex-col gap-3 relative transition-colors duration-200">
      {errorMessage && (
        <div className="flex items-center justify-between bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2 text-xs text-red-400">
          <div className="flex items-center gap-2">
            <AlertCircle size={14} className="shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-red-400 hover:text-red-300 font-bold ml-2 cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* Write vs Preview Toggle Bar */}
      <div className="flex flex-wrap gap-2 items-center justify-between pb-1 border-b border-white/5">
        <div className="flex flex-wrap items-center gap-1 bg-white/5 p-0.5 rounded-xl border border-white/5">
          <button
            type="button"
            onClick={() => setActiveTab('write')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'write'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white'
            }`}
          >
            <Edit3 size={12} />
            <span>{l10n('Write')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'preview'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white'
            }`}
          >
            <Eye size={12} />
            <span>{l10n('Preview')}</span>
          </button>
        </div>

        {activeTab === 'preview' && (
          <span className="text-[11px] font-mono text-purple-300/70">
            Markdown & Math Live Preview
          </span>
        )}
      </div>

      {detectedSnippet && (
        <SmartCodePasteBanner
          snippet={detectedSnippet}
          onFormatMarkdown={handleFormatSnippetAsMarkdown}
          onAttachAsFile={handleAttachSnippetAsFile}
          onDismiss={() => setDetectedSnippet(null)}
        />
      )}

      <div className="flex gap-4 items-start">
        <Avatar size="md" src={currentUser?.avatar} />
        <div className="flex-1 flex flex-col gap-3 relative min-w-0">
          {activeTab === 'write' ? (
            <>
              <textarea
                id="create-post-textarea"
                ref={textareaRef}
                value={text}
                onChange={handleTextChange}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                onSelect={updateSelectionToolbar}
                onKeyUp={handleCursorMove}
                onClick={handleCursorMove}
                placeholder={l10n("What's new?")}
                disabled={isBusy}
                className="w-full bg-transparent resize-none text-gray-950 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-400 focus:outline-none text-[15px] min-h-[65px] pt-2 disabled:opacity-60 leading-relaxed"
              />
              <MentionAutocomplete
                text={text}
                cursorPos={cursorPos}
                onSelect={handleMentionSelect}
              />
            </>
          ) : (
            <div className="min-h-[65px] p-3 rounded-2xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/10 dark:border-white/5 text-gray-800 dark:text-gray-200 text-[15px] leading-relaxed">
              {text.trim() ? (
                <MarkdownContent content={text} />
              ) : (
                <p className="text-gray-500 italic text-sm">
                  {l10n('Nothing to preview yet. Start typing markdown...')}
                </p>
              )}
            </div>
          )}

          {media.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {media.map((m, idx) => (
                <div
                  key={idx}
                  className="relative rounded-2xl overflow-hidden border border-white/10 aspect-square group"
                >
                  {m.file?.type.startsWith('video') ? (
                    <video src={m.previewUrl} className="w-full h-full object-cover" muted />
                  ) : (
                    <img src={m.previewUrl} alt="preview" className="w-full h-full object-cover" />
                  )}
                  {!isBusy && (
                    <button
                      type="button"
                      onClick={() => removeMedia(idx)}
                      className="absolute top-2 right-2 bg-black/70 hover:bg-black/90 p-1 rounded-full text-white transition-all cursor-pointer"
                      aria-label={l10n('Remove media')}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <PollCreator
        isOpen={showPoll}
        options={pollOptions}
        onChange={setPollOptions}
        onClose={() => setShowPoll(false)}
      />

      <div className="h-px bg-white/5 w-full mt-2" />

      <div className="flex flex-wrap gap-2 justify-between items-center relative">
        <div className="flex flex-wrap gap-1 -ml-2">
          <AddFileButton
            onFilesSelect={handleFilesSelect}
            disabled={!canAddMore || isBusy}
            multiple
          />
          <AddEmojiButton
            isOpen={activeMenu === 'emoji'}
            onToggle={() => setActiveMenu((v) => (v === 'emoji' ? null : 'emoji'))}
            onEmojiSelect={(e) => {
              setText((p) => p + e);
              setCursorPos((p) => p + e.length);
            }}
            usePortal={true}
          />
          <AddGifButton
            isOpen={activeMenu === 'gif'}
            onToggle={() => setActiveMenu((v) => (v === 'gif' ? null : 'gif'))}
            onGifSelect={handleGifSelect}
            usePortal={true}
          />
          {pollsOn && <AddPollButton isOpen={showPoll} onToggle={() => setShowPoll((v) => !v)} />}
        </div>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={(!text.trim() && media.length === 0) || isBusy}
          className="flex items-center gap-1.5 bg-neutral-900 text-white hover:bg-black dark:bg-white dark:text-black dark:hover:bg-gray-200 font-bold px-5 py-1.5 rounded-full disabled:opacity-40 transition-all text-sm cursor-pointer disabled:cursor-not-allowed shadow-sm active:scale-95"
        >
          {isBusy && <Loader2 size={14} className="animate-spin" />}
          {isBusy ? 'Publishing...' : 'Publish'}
        </button>
      </div>

      {floatingToolbarPos && activeTab === 'write' && (
        <FloatingSelectionToolbar
          position={floatingToolbarPos}
          onFormat={handleSelectionFormat}
          onClose={() => setFloatingToolbarPos(null)}
        />
      )}
    </div>
  );
}
