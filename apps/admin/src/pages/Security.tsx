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
import { PageHeader, Panel } from '@/ui/Page';
import { ErrorState, TableSkeleton, errorText } from '@/ui/States';
import { toast } from '@/ui/Toast';
import { useAccess } from '@/lib/access';
import { SecurityCenter } from './SecurityCenter';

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
      toast('Passkey добавлен');
      refresh();
    },
    onError: (err) => {
      if (err instanceof StepUpCancelled) return;
      toast(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Добавление отменено'
          : errorText(err),
        'danger',
      );
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => stepUp(() => api.delete(`/auth/step-up/passkeys/${id}`)),
    onSuccess: () => {
      toast('Passkey удалён');
      refresh();
    },
  });

  const until = status.data?.verifiedUntil;
  const verified = until && Date.parse(until) > Date.now();

  return (
    <>
      <PageHeader
        title="Безопасность"
        description={
          can('security.read')
            ? 'Состояние защиты платформы, доступ персонала, чувствительные действия и подозрительные сессии. Ниже ваш собственный доступ.'
            : 'Опасные действия (баны навсегда, роли, рубильники, выгрузка журнала) требуют подтверждения входа. С passkey это одно касание.'
        }
      />
      {can('security.read') && (
        <>
          <SecurityCenter />
          <h2 className="mt-8 mb-3 text-[17px] font-semibold tracking-tight text-ink">
            Мой доступ
          </h2>
        </>
      )}
      <div className="flex flex-col gap-4">
        <Panel title="Подтверждение входа">
          {status.isPending ? (
            <TableSkeleton rows={1} />
          ) : (
            <p className="text-sm">
              {verified ? (
                <>
                  <Badge tone="ok">Подтверждено</Badge>{' '}
                  <span className="text-muted">до {formatDateTime(until)}</span>
                </>
              ) : (
                <span className="text-muted">
                  Сейчас не подтверждено. Панель спросит при первом опасном действии.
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
              Passkey пока нет. Добавьте ключ этого устройства или аппаратный ключ.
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
                      добавлен {formatRelative(key.createdAt)}
                      {key.lastUsedAt
                        ? ` · использован ${formatRelative(key.lastUsedAt)}`
                        : ' · не использовался'}
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setRemoving(key)}>
                    Удалить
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
                  label="Название"
                  placeholder="Например, MacBook"
                  maxLength={64}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <Button type="submit" variant="primary" busy={add.isPending}>
                Добавить passkey
              </Button>
            </form>
          ) : (
            <p className="mt-4 text-sm text-warn">Этот браузер не поддерживает passkeys.</p>
          )}
        </Panel>
      </div>
      <ConfirmDialog
        open={removing !== null}
        danger
        title="Удалить passkey?"
        description={
          removing ? `«${removing.name}» больше не сможет подтверждать действия.` : undefined
        }
        confirmLabel="Удалить"
        onClose={() => setRemoving(null)}
        onConfirm={() => remove.mutateAsync(removing!.id)}
      />
    </>
  );
}
