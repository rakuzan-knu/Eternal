import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { X } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import {
  RESTRICTION_PERMISSION,
  RESTRICTION_TYPES,
  type RestrictionDuration,
  type RestrictionType,
} from '@social-network/shared-permissions';
import Modal from '@/shared/ui/Modal';
import { useMessageToastStore } from '@/shared/model/useMessageToastStore';
import { moderationApi } from '../api/moderationApi';
import { useMyPermissions } from '../model/useMyPermissions';
import { useModerationDialogStore, type ModerationTarget } from '../model/useModerationDialogStore';
import {
  CONTENT_NOUN,
  DURATION_LABEL,
  OPERATION_VERB,
  REASON_PRESETS,
  RESTRICTION_LABEL,
} from '../model/labels';
import { l10n } from '@/shared/lib/i18n';

const MIN_REASON = 3;
const MAX_REASON = 500;

function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    const data = error.response?.data as { message?: unknown; errorCode?: unknown } | undefined;
    if (data?.errorCode === 'MODERATION_DAILY_LIMIT') {
      return 'You have reached today’s limit for this action. A senior moderator can take it from here.';
    }
    if (error.response?.status === 403) {
      return 'Your role can’t take this action on this account.';
    }
    if (typeof data?.message === 'string' && data.message.length < 200) return data.message;
  }
  return 'Something went wrong. Nothing was changed — try again.';
}

function describe(target: ModerationTarget): { title: string; action: string; note: string } {
  if (target.kind === 'content') {
    const noun = CONTENT_NOUN[target.type];
    const verb = OPERATION_VERB[target.operation];
    return {
      title: `${verb} ${noun}`,
      action: `${verb} ${noun}`,
      note:
        target.operation === 'delete'
          ? `The ${noun} disappears for everyone. Admins can restore it for 30 days.`
          : `The ${noun} stays visible only to its author until a moderator unhides it.`,
    };
  }
  const who = target.username ? `@${target.username}` : 'this person';
  if (target.kind === 'restrict') {
    return {
      title: `Restrict ${who}`,
      action: 'Apply restriction',
      note: 'They can still use everything else and will see why and for how long.',
    };
  }
  return {
    title: `Suspend ${who}`,
    action: 'Suspend account',
    note: 'They are signed out and can’t sign in until the suspension ends.',
  };
}

export default function ModerationDialog() {
  const target = useModerationDialogStore((state) => state.target);
  const close = useModerationDialogStore((state) => state.close);
  if (!target) return null;
  return <ModerationDialogBody key={JSON.stringify(target)} target={target} onClose={close} />;
}

