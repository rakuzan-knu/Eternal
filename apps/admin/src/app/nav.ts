import type { Permission } from '@social-network/shared-permissions';

export interface NavItem {
  to: string;
  label: string;
  permission: Permission;
  group: 'Работа' | 'Управление' | 'Аккаунт';
}

export const NAV: readonly NavItem[] = [
  { to: '/', label: 'Обзор', permission: 'dashboard.read', group: 'Работа' },
  { to: '/reports', label: 'Жалобы', permission: 'report.read', group: 'Работа' },
  { to: '/users', label: 'Пользователи', permission: 'user.read', group: 'Работа' },
  { to: '/restrictions', label: 'Ограничения', permission: 'user.read', group: 'Работа' },
  { to: '/features', label: 'Фичи', permission: 'flags.read', group: 'Управление' },
  { to: '/announcements', label: 'Объявления', permission: 'announcement.write', group: 'Управление' },
  { to: '/roles', label: 'Роли', permission: 'roles.read', group: 'Управление' },
  { to: '/audit', label: 'Аудит', permission: 'audit.read', group: 'Управление' },
  { to: '/security', label: 'Безопасность', permission: 'moderation.panel', group: 'Аккаунт' },
];
