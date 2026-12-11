import { useSyncExternalStore } from 'react';

interface ToastItem {
  id: number;
  tone: 'ok' | 'danger';
  text: string;
}

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function toast(text: string, tone: ToastItem['tone'] = 'ok'): void {
  const id = nextId++;
  items = [...items.slice(-3), { id, tone, text }];
  emit();
  window.setTimeout(() => {
    items = items.filter((item) => item.id !== id);
    emit();
  }, 4_000);
}

export function Toaster() {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => items,
  );
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-80 flex-col gap-2"
    >
      {current.map((item) => (
        <div
          key={item.id}
          role={item.tone === 'danger' ? 'alert' : 'status'}
          className={`rounded-xl border px-3.5 py-2.5 text-sm shadow-lg ${
            item.tone === 'danger'
              ? 'border-red-500/30 bg-[#1d1013] text-red-100'
              : 'border-line-strong bg-raised text-ink'
          }`}
        >
          {item.text}
        </div>
      ))}
    </div>
  );
}
