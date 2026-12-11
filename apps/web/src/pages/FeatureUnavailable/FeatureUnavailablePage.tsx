import { CirclePause } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FEATURE_BY_KEY, type FeatureKey } from '@social-network/shared-features';
import { useFeatureEnabled, useFeatureMessage } from '@/shared/model/useFeatureSwitchesStore';
import { l10n } from '@/shared/lib/i18n';

interface FeatureUnavailablePageProps {
  feature: FeatureKey;
}

export default function FeatureUnavailablePage({ feature }: FeatureUnavailablePageProps) {
  const message = useFeatureMessage(feature);
  const feedEnabled = useFeatureEnabled('posts');
  const title = FEATURE_BY_KEY.get(feature)?.title.en ?? 'This feature';

  return (
    <section
      aria-labelledby="feature-unavailable-title"
      className="mx-auto flex w-full max-w-md flex-col items-center px-4 py-24 text-center"
    >
      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5">
        <CirclePause aria-hidden="true" className="h-6 w-6 text-violet-300" />
      </div>
      <p className="text-xs font-medium uppercase tracking-wider text-violet-300">
        {l10n('Temporarily paused')}
      </p>
      <h1 id="feature-unavailable-title" className="mt-1 text-xl font-semibold text-white">
        {title}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">
        {message ?? 'This part of Eternal is turned off for now. Everything else keeps working.'}
      </p>
      <Link
        to={feedEnabled ? '/' : '/profile'}
        className="mt-6 rounded-xl bg-violet-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-violet-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300"
      >
        {feedEnabled ? 'Back to feed' : 'Go to your profile'}
      </Link>
    </section>
  );
}
