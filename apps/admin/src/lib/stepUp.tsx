import { startAuthentication, browserSupportsWebAuthn } from '@simplewebauthn/browser';
import type { StepUpStatusView } from '@social-network/shared-contracts';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { InputField } from '@/ui/Field';
import { errorText } from '@/ui/States';
import { ApiError, api, isStepUpRequired } from './api';
import { tr } from '@/i18n';

export const STEP_UP_KEY = ['step-up'] as const;

type Run = <T>(action: () => Promise<T>) => Promise<T>;

const StepUpContext = createContext<Run | null>(null);

export class StepUpCancelled extends Error {
  constructor() {
    super(tr('Verification cancelled'));
    this.name = 'StepUpCancelled';
  }
}

function needsConfirmation(error: unknown): boolean {
  return (
    isStepUpRequired(error) || (error instanceof ApiError && error.code === 'PASSKEY_REQUIRED')
  );
}

interface Pending {
  resolve: () => void;
  reject: (error: unknown) => void;
}

/**
 * Wraps dangerous actions: when the API answers STEP_UP_REQUIRED, asks the
 * moderator to confirm with a passkey or password, then retries exactly once.
 */
export function StepUpProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const pending = useRef<Pending | null>(null);
  const [open, setOpen] = useState(false);

  const confirm = useCallback(
    () =>
      new Promise<void>((resolve, reject) => {
        pending.current?.reject(new StepUpCancelled());
        pending.current = { resolve, reject };
        setOpen(true);
      }),
    [],
  );

  const run = useCallback<Run>(
    async (action) => {
      try {
        return await action();
      } catch (error) {
        if (!needsConfirmation(error)) throw error;
        await confirm();
        return action();
      }
    },
    [confirm],
  );

  const finish = (ok: boolean) => {
    const current = pending.current;
    pending.current = null;
    setOpen(false);
    if (ok) {
      void queryClient.invalidateQueries({ queryKey: STEP_UP_KEY });
      current?.resolve();
    } else {
      current?.reject(new StepUpCancelled());
    }
  };

  return (
    <StepUpContext.Provider value={run}>
      {children}
      <StepUpDialog open={open} onDone={() => finish(true)} onCancel={() => finish(false)} />
    </StepUpContext.Provider>
  );
}

export function useStepUp(): Run {
  const run = useContext(StepUpContext);
  if (!run) throw new Error('useStepUp must be used inside StepUpProvider');
  return run;
}

export async function confirmWithPasskey(): Promise<StepUpStatusView> {
  const optionsJSON = await api.post<Parameters<typeof startAuthentication>[0]['optionsJSON']>(
    '/auth/step-up/passkey/options',
  );
  const response = await startAuthentication({ optionsJSON });
  return api.post<StepUpStatusView>('/auth/step-up/passkey/verify', { response });
}

function StepUpDialog({
  open,
  onDone,
  onCancel,
}: {
  open: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'password' | 'passkey' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [passkeyOnly, setPasskeyOnly] = useState(false);
  const webauthn = useMemo(() => browserSupportsWebAuthn(), []);

  const reset = () => {
    setPassword('');
    setError(null);
    setBusy(null);
  };

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!password) return;
    setBusy('password');
    setError(null);
    try {
      await api.post('/auth/step-up/password', { password });
      reset();
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PASSKEY_REQUIRED') {
        setPasskeyOnly(true);
        setError(tr('Your account needs a passkey.'));
      } else if (err instanceof ApiError && err.status === 401) {
        setError(tr('Wrong password.'));
      } else {
        setError(errorText(err));
      }
      setBusy(null);
    }
  };

  const usePasskey = async () => {
    setBusy('passkey');
    setError(null);
    try {
      await confirmWithPasskey();
      reset();
      onDone();
    } catch (err) {
      setError(
        err instanceof Error && err.name === 'NotAllowedError'
          ? tr('Passkey verification cancelled.')
          : errorText(err),
      );
      setBusy(null);
    }
  };

  return (
    <Dialog
      open={open}
      width="sm"
      title={tr("Confirm it's you")}
      description={tr("This action changes other people's data. Verification lasts 10 minutes.")}
      onClose={() => {
        reset();
        onCancel();
      }}
    >
      {webauthn && (
        <Button
          variant={passkeyOnly ? 'primary' : 'secondary'}
          busy={busy === 'passkey'}
          disabled={busy === 'password'}
          onClick={usePasskey}
        >
          {tr('Verify with passkey')}
        </Button>
      )}
      {!passkeyOnly && (
        <form onSubmit={submitPassword} className="flex flex-col gap-3">
          {webauthn && (
            <div className="flex items-center gap-3 text-xs text-faint">
              <span className="h-px flex-1 bg-line" />
              {tr('or with password')}
              <span className="h-px flex-1 bg-line" />
            </div>
          )}
          <InputField
            label={tr('Account password')}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoFocus={!webauthn}
          />
          <Button
            type="submit"
            variant="primary"
            busy={busy === 'password'}
            disabled={!password || busy === 'passkey'}
          >
            {tr('Confirm')}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </Dialog>
  );
}
