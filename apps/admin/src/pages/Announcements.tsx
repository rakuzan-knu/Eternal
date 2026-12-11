import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AnnouncementDto, AnnouncementView } from '@social-network/shared-contracts';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/features/ConfirmDialog';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Badge, type Tone } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { InputField, SelectField, TextareaField } from '@/ui/Field';
import { PageHeader } from '@/ui/Page';
import { EmptyState, ErrorState, TableSkeleton, errorText } from '@/ui/States';
import { toast } from '@/ui/Toast';

const KEY = ['admin', 'announcements'] as const;
const TONE: Record<AnnouncementView['tone'], { label: string; tone: Tone }> = {
  INFO: { label: 'Информация', tone: 'accent' },
  WARNING: { label: 'Предупреждение', tone: 'warn' },
  CRITICAL: { label: 'Важно', tone: 'danger' },
};
const KIND = { BANNER: 'Баннер', MAINTENANCE: 'Техработы' };

/** `datetime-local` value ↔ ISO in the moderator's own timezone. */
const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocal = (value: string) => (value ? new Date(value).toISOString() : null);

type Draft = AnnouncementDto & { id?: string };

const EMPTY: Draft = { kind: 'BANNER', tone: 'INFO', title: '', body: '', isActive: false, startsAt: null, endsAt: null };

function status(item: AnnouncementView): { label: string; tone: Tone } {
  const now = Date.now();
  if (!item.isActive) return { label: 'Черновик', tone: 'neutral' };
  if (item.startsAt && Date.parse(item.startsAt) > now) return { label: 'Запланировано', tone: 'accent' };
  if (item.endsAt && Date.parse(item.endsAt) < now) return { label: 'Завершено', tone: 'neutral' };
  return { label: 'Показывается', tone: 'ok' };
}

function Editor({ draft, onClose }: { draft: Draft | null; onClose: () => void }) {
  const client = useQueryClient();
  const [value, setValue] = useState<Draft>(draft ?? EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [lastDraft, setLastDraft] = useState(draft);
  if (draft !== lastDraft) {
    setLastDraft(draft);
    setValue(draft ?? EMPTY);
    setError(null);
  }
  const save = useMutation({
    mutationFn: ({ id, ...dto }: Draft) =>
      id ? api.put<AnnouncementView>(`/admin/announcements/${id}`, dto) : api.post<AnnouncementView>('/admin/announcements', dto),
    onSuccess: () => {
      toast('Объявление сохранено');
      void client.invalidateQueries({ queryKey: KEY });
      onClose();
    },
    onError: (err) => setError(errorText(err)),
  });
  const set = <K extends keyof Draft>(key: K, next: Draft[K]) => setValue((v) => ({ ...v, [key]: next }));
  const rangeInvalid = Boolean(value.startsAt && value.endsAt && value.startsAt >= value.endsAt);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!value.title.trim() || !value.body.trim() || rangeInvalid) return;
    save.mutate(value);
  };
  return (
    <Dialog open={draft !== null} width="lg" title={value.id ? 'Объявление' : 'Новое объявление'} onClose={() => !save.isPending && onClose()}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Тип" value={value.kind} onChange={(e) => set('kind', e.target.value as Draft['kind'])} options={Object.entries(KIND).map(([v, label]) => ({ value: v, label }))} />
          <SelectField label="Тон" value={value.tone} onChange={(e) => set('tone', e.target.value as Draft['tone'])} options={Object.entries(TONE).map(([v, t]) => ({ value: v, label: t.label }))} />
        </div>
        <InputField label="Заголовок" maxLength={120} value={value.title} onChange={(e) => set('title', e.target.value)} required />
        <TextareaField label="Текст" hint="Показывается как обычный текст, переносы строк сохраняются." rows={5} maxLength={4000} value={value.body} onChange={(e) => set('body', e.target.value)} required />
        <div className="grid gap-3 sm:grid-cols-2">
          <InputField label="Начало показа" type="datetime-local" hint="Пусто — сразу" value={toLocal(value.startsAt ?? null)} onChange={(e) => set('startsAt', fromLocal(e.target.value))} />
          <InputField
            label="Конец показа"
            type="datetime-local"
            hint="Пусто — пока не выключите"
            value={toLocal(value.endsAt ?? null)}
            onChange={(e) => set('endsAt', fromLocal(e.target.value))}
            error={rangeInvalid ? 'Конец должен быть позже начала' : null}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={value.isActive} onChange={(e) => set('isActive', e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
          Опубликовать
        </label>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button onClick={onClose} disabled={save.isPending}>
            Отмена
          </Button>
          <Button type="submit" variant="primary" busy={save.isPending} disabled={!value.title.trim() || !value.body.trim() || rangeInvalid}>
            Сохранить
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Announcements() {
  const client = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<AnnouncementView | null>(null);
  const query = useQuery({ queryKey: KEY, queryFn: ({ signal }) => api.get<AnnouncementView[]>('/admin/announcements', undefined, signal) });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/announcements/${id}`),
    onSuccess: () => {
      toast('Объявление удалено');
      void client.invalidateQueries({ queryKey: KEY });
    },
  });

  return (
    <>
      <PageHeader
        icon="announcements"
        eyebrow="Управление"
        title="Объявления"
        description="Баннер над лентой у всех пользователей. «Техработы» показываются и на страницах, которые выключены."
        actions={
          <Button variant="primary" onClick={() => setDraft({ ...EMPTY })}>
            Новое объявление
          </Button>
        }
      />
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.isPending && <TableSkeleton rows={3} />}
      {query.isSuccess && query.data.length === 0 && <EmptyState title="Объявлений нет">Создайте первое, если нужно предупредить пользователей.</EmptyState>}
      <ul className="flex flex-col gap-3">
        {(query.data ?? []).map((item) => {
          const state = status(item);
          return (
            <li key={item.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={state.tone}>{state.label}</Badge>
                    <Badge tone={TONE[item.tone].tone}>{TONE[item.tone].label}</Badge>
                    <Badge>{KIND[item.kind]}</Badge>
                  </div>
                  <h2 className="mt-2 font-medium">{item.title}</h2>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{item.body}</p>
                  <p className="mt-2 text-xs text-faint">
                    {item.startsAt ? `с ${formatDateTime(item.startsAt)}` : 'сразу'}
                    {item.endsAt ? ` до ${formatDateTime(item.endsAt)}` : ''}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" onClick={() =>
                      setDraft({
                        id: item.id,
                        kind: item.kind,
                        tone: item.tone,
                        title: item.title,
                        body: item.body,
                        isActive: item.isActive,
                        startsAt: item.startsAt,
                        endsAt: item.endsAt,
                      })
                    }>
                    Изменить
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setRemoving(item)}>
                    Удалить
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <Editor draft={draft} onClose={() => setDraft(null)} />
      <ConfirmDialog
        open={removing !== null}
        danger
        title="Удалить объявление?"
        description={removing?.title}
        confirmLabel="Удалить"
        onClose={() => setRemoving(null)}
        onConfirm={() => remove.mutateAsync(removing!.id)}
      />
    </>
  );
}
