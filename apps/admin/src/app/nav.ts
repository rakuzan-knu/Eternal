import type { Permission } from '@social-network/shared-permissions';
import type { IconName } from '@/ui/Icon';

export interface NavItem {
  to: string;
  label: string;
  description: string;
  icon: IconName;
  permission: Permission;
  /** Also visible with any of these. */
  anyOf?: Permission[];
  group: 'Работа' | 'Аналитика' | 'Управление' | 'Аккаунт';
}

export const NAV: readonly NavItem[] = [
  {
    to: '/',
    label: 'Обзор',
    description: 'Пульс платформы и очередь',
    icon: 'overview',
    permission: 'dashboard.read',
    group: 'Работа',
  },
  {
    to: '/reports',
    label: 'Жалобы',
    description: 'Очередь модерации',
    icon: 'reports',
    permission: 'report.read',
    group: 'Работа',
  },
  {
    to: '/users',
    label: 'Пользователи',
    description: 'Поиск и карточки аккаунтов',
    icon: 'users',
    permission: 'user.read',
    group: 'Работа',
  },
  {
    to: '/restrictions',
    label: 'Ограничения',
    description: 'Активные запреты и баны',
    icon: 'restrictions',
    permission: 'user.read',
    group: 'Работа',
  },
  {
    to: '/business',
    label: 'Бизнес',
    description: 'Рост, аудитория и выручка для инвесторов',
    icon: 'business',
    permission: 'business.read',
    group: 'Аналитика',
  },
  {
    to: '/features',
    label: 'Фичи',
    description: 'Рубильники всех функций',
    icon: 'features',
    permission: 'flags.read',
    group: 'Управление',
  },
  {
    to: '/announcements',
    label: 'Объявления',
    description: 'Баннеры и техработы',
    icon: 'announcements',
    permission: 'announcement.write',
    group: 'Управление',
  },
  {
    to: '/roles',
    label: 'Роли',
    description: 'Команда и права доступа',
    icon: 'roles',
    permission: 'roles.read',
    group: 'Управление',
  },
  {
    to: '/audit',
    label: 'Аудит',
    description: 'Журнал действий персонала',
    icon: 'audit',
    permission: 'audit.read',
    group: 'Управление',
  },
  {
    to: '/security',
    label: 'Безопасность',
    description: 'Ключи входа и подтверждение',
    icon: 'security',
    permission: 'moderation.panel',
    anyOf: ['security.read', 'business.read'],
    group: 'Аккаунт',
  },
];

export const NAV_GROUPS = ['Работа', 'Аналитика', 'Управление', 'Аккаунт'] as const;
