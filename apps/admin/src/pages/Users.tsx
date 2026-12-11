import type { AdminUserListItem } from '@social-network/shared-contracts';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { formatDate } from '@/lib/format';
import { ROLE_LABEL } from '@/lib/labels';
import { useCursorList } from '@/lib/useCursorList';
import { Badge } from '@/ui/Badge';
import { DataTable, type Column } from '@/ui/DataTable';
import { SearchInput } from '@/ui/Field';
import { PageHeader } from '@/ui/Page';
import { EmptyState, ErrorState, TableSkeleton } from '@/ui/States';
import { UserCell } from '@/ui/UserCell';

const STATUSES = [
  { value: 'all', label: 'Все' },
  { value: 'banned', label: 'Заблокированные' },
  { value: 'restricted', label: 'С ограничениями' },
  { value: 'staff', label: 'Команда' },
] as const;

const columns: Column<AdminUserListItem>[] = [
  {
    id: 'user',
    accessorFn: (r) => r.username,
    header: 'Пользователь',
    cell: ({ row }) => <UserCell user={row.original} link={false} />,
  },
  {
    id: 'email',
    accessorFn: (r) => r.email ?? '',
    header: 'Email',
    cell: ({ row }) => <span className="text-muted">{row.original.email ?? '—'}</span>,
  },
  {
    id: 'state',
    accessorFn: (r) => (r.isBanned ? 2 : r.activeRestrictions ? 1 : 0),
    header: 'Статус',
    cell: ({ row }) => {
      const user = row.original;
      return (
        <span className="flex flex-wrap gap-1">
          {user.role !== 'user' && <Badge tone="accent">{ROLE_LABEL[user.role]}</Badge>}
          {user.isBanned && (
            <Badge tone="danger">
              {user.bannedUntil ? `Бан до ${formatDate(user.bannedUntil)}` : 'Бан'}
            </Badge>
          )}
          {user.activeRestrictions > 0 && (
            <Badge tone="warn">Ограничений: {user.activeRestrictions}</Badge>
          )}
        </span>
      );
    },
  },
  {
    accessorKey: 'createdAt',
    header: 'Регистрация',
    cell: ({ row }) => (
      <span className="text-muted tabular-nums">{formatDate(row.original.createdAt)}</span>
    ),
  },
];

export default function Users() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const status = (params.get('status') ?? 'all') as (typeof STATUSES)[number]['value'];
  const [text, setText] = useState(params.get('q') ?? '');
  const q = params.get('q') ?? '';

  useEffect(() => {
    const id = window.setTimeout(() => {
      if (text.trim() === q) return;
      const next = new URLSearchParams(params);
      if (text.trim()) next.set('q', text.trim());
      else next.delete('q');
      setParams(next, { replace: true });
    }, 300);
    return () => window.clearTimeout(id);
  }, [text, q, params, setParams]);

  const list = useCursorList<AdminUserListItem>(['admin', 'users'], '/admin/users', {
    q: q || undefined,
    status,
  });

  return (
    <>
      <PageHeader
        icon="users"
        eyebrow="Модерация"
        title="Пользователи"
        description="Поиск по имени, @username или email."
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput
          label="Поиск пользователей"
          placeholder="Поиск"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="max-w-xs"
        />
        <div
          role="group"
          aria-label="Фильтр"
          className="flex rounded-xl border border-line bg-black/30 p-0.5"
        >
          {STATUSES.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={status === item.value}
              onClick={() => {
                const next = new URLSearchParams(params);
                next.set('status', item.value);
                setParams(next, { replace: true });
              }}
              className={`h-7 rounded-lg px-2.5 text-xs ${status === item.value ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {list.isPending ? (
        <TableSkeleton />
      ) : (
        <DataTable
          label="Пользователи"
          exportName="eternal-users"
          columns={columns}
          data={list.items}
          rowKey={(row) => row.id}
          onRowClick={(row) => navigate(`/users/${row.id}`)}
          empty={
            <EmptyState title="Никого не нашли">Проверьте написание или смените фильтр.</EmptyState>
          }
          hasMore={list.hasNextPage}
          loadingMore={list.isFetchingNextPage}
          onLoadMore={() => void list.fetchNextPage()}
        />
      )}
    </>
  );
}
