import { useQuery } from '@tanstack/react-query';
import { Info, TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';
import type { AnnouncementView } from '@common/contracts';
import { moderationApi } from '../api/moderationApi';

const ACTIVE_ANNOUNCEMENTS_KEY = ['announcements', 'active'] as const;
const DISMISSED_KEY = 'eternal:dismissed-announcements';

function readDismissed(): string[] {
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

const TONE_CLASS: Record<AnnouncementView['tone'], string> = {
  INFO: 'border-violet-400/25 bg-[#120f1f]/95 text-violet-50',
  WARNING: 'border-amber-400/25 bg-[#1a1408]/95 text-amber-50',
  CRITICAL: 'border-red-400/30 bg-[#1f0c0e]/95 text-red-50',
};

export default function AnnouncementBanner() {
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const { data } = useQuery({
    queryKey: ACTIVE_ANNOUNCEMENTS_KEY,
    queryFn: ({ signal }) => moderationApi.activeAnnouncements(signal),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });
  const visible = (data ?? []).filter(
    (item) =>
      item.kind === 'MAINTENANCE' || item.tone === 'CRITICAL' || !dismissed.includes(item.id),
  );
  if (visible.length === 0) return null;

  const dismiss = (id: string) => {
    const next = [...dismissed.filter((value) => value !== id), id].slice(-50);
    setDismissed(next);
    try {
      window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      return;
    }
  };

  return (
    <>
      {visible.map((item) => {
        const pinned = item.kind === 'MAINTENANCE' || item.tone === 'CRITICAL';
        const Icon = item.tone === 'INFO' ? Info : TriangleAlert;
        return (
          <section
            key={item.id}
            role={item.tone === 'CRITICAL' ? 'alert' : 'status'}
            className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-xl ${TONE_CLASS[item.tone]}`}
          >
            <Icon aria-hidden="true" size={18} className="mt-0.5 shrink-0 opacity-80" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">{item.title}</p>
              {item.body && <p className="mt-0.5 whitespace-pre-line opacity-85">{item.body}</p>}
            </div>
            {!pinned && (
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label={`Dismiss “${item.title}”`}
                className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full opacity-70 transition hover:bg-white/10 hover:opacity-100"
              >
                <X size={14} />
              </button>
            )}
          </section>
        );
      })}
    </>
  );
}
