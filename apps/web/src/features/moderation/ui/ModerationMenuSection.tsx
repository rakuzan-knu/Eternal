import type React from 'react';
import { Ban, EyeOff, ShieldAlert, Trash2 } from 'lucide-react';
import type { ModerationContentType } from '@common/contracts';
import type { Permission } from '@social-network/shared-permissions';
import { RESTRICTION_PERMISSION } from '@social-network/shared-permissions';
import { useAuthStore } from '@/shared/model/useAuthStore';
import { useMyPermissions } from '../model/useMyPermissions';
import { useModerationDialogStore } from '../model/useModerationDialogStore';
import { CONTENT_NOUN } from '../model/labels';
import { l10n } from '@/shared/lib/i18n';

export type RenderMenuItem = (
  icon: React.ReactNode,
  label: string,
  onClick: () => void,
  variant?: 'default' | 'danger',
) => React.ReactNode;

export interface ModerationMenuSectionProps {
  type: ModerationContentType;
  id: string;
  authorId: string;
  authorUsername?: string | null;
  renderItem: RenderMenuItem;
}

const RESTRICT_PERMISSIONS = Object.values(RESTRICTION_PERMISSION);

const CONTENT_PERMISSIONS: Record<ModerationContentType, { hide: Permission; remove: Permission }> =
  {
    post: { hide: 'post.hide.any', remove: 'post.delete.any' },
    comment: { hide: 'comment.hide.any', remove: 'comment.delete.any' },
    reel: { hide: 'reel.hide.any', remove: 'reel.delete.any' },
  };

export default function ModerationMenuSection({
  type,
  id,
  authorId,
  authorUsername = null,
  renderItem,
}: ModerationMenuSectionProps) {
  const myId = useAuthStore((state) => state.userId);
  const { can } = useMyPermissions();
  const open = useModerationDialogStore((state) => state.open);
  if (!myId || myId === authorId) return null;

  const hide = can(CONTENT_PERMISSIONS[type].hide);
  const remove = can(CONTENT_PERMISSIONS[type].remove);
  const restrict = RESTRICT_PERMISSIONS.some((permission) => can(permission));
  const ban = can('user.ban.temp');
  if (!hide && !remove && !restrict && !ban) return null;

  const noun = CONTENT_NOUN[type];
  return (
    <div
      role="group"
      aria-label={l10n('Moderation')}
      className="mt-1 border-t border-black/10 pt-1 dark:border-white/10"
    >
      <p className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-300">
        {l10n('Moderation')}
      </p>
      {hide &&
        renderItem(<EyeOff size={16} />, `Hide ${noun} from everyone`, () =>
          open({ kind: 'content', type, id, operation: 'hide' }),
        )}
      {remove &&
        renderItem(
          <Trash2 size={16} className="text-red-600 dark:text-red-400" />,
          `Remove ${noun}`,
          () => open({ kind: 'content', type, id, operation: 'delete' }),
          'danger',
        )}
      {restrict &&
        renderItem(<ShieldAlert size={16} />, 'Restrict author…', () =>
          open({ kind: 'restrict', userId: authorId, username: authorUsername }),
        )}
      {ban &&
        renderItem(
          <Ban size={16} className="text-red-600 dark:text-red-400" />,
          'Suspend author…',
          () => open({ kind: 'ban', userId: authorId, username: authorUsername }),
          'danger',
        )}
    </div>
  );
}
