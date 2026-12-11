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
