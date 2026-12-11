import { useQuery } from '@tanstack/react-query';
import type { AdminOverviewView, StepUpStatusView } from '@social-network/shared-contracts';
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { signOut } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/labels';
import { useSession } from '@/lib/session';
import { STEP_UP_KEY } from '@/lib/stepUp';
import { Backdrop, LogoMark, Wordmark } from '@/ui/Brand';
import { Icon } from '@/ui/Icon';
import { TableSkeleton } from '@/ui/States';
import { NAV, NAV_GROUPS, type NavItem } from './nav';
import { locale, tr } from '@/i18n';

const COLLAPSE_KEY = 'eternal-admin.sidebar';
const HIDDEN_KEY = 'eternal-admin.sidebar-hidden';
const WIDTH_KEY = 'eternal-admin.sidebar-width';
const MIN_W = 200;
const MAX_W = 420;
const clampWidth = (w: number) => Math.round(Math.min(MAX_W, Math.max(MIN_W, w)));
function readStore(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStore(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function StepUpIndicator() {
  const { data } = useQuery({
    queryKey: STEP_UP_KEY,
    queryFn: ({ signal }) => api.get<StepUpStatusView>('/auth/step-up', undefined, signal),
    refetchInterval: 60_000,
  });
  const until = data?.verifiedUntil ? Date.parse(data.verifiedUntil) : 0;
  const active = until > Date.now();
  return (
    <NavLink
      to="/security"
      title={active ? tr('Sensitive actions verified') : tr('Identity verification is not active')}
      className="hidden items-center gap-2 text-xs text-muted hover:text-ink sm:flex"
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-emerald-400' : 'bg-faint'}`}
      />
      {active
        ? tr('Verified until {{v0}}', {
            v0: new Date(until).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
          })
        : tr('Not verified')}
    </NavLink>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span
      className="hidden items-center gap-1.5 text-xs text-faint tabular-nums md:flex"
      title="UTC"
    >
      {now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
    </span>
  );
}

function initials(name: string | undefined): string {
  if (!name) return '·';
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** Ctrl/⌘+K palette: jump to any section or search a user. */
function CommandPalette({
  items,
  open,
  onClose,
}: {
  items: NavItem[];
  open: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  const { can } = useAccess();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      setQuery('');
      setCursor(0);
      el.showModal();
    } else if (!open && el.open) el.close();
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sections = items
      .filter((item) => !q || `${item.label} ${item.description}`.toLowerCase().includes(q))
      .map((item) => ({
        key: item.to,
        icon: item.icon,
        title: item.label,
        hint: item.description,
        go: item.to,
      }));
    const extra =
      q && can('user.read')
        ? [
            {
              key: 'user-search',
              icon: 'search' as const,
              title: tr('Find user “{{v0}}”', { v0: query.trim() }),
              hint: tr('Search by name, email or id'),
              go: `/users?q=${encodeURIComponent(query.trim())}`,
            },
          ]
        : [];
    return [...extra, ...sections];
  }, [items, query, can]);

  const run = (index: number) => {
    const target = results[index];
    if (!target) return;
    onClose();
    void navigate(target.go);
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && onClose()}
      aria-label={tr('Quick jump')}
      className="mx-auto mt-[12vh] w-[min(94vw,600px)] overflow-hidden rounded-2xl border border-white/10 bg-surface/95 p-0 text-ink shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Icon name="search" size={18} className="text-faint" />
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setCursor(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setCursor((c) => Math.min(results.length - 1, c + 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setCursor((c) => Math.max(0, c - 1));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              run(cursor);
            }
          }}
          placeholder={tr('Section, action or user…')}
          aria-label={tr('What to find')}
          className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint"
        />
        <kbd className="rounded-md border border-line px-1.5 py-0.5 text-[10px] text-faint">
          Esc
        </kbd>
      </div>
      <ul role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
        {results.length === 0 && (
          <li className="px-3 py-6 text-center text-sm text-muted">{tr('Nothing found')}</li>
        )}
        {results.map((result, index) => (
          <li key={result.key} role="option" aria-selected={index === cursor}>
            <button
              type="button"
              onPointerMove={() => setCursor(index)}
              onClick={() => run(index)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${
                index === cursor ? 'bg-violet-500/15 text-ink' : 'text-muted'
              }`}
            >
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/5">
                <Icon name={result.icon} size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{result.title}</span>
                <span className="block truncate text-xs text-faint">{result.hint}</span>
              </span>
              {index === cursor && <Icon name="chevron" size={14} className="text-faint" />}
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-4 border-t border-line px-4 py-2 text-[11px] text-faint">
        <span>{tr('↑↓ select')}</span>
        <span>{tr('Enter open')}</span>
        <span>{tr('Esc close')}</span>
      </div>
    </dialog>
  );
}

export function Layout() {
  const { user } = useSession();
  const { can, me } = useAccess();
  const location = useLocation();
  const visible = NAV.filter((item) => can(item.permission) || !!item.anyOf?.some(can));
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const overview = useQuery({
    queryKey: ['overview', 30],
    queryFn: ({ signal }) => api.get<AdminOverviewView>('/admin/overview', { days: 30 }, signal),
    enabled: can('dashboard.read'),
    refetchInterval: 60_000,
  });
  const counters: Record<string, number | undefined> = {
    '/reports': overview.data?.queue.pendingReports,
    '/features': overview.data?.disabledFeatures.length,
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [hidden, setHidden] = useState(() => readStore(HIDDEN_KEY) === '1');
  const [width, setWidth] = useState(() => clampWidth(Number(readStore(WIDTH_KEY)) || 260));
  const [dragging, setDragging] = useState(false);
  const toggleHidden = () =>
    setHidden((value) => {
      writeStore(HIDDEN_KEY, value ? '0' : '1');
      return !value;
    });
  const commitWidth = (next: number) => {
    const w = clampWidth(next);
    setWidth(w);
    writeStore(WIDTH_KEY, String(w));
  };
  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startW = collapsed ? 76 : width;
    setDragging(true);
    const move = (e: PointerEvent) => {
      const next = startW + e.clientX - startX;
      if (next < 140) {
        if (!collapsed) setCollapsedValue(true);
      } else {
        if (collapsed) setCollapsedValue(false);
        commitWidth(next);
      }
    };
    const up = () => {
      setDragging(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const setCollapsedValue = (value: boolean) => {
    writeStore(COLLAPSE_KEY, value ? '1' : '0');
    setCollapsed(value);
  };
  const onResizeKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 40 : 16;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (!collapsed && width - step < 200) setCollapsedValue(true);
      else commitWidth(width - step);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (collapsed) setCollapsedValue(false);
      else commitWidth(width + step);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setCollapsedValue(true);
    } else if (event.key === 'End') {
      event.preventDefault();
      setCollapsedValue(false);
      commitWidth(MAX_W);
    }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (window.matchMedia('(min-width: 768px)').matches) toggleHidden();
        else setMobileOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const railWidth = hidden ? 0 : collapsed ? 76 : width;

  useEffect(() => setMobileOpen(false), [location.pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const onEsc = (e: KeyboardEvent) => e.key === 'Escape' && setMobileOpen(false);
    window.addEventListener('keydown', onEsc);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onEsc);
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !value;
    });
  };

  const current = visible.find((item) =>
    item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to),
  );
  const name = user?.displayName ?? user?.username;

  return (
    <div className="relative min-h-dvh">
      <Backdrop subtle />
      <div
        className={`shell relative z-10 grid min-h-dvh grid-cols-1 ${dragging ? 'select-none' : 'transition-[grid-template-columns] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]'}`}
        style={{ '--rail': `${railWidth}px` } as CSSProperties}
      >
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-white/[0.06] bg-[#0a0a11]/85 backdrop-blur-xl transition-transform max-w-[86vw] pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-dvh md:w-auto md:max-w-none md:translate-x-0 ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          } ${hidden ? 'md:hidden' : ''}`}
          aria-label={tr('Sidebar')}
        >
          <div
            className={`flex h-16 items-center px-3 ${collapsed ? 'justify-center' : 'justify-between pl-4'}`}
          >
            {collapsed ? (
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label={tr('Expand menu')}
                title={tr('Expand menu')}
                className="group relative hidden h-10 w-10 place-items-center rounded-lg hover:bg-white/5 md:grid"
              >
                <span className="transition-opacity group-hover:opacity-0 group-focus-visible:opacity-0">
                  <LogoMark size={32} />
                </span>
                <Icon
                  name="sidebar"
                  size={18}
                  className="absolute text-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                />
              </button>
            ) : (
              <Wordmark />
            )}
            {collapsed && (
              <span className="md:hidden">
                <LogoMark size={32} />
              </span>
            )}
            {!collapsed && (
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label={tr('Collapse menu')}
                title={tr('Collapse menu')}
                className="hidden h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-white/5 hover:text-ink md:grid"
              >
                <Icon name="sidebar" size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label={tr('Close menu')}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-white/5 md:hidden"
            >
              <Icon name="close" size={16} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className={`mx-3 mb-3 flex h-9 items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-2.5 text-xs text-faint hover:border-white/15 hover:text-muted ${
              collapsed ? 'justify-center' : ''
            }`}
            aria-label={tr('Quick jump (Ctrl+K)')}
          >
            <Icon name="search" size={15} />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">{tr('Search and jump')}</span>
                <kbd className="rounded border border-white/10 px-1 text-[10px]">Ctrl K</kbd>
              </>
            )}
          </button>

          <nav
            aria-label={tr('Sections')}
            className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 pb-3"
          >
            {NAV_GROUPS.map((group) => {
              const items = visible.filter((item) => item.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group} className="flex flex-col gap-0.5">
                  {!collapsed && (
                    <p className="px-2.5 pb-1.5 text-[11px] font-medium text-faint">{group}</p>
                  )}
                  {items.map((item) => {
                    const count = counters[item.to];
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          `group relative flex h-9 items-center gap-3 rounded-xl px-2.5 text-[13px] transition-all ${
                            collapsed ? 'justify-center' : ''
                          } ${
                            isActive
                              ? 'bg-white/[0.06] font-medium text-ink'
                              : 'text-muted hover:bg-white/[0.04] hover:text-ink'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <Icon
                              name={item.icon}
                              size={17}
                              className={
                                isActive ? 'text-ink' : 'text-faint group-hover:text-muted'
                              }
                            />
                            {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                            {!!count && (
                              <span
                                className={`rounded-full px-1.5 text-[10px] leading-4 font-semibold tabular-nums ${
                                  collapsed ? 'absolute top-0.5 right-0.5' : ''
                                } ${item.to === '/reports' ? 'bg-amber-400 text-black' : 'bg-white/10 text-muted'}`}
                              >
                                {count > 99 ? '99+' : count}
                              </span>
                            )}
                          </>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          <div className="border-t border-white/[0.06] p-3">
            <div
              className={`flex items-center gap-3 rounded-xl p-1.5 ${collapsed ? 'justify-center' : ''}`}
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-xs font-semibold text-ink">
                {initials(name)}
              </span>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium">{name}</p>
                  <p className="truncate text-[11px] text-faint">
                    {me ? ROLE_LABEL[me.role] : '…'}
                  </p>
                </div>
              )}
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => void signOut()}
                  aria-label={tr('Sign out')}
                  title={tr('Sign out')}
                  className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-white/5 hover:text-red-300"
                >
                  <Icon name="logout" size={16} />
                </button>
              )}
            </div>
          </div>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={tr('Sidebar width')}
            aria-valuemin={76}
            aria-valuemax={MAX_W}
            aria-valuenow={collapsed ? 76 : width}
            tabIndex={0}
            onPointerDown={startResize}
            onDoubleClick={() => {
              setCollapsedValue(false);
              commitWidth(260);
            }}
            onKeyDown={onResizeKey}
            title={tr('Drag to resize. Double-click: default')}
            className={`group absolute inset-y-0 -right-1.5 hidden w-3 cursor-col-resize touch-none outline-none md:block`}
          >
            <span
              className={`absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors duration-150 group-hover:bg-violet-400/70 group-focus-visible:bg-violet-400 ${dragging ? 'bg-violet-400' : 'bg-transparent'}`}
            />
          </div>
        </aside>
        {mobileOpen && (
          <button
            type="button"
            aria-label={tr('Close menu')}
            className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm md:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <div className="min-w-0 md:col-start-2">
          <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-white/[0.05] bg-canvas/60 px-4 backdrop-blur-xl md:px-8">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={tr('Open menu')}
              className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-white/5 md:hidden"
            >
              <Icon name="menu" size={18} />
            </button>
            <button
              type="button"
              onClick={toggleHidden}
              aria-label={tr('Show sidebar')}
              title={tr('Show sidebar (Ctrl+Shift+S)')}
              className={`${hidden ? 'md:grid' : ''} hidden h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-white/5 hover:text-ink`}
            >
              <Icon name="sidebar" size={18} />
            </button>
            <nav
              aria-label={tr('Breadcrumbs')}
              className="flex min-w-0 items-center gap-1.5 text-sm"
            >
              <span className="text-faint">Eternal</span>
              <Icon name="chevron" size={13} className="text-faint" />
              <span className="truncate font-medium text-ink">
                {current?.label ?? tr('Section')}
              </span>
              {current && location.pathname !== current.to && current.to !== '/' && (
                <>
                  <Icon name="chevron" size={13} className="text-faint" />
                  <span className="truncate text-muted">{tr('Details')}</span>
                </>
              )}
            </nav>
            <div className="ml-auto flex items-center gap-3">
              <Clock />
              {can('moderation.panel') && <StepUpIndicator />}
            </div>
          </header>
          <main className="px-4 py-7 md:px-8">
            <div key={location.pathname} className="mx-auto max-w-[1280px] animate-fade-up">
              <Suspense fallback={<TableSkeleton />}>
                <Outlet />
              </Suspense>
            </div>
          </main>
        </div>
      </div>
      <CommandPalette items={visible} open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
