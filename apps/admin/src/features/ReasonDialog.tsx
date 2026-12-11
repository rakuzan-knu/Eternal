import { useState, type FormEvent, type ReactNode } from 'react';
import { REASON_PRESETS } from '@/lib/labels';
import { StepUpCancelled } from '@/lib/stepUp';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { TextareaField } from '@/ui/Field';
import { errorText } from '@/ui/States';
import { tr } from '@/i18n';

interface ReasonDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** Extra controls rendered above the reason (duration, type…). */
  children?: ReactNode;
  presets?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<unknown>;
}

const MIN = 3;
const MAX = 500;

export function ReasonDialog({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  children,
  presets = true,
  onClose,
  onConfirm,
}: ReasonDialogProps) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = reason.trim();
  const valid = trimmed.length >= MIN && trimmed.length <= MAX;

  const close = () => {
    if (busy) return;
    setReason('');
    setError(null);
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(trimmed);
      setReason('');
      setBusy(false);
      onClose();
    } catch (err) {
      setBusy(false);
      if (!(err instanceof StepUpCancelled)) setError(errorText(err));
    }
  };

  return (
    <Dialog open={open} title={title} description={description} onClose={close}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {children}
        {presets && (
          <div className="flex flex-wrap gap-1.5" aria-label={tr('Common reasons')}>
            {REASON_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason(preset)}
                aria-pressed={reason === preset}
                className={`rounded-lg border px-2 py-1 text-xs transition-colors ${
                  reason === preset
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-line text-muted hover:border-line-strong hover:text-ink'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        )}
        <TextareaField
          label={tr('Reason')}
          hint={tr('Visible in the audit log. {{v0}}/{{v1}}', { v0: trimmed.length, v1: MAX })}
          rows={3}
          maxLength={MAX}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          required
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button onClick={close} disabled={busy}>
            {tr('Cancel')}
          </Button>
          <Button
            type="submit"
            variant={danger ? 'danger' : 'primary'}
            busy={busy}
            disabled={!valid}
          >
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
