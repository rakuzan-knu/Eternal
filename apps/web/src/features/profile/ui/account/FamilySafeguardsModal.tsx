import { useLanguageStore } from '@/shared/lib/language/languageStore';
import React, { useState } from 'react';
import { Shield, Clock, MessageSquare, CreditCard, Lock, Check, X } from 'lucide-react';
import { familyApi } from '../../api/familyApi';
import { FamilySafeguardsDto } from '../../model/familyCenterTypes';
import { l10n } from '@/shared/lib/i18n';

interface FamilySafeguardsModalProps {
  childId: string;
  childName: string;
  safeguards?: FamilySafeguardsDto;
  onClose: () => void;
  onUpdated?: () => void;
  accentColor?: string;
  textOnAccent?: string;
}

export const FamilySafeguardsModal: React.FC<FamilySafeguardsModalProps> = ({
  childId,
  childName,
  safeguards,
  onClose,
  onUpdated,
  accentColor,
  textOnAccent,
}) => {
  const [dailyLimitMinutes, setDailyLimitMinutes] = useState(safeguards?.dailyLimitMinutes ?? 120);
  const [curfewStart, setCurfewStart] = useState(safeguards?.curfewStart ?? '');
  const [curfewEnd, setCurfewEnd] = useState(safeguards?.curfewEnd ?? '');
  const [restrictedDMs, setRestrictedDMs] = useState(safeguards?.restrictedDirectMessages ?? true);
  const [monthlyBudget, setMonthlyBudget] = useState(safeguards?.monthlyBudget ?? 50);
  const [requireApproval, setRequireApproval] = useState(
    safeguards?.requirePurchaseApproval ?? true,
  );
  const [profileLocked, setProfileLocked] = useState(safeguards?.profileLockedByParent ?? false);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const ukrainian = useLanguageStore((state) => state.currentLanguage === 'Українська');
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    setSaveError(null);
    try {
      await familyApi.updateSafeguards(childId, {
        dailyLimitMinutes,
        curfewStart,
        curfewEnd,
        curfewTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        restrictedDirectMessages: restrictedDMs,
        monthlyBudget,
        requirePurchaseApproval: requireApproval,
        profileLockedByParent: profileLocked,
      });
      setSavedSuccess(true);
      onUpdated?.();
      setTimeout(() => {
        onClose();
      }, 600);
    } catch {
      setSaveError(
        ukrainian
          ? 'Не вдалося зберегти обмеження. Перевірте з’єднання та повторіть спробу.'
          : 'Could not save safeguards. Check your connection and try again.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-lg bg-[#111214] border border-white/10 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col gap-5 text-white max-h-[90vh] overflow-y-auto custom-scrollbar">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 text-white flex items-center justify-center">
              <Shield size={22} className="text-white" />
            </div>
            <div>
              <h3 className="text-lg font-bold">Safeguards & Safety Limits</h3>
              <p className="text-xs text-gray-400">
                {l10n('Managing profile:')} {childName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-gray-400 hover:text-white transition cursor-pointer"
            aria-label={l10n('Close')}
          >
            <X size={18} />
          </button>
        </div>

        {/* 1. Screen Time & Curfew */}
        <div className="flex flex-col gap-3.5 p-4 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
          <div className="flex items-center gap-2.5 text-sm font-bold text-white">
            <Clock size={16} className="text-white" />
            <span>Screen Time & Downtime</span>
          </div>

          {/* Daily limit slider */}
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-gray-400">{l10n('Daily limit:')}</span>
              <span className="font-bold text-white">
                {Math.floor(dailyLimitMinutes / 60)}h {dailyLimitMinutes % 60}m
              </span>
            </div>
            <input
              type="range"
              aria-label={l10n('Daily active minute limit')}
              min={30}
              max={360}
              step={15}
              value={dailyLimitMinutes}
              onChange={(e) => setDailyLimitMinutes(Number(e.target.value))}
              style={{ accentColor: accentColor || '#5865F2' }}
              className="w-full cursor-pointer h-1.5 bg-white/20 rounded-lg"
            />
          </div>

          {/* Curfew times */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div>
              <label className="text-xs text-gray-400 block mb-1">
                {l10n('Downtime start (evening):')}
              </label>
              <input
                type="time"
                value={curfewStart}
                onChange={(e) => setCurfewStart(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">
                {l10n('Downtime end (morning):')}
              </label>
              <input
                type="time"
                value={curfewEnd}
                onChange={(e) => setCurfewEnd(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* 2. Direct Messages filter */}
        <div className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
          <div className="flex items-center gap-3">
            <MessageSquare size={18} className="text-white shrink-0" />
            <div>
              <div className="text-xs font-bold text-white">
                {l10n('Stranger Message Protection')}
              </div>
              <div className="text-[11px] text-gray-400">
                {l10n('Allow direct messages only from mutual friends')}
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-label={l10n('Restrict direct messages to mutual friends')}
            aria-checked={restrictedDMs}
            onClick={() => setRestrictedDMs(!restrictedDMs)}
            style={{
              backgroundColor: restrictedDMs ? accentColor || '#5865F2' : undefined,
            }}
            className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
              restrictedDMs ? '' : 'bg-white/20'
            }`}
          >
            <div
              className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                restrictedDMs ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* 3. Spending Limit & Push Approval */}
        <fieldset
          disabled
          className="flex flex-col gap-3.5 p-4 rounded-2xl bg-white/[0.03] border border-white/[0.06]"
        >
          <legend className="sr-only">{l10n('Purchases unavailable')}</legend>
          <p className="text-xs text-gray-400">
            {ukrainian
              ? 'Платежі та погодження покупок недоступні.'
              : 'Payments and purchase approvals are unavailable.'}
          </p>
          <div className="flex items-center gap-2.5 text-sm font-bold text-white">
            <CreditCard size={16} className="text-white" />
            <span>Spending Limits & Purchases</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-gray-400">{l10n('Monthly in-app budget:')}</span>
              <span className="font-bold text-white">${monthlyBudget}</span>
            </div>
            <input
              type="range"
              aria-label={l10n('Monthly budget unavailable')}
              min={0}
              max={500}
              step={10}
              value={monthlyBudget}
              onChange={(e) => setMonthlyBudget(Number(e.target.value))}
              style={{ accentColor: accentColor || '#5865F2' }}
              className="w-full cursor-pointer h-1.5 bg-white/20 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
            <div>
              <div className="text-xs font-semibold text-white">
                {l10n('Purchase Approval Notifications')}
              </div>
              <div className="text-[11px] text-gray-400">
                {l10n('Require parental approval for each in-app transaction')}
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-label={l10n('Purchase approval unavailable')}
              aria-checked={requireApproval}
              onClick={() => setRequireApproval(!requireApproval)}
              style={{
                backgroundColor: requireApproval ? accentColor || '#5865F2' : undefined,
              }}
              className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                requireApproval ? '' : 'bg-white/20'
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                  requireApproval ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </fieldset>

        {/* 4. Profile Privacy Lock */}
        <div className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
          <div className="flex items-center gap-3">
            <Lock size={18} className="text-white shrink-0" />
            <div>
              <div className="text-xs font-bold text-white">{l10n('Lock Privacy Settings')}</div>
              <div className="text-[11px] text-gray-400">
                {l10n('Prevent teen from disabling safety filters independently')}
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-label={l10n('Lock privacy settings')}
            aria-checked={profileLocked}
            onClick={() => setProfileLocked(!profileLocked)}
            style={{
              backgroundColor: profileLocked ? accentColor || '#5865F2' : undefined,
            }}
            className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
              profileLocked ? '' : 'bg-white/20'
            }`}
          >
            <div
              className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                profileLocked ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <p className="text-xs text-gray-400">
          {ukrainian
            ? 'Ліміт враховує хвилини автентифікованих дій за UTC, а не весь час на пристрої. Обмеження не приховує вхідні сповіщення. Скарги, Сімейний центр і права щодо даних залишаються доступними.'
            : 'Limits count minutes with authenticated activity in UTC, not total device time. Incoming notifications remain possible. Reports, Family Center and data rights remain accessible.'}
        </p>
        {saveError && (
          <p role="alert" className="text-sm text-red-400">
            {saveError}
          </p>
        )}
        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-400 hover:text-white hover:bg-white/5 transition cursor-pointer"
          >
            {l10n('Cancel')}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            style={{ backgroundColor: accentColor || '#5865F2', color: textOnAccent || '#ffffff' }}
            className="px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg hover:brightness-110 active:scale-95 transition-all cursor-pointer"
          >
            {savedSuccess ? (
              <>
                <Check size={15} />
                <span>{l10n('Saved')}</span>
              </>
            ) : isSaving ? (
              <span>{l10n('Saving...')}</span>
            ) : (
              <span>{l10n('Apply Safeguards')}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FamilySafeguardsModal;
