// PrivacyTab.tsx
import { useState } from 'react';
import { useLanguageStore } from '@/shared/lib/language/languageStore';
import { ChevronRight, UserCheck, AlertTriangle } from 'lucide-react';
import { usePrivacy } from '../../model/usePrivacy';
import { useFollowRequestsCount } from '../../model/useFollowRequests';
import type { PrivacyDimension } from '../../model/privacyTypes';
import PrivateAccountToggle from './PrivateAccountToggle';
import NearbyRecommendationsToggle from './NearbyRecommendationsToggle';
import PrivacyDimensionRow from './PrivacyDimensionRow';
import PrivacySettingPanel from './PrivacySettingPanel';
import FollowRequestsPanel from './FollowRequestsPanel';
import { RequestDataPackageModal } from './RequestDataPackageModal';
import { l10n } from '@/shared/lib/i18n';

const DIMENSIONS: { dimension: PrivacyDimension; title: string }[] = [
  { dimension: 'LAST_SEEN', title: 'Last Seen' },
  { dimension: 'AVATAR', title: 'Profile Photo' },
  { dimension: 'BANNER', title: 'Profile Banner' },
  { dimension: 'BIO', title: 'About' },
  { dimension: 'BIRTHDAY', title: 'Birthday' },
  { dimension: 'MESSAGES', title: 'Messages' },
  { dimension: 'CALLS', title: 'Calls' },
  { dimension: 'VOICE_MESSAGES', title: 'Voice Messages' },
  { dimension: 'FORWARD_LINK', title: 'Forwarding Messages' },
  { dimension: 'GROUP_INVITES', title: 'Group Invites' },
];

export default function PrivacyTab() {
  const isUkrainian = useLanguageStore((state) => state.currentLanguage === 'Українська');
  const { data: privacy, isLoading, isError, error } = usePrivacy();
  const { data: pendingCount = 0 } = useFollowRequestsCount();

  const [openDimension, setOpenDimension] = useState<{
    dimension: PrivacyDimension;
    title: string;
  } | null>(null);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [isDataModalOpen, setIsDataModalOpen] = useState(false);

  const isPrivate = privacy?.isPrivate ?? false;

  return (
    <div className="animate-fadeIn flex flex-col gap-6">
      <PrivateAccountToggle />
      <NearbyRecommendationsToggle />

      {isError && (
        <div className="flex items-start gap-3 px-4 py-3.5 rounded-2xl border border-red-500/20 bg-red-500/[0.06]">
          <AlertTriangle size={17} className="text-red-400 flex-shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-red-300">
              {l10n('Failed to load privacy settings')}
            </p>
            <p className="mt-0.5 text-xs text-red-400/70 break-all">
              {(error as Error)?.message ?? 'Unknown error'}
            </p>
          </div>
        </div>
      )}

      {isPrivate && (
        <button
          type="button"
          onClick={() => setRequestsOpen(true)}
          className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.04] hover:bg-black/[0.04] dark:hover:bg-white/[0.07] transition-colors group cursor-pointer"
        >
          <span className="w-9 h-9 flex items-center justify-center rounded-full bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-950 dark:text-white">
            <UserCheck size={17} />
          </span>
          <span className="flex-1 text-left text-sm font-medium text-gray-950 dark:text-white">
            {l10n('Follow Requests')}
          </span>
          {pendingCount > 0 && (
            <span className="flex-shrink-0 min-w-[22px] h-[22px] px-1.5 flex items-center justify-center rounded-full bg-gray-950 text-white dark:bg-white dark:text-black text-xs font-bold animate-popIn">
              {pendingCount > 99 ? '99+' : pendingCount}
            </span>
          )}
          <ChevronRight
            size={17}
            className="text-gray-400 dark:text-gray-600 group-hover:text-gray-950 dark:group-hover:text-gray-300 transition-colors flex-shrink-0"
          />
        </button>
      )}

      <section>
        <h3 className="px-1 mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {l10n('Who can see you and contact you')}
        </h3>
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.02] overflow-hidden">
          {DIMENSIONS.map((d, i) => (
            <PrivacyDimensionRow
              key={d.dimension}
              dimension={d.dimension}
              title={d.title}
              privacy={privacy}
              isLoading={isLoading}
              onClick={() => setOpenDimension(d)}
              last={i === DIMENSIONS.length - 1}
            />
          ))}
        </div>
      </section>

      {/* Request Data Package Section */}
      <section className="p-4 rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.03] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-0.5">
          <p className="text-sm font-bold text-gray-950 dark:text-white">
            {isUkrainian ? 'Завантажити свої дані' : 'Download your data'}
          </p>
          <p className="text-xs text-gray-600 dark:text-gray-400">
            {isUkrainian
              ? 'Незашифрований JSON з обраними даними; склад і винятки зазначені перед завантаженням.'
              : 'Unencrypted JSON with selected records; included data and exclusions are shown before download.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsDataModalOpen(true)}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-gray-950 text-white hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-white/90 shadow-sm transition-all shrink-0 cursor-pointer"
        >
          {isUkrainian ? 'Завантажити дані' : 'Download data'}
        </button>
      </section>

      {openDimension && (
        <PrivacySettingPanel
          dimension={openDimension.dimension}
          title={openDimension.title}
          onClose={() => setOpenDimension(null)}
        />
      )}
      {requestsOpen && <FollowRequestsPanel onClose={() => setRequestsOpen(false)} />}
      <RequestDataPackageModal isOpen={isDataModalOpen} onClose={() => setIsDataModalOpen(false)} />
    </div>
  );
}
