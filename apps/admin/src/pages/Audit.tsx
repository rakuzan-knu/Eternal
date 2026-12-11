import type { AuditLogView } from '@social-network/shared-contracts';
import { downloadXlsx, printPdf } from '@/lib/export';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useStepUp, StepUpCancelled } from '@/lib/stepUp';
import { useCursorList } from '@/lib/useCursorList';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { InputField, SelectField } from '@/ui/Field';
import { PageHeader } from '@/ui/Page';
import { EmptyState, ErrorState, TableSkeleton, errorText } from '@/ui/States';
import { toast } from '@/ui/Toast';
import { UserCell } from '@/ui/UserCell';

const ACTION_LABEL: Record<string, string> = {
  'post.hide': 'Скрыл пост',
  'post.unhide': 'Вернул пост',
  'post.delete': 'Удалил пост',
  'post.restore': 'Восстановил пост',
  'comment.hide': 'Скрыл комментарий',
  'comment.unhide': 'Вернул комментарий',
  'comment.delete': 'Удалил комментарий',
  'comment.restore': 'Восстановил комментарий',
  'reel.hide': 'Скрыл рилс',
  'reel.unhide': 'Вернул рилс',
  'reel.delete': 'Удалил рилс',
  'reel.restore': 'Восстановил рилс',
  'user.restrict': 'Ограничил пользователя',
  'user.restrict.revoke': 'Снял ограничение',
  'user.ban.temp': 'Временно заблокировал',
  'user.ban.permanent': 'Заблокировал навсегда',
  'user.ban.expire': 'Бан истёк',
  'user.unban': 'Разблокировал',
  'user.note.create': 'Добавил заметку',
  'report.resolve': 'Разобрал жалобу',
  'role.grant': 'Выдал роль',
  'role.revoke': 'Снял роль',
  'feature.enable': 'Включил фичу',
  'feature.disable': 'Выключил фичу',
  'flag.create': 'Создал флаг',
  'flag.update': 'Изменил флаг',
  'flag.delete': 'Удалил флаг',
  'announcement.create': 'Создал объявление',
  'announcement.update': 'Изменил объявление',
  'announcement.delete': 'Удалил объявление',
  'audit.export': 'Выгрузил журнал',
};

export function auditActionLabel(action: string): string {
  return ACTION_LABEL[action] ?? action;
}

const ACTION_OPTIONS = [
  { value: '', label: 'Все действия' },
  ...Object.entries(ACTION_LABEL).map(([value, label]) => ({ value, label })),
];

function toIso(date: string, endOfDay: boolean): string | undefined {
  if (!date) return undefined;
  return new Date(`${date}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`).toISOString();
}

function Diff({ entry }: { entry: AuditLogView }) {
  if (entry.before == null && entry.after == null)
    return <p className="text-sm text-faint">Изменений полей нет.</p>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {(['before', 'after'] as const).map((side) => (
        <div key={side} className="min-w-0">
          <p className="mb-1 text-xs text-muted">{side === 'before' ? 'Было' : 'Стало'}</p>
          <pre className="max-h-64 overflow-auto rounded-xl border border-line bg-canvas p-3 font-mono text-[11px] leading-relaxed text-muted">
            {JSON.stringify(entry[side] ?? null, null, 2)}
          </pre>
        </div>
      ))}
    </div>
  );
}