function ModerationDialogBody({
  target,
  onClose,
}: {
  target: ModerationTarget;
  onClose: () => void;
}) {
  const titleId = useId();
  const reasonId = useId();
  const queryClient = useQueryClient();
  const { data, can } = useMyPermissions();
  const [reason, setReason] = useState('');
  const restrictionTypes = useMemo(
    () => RESTRICTION_TYPES.filter((type) => can(RESTRICTION_PERMISSION[type])),
    [can],
  );
  const durations = useMemo<RestrictionDuration[]>(() => {
    if (target.kind === 'restrict') return data?.limits.restrictionDurations ?? [];
    if (target.kind === 'ban')
      return (data?.limits.banDurations ?? []).filter((duration) => duration !== 'permanent');
    return [];
  }, [data, target.kind]);
  const [restrictionType, setRestrictionType] = useState<RestrictionType | null>(
    restrictionTypes[0] ?? null,
  );
  const [duration, setDuration] = useState<RestrictionDuration | null>(null);
  const selectedDuration = duration ?? durations[0] ?? null;
  const copy = describe(target);

  const mutation = useMutation({
    mutationFn: async () => {
      const trimmed = reason.trim();
      if (target.kind === 'content') {
        await moderationApi.moderateContent(target.type, target.id, target.operation, trimmed);
        return;
      }
      if (!selectedDuration) throw new Error('Pick a duration');
      if (target.kind === 'restrict') {
        if (!restrictionType) throw new Error('Pick what to restrict');
        await moderationApi.restrictUser(target.userId, {
          type: restrictionType,
          duration: selectedDuration,
          reason: trimmed,
        });
        return;
      }
      if (selectedDuration === 'permanent') throw new Error('Pick a duration');
      await moderationApi.tempBan(target.userId, { duration: selectedDuration, reason: trimmed });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[0] !== 'moderation',
      });
      useMessageToastStore.getState().addToast({
        id: `moderation-${Date.now()}`,
        conversationId: '',
        messageId: '',
        title: 'Done',
        body: `${copy.action} — logged with your reason.`,
        avatar: null,
        memberAvatars: [],
        isGroup: false,
      });
      onClose();
    },
  });

  const reasonValid = reason.trim().length >= MIN_REASON;
  const ready =
    reasonValid &&
    !mutation.isPending &&
    (target.kind === 'content' ||
      (selectedDuration !== null && (target.kind === 'ban' || restrictionType !== null)));
  const destructive = target.kind !== 'content' || target.operation === 'delete';

  return (
    <Modal onClose={onClose} className="w-full max-w-md" aria-labelledby={titleId}>
      {(requestClose) => (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (ready) mutation.mutate();
          }}
          className="flex flex-col gap-5 rounded-2xl border border-white/10 bg-[#111018]/95 p-5 text-white shadow-2xl backdrop-blur-2xl"
        >
          <header className="flex items-start justify-between gap-4">
            <div>
              <h2 id={titleId} className="text-base font-semibold">
                {copy.title}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-400">{copy.note}</p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label={l10n('Close')}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X size={16} />
            </button>
          </header>

          {target.kind === 'restrict' && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-xs font-medium text-slate-300">
                {l10n('What to restrict')}
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {restrictionTypes.map((type) => (
                  <label
                    key={type}
                    className={`cursor-pointer rounded-xl border px-3 py-2 text-sm transition-colors ${
                      restrictionType === type
                        ? 'border-violet-400/60 bg-violet-500/15 text-white'
                        : 'border-white/10 text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <input
                      type="radio"
                      name="restriction-type"
                      value={type}
                      checked={restrictionType === type}
                      onChange={() => setRestrictionType(type)}
                      className="sr-only"
                    />
                    {RESTRICTION_LABEL[type]}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {target.kind !== 'content' && (
            <fieldset>
              <legend className="mb-2 text-xs font-medium text-slate-300">
                {l10n('For how long')}
              </legend>
              {durations.length === 0 ? (
                <p className="text-sm text-slate-400">
                  {l10n('Your role has no durations for this action.')}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {durations.map((value) => (
                    <label
                      key={value}
                      className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm transition-colors ${
                        selectedDuration === value
                          ? 'border-violet-400/60 bg-violet-500/15 text-white'
                          : 'border-white/10 text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <input
                        type="radio"
                        name="duration"
                        value={value}
                        checked={selectedDuration === value}
                        onChange={() => setDuration(value)}
                        className="sr-only"
                      />
                      {DURATION_LABEL[value]}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          )}

          <div className="flex flex-col gap-2">
            <label htmlFor={reasonId} className="text-xs font-medium text-slate-300">
              {l10n('Reason')}{' '}
              <span className="text-slate-500">
                {l10n('(shown to the person and kept in the audit log)')}
              </span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className="rounded-full bg-white/5 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              id={reasonId}
              value={reason}
              onChange={(event) => setReason(event.target.value.slice(0, MAX_REASON))}
              rows={3}
              required
              minLength={MIN_REASON}
              maxLength={MAX_REASON}
              placeholder={l10n('Describe what rule was broken')}
              className="resize-none rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/60 focus:outline-none"
            />
          </div>

          {mutation.isError && (
            <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {errorMessage(mutation.error)}
            </p>
          )}

          <footer className="flex justify-end gap-2">
            <button
              type="button"
              onClick={requestClose}
              className="rounded-xl px-4 py-2 text-sm text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
            >
              {l10n('Cancel')}
            </button>
            <button
              type="submit"
              disabled={!ready}
              className={`rounded-xl px-4 py-2 text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                destructive ? 'bg-red-600 hover:bg-red-500' : 'bg-violet-600 hover:bg-violet-500'
              }`}
            >
              {mutation.isPending ? 'Applying…' : copy.action}
            </button>
          </footer>
        </form>
      )}
    </Modal>
  );
}
