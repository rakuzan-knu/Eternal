import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdminUserListItem,
  GrantRoleDto,
  UserRoleView,
} from '@social-network/shared-contracts';
import {
  GRANTABLE_PLATFORM_ROLES,
  SCOPED_ROLES,
  canGrantRole,
  canRevokeRole,
  type GrantablePlatformRole,
  type PlatformRole,
  type ScopedRole,
} from '@social-network/shared-permissions';
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { PermissionToggles } from '@/features/PermissionToggles';
import { ReasonDialog } from '@/features/ReasonDialog';
import { useAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { ROLE_LABEL } from '@/lib/labels';
import { StepUpCancelled, useStepUp } from '@/lib/stepUp';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { DataTable, type Column } from '@/ui/DataTable';
import { Dialog } from '@/ui/Dialog';
import { InputField, SearchInput, SelectField, TextareaField } from '@/ui/Field';
import { PageHeader } from '@/ui/Page';
import { EmptyState, ErrorState, TableSkeleton, errorText } from '@/ui/States';
import { toast } from '@/ui/Toast';
import { UserCell } from '@/ui/UserCell';

type GrantableRole = GrantablePlatformRole | ScopedRole;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function UserPicker({
  value,
  onChange,
}: {
  value: AdminUserListItem | null;
  onChange: (user: AdminUserListItem | null) => void;
}) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const id = window.setTimeout(() => setQ(text.trim()), 250);
    return () => window.clearTimeout(id);
  }, [text]);
  const query = useQuery({
    queryKey: ['admin', 'users', 'picker', q],
    queryFn: ({ signal }) =>
      api.get<{ items: AdminUserListItem[] }>('/admin/users', { q, limit: 6 }, signal),
    enabled: q.length >= 2 && !value,
  });
  if (value)
    return (
      <div className="flex items-center justify-between rounded-xl border border-line px-3 py-2">
        <UserCell user={value} link={false} />
        <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
          Изменить
        </Button>
      </div>
    );
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted">Пользователь</span>
      <SearchInput
        label="Найти пользователя"
        placeholder="@username или имя"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
      />
      {(query.data?.items ?? []).length > 0 && (
        <ul className="overflow-hidden rounded-xl border border-line">
          {query.data!.items.map((user) => (
            <li key={user.id}>
              <button
                type="button"
                onClick={() => onChange(user)}
                className="w-full px-3 py-2 text-left hover:bg-raised"
              >
                <UserCell user={user} link={false} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {q.length >= 2 && query.isSuccess && query.data.items.length === 0 && (
        <p className="text-xs text-faint">Никого не нашли.</p>
      )}
    </div>
  );
}

function GrantDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me } = useAccess();
  const stepUp = useStepUp();
  const client = useQueryClient();
  const allowed = ([...GRANTABLE_PLATFORM_ROLES, ...SCOPED_ROLES] as GrantableRole[]).filter(
    (role) => me && canGrantRole(me.role, role),
  );
  const [user, setUser] = useState<AdminUserListItem | null>(null);
  const [role, setRole] = useState<GrantableRole>('moderator');
  const [scopeId, setScopeId] = useState('');
  const [expires, setExpires] = useState('');
  const [note, setNote] = useState('');
  const [denied, setDenied] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scoped = (SCOPED_ROLES as readonly string[]).includes(role);

  useEffect(() => {
    if (open && !allowed.includes(role) && allowed[0]) setRole(allowed[0]);
  }, [open, allowed, role]);

  const reset = () => {
    setUser(null);
    setScopeId('');
    setExpires('');
    setNote('');
    setDenied([]);
    setError(null);
  };

  const valid =
    user &&
    (!scoped || UUID.test(scopeId.trim())) &&
    (!expires || Date.parse(expires) > Date.now());

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || !user) return;
    const dto: GrantRoleDto = {
      userId: user.id,
      role,
      ...(scoped ? { scopeId: scopeId.trim() } : {}),
      ...(expires ? { expiresAt: new Date(`${expires}T23:59:59`).toISOString() } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(!scoped && denied.length
        ? { deniedPermissions: denied as GrantRoleDto['deniedPermissions'] }
        : {}),
    };
    setBusy(true);
    setError(null);
    try {
      await stepUp(() => api.post('/admin/roles', dto));
      toast(`${ROLE_LABEL[role]}: роль выдана @${user.username}`);
      void client.invalidateQueries({ queryKey: ['admin', 'roles'] });
      void client.invalidateQueries({ queryKey: ['admin', 'user', user.id] });
      reset();
      onClose();
    } catch (err) {
      if (!(err instanceof StepUpCancelled)) setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      title="Выдать роль"
      description="Роль действует сразу. Снять её можно в любой момент."
      onClose={() => {
        if (busy) return;
        reset();
        onClose();
      }}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <UserPicker value={user} onChange={setUser} />
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            label="Роль"
            value={role}
            onChange={(e) => {
              setRole(e.target.value as GrantableRole);
              setDenied([]);
            }}
            options={allowed.map((value) => ({ value, label: ROLE_LABEL[value] }))}
          />
          <InputField
            label="Действует до"
            type="date"
            hint="Пусто — бессрочно"
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
        </div>
        {scoped && (
          <InputField
            label="ID сообщества"
            placeholder="UUID"
            value={scopeId}
            onChange={(e) => setScopeId(e.target.value)}
            error={scopeId && !UUID.test(scopeId.trim()) ? 'Нужен UUID сообщества' : null}
          />
        )}
        {!scoped && (
          <PermissionToggles role={role as PlatformRole} denied={denied} onChange={setDenied} />
        )}
        <TextareaField
          label="Заметка"
          rows={2}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button onClick={onClose} disabled={busy}>
            Отмена
          </Button>
          <Button type="submit" variant="primary" busy={busy} disabled={!valid}>
            Выдать
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Roles() {
  const { can, me } = useAccess();
  const stepUp = useStepUp();
  const client = useQueryClient();
  const [params] = useSearchParams();
  const userId = params.get('userId') ?? undefined;
  const [granting, setGranting] = useState(false);
  const [revoking, setRevoking] = useState<UserRoleView | null>(null);
  const [editing, setEditing] = useState<UserRoleView | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'roles', userId],
    queryFn: ({ signal }) => api.get<UserRoleView[]>('/admin/roles', { userId }, signal),
  });

  const revoke = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      stepUp(() => api.post(`/admin/roles/${id}/revoke`, { reason })),
    onSuccess: () => {
      toast('Роль снята');
      void client.invalidateQueries({ queryKey: ['admin', 'roles'] });
    },
  });

  const columns: Column<UserRoleView>[] = [
    {
      id: 'user',
      accessorFn: (r) => r.user.username,
      header: 'Пользователь',
      cell: ({ row }) => <UserCell user={row.original.user} />,
    },
    {
      id: 'role',
      accessorFn: (r) => r.role,
      header: 'Роль',
      cell: ({ row }) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge tone="accent">{ROLE_LABEL[row.original.role]}</Badge>
          {row.original.scopeId && (
            <span className="font-mono text-[11px] text-faint">
              {row.original.scopeId.slice(0, 8)}
            </span>
          )}
          {row.original.source === 'environment' && <Badge>из конфигурации</Badge>}
        </span>
      ),
    },
    {
      accessorKey: 'grantedAt',
      header: 'Выдана',
      cell: ({ row }) => (
        <span className="text-muted tabular-nums">{formatDate(row.original.grantedAt)}</span>
      ),
    },
    {
      id: 'expires',
      accessorFn: (r) => r.expiresAt ?? '9999',
      header: 'До',
      cell: ({ row }) => (
        <span className="text-muted tabular-nums">
          {row.original.expiresAt ? formatDate(row.original.expiresAt) : '—'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      cell: ({ row }) => {
        const role = row.original;
        const allowed =
          can('roles.grant') &&
          role.source === 'database' &&
          me &&
          canRevokeRole(
            me.role,
            role.role as GrantableRole,
            role.scopeType === 'platform' ? (role.role as GrantablePlatformRole) : 'user',
          );
        return allowed ? (
          <span className="flex justify-end gap-1">
            {role.scopeType === 'platform' && (
              <Button size="sm" variant="ghost" onClick={() => setEditing(role)}>
                Права
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setRevoking(role)}>
              Снять
            </Button>
          </span>
        ) : null;
      },
    },
  ];

  return (
    <>
      <PageHeader
        icon="roles"
        eyebrow="Команда"
        title="Роли"
        description="Владельцы задаются только в конфигурации сервера. Выдать роль можно только ниже своей."
        actions={
          can('roles.grant') && (
            <Button variant="primary" onClick={() => setGranting(true)}>
              Выдать роль
            </Button>
          )
        }
      />
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.isPending ? (
        <TableSkeleton />
      ) : (
        <DataTable
          label="Роли команды"
          exportName="eternal-roles"
          columns={columns}
          data={query.data ?? []}
          rowKey={(row) => row.id}
          empty={<EmptyState title="Ролей нет" />}
        />
      )}
      <GrantDialog open={granting} onClose={() => setGranting(false)} />
      {editing && <EditPermissions role={editing} onClose={() => setEditing(null)} />}
      <ReasonDialog
        open={revoking !== null}
        danger
        presets={false}
        title="Снять роль"
        description={
          revoking ? `${ROLE_LABEL[revoking.role]} у @${revoking.user.username}` : undefined
        }
        confirmLabel="Снять"
        onClose={() => setRevoking(null)}
        onConfirm={(reason) => revoke.mutateAsync({ id: revoking!.id, reason })}
      />
    </>
  );
}

