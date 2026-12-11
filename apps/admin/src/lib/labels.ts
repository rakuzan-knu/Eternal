import type {
  RestrictionDuration,
  RestrictionType,
  RoleOrUser,
} from '@social-network/shared-permissions';

export const ROLE_LABEL: Record<RoleOrUser | 'community_moderator', string> = {
  user: 'Пользователь',
  investor: 'Инвестор',
  junior_moderator: 'Младший модератор',
  moderator: 'Модератор',
  security: 'Специалист по безопасности',
  admin: 'Администратор',
  owner: 'Владелец',
  community_moderator: 'Модератор сообщества',
};

export const RESTRICTION_LABEL: Record<RestrictionType, string> = {
  POST: 'Посты',
  COMMENT: 'Комментарии',
  MESSAGE: 'Личные сообщения',
  REEL: 'Рилсы',
  STORY: 'Истории',
  COMMUNITY_CREATE: 'Создание сообществ',
};

export const DURATION_LABEL: Record<RestrictionDuration, string> = {
  '1h': '1 час',
  '24h': '1 день',
  '7d': '1 неделя',
  '30d': '1 месяц',
  permanent: 'Бессрочно',
};

export const REPORT_STATUS_LABEL: Record<string, string> = {
  PENDING: 'Ожидает',
  REVIEWED: 'Просмотрена',
  DISMISSED: 'Отклонена',
  ACTION_TAKEN: 'Приняты меры',
};

export const REASON_PRESETS = [
  'Спам или мошенничество',
  'Травля и оскорбления',
  'Язык вражды',
  'Сексуальный контент',
  'Насилие или угрозы',
  'Дезинформация',
] as const;

export const REPORT_CATEGORY_LABEL: Record<string, string> = {
  SPAM: 'Спам',
  SUICIDE_SELF_HARM: 'Самоповреждение',
  IMPERSONATION: 'Выдаёт себя за другого',
  VIOLENCE_DANGEROUS_ORGS: 'Насилие',
  NUDITY_SEXUAL: 'Сексуальный контент',
  RESTRICTED_GOODS: 'Запрещённые товары',
  FRAUD: 'Мошенничество',
  OTHER: 'Другое',
};

/** Human names for every permission, grouped the way an admin thinks about them. */
export const PERMISSION_GROUPS: Array<{ title: string; items: Array<[string, string]> }> = [
  {
    title: 'Модерация контента',
    items: [
      ['moderation.panel', 'Вход в панель модерации'],
      ['post.hide.any', 'Скрывать посты'],
      ['post.delete.any', 'Удалять посты'],
      ['post.restore.any', 'Восстанавливать посты'],
      ['comment.hide.any', 'Скрывать комментарии'],
      ['comment.delete.any', 'Удалять комментарии'],
      ['comment.restore.any', 'Восстанавливать комментарии'],
      ['reel.hide.any', 'Скрывать рилсы'],
      ['reel.delete.any', 'Удалять рилсы'],
      ['reel.restore.any', 'Восстанавливать рилсы'],
      ['story.delete.any', 'Удалять истории'],
      ['community.message.delete', 'Удалять сообщения в сообществах'],
      ['community.member.restrict', 'Ограничивать участников сообществ'],
    ],
  },
  {
    title: 'Жалобы',
    items: [
      ['report.read', 'Видеть жалобы'],
      ['report.resolve', 'Решать жалобы'],
    ],
  },
  {
    title: 'Пользователи',
    items: [
      ['user.read', 'Видеть пользователей'],
      ['user.read.private', 'Видеть email, сессии и IP'],
      ['user.note.write', 'Писать заметки о пользователе'],
      ['user.restrict.post', 'Запрещать посты'],
      ['user.restrict.comment', 'Запрещать комментарии'],
      ['user.restrict.message', 'Запрещать личные сообщения'],
      ['user.restrict.reel', 'Запрещать рилсы'],
      ['user.restrict.story', 'Запрещать истории'],
      ['user.restrict.community', 'Запрещать создание сообществ'],
      ['user.restrict.revoke', 'Снимать ограничения'],
      ['user.ban.temp', 'Временный бан'],
      ['user.ban.permanent', 'Бан навсегда'],
      ['user.unban', 'Разбан'],
    ],
  },
  {
    title: 'Платформа',
    items: [
      ['dashboard.read', 'Обзор и статистика'],
      ['business.read', 'Бизнес-метрики и выручка'],
      ['flags.read', 'Видеть фичи'],
      ['flags.write', 'Включать и выключать фичи'],
      ['announcement.write', 'Объявления'],
    ],
  },
  {
    title: 'Доступ и безопасность',
    items: [
      ['roles.read', 'Видеть роли'],
      ['roles.grant', 'Выдавать и снимать роли'],
      ['audit.read', 'Журнал аудита'],
      ['audit.export', 'Выгрузка журнала'],
      ['security.read', 'Центр безопасности'],
      ['security.sessions.read', 'Точные IP и города сессий персонала'],
      ['security.sessions.revoke', 'Завершать сессии пользователей'],
    ],
  },
];
