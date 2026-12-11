import { lazy, Suspense } from 'react';
import { useMyPermissions } from '../model/useMyPermissions';
import type { ModerationMenuSectionProps } from './ModerationMenuSection';

const ModerationMenuSection = lazy(() => import('./ModerationMenuSection'));

export function ModerationMenuSlot(props: ModerationMenuSectionProps) {
  const { isStaff, can } = useMyPermissions();
  if (!isStaff && !can('user.restrict.post')) return null;
  return (
    <Suspense fallback={null}>
      <ModerationMenuSection {...props} />
    </Suspense>
  );
}
