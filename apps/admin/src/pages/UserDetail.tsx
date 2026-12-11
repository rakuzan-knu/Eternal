import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminUserDetailView, RestrictionView } from '@social-network/shared-contracts';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ConfirmDialog } from '@/features/ConfirmDialog';
import {
  BanDialog,
  RestrictDialog,
  RevokeRestrictionDialog,
  invalidateUser,
} from '@/features/restrictions';
import { useAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { formatDate, formatDateTime, formatNumber, formatRelative } from '@/lib/format';
import { RESTRICTION_LABEL, ROLE_LABEL } from '@/lib/labels';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { TextareaField } from '@/ui/Field';
import { Panel } from '@/ui/Page';
import { ErrorState, Skeleton, errorText } from '@/ui/States';
import { toast } from '@/ui/Toast';
import { Avatar } from '@/ui/UserCell';
import { auditActionLabel } from './Audit';
import { tr } from '@/i18n';

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-base font-semibold tabular-nums">{formatNumber(value)}</dd>
    </div>
  );
}

function List<T>({
  items,
  empty,
  render,
}: {
  items: T[];
  empty: string;
  render: (item: T) => ReactNode;
}) {
  if (items.length === 0) return <p className="text-sm text-faint">{empty}</p>;
  return <ul className="flex flex-col divide-y divide-line">{items.map(render)}</ul>;
}

