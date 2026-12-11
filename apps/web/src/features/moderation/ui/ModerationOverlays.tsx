import { lazy, Suspense } from 'react';
import { useModerationDialogStore } from '../model/useModerationDialogStore';
import AnnouncementBanner from './AnnouncementBanner';
import RestrictionBanner from './RestrictionBanner';

const ModerationDialog = lazy(() => import('./ModerationDialog'));

export function ModerationOverlays() {
  const hasTarget = useModerationDialogStore((state) => state.target !== null);
  return (
    <>
      <div className="pointer-events-none fixed right-4 top-4 z-[60] flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-2 max-md:left-3 max-md:right-3 max-md:top-20 max-md:w-auto [&>*]:pointer-events-auto">
        <AnnouncementBanner />
        <RestrictionBanner />
      </div>
      {hasTarget && (
        <Suspense fallback={null}>
          <ModerationDialog />
        </Suspense>
      )}
    </>
  );
}
