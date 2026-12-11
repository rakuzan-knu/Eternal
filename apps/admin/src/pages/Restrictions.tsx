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

const TYPE_OPTIONS = [
  { value: '', label: 'Все типы' },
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
      header: 'Пользователь',
      cell: ({ row }) => <UserCell user={row.original.user} />,
    },
    {
      id: 'type',
      accessorFn: (r) => r.type,
      header: 'Что запрещено',
      cell: ({ row }) => <Badge tone="warn">{RESTRICTION_LABEL[row.original.type]}</Badge>,
    },
    {
      id: 'reason',
      accessorFn: (r) => r.reason ?? '',
      header: 'Причина',
      cell: ({ row }) => (
        <span className="line-clamp-2 max-w-xs text-muted">{row.original.reason}</span>
      ),
    },
    {
      id: 'until',
      accessorFn: (r) => r.expiresAt ?? '9999',
      header: 'Срок',
      cell: ({ row }) => {
        const r = row.original;
        if (r.revokedAt)
          return <span className="text-faint">снято {formatRelative(r.revokedAt)}</span>;
        return (
          <span className="text-muted tabular-nums">
            {r.expiresAt ? `до ${formatDateTime(r.expiresAt)}` : 'бессрочно'}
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
            Снять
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
        eyebrow="Модерация"
        title="Ограничения"
        description="Временные запреты и баны. Истёкшие перестают действовать сами."
      />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-48">
          <SelectField
            label="Тип"
            options={TYPE_OPTIONS}
            value={type}
            onChange={(e) => set('type', e.target.value)}
          />
        </div>
        <div
          role="group"
          aria-label="Состояние"
          className="flex rounded-xl border border-line bg-black/30 p-0.5"
        >
          {[
            ['true', 'Действуют'],
            ['false', 'История'],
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
          label="Ограничения"
          exportName="eternal-restrictions"
          columns={columns}
          data={list.items}
          rowKey={(row) => row.id}
          empty={<EmptyState title={active ? 'Активных ограничений нет' : 'История пуста'} />}
          hasMore={list.hasNextPage}
          loadingMore={list.isFetchingNextPage}
          onLoadMore={() => void list.fetchNextPage()}
        />
      )}
      <RevokeRestrictionDialog restriction={revoke} onClose={() => setRevoke(null)} />
    </>
  );
}
