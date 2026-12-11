import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, X, Check } from 'lucide-react';
import type { NameplateDto } from '@social-network/shared-contracts';
import { useCurrentUser } from '@/entities/profile/model/useCurrentUser';
import { useNameplates } from '../model/useNameplates';
import { NameplatePreview } from './NameplatePreview';
import { l10n } from '@/shared/lib/i18n';

const focus =
  'cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--app-accent-color)]';
const price = (cents: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);

export function NameplateShopSection() {
  const { catalog, inventory, equip } = useNameplates();
  const { data: user } = useCurrentUser();
  const [params, setParams] = useSearchParams();
  const search = params.get('nameplate-search') ?? '';
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [selected, select] = useState<NameplateDto | null>(null);
  const owns = (id: string) => Boolean(inventory.data?.items.some((i) => i.nameplate.id === id));
  const items = (catalog.data ?? []).filter((item) =>
    `${item.name} ${item.slug}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const setSearch = (value: string) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value) next.set('nameplate-search', value);
        else next.delete('nameplate-search');
        return next;
      },
      { replace: true },
    );
  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{l10n('Nameplates')}</h1>
          <p className="mt-2 text-sm opacity-70">
            {l10n('Background for your name row in chats and user lists.')}
          </p>
          <p className="mt-2 text-sm opacity-60">{l10n('$1.99 per item · Sales closed for now')}</p>
        </div>
        <label className="flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2">
          <Search size={17} aria-hidden="true" />
          <input
            ref={input}
            aria-label={l10n('Search Nameplates')}
            placeholder={l10n('Find Nameplate')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-transparent outline-none w-40 text-sm"
          />
          {search && (
            <button
              type="button"
              aria-label={l10n('Clear Nameplate search')}
              className={focus + ' rounded p-1 hover:bg-white/10'}
              onClick={() => {
                setSearch('');
                input.current?.focus();
              }}
            >
              <X size={16} />
            </button>
          )}
        </label>
      </div>
      {catalog.isPending && <p role="status">{l10n('Loading Nameplates…')}</p>}
      {catalog.isError && (
        <div role="alert">
          <p>{l10n('Failed to load Nameplates.')}</p>
          <button className={focus + ' mt-3 underline'} onClick={() => void catalog.refetch()}>
            {l10n('Retry')}
          </button>
        </div>
      )}
      {inventory.isError && (
        <div role="alert" className="mb-4 text-sm">
          <p>{l10n('Failed to verify your collection.')}</p>
          <button className={focus + ' underline'} onClick={() => void inventory.refetch()}>
            {l10n('Retry loading collection')}
          </button>
        </div>
      )}
      {!catalog.isPending && !catalog.isError && !items.length && (
        <p role="status">{l10n('No Nameplates found.')}</p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-label={`Open ${item.name} Nameplate`}
            onClick={(event) => {
              opener.current = event.currentTarget;
              select(item);
              equip.reset();
            }}
            className={
              focus +
              ' rounded-2xl border border-white/15 bg-white/[.025] p-4 text-left hover:border-white/35 hover:bg-white/[.04] transition-colors'
            }
          >
            <NameplatePreview
              item={item}
              avatarUrl={user?.avatar}
              decoration={user?.activeDecoration}
              name={user?.displayName ?? user?.username}
            />
            <div className="flex items-center justify-between gap-2 mt-5">
              <h2 className="font-bold text-lg">{item.name}</h2>
              {inventory.data?.activeNameplateId === item.id ? (
                <Check size={18} aria-label={l10n('Equipped')} />
              ) : owns(item.id) ? (
                <span className="text-xs opacity-60">{l10n('Owned')}</span>
              ) : null}
            </div>
            <p className="font-semibold mt-5">{price(item.priceCents)}</p>
          </button>
        ))}
      </div>
      {selected && (
        <NameplateDialog
          opener={opener.current}
          item={selected}
          owned={owns(selected.id)}
          active={inventory.data?.activeNameplateId === selected.id}
          pending={equip.isPending}
          error={equip.isError}
          saved={equip.isSuccess}
          onClose={() => select(null)}
          onEquip={() =>
            equip.mutate(inventory.data?.activeNameplateId === selected.id ? null : selected.id)
          }
        />
      )}
    </>
  );
}

function NameplateDialog({
  opener,
  item,
  owned,
  active,
  pending,
  error,
  saved,
  onClose,
  onEquip,
}: {
  opener: HTMLButtonElement | null;
  item: NameplateDto;
  owned: boolean;
  active: boolean;
  pending: boolean;
  error: boolean;
  saved: boolean;
  onClose: () => void;
  onEquip: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { data: user } = useCurrentUser();
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => {
      node?.close();
      if (opener?.isConnected) opener.focus();
    };
  }, [opener]);
  return (
    <dialog
      ref={dialog}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="nameplate-title"
      className="m-auto w-[min(92vw,520px)] max-h-[90dvh] overflow-y-auto rounded-2xl border border-white/15 bg-[var(--app-bg-color)] text-[var(--app-text-primary)] p-0 backdrop:bg-black/70"
    >
      <div className="p-6 sm:p-7">
        <div className="flex justify-between items-center gap-4 mb-6">
          <h2 id="nameplate-title" className="text-2xl font-bold">
            {item.name}
          </h2>
          <button
            type="button"
            autoFocus
            aria-label={l10n('Close Nameplate')}
            onClick={onClose}
            className={focus + ' rounded-full p-2 hover:bg-white/10'}
          >
            <X size={20} />
          </button>
        </div>
        <NameplatePreview
          item={item}
          avatarUrl={user?.avatar}
          decoration={user?.activeDecoration}
          name={user?.displayName ?? user?.username}
        />
        <p className="mt-5 text-lg font-bold">{price(item.priceCents)}</p>
        <button
          type="button"
          disabled={!owned || pending}
          aria-busy={pending}
          onClick={onEquip}
          className={
            focus +
            ' w-full mt-5 py-3 rounded-xl font-semibold bg-[var(--app-accent-color)] text-white disabled:opacity-40 disabled:cursor-not-allowed'
          }
        >
          {pending
            ? 'Saving…'
            : owned
              ? active
                ? 'Unequip Nameplate'
                : 'Equip Nameplate'
              : 'Sales closed for now'}
        </button>
        <div className="min-h-6 mt-3 text-sm">
          {error ? (
            <p role="alert">{l10n('Failed to save. Please try again.')}</p>
          ) : saved ? (
            <p role="status">{active ? 'Nameplate equipped.' : 'Nameplate unequipped.'}</p>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