function EditPermissions({ role, onClose }: { role: UserRoleView; onClose: () => void }) {
  const stepUp = useStepUp();
  const client = useQueryClient();
  const [denied, setDenied] = useState<string[]>(role.deniedPermissions ?? []);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await stepUp(() =>
        api.post(`/admin/roles/${role.id}/permissions`, {
          deniedPermissions: denied,
          reason: reason.trim(),
        }),
      );
      toast(`Права @${role.user.username} обновлены`);
      void client.invalidateQueries({ queryKey: ['admin', 'roles'] });
      onClose();
    } catch (err) {
      if (!(err instanceof StepUpCancelled)) setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      title={`Права: @${role.user.username}`}
      description={`${ROLE_LABEL[role.role]}. Выключенные права действуют только для этого человека и применяются сразу.`}
      onClose={() => !busy && onClose()}
    >
      <form onSubmit={save} className="flex flex-col gap-4">
        <PermissionToggles role={role.role as PlatformRole} denied={denied} onChange={setDenied} />
        <TextareaField
          label="Причина"
          rows={2}
          maxLength={500}
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button onClick={onClose} disabled={busy}>
            Отмена
          </Button>
          <Button type="submit" variant="primary" busy={busy} disabled={reason.trim().length < 3}>
            Сохранить
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
