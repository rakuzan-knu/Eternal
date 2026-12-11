import { Check, Flag, Loader2, X } from 'lucide-react';
import React, { useState } from 'react';
import { useReportReel } from '../api/reelsApi';
import { l10n } from '@/shared/lib/i18n';

interface ReelReportModalProps {
  reelId: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const REPORT_CATEGORIES = [
  { id: 'SPAM', label: 'Spam or misleading information' },
  { id: 'HARASSMENT', label: 'Harassment or bullying' },
  { id: 'HATE_SPEECH', label: 'Hate speech or discrimination' },
  { id: 'VIOLENCE', label: 'Violence or dangerous content' },
  { id: 'INAPPROPRIATE', label: 'Inappropriate or sexually explicit content' },
  { id: 'OTHER', label: 'Other violation' },
];

export const ReelReportModal: React.FC<ReelReportModalProps> = ({
  reelId,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('SPAM');
  const [details, setDetails] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const reportMutation = useReportReel();

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reportMutation.isPending) return;
    try {
      await reportMutation.mutateAsync({
        reelId,
        category: selectedCategory,
        details: details.trim() || undefined,
      });
      setIsSubmitted(true);
      setTimeout(() => {
        onSuccess?.();
        onClose();
        setIsSubmitted(false);
        setDetails('');
      }, 1500);
    } catch {
      // Handled via mutation state
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md glass-modal border border-black/10 dark:border-white/15 rounded-3xl p-6 shadow-2xl flex flex-col gap-4 animate-in zoom-in-95 duration-200 backdrop-blur-2xl text-gray-900 dark:text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-red-500/20 text-red-500 flex items-center justify-center">
              <Flag className="w-4 h-4" />
            </div>
            <h3 className="text-gray-900 dark:text-white font-bold text-base sm:text-lg">
              {l10n('Report Video')}
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label={l10n('Close report')}
            className="p-1.5 rounded-full text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isSubmitted ? (
          <div className="flex flex-col items-center justify-center py-8 text-center gap-3 animate-in fade-in">
            <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-500 dark:text-emerald-400 flex items-center justify-center">
              <Check className="w-8 h-8 stroke-[2.5]" />
            </div>
            <h4 className="text-lg font-bold text-gray-900 dark:text-white">
              {l10n('Report Submitted')}
            </h4>
            <p className="text-xs text-gray-600 dark:text-zinc-400 max-w-xs leading-relaxed">
              {l10n('Your report has been sent to our moderation team for review.')}
            </p>
          </div>
        ) : (
          <form
            noValidate
            onSubmit={handleSubmit}
            aria-busy={reportMutation.isPending}
            className="space-y-4"
          >
            <p className="text-xs text-gray-600 dark:text-zinc-400">
              {l10n('Select a reason why this video should not be shown:')}
            </p>

            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {REPORT_CATEGORIES.map((cat) => (
                <label
                  key={cat.id}
                  className={`flex items-center justify-between p-3 rounded-xl border text-xs sm:text-sm font-medium cursor-pointer transition-all ${
                    selectedCategory === cat.id
                      ? 'bg-red-500/10 border-red-500/50 text-red-700 dark:text-white'
                      : 'bg-black/5 dark:bg-zinc-900/60 border-black/5 dark:border-white/5 text-gray-700 dark:text-zinc-300 hover:bg-black/10 dark:hover:bg-white/5'
                  }`}
                >
                  <span>{cat.label}</span>
                  <input
                    type="radio"
                    name="reportReason"
                    value={cat.id}
                    checked={selectedCategory === cat.id}
                    onChange={() => setSelectedCategory(cat.id)}
                    className="accent-red-500"
                  />
                </label>
              ))}
            </div>

            <div>
              <label
                htmlFor="reel-report-details"
                className="block text-xs font-medium text-gray-600 dark:text-zinc-400 mb-1.5"
              >
                {l10n('Additional comments (optional):')}
              </label>
              <textarea
                id="reel-report-details"
                aria-describedby={reportMutation.isError ? 'reel-report-error' : undefined}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={l10n('Describe details of the violation...')}
                rows={2}
                className="w-full bg-black/5 dark:bg-zinc-900 border border-black/10 dark:border-white/10 rounded-xl p-2.5 text-xs text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:border-red-500 transition-colors resize-none"
              />
            </div>

            {reportMutation.isError && (
              <p
                id="reel-report-error"
                role="alert"
                className="text-sm text-red-700 dark:text-red-300"
              >
                {l10n(
                  'Your report was not sent. Your details are preserved; try submitting again.',
                )}
              </p>
            )}
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                {l10n('Cancel')}
              </button>
              <button
                type="submit"
                disabled={reportMutation.isPending}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white transition-all shadow-lg flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {reportMutation.isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {l10n('Submitting...')}
                  </>
                ) : (
                  'Submit Report'
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
