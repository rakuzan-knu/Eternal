import { useState, type ReactNode } from 'react';
import { StepUpCancelled } from '@/lib/stepUp';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { errorText } from '@/ui/States';
import { tr } from '@/i18n';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    if (busy) return;
    setError(null);
    onClose();
  };
  return (
    <Dialog
      open={open}
      width="sm"
      title={title}
      description={description}
      onClose={close}
      footer={
        <>
          <Button onClick={close} disabled={busy}>
            {tr('Cancel')}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            busy={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onConfirm();
                setBusy(false);
                onClose();
              } catch (err) {
                setBusy(false);
                if (!(err instanceof StepUpCancelled)) setError(errorText(err));
              }
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : (
        <span className="sr-only">{tr('Confirm the action')}</span>
      )}
    </Dialog>
  );
}
