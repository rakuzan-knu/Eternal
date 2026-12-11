import type { Permission } from '@social-network/shared-permissions';
import type { IconName } from '@/ui/Icon';
import { tr } from '@/i18n';

export interface NavItem {
  to: string;
  label: string;
  description: string;
  icon: IconName;
  permission: Permission;
  /** Also visible with any of these. */
  anyOf?: Permission[];
  group: string;
}

export const NAV: readonly NavItem[] = [
  {
    to: '/',
    label: tr('Overview'),
    description: tr('Platform pulse and queue'),
    icon: 'overview',
    permission: 'dashboard.read',
    group: tr('Work'),
  },
  {
    to: '/reports',
    label: tr('Reports'),
    description: tr('Moderation queue'),
    icon: 'reports',
    permission: 'report.read',
    group: tr('Work'),
  },
  {
    to: '/users',
    label: tr('Users'),
    description: tr('Search and account cards'),
    icon: 'users',
    permission: 'user.read',
    group: tr('Work'),
  },
  {
    to: '/restrictions',
    label: tr('Restrictions'),
    description: tr('Active restrictions and bans'),
    icon: 'restrictions',
    permission: 'user.read',
    group: tr('Work'),
  },
  {
    to: '/business',
    label: tr('Business'),
    description: tr('Growth, audience and revenue for investors'),
    icon: 'business',
    permission: 'business.read',
    group: tr('Analytics'),
  },
  {
    to: '/features',
    label: tr('Features'),
    description: tr('Kill switches for every feature'),
    icon: 'features',
    permission: 'flags.read',
    group: tr('Management'),
  },
  {
    to: '/announcements',
    label: tr('Announcements'),
    description: tr('Banners and maintenance'),
    icon: 'announcements',
    permission: 'announcement.write',
    group: tr('Management'),
  },
  {
    to: '/roles',
    label: tr('Roles'),
    description: tr('Team and access rights'),
    icon: 'roles',
    permission: 'roles.read',
    group: tr('Management'),
  },
  {
    to: '/audit',
    label: tr('Audit'),
    description: tr('Staff action log'),
    icon: 'audit',
    permission: 'audit.read',
    group: tr('Management'),
  },
  {
    to: '/security',
    label: tr('Security'),
    description: tr('Sign-in keys and verification'),
    icon: 'security',
    permission: 'moderation.panel',
    anyOf: ['security.read', 'business.read'],
    group: tr('Account'),
  },
];

export const NAV_GROUPS = [tr('Work'), tr('Analytics'), tr('Management'), tr('Account')] as const;