function Notes({ user }: { user: AdminUserDetailView }) {
  const { can } = useAccess();
  const client = useQueryClient();
  const [text, setText] = useState('');
  const mutation = useMutation({
    mutationFn: (value: string) => api.post(`/admin/users/${user.id}/notes`, { text: value }),
    onSuccess: () => {
      setText('');
      void client.invalidateQueries({ queryKey: ['admin', 'user', user.id] });
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim()) mutation.mutate(text.trim());
  };
  return (
    <Panel title={tr('Team notes')}>
      <List
        items={user.notes}
        empty={tr('No notes.')}
        render={(note) => (
          <li key={note.id} className="py-2.5 first:pt-0">
            <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{note.text}</p>
            <p className="mt-1 text-xs text-faint">
              {note.author ? `@${note.author.username}` : tr('deleted')} ·{' '}
              {formatRelative(note.createdAt)}
            </p>
          </li>
        )}
      />
      {can('user.note.write') && (
        <form onSubmit={submit} className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
          <TextareaField
            label={tr('New note')}
            hint={tr('Visible only to the team.')}
            rows={2}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            error={mutation.isError ? errorText(mutation.error) : null}
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm" busy={mutation.isPending} disabled={!text.trim()}>
              {tr('Save')}
            </Button>
          </div>
        </form>
      )}
    </Panel>
  );
}

function restrictionTone(r: RestrictionView) {
  return r.revokedAt || (r.expiresAt && Date.parse(r.expiresAt) < Date.now()) ? 'neutral' : 'warn';
}

export default function UserDetail() {
  const { id = '' } = useParams();
  const { can } = useAccess();
  const client = useQueryClient();
  const [dialog, setDialog] = useState<'restrict' | 'ban' | 'unban' | null>(null);
  const [revoke, setRevoke] = useState<RestrictionView | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'user', id],
    queryFn: ({ signal }) => api.get<AdminUserDetailView>(`/admin/users/${id}`, undefined, signal),
    enabled: Boolean(id),
  });

  const unban = useMutation({
    mutationFn: () => api.post(`/admin/users/${id}/unban`),
    onSuccess: () => {
      toast(tr('Ban lifted'));
      invalidateUser(client, id);
    },
  });

  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (query.isPending)
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-64" />
      </div>
    );

  const user = query.data;
  const canRestrict =
    can('user.restrict.post') || can('user.restrict.comment') || can('user.restrict.message');

  return (
    <>
      <nav className="mb-4 text-xs text-muted">
        <Link to="/users" className="hover:text-ink">
          {tr('Users')}
        </Link>
        <span aria-hidden="true"> / </span>@{user.username}
      </nav>

      <header className="card relative mb-5 flex flex-wrap items-end justify-between gap-4 overflow-hidden p-5 pt-16">
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 h-20 ${
            user.isBanned
              ? 'bg-gradient-to-r from-red-600/40 via-red-500/15 to-transparent'
              : 'bg-gradient-to-r from-violet-600/40 via-cyan-500/15 to-transparent'
          }`}
        />
        <div className="relative flex items-center gap-4">
          <span className="rounded-full ring-4 ring-surface">
            <Avatar user={user} size={72} />
          </span>
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold tracking-tight">
              {user.displayName ?? user.username}
              {user.role !== 'user' && <Badge tone="accent">{ROLE_LABEL[user.role]}</Badge>}
              {user.isBanned && (
                <Badge tone="danger">
                  {user.bannedUntil
                    ? tr('Banned until {{v0}}', { v0: formatDateTime(user.bannedUntil) })
                    : tr('Ban')}
                </Badge>
              )}
            </h1>
            <p className="text-sm text-muted">
              @{user.username}
              {user.email && can('user.read.private') && ` · ${user.email}`}{' '}
              {tr(' · since {{v0}}', { v0: formatDate(user.createdAt) })}
              {user.lastSeenAt &&
                tr(' · last seen {{v0}}', { v0: formatRelative(user.lastSeenAt) })}
            </p>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(user.id).then(() => toast(tr('ID copied')));
              }}
              className="mt-1 font-mono text-[11px] text-faint hover:text-muted"
              title={tr('Copy ID')}
            >
              {user.id}
            </button>
          </div>
        </div>
        <div className="relative flex flex-wrap gap-2">
          {canRestrict && <Button onClick={() => setDialog('restrict')}>{tr('Restrict')}</Button>}
          {user.isBanned
            ? can('user.unban') && <Button onClick={() => setDialog('unban')}>{tr('Unban')}</Button>
            : (can('user.ban.temp') || can('user.ban.permanent')) && (
                <Button variant="danger" onClick={() => setDialog('ban')}>
                  {tr('Ban')}
                </Button>
              )}
        </div>
      </header>

      {user.isBanned && user.bannedReason && (
        <p className="mb-4 rounded-xl border border-red-500/25 bg-red-500/5 px-4 py-2.5 text-sm text-red-100">
          {tr('Ban reason: {{v0}}', { v0: user.bannedReason })}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label={tr('Posts')} value={user.counts.posts} />
              <Stat label={tr('Comments')} value={user.counts.comments} />
              <Stat label={tr('Reels')} value={user.counts.reels} />
              <Stat label={tr('Followers')} value={user.counts.followers} />
              <Stat label={tr('Reports against them')} value={user.counts.reportsAgainst} />
              <Stat label={tr('Reports by them')} value={user.counts.reportsFiled} />
              <Stat label={tr('Following')} value={user.counts.following} />
              <Stat label={tr('Sessions')} value={user.counts.sessions} />
            </dl>
          </Panel>

          <Panel title={tr('Restrictions')}>
            <List
              items={user.restrictions}
              empty={tr('No restrictions so far.')}
              render={(r) => {
                const active = restrictionTone(r) === 'warn';
                return (
                  <li
                    key={r.id}
                    className="flex items-start justify-between gap-3 py-2.5 first:pt-0"
                  >
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-[13px]">
                        <Badge tone={active ? 'warn' : 'neutral'}>
                          {RESTRICTION_LABEL[r.type]}
                        </Badge>
                        <span className="text-muted">
                          {r.revokedAt
                            ? tr('lifted {{v0}}', { v0: formatRelative(r.revokedAt) })
                            : r.expiresAt
                              ? active
                                ? tr('until {{v0}}', { v0: formatDateTime(r.expiresAt) })
                                : tr('expired {{v0}}', { v0: formatDateTime(r.expiresAt) })
                              : tr('permanent')}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-faint">{r.reason}</p>
                    </div>
                    {active && can('user.restrict.revoke') && (
                      <Button size="sm" variant="ghost" onClick={() => setRevoke({ ...r, user })}>
                        {tr('Lift')}
                      </Button>
                    )}
                  </li>
                );
              }}
            />
          </Panel>

          <Panel
            title={tr('Action history')}
            actions={
              can('audit.read') && (
                <Link
                  to={`/audit?targetId=${user.id}`}
                  className="text-xs text-muted hover:text-ink"
                >
                  {tr('Full log')}
                </Link>
              )
            }
          >
            <List
              items={user.recentAudit}
              empty={tr('No team actions yet.')}
              render={(entry) => (
                <li key={entry.id} className="py-2.5 first:pt-0">
                  <p className="text-[13px]">
                    {auditActionLabel(entry.action)}
                    <span className="text-faint">
                      {' '}
                      · {entry.actor ? `@${entry.actor.username}` : tr('system')}
                    </span>
                  </p>
                  {entry.reason && <p className="mt-0.5 text-xs text-muted">{entry.reason}</p>}
                  <p className="mt-0.5 text-xs text-faint">{formatDateTime(entry.createdAt)}</p>
                </li>
              )}
            />
          </Panel>
        </div>

        <div className="flex flex-col gap-4">
          <Notes user={user} />
          <Panel
            title={tr('Roles')}
            actions={
              can('roles.grant') && (
                <Link to={`/roles?userId=${user.id}`} className="text-xs text-muted hover:text-ink">
                  {tr('Manage')}
                </Link>
              )
            }
          >
            <List
              items={user.roles}
              empty={tr('Regular user.')}
              render={(role) => (
                <li key={role.id} className="py-2 text-[13px] first:pt-0">
                  {ROLE_LABEL[role.role]}
                  {role.expiresAt && (
                    <span className="text-faint">
                      {tr(' · until {{v0}}', { v0: formatDate(role.expiresAt) })}
                    </span>
                  )}
                </li>
              )}
            />
          </Panel>
          <Panel title={tr('Sessions')}>
            <List
              items={user.sessions}
              empty={tr('No active sessions.')}
              render={(s) => (
                <li key={s.id} className="py-2 text-[13px] first:pt-0">
                  <p className="truncate">{s.device ?? tr('Unknown device')}</p>
                  <p className="text-xs text-faint">
                    {s.lastActiveAt
                      ? tr('active {{v0}}', { v0: formatRelative(s.lastActiveAt) })
                      : tr('signed in {{v0}}', { v0: formatRelative(s.createdAt) })}
                  </p>
                </li>
              )}
            />
          </Panel>
        </div>
      </div>

      <RestrictDialog
        userId={user.id}
        username={user.username}
        open={dialog === 'restrict'}
        onClose={() => setDialog(null)}
      />
      <BanDialog
        userId={user.id}
        username={user.username}
        open={dialog === 'ban'}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === 'unban'}
        title={tr('Unban @{{v0}}?', { v0: user.username })}
        description={tr('The user will be able to sign in again.')}
        confirmLabel={tr('Unban')}
        onClose={() => setDialog(null)}
        onConfirm={() => unban.mutateAsync()}
      />
      <RevokeRestrictionDialog restriction={revoke} onClose={() => setRevoke(null)} />
    </>
  );
}
