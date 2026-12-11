import { useState } from 'react';
import { Trash2, AlertTriangle } from 'lucide-react';
import Modal from '@/shared/ui/Modal';
import RadioGroup from '@/shared/ui/RadioGroup';
import SettingsRow from '@/shared/ui/SettingsRow';
import SlideOverPanel from '@/shared/ui/SlideOverPanel';
import { usePrivacy, useUpdatePrivacy } from '../../model/usePrivacy';
import type { AutoDeletePeriod } from '@/entities/profile/model/types';
import { l10n } from '@/shared/lib/i18n';

const OPTIONS: { value: AutoDeletePeriod; label: string; description?: string }[] = [
  { value: 'OFF', label: 'Disabled', description: 'Messages are saved forever.' },
  { value: 'DAY', label: 'After 1 day' },
  { value: 'WEEK', label: 'After 1 week' },
  { value: 'MONTH', label: 'After 1 month' },
  { value: 'QUARTER', label: 'After 3 months' },
];

const LABEL: Record<AutoDeletePeriod, string> = {
  OFF: 'Disabled',
  DAY: 'After 1 day',
  WEEK: 'After 1 week',
  MONTH: 'After 1 month',
  QUARTER: 'After 3 months',
};

export default function AutoDeleteTimerRow() {
  const { data: privacy } = usePrivacy();
  const updatePrivacy = useUpdatePrivacy();

  const [panelOpen, setPanelOpen] = useState(false);
  const [pendingPeriod, setPendingPeriod] = useState<AutoDeletePeriod | null>(null);

  const current: AutoDeletePeriod = privacy?.autoDeletePeriod ?? 'OFF';

  const handleSelect = (value: AutoDeletePeriod) => {
    if (value === current) {
      setPanelOpen(false);
      return;
    }
    if (value !== 'OFF') {
      setPendingPeriod(value);
      return;
    }
    updatePrivacy.mutate({ autoDeletePeriod: value });
    setPanelOpen(false);
  };

  const confirm = () => {
    if (pendingPeriod) updatePrivacy.mutate({ autoDeletePeriod: pendingPeriod });
    setPendingPeriod(null);
    setPanelOpen(false);
  };

  return (
    <>
      <SettingsRow
        icon={<Trash2 size={17} />}
        title={l10n('Auto-Delete Timer')}
        subtitle={l10n('Automatically delete your messages after a selected time.')}
        value={LABEL[current]}
        onClick={() => setPanelOpen(true)}
      />

      {panelOpen && (
        <SlideOverPanel title={l10n('Auto-Delete Timer')} onClose={() => setPanelOpen(false)}>
          <RadioGroup
            aria-label={l10n('Auto-Delete Timer')}
            value={current}
            options={OPTIONS}
            onChange={handleSelect}
          />
        </SlideOverPanel>
      )}

      {pendingPeriod && (
        <Modal onClose={() => setPendingPeriod(null)}>
          {(requestClose) => (
            <div className="w-full max-w-sm rounded-3xl border border-black/10 dark:border-white/10 glass-modal shadow-2xl p-7 text-center text-gray-950 dark:text-white backdrop-blur-3xl">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mb-4 text-red-500">
                <AlertTriangle size={26} />
              </div>
              <h2 className="text-lg font-bold text-gray-950 dark:text-white">
                {l10n('Enable Auto-Delete Timer?')}
              </h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 leading-relaxed">
                {l10n('Your messages older than')}{' '}
                <span className="text-gray-950 dark:text-white font-semibold">
                  &laquo;{LABEL[pendingPeriod]}&raquo;
                </span>{' '}
                {l10n(
                  'will be permanently deleted according to the schedule, along with attachments. This cannot be undone.',
                )}
              </p>
              <div className="flex gap-3 mt-6">
                <button
                  type="button"
                  onClick={requestClose}
                  className="flex-1 h-11 rounded-full text-sm font-semibold bg-black/5 dark:bg-white/10 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white hover:bg-black/10 dark:hover:bg-white/15 transition cursor-pointer"
                >
                  {l10n('Cancel')}
                </button>
                <button
                  type="button"
                  onClick={confirm}
                  className="flex-1 h-11 rounded-full text-sm font-semibold bg-red-500 text-white hover:bg-red-600 transition cursor-pointer shadow-md"
                >
                  {l10n('Enable')}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
