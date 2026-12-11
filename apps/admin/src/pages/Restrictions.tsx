import type { RestrictionView } from '@social-network/shared-contracts';
import { RESTRICTION_TYPES } from '@social-network/shared-permissions';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { RevokeRestrictionDialog } from '@/features/restrictions';
import { useAccess } from '@/lib/access';
import { formatDateTime, formatRelative } from '@/lib/format';
import { RESTRICTION_LABEL } from '@/lib/labels';
import { useCursorList } from '@/lib/useCursorList';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { DataTable, type Column } from '@/ui/DataTable';
import { SelectField } from '@/ui/Field';
import { PageHeader } from '@/ui/Page';
import { EmptyState, ErrorState, TableSkeleton } from '@/ui/States';
import { UserCell } from '@/ui/UserCell';
import { tr } from '@/i18n';

const TYPE_OPTIONS = [
  { value: '', label: tr('All types') },
  ...RESTRICTION_TYPES.map((value) => ({ value, label: RESTRICTION_LABEL[value] })),
];

export default function Restrictions() {
  const { can } = useAccess();
  const [params, setParams] = useSearchParams();
  const active = params.get('active') !== 'false';
  const type = params.get('type') ?? '';
  const [revoke, setRevoke] = useState<RestrictionView | null>(null);

  const list = useCursorList<RestrictionView>(['admin', 'restrictions'], '/admin/restrictions', {
    active: String(active),
    type: type || undefined,
  });

  const columns: Column<RestrictionView>[] = [
    {
      id: 'user',
      accessorFn: (r) => r.user.username,
      header: tr('User'),
      cell: ({ row }) => <UserCell user={row.original.user} />,
    },
    {
      id: 'type',
      accessorFn: (r) => r.type,
      header: tr('What is blocked'),
      cell: ({ row }) => <Badge tone="warn">{RESTRICTION_LABEL[row.original.type]}</Badge>,
    },
    {
      id: 'reason',
      accessorFn: (r) => r.reason ?? '',
      header: tr('Reason'),
      cell: ({ row }) => (
        <span className="line-clamp-2 max-w-xs text-muted">{row.original.reason}</span>
      ),
    },
    {
      id: 'until',
      accessorFn: (r) => r.expiresAt ?? '9999',
      header: tr('Duration'),
      cell: ({ row }) => {
        const r = row.original;
        if (r.revokedAt)
          return (
            <span className="text-faint">
              {tr('lifted {{v0}}', { v0: formatRelative(r.revokedAt) })}
            </span>
          );
        return (
          <span className="text-muted tabular-nums">
            {r.expiresAt
              ? tr('until {{v0}}', { v0: formatDateTime(r.expiresAt) })
              : tr('permanent')}
          </span>
        );
      },
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      cell: ({ row }) =>
        active && can('user.restrict.revoke') && !row.original.revokedAt ? (
          <Button size="sm" variant="ghost" onClick={() => setRevoke(row.original)}>
            {tr('Lift')}
          </Button>
        ) : null,
    },
  ];

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader
        icon="restrictions"
        eyebrow={tr('Moderation')}
        title={tr('Restrictions')}
        description={tr('Temporary blocks and bans. Expired ones stop applying on their own.')}
      />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-48">
          <SelectField
            label={tr('Type')}
            options={TYPE_OPTIONS}
            value={type}
            onChange={(e) => set('type', e.target.value)}
          />
        </div>
        <div
          role="group"
          aria-label={tr('Status')}
          className="flex rounded-xl border border-line bg-black/30 p-0.5"
        >
          {[
            ['true', tr('Active')],
            ['false', tr('History')],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={String(active) === value}
              onClick={() => set('active', value === 'true' ? '' : 'false')}
              className={`h-7 rounded-lg px-2.5 text-xs ${String(active) === value ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {list.isPending ? (
        <TableSkeleton />
      ) : (
        <DataTable
          label={tr('Restrictions')}
          exportName="eternal-restrictions"
          columns={columns}
          data={list.items}
          rowKey={(row) => row.id}
          empty={
            <EmptyState title={active ? tr('No active restrictions') : tr('History is empty')} />
          }
          hasMore={list.hasNextPage}
          loadingMore={list.isFetchingNextPage}
          onLoadMore={() => void list.fetchNextPage()}
        />
      )}
      <RevokeRestrictionDialog restriction={revoke} onClose={() => setRevoke(null)} />
    </>
  );
}
