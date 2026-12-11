import { browserSupportsWebAuthn, startRegistration } from '@simplewebauthn/browser';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { StepUpStatusView } from '@social-network/shared-contracts';
import { useState } from 'react';
import { ConfirmDialog } from '@/features/ConfirmDialog';
import { api } from '@/lib/api';
import { formatDateTime, formatRelative } from '@/lib/format';
import { STEP_UP_KEY, StepUpCancelled, useStepUp } from '@/lib/stepUp';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { InputField } from '@/ui/Field';
import { PageHeader, Panel, Segmented } from '@/ui/Page';
import { ErrorState, TableSkeleton, errorText } from '@/ui/States';
import { toast } from '@/ui/Toast';
import { useAccess } from '@/lib/access';
import { SecurityCenter } from './SecurityCenter';
import { LANGUAGES, language, setLanguage, tr } from '@/i18n';

interface PasskeyView {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

const KEY = ['passkeys'] as const;

export default function Security() {
  const client = useQueryClient();
  const { can } = useAccess();
  const stepUp = useStepUp();
  const supported = browserSupportsWebAuthn();
  const [name, setName] = useState('');
  const [removing, setRemoving] = useState<PasskeyView | null>(null);

  const status = useQuery({
    queryKey: STEP_UP_KEY,
    queryFn: ({ signal }) => api.get<StepUpStatusView>('/auth/step-up', undefined, signal),
  });
  const passkeys = useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) => api.get<PasskeyView[]>('/auth/step-up/passkeys', undefined, signal),
  });

  const refresh = () => {
    void client.invalidateQueries({ queryKey: KEY });
    void client.invalidateQueries({ queryKey: STEP_UP_KEY });
  };

  const add = useMutation({
    mutationFn: () =>
      stepUp(async () => {
        const optionsJSON = await api.post<Parameters<typeof startRegistration>[0]['optionsJSON']>(
          '/auth/step-up/passkeys/options',
        );
        const response = await startRegistration({ optionsJSON });
        return api.post('/auth/step-up/passkeys', { name: name.trim() || 'Passkey', response });
      }),
    onSuccess: () => {
      setName('');
      toast(tr('Passkey added'));
      refresh();
    },
    onError: (err) => {
      if (err instanceof StepUpCancelled) return;
      toast(
        err instanceof Error && err.name === 'NotAllowedError'
          ? tr('Adding cancelled')
          : errorText(err),
        'danger',
      );
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => stepUp(() => api.delete(`/auth/step-up/passkeys/${id}`)),
    onSuccess: () => {
      toast(tr('Passkey removed'));
      refresh();
    },
  });

  const until = status.data?.verifiedUntil;
  const verified = until && Date.parse(until) > Date.now();

  return (
    <>
      <PageHeader
        title={tr('Security')}
        description={
          can('security.read')
            ? tr(
                'Platform protection status, staff access, sensitive actions and suspicious sessions. Your own access is below.',
              )
            : tr(
                "Sensitive actions (permanent bans, roles, kill switches, log export) require sign-in verification. With a passkey it's one tap.",
              )
        }
      />
      {can('security.read') && (
        <>
          <SecurityCenter />
          <h2 className="mt-8 mb-3 text-[17px] font-semibold tracking-tight text-ink">
            {tr('My access')}
          </h2>
        </>
      )}
      <div className="flex flex-col gap-4">
        <Panel title={tr('Interface language')}>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-muted">
              {tr('The panel is in English by default. The choice is saved in this browser.')}
            </p>
            <Segmented
              label={tr('Interface language')}
              value={language}
              options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
              onChange={setLanguage}
            />
          </div>
        </Panel>
        <Panel title={tr('Sign-in verification')}>
          {status.isPending ? (
            <TableSkeleton rows={1} />
          ) : (
            <p className="text-sm">
              {verified ? (
                <>
                  <Badge tone="ok">{tr('Verified')}</Badge>{' '}
                  <span className="text-muted">
                    {tr('until {{v0}}', { v0: formatDateTime(until) })}
                  </span>
                </>
              ) : (
                <span className="text-muted">
                  {tr('Not verified right now. The panel will ask on the first sensitive action.')}
                </span>
              )}
            </p>
          )}
        </Panel>

        <Panel title="Passkeys">
          {passkeys.isError && (
            <ErrorState error={passkeys.error} onRetry={() => void passkeys.refetch()} />
          )}
          {passkeys.isPending && <TableSkeleton rows={2} />}
          {passkeys.data && passkeys.data.length === 0 && (
            <p className="text-sm text-muted">
              {tr("No passkey yet. Add this device's key or a hardware key.")}
            </p>
          )}
          {passkeys.data && passkeys.data.length > 0 && (
            <ul className="divide-y divide-line">
              {passkeys.data.map((key) => (
                <li
                  key={key.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0"
                >
                  <div>
                    <p className="text-[13px] font-medium">{key.name}</p>
                    <p className="text-xs text-faint">
                      {tr('added {{v0}}', { v0: formatRelative(key.createdAt) })}
                      {key.lastUsedAt
                        ? tr(' · used {{v0}}', { v0: formatRelative(key.lastUsedAt) })
                        : tr(' · never used')}
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setRemoving(key)}>
                    {tr('Delete')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {supported ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                add.mutate();
              }}
              className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4"
            >
              <div className="w-64">
                <InputField
                  label={tr('Name')}
                  placeholder={tr('For example, MacBook')}
                  maxLength={64}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <Button type="submit" variant="primary" busy={add.isPending}>
                {tr('Add passkey')}
              </Button>
            </form>
          ) : (
            <p className="mt-4 text-sm text-warn">{tr("This browser doesn't support passkeys.")}</p>
          )}
        </Panel>
      </div>
      <ConfirmDialog
        open={removing !== null}
        danger
        title={tr('Delete passkey?')}
        description={
          removing
            ? tr('“{{v0}}” will no longer be able to confirm actions.', { v0: removing.name })
            : undefined
        }
        confirmLabel={tr('Delete')}
        onClose={() => setRemoving(null)}
        onConfirm={() => remove.mutateAsync(removing!.id)}
      />
    </>
  );
}