export default function Audit() {
  const { can } = useAccess();
  const stepUp = useStepUp();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<AuditLogView | null>(null);
  const [exporting, setExporting] = useState(false);

  const filters = {
    action: params.get('action') ?? '',
    targetId: params.get('targetId') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
  };
  const query = {
    action: filters.action || undefined,
    targetId: filters.targetId || undefined,
    from: toIso(filters.from, false),
    to: toIso(filters.to, true),
  };
  const list = useCursorList<AuditLogView>(['admin', 'audit'], '/admin/audit', query);

  const set = (key: keyof typeof filters, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const exportXlsx = () =>
    downloadXlsx('eternal-audit', [
      {
        name: 'Аудит',
        header: [
          'Время',
          'Кто',
          'Роль',
          'Действие',
          'Тип цели',
          'ID цели',
          'Причина',
          'Request ID',
        ],
        rows: list.items.map((e) => [
          e.createdAt,
          e.actor ? `@${e.actor.username}` : 'система',
          e.actorRole,
          auditActionLabel(e.action),
          e.targetType,
          e.targetId,
          e.reason,
          e.requestId,
        ]),
      },
    ]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const response = await stepUp(() => api.download('/admin/audit/export', query));
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `audit-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      if (!(err instanceof StepUpCancelled)) toast(errorText(err), 'danger');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageHeader
        icon="audit"
        eyebrow="Управление"
        title="Аудит"
        description="Каждое действие команды. Записи нельзя изменить или удалить, хранятся 2 года."
        actions={
          can('audit.export') && (
            <>
              <Button variant="ghost" onClick={exportXlsx} disabled={list.items.length === 0}>
                Excel (загруженное)
              </Button>
              <Button
                variant="ghost"
                onClick={() => printPdf('Аудит')}
                disabled={list.items.length === 0}
              >
                PDF
              </Button>
              <Button busy={exporting} onClick={() => void exportCsv()}>
                Выгрузить CSV
              </Button>
            </>
          )
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <SelectField
          label="Действие"
          options={ACTION_OPTIONS}
          value={filters.action}
          onChange={(e) => set('action', e.target.value)}
        />
        <InputField
          label="ID цели"
          placeholder="UUID"
          value={filters.targetId}
          onChange={(e) => set('targetId', e.target.value.trim())}
        />
        <InputField
          label="С"
          type="date"
          value={filters.from}
          onChange={(e) => set('from', e.target.value)}
        />
        <InputField
          label="По"
          type="date"
          value={filters.to}
          onChange={(e) => set('to', e.target.value)}
        />
      </div>
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {list.isPending && <TableSkeleton />}
      {list.isSuccess && list.items.length === 0 && (
        <EmptyState title="Записей нет">Смените фильтры или период.</EmptyState>
      )}
      {list.items.length > 0 && (
        <ol className="divide-y divide-line overflow-hidden card">
          {list.items.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => setOpen(entry)}
                className="grid w-full gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-raised/60 sm:grid-cols-[200px_1fr_160px]"
              >
                <UserCell user={entry.actor} link={false} />
                <span className="min-w-0">
                  <span className="block text-[13px]">
                    {auditActionLabel(entry.action)}
                    <span className="text-faint">
                      {' '}
                      · {entry.targetType}
                      {entry.targetId && ` ${entry.targetId.slice(0, 8)}`}
                    </span>
                  </span>
                  {entry.reason && (
                    <span className="block truncate text-xs text-muted">{entry.reason}</span>
                  )}
                </span>
                <span className="text-xs text-faint tabular-nums sm:text-right">
                  {formatDateTime(entry.createdAt)}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {list.hasNextPage && (
        <div className="mt-4 flex justify-center">
          <Button
            variant="ghost"
            busy={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            Показать ещё
          </Button>
        </div>
      )}
      <Dialog
        open={open !== null}
        width="lg"
        title={open ? auditActionLabel(open.action) : ''}
        onClose={() => setOpen(null)}
      >
        {open && (
          <>
            <dl className="grid grid-cols-[120px_1fr] gap-y-1.5 text-[13px]">
              <dt className="text-muted">Кто</dt>
              <dd>
                {open.actor ? `@${open.actor.username}` : 'система'} · {open.actorRole}
              </dd>
              <dt className="text-muted">Цель</dt>
              <dd className="font-mono text-xs break-all">
                {open.targetType} {open.targetId}
              </dd>
              <dt className="text-muted">Когда</dt>
              <dd>{formatDateTime(open.createdAt)}</dd>
              {open.reason && (
                <>
                  <dt className="text-muted">Причина</dt>
                  <dd>{open.reason}</dd>
                </>
              )}
              {open.requestId && (
                <>
                  <dt className="text-muted">Запрос</dt>
                  <dd className="font-mono text-xs">{open.requestId}</dd>
                </>
              )}
            </dl>
            <Diff entry={open} />
          </>
        )}
      </Dialog>
    </>
  );
}
