import { useMutation, useQueryClient } from '@tanstack/react-query';
import { downloadXlsx, printPdf } from '@/lib/export';
import { Icon } from '@/ui/Icon';
import type { AdminReportView, ModerationActionDto } from '@social-network/shared-contracts';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { ReasonDialog } from '@/features/ReasonDialog';
import { useAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { formatRelative } from '@/lib/format';
import { REPORT_CATEGORY_LABEL, REPORT_STATUS_LABEL } from '@/lib/labels';
import { useStepUp } from '@/lib/stepUp';
import { useCursorList } from '@/lib/useCursorList';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { SearchInput, SelectField } from '@/ui/Field';
import { PageHeader } from '@/ui/Page';
import { EmptyState, ErrorState, TableSkeleton } from '@/ui/States';
import { toast } from '@/ui/Toast';
import { UserCell } from '@/ui/UserCell';
import { tr } from '@/i18n';

type Action = 'DISMISS' | 'DELETE_CONTENT' | 'BAN_USER';

const STATUS_OPTIONS = [
  { value: 'PENDING', label: tr('Pending') },
  { value: 'REVIEWED', label: tr('Reviewed') },
  { value: 'ACTION_TAKEN', label: tr('Action taken') },
  { value: 'DISMISSED', label: tr('Dismissed') },
  { value: '', label: tr('All') },
];

const CATEGORY_OPTIONS = [
  { value: '', label: tr('All categories') },
  ...Object.entries(REPORT_CATEGORY_LABEL).map(([value, label]) => ({ value, label })),
];

const ACTION_COPY: Record<
  Action,
  { title: string; confirm: string; done: string; danger: boolean }
> = {
  DISMISS: {
    title: tr('Dismiss report'),
    confirm: tr('Dismiss'),
    done: tr('Report dismissed'),
    danger: false,
  },
  DELETE_CONTENT: {
    title: tr('Delete post'),
    confirm: tr('Delete post'),
    done: tr('Post deleted'),
    danger: true,
  },
  BAN_USER: {
    title: tr('Ban the author permanently'),
    confirm: tr('Ban'),
    done: tr('User banned'),
    danger: true,
  },
};

function ReportCard({
  report,
  onAction,
}: {
  report: AdminReportView;
  onAction: (action: Action) => void;
}) {
  const { can } = useAccess();
  const open = report.status === 'PENDING' || report.status === 'REVIEWED';
  return (
    <article className="card">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 text-xs text-muted">
        <Badge tone={report.category === 'SUICIDE_SELF_HARM' ? 'danger' : 'neutral'}>
          {REPORT_CATEGORY_LABEL[report.category] ?? report.category}
        </Badge>
        {!open && <Badge tone="ok">{REPORT_STATUS_LABEL[report.status]}</Badge>}
        <span>
          {tr('from @{{v0}} · {{v1}}', {
            v0: report.reporter.username,
            v1: formatRelative(report.createdAt),
          })}
        </span>
      </header>
      <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 px-4 py-3 md:grid-cols-[220px_1fr]">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-faint">{tr('Reported user')}</span>
          <UserCell user={report.reported} />
          {report.reported.isBanned && <Badge tone="danger">{tr('Banned')}</Badge>}
        </div>
        <div className="min-w-0">
          {report.post ? (
            <blockquote className="line-clamp-6 border-l-2 border-line-strong pl-3 text-[13px] leading-relaxed whitespace-pre-wrap text-ink">
              {report.post.content || <span className="text-faint">{tr('Post without text')}</span>}
            </blockquote>
          ) : report.messageId ? (
            <p className="text-[13px] text-muted">
              {tr(
                "Report about a chat message. The content is encrypted and isn't shown in the panel.",
              )}
            </p>
          ) : (
            <p className="text-[13px] text-muted">{tr('Report about a profile.')}</p>
          )}
          {report.details && (
            <p className="mt-2 text-xs text-muted">
              <span className="text-faint">{tr('Comment:')} </span>
              {report.details}
            </p>
          )}
          {report.resolutionNote && (
            <p className="mt-2 text-xs text-muted">
              <span className="text-faint">{tr('Decision:')} </span>
              {report.resolutionNote}
            </p>
          )}
        </div>
      </div>
      {open && can('report.resolve') && (
        <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-2.5">
          <Button size="sm" variant="ghost" onClick={() => onAction('DISMISS')}>
            {tr('Dismiss')}
          </Button>
          {report.post && can('post.delete.any') && (
            <Button size="sm" onClick={() => onAction('DELETE_CONTENT')}>
              {tr('Delete post')}
            </Button>
          )}
          {can('user.ban.permanent') && !report.reported.isBanned && (
            <Button size="sm" variant="danger" onClick={() => onAction('BAN_USER')}>
              {tr('Ban')}
            </Button>
          )}
        </footer>
      )}
    </article>
  );
}

export default function Reports() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? 'PENDING';
  const category = params.get('category') ?? '';
  const stepUp = useStepUp();
  const client = useQueryClient();
  const [target, setTarget] = useState<{ report: AdminReportView; action: Action } | null>(null);
  const [deleteContent, setDeleteContent] = useState(false);

  const list = useCursorList<AdminReportView>(['admin', 'reports'], '/admin/reports', {
    status: status || undefined,
    category: category || undefined,
  });

  const mutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: ModerationActionDto }) =>
      stepUp(() => api.post<AdminReportView>(`/admin/reports/${id}/action`, body)),
    onSuccess: (_, { body }) => {
      toast(ACTION_COPY[body.action].done);
      void client.invalidateQueries({ queryKey: ['admin', 'reports'] });
      void client.invalidateQueries({ queryKey: ['overview'] });
    },
  });

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value || key === 'status') next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const copy = target ? ACTION_COPY[target.action] : null;
  const order = params.get('order') ?? 'oldest';
  const needle = (params.get('q') ?? '').trim().toLowerCase();
  const items = list.items
    .filter(
      (r) =>
        !needle ||
        `${r.reported.username} ${r.reporter.username} ${r.details ?? ''} ${r.post?.content ?? ''}`
          .toLowerCase()
          .includes(needle),
    )
    .sort((a, b) => {
      if (order === 'reported') return a.reported.username.localeCompare(b.reported.username);
      const d = Date.parse(a.createdAt) - Date.parse(b.createdAt);
      return order === 'newest' ? -d : d;
    });
  const exportReports = () =>
    downloadXlsx('eternal-reports', [
      {
        name: tr('Reports'),
        header: [
          'ID',
          tr('Created'),
          tr('Status'),
          tr('Category'),
          tr('Reported user'),
          tr('Banned'),
          tr('Reported by'),
          tr('Description'),
          tr('Post'),
          tr('Decision'),
          tr('Reviewed'),
        ],
        rows: items.map((r) => [
          r.id,
          r.createdAt,
          REPORT_STATUS_LABEL[r.status] ?? r.status,
          REPORT_CATEGORY_LABEL[r.category] ?? r.category,
          `@${r.reported.username}`,
          r.reported.isBanned ? tr('yes') : tr('no'),
          `@${r.reporter.username}`,
          r.details,
          r.post?.content,
          r.resolutionNote,
          r.reviewedAt,
        ]),
      },
    ]);

  return (
    <>
      <PageHeader
        icon="reports"
        eyebrow={tr('Moderation')}
        title={tr('Reports')}
        description={tr('Oldest first. The decision and reason go to the audit log.')}
      />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-48">
          <SelectField
            label={tr('Status')}
            options={STATUS_OPTIONS}
            value={status}
            onChange={(e) => setFilter('status', e.target.value)}
          />
        </div>
        <div className="w-48">
          <SelectField
            label={tr('Category')}
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={(e) => setFilter('category', e.target.value)}
          />
        </div>
        <div className="w-48">
          <SelectField
            label={tr('Order')}
            options={[
              { value: 'oldest', label: tr('Oldest first') },
              { value: 'newest', label: tr('Newest first') },
              { value: 'reported', label: tr('By user') },
            ]}
            value={order}
            onChange={(e) => setFilter('order', e.target.value === 'oldest' ? '' : e.target.value)}
          />
        </div>
        <SearchInput
          label={tr('Search reports')}
          placeholder={tr('User or text')}
          value={params.get('q') ?? ''}
          onChange={(e) => setFilter('q', e.target.value)}
          className="w-64"
        />
        <div className="ml-auto flex gap-1">
          <Button size="sm" variant="ghost" onClick={exportReports} disabled={items.length === 0}>
            <Icon name="download" size={13} /> Excel
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => printPdf(tr('Reports'))}
            disabled={items.length === 0}
          >
            PDF
          </Button>
        </div>
      </div>
      {list.isSuccess && list.items.length > 0 && (
        <p className="mb-3 text-xs text-muted tabular-nums">
          {tr('Showing {{v0}} of {{v1}}', { v0: items.length, v1: list.items.length })}
          {list.hasNextPage ? tr(', more available') : ''}
        </p>
      )}
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {list.isPending && <TableSkeleton rows={4} />}
      {list.isSuccess && list.items.length === 0 && (
        <EmptyState title={status === 'PENDING' ? tr('Queue is empty') : tr('No reports')}>
          {status === 'PENDING' ? tr('New reports will appear here.') : tr('Try another filter.')}
        </EmptyState>
      )}
      <div className="flex flex-col gap-3">
        {items.map((report) => (
          <ReportCard
            key={report.id}
            report={report}
            onAction={(action) => {
              setDeleteContent(false);
              setTarget({ report, action });
            }}
          />
        ))}
      </div>
      {list.hasNextPage && (
        <div className="mt-4 flex justify-center">
          <Button
            variant="ghost"
            busy={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            {tr('Show more')}
          </Button>
        </div>
      )}
      <ReasonDialog
        open={target !== null}
        title={copy?.title ?? ''}
        description={target ? `@${target.report.reported.username}` : undefined}
        confirmLabel={copy?.confirm ?? ''}
        danger={copy?.danger}
        presets={target?.action !== 'DISMISS'}
        onClose={() => setTarget(null)}
        onConfirm={(reason) => {
          const { report, action } = target!;
          const body: ModerationActionDto =
            action === 'BAN_USER'
              ? { action, reason, deleteContent: deleteContent && Boolean(report.post) }
              : { action, note: reason };
          return mutation.mutateAsync({ id: report.id, body });
        }}
      >
        {target?.action === 'BAN_USER' && target.report.post && (
          <label className="flex items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              checked={deleteContent}
              onChange={(event) => setDeleteContent(event.target.checked)}
              className="h-4 w-4 accent-[var(--color-accent)]"
            />
            {tr('Also delete this post')}
          </label>
        )}
      </ReasonDialog>
    </>
  );
}
