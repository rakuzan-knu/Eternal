export type FeatureService = 'core' | 'messenger' | 'reels' | 'music' | 'communities' | 'shop';

export interface FeatureDefinition {
  readonly key: string;
  readonly parent: string | null;
  readonly service: FeatureService;
  readonly title: { readonly ru: string; readonly en: string };
  readonly description: { readonly ru: string; readonly en: string };
  readonly api: readonly string[];
  readonly apiExclude?: readonly string[];
  readonly web: readonly string[];
  readonly queues?: readonly string[];
  readonly socketEvents?: readonly string[];
  readonly background?: readonly string[];
}

const define = <const T extends readonly FeatureDefinition[]>(features: T): T => features;

export const FEATURES = define([
  {
    key: 'posts',
    parent: null,
    service: 'core',
    title: { ru: 'Посты и лента', en: 'Posts and feed' },
    description: {
      ru: 'Лента, публикация и просмотр постов',
      en: 'Feed, publishing and viewing posts',
    },
    api: ['/posts/**', '/feed/**', '/users/*/posts', '/sitemaps/posts.xml'],
    apiExclude: ['/posts/search'],
    web: ['/', '/create'],
    queues: ['media-previews-queue'],
  },
  {
    key: 'post_video',
    parent: 'posts',
    service: 'core',
    title: { ru: 'Видео в постах', en: 'Video in posts' },
    description: { ru: 'Загрузка видео в посты', en: 'Uploading video to posts' },
    api: ['/posts/upload/chunk/**'],
    web: [],
  },
  {
    key: 'comments',
    parent: 'posts',
    service: 'core',
    title: { ru: 'Комментарии', en: 'Comments' },
    description: { ru: 'Комментарии к постам и ответы', en: 'Post comments and replies' },
    api: ['/posts/*/comments/**', '/comments/**'],
    web: [],
  },
  {
    key: 'likes',
    parent: 'posts',
    service: 'core',
    title: { ru: 'Лайки', en: 'Likes' },
    description: { ru: 'Лайки постов и комментариев', en: 'Post and comment likes' },
    api: ['/posts/*/like', '/comments/*/like'],
    web: [],
  },
  {
    key: 'reposts',
    parent: 'posts',
    service: 'core',
    title: { ru: 'Репосты', en: 'Reposts' },
    description: { ru: 'Репосты и вкладка репостов', en: 'Reposts and the reposts tab' },
    api: ['/posts/*/repost', '/posts/*/share', '/users/*/reposts'],
    web: [],
  },
  {
    key: 'polls',
    parent: 'posts',
    service: 'core',
    title: { ru: 'Опросы', en: 'Polls' },
    description: { ru: 'Опросы в постах', en: 'Polls in posts' },
    api: ['/polls/**', '/posts/*/poll/**'],
    web: [],
  },
  {
    key: 'bookmarks',
    parent: 'posts',
    service: 'core',
    title: { ru: 'Закладки', en: 'Bookmarks' },
    description: { ru: 'Сохранённые посты', en: 'Saved posts' },
    api: ['/posts/*/save', '/users/me/saved-posts'],
    web: [],
  },
  {
    key: 'topics',
    parent: 'posts',
    service: 'core',
    title: { ru: 'Темы и хэштеги', en: 'Topics and hashtags' },
    description: { ru: 'Хэштеги, тренды и страницы тем', en: 'Hashtags, trends and topic pages' },
    api: ['/posts/hashtag/**', '/posts/explore', '/users/hashtags', '/users/trending-hashtags'],
    web: ['/hashtag/**', '/explore'],
  },
  {
    key: 'stories',
    parent: null,
    service: 'core',
    title: { ru: 'Истории', en: 'Stories' },
    description: { ru: 'Истории, реакции и просмотры', en: 'Stories, reactions and views' },
    api: ['/stories/**'],
    web: ['/stories/**'],
    socketEvents: ['subscribeStory', 'unsubscribeStory'],
  },
  {
    key: 'reels',
    parent: null,
    service: 'reels',
    title: { ru: 'Рилсы', en: 'Reels' },
    description: { ru: 'Короткие видео, загрузка и лента', en: 'Short videos, upload and feed' },
    api: ['/reels/**'],
    web: ['/reels', '/reels/**'],
    queues: ['video-transcode-queue'],
  },
  {
    key: 'music',
    parent: null,
    service: 'music',
    title: { ru: 'Music Hub', en: 'Music Hub' },
    description: { ru: 'Музыка, плейлисты и интеграции', en: 'Music, playlists and integrations' },
    api: [
      '/integrations/music/**',
      '/integrations/spotify/**',
      '/integrations/soundcloud/**',
      '/integrations/youtube/**',
      '/spotify/**',
      '/auth/spotify/**',
    ],
    web: ['/music', '/music/**'],
    socketEvents: ['user:activity:platform_music'],
  },
  {
    key: 'music_playlists',
    parent: 'music',
    service: 'music',
    title: { ru: 'Плейлисты', en: 'Playlists' },
    description: {
      ru: 'Создание, изменение плейлистов и папок',
      en: 'Creating and editing playlists and folders',
    },
    api: ['/integrations/music/playlists/**', '/integrations/music/folders/**'],
    web: [],
  },
  {
    key: 'music_likes',
    parent: 'music',
    service: 'music',
    title: { ru: 'Любимые треки', en: 'Liked tracks' },
    description: { ru: 'Лайки треков и синхронизация', en: 'Liking tracks and sync' },
    api: ['/integrations/music/liked-tracks/**'],
    web: [],
  },
  {
    key: 'jam',
    parent: 'music',
    service: 'music',
    title: { ru: 'Совместное прослушивание', en: 'Jam sessions' },
    description: {
      ru: 'Слушать музыку вместе в реальном времени',
      en: 'Listening together in real time',
    },
    api: [],
    web: [],
    socketEvents: ['jam:'],
  },
  {
    key: 'lyrics',
    parent: 'spotify',
    service: 'music',
    title: { ru: 'Тексты песен', en: 'Lyrics' },
    description: { ru: 'Тексты песен в плеере', en: 'Lyrics in the player' },
    api: ['/integrations/spotify/lyrics'],
    web: [],
  },
  {
    key: 'spotify',
    parent: 'music',
    service: 'music',
    title: { ru: 'Spotify', en: 'Spotify' },
    description: {
      ru: 'Привязка Spotify, плеер, библиотека и статус «слушает»',
      en: 'Spotify linking, player, library and listening status',
    },
    api: ['/integrations/spotify/**', '/spotify/**', '/auth/spotify/**'],
    web: [],
    background: ['spotify-presence'],
  },
  {
    key: 'soundcloud',
    parent: 'music',
    service: 'music',
    title: { ru: 'SoundCloud', en: 'SoundCloud' },
    description: {
      ru: 'Поиск и прослушивание треков SoundCloud',
      en: 'SoundCloud search and playback',
    },
    api: ['/integrations/soundcloud/**'],
    web: [],
  },
  {
    key: 'youtube',
    parent: 'music',
    service: 'music',
    title: { ru: 'YouTube', en: 'YouTube' },
    description: {
      ru: 'Привязка YouTube и вход из десктопа',
      en: 'YouTube linking and desktop sign-in',
    },
    api: ['/integrations/youtube/**'],
    web: [],
  },
  {
    key: 'reel_upload',
    parent: 'reels',
    service: 'reels',
    title: { ru: 'Создание рилсов', en: 'Reel upload' },
    description: {
      ru: 'Загрузка и публикация новых рилсов',
      en: 'Uploading and publishing new reels',
    },
    api: ['/reels', '/reels/*/status/**'],
    web: [],
  },
  {
    key: 'reel_comments',
    parent: 'reels',
    service: 'reels',
    title: { ru: 'Комментарии к рилсам', en: 'Reel comments' },
    description: {
      ru: 'Чтение и написание комментариев под рилсами',
      en: 'Reading and writing reel comments',
    },
    api: ['/reels/*/comments/**'],
    web: [],
  },
  {
    key: 'reel_likes',
    parent: 'reels',
    service: 'reels',
    title: { ru: 'Лайки рилсов', en: 'Reel likes' },
    description: { ru: 'Лайки под рилсами', en: 'Liking reels' },
    api: ['/reels/*/like'],
    web: [],
  },
  {
    key: 'reel_shares',
    parent: 'reels',
    service: 'reels',
    title: { ru: 'Репосты рилсов', en: 'Reel shares' },
    description: { ru: 'Поделиться рилсом и репосты', en: 'Sharing and reposting reels' },
    api: ['/reels/*/share'],
    web: [],
  },
  {
    key: 'reel_saves',
    parent: 'reels',
    service: 'reels',
    title: { ru: 'Сохранённые рилсы', en: 'Saved reels' },
    description: { ru: 'Сохранение рилсов в избранное', en: 'Saving reels' },
    api: ['/reels/*/save', '/reels/saved'],
    web: [],
  },
  {
    key: 'reel_recommendations',
    parent: 'reels',
    service: 'reels',
    title: { ru: 'Настройка рекомендаций', en: 'Reel recommendations' },
    description: {
      ru: 'Кнопка «Не интересно» в ленте рилсов',
      en: 'Not interested in the reels feed',
    },
    api: ['/reels/*/not-interested'],
    web: [],
  },
  {
    key: 'messenger',
    parent: null,
    service: 'messenger',
    title: { ru: 'Мессенджер', en: 'Messenger' },
    description: { ru: 'Личные и групповые чаты', en: 'Direct and group chats' },
    api: ['/conversations/**', '/crypto/prekeys/**', '/e2ee/**', '/messenger/**'],
    apiExclude: ['/messenger/communities', '/messenger/communities/**'],
    web: ['/messages', '/messages/**'],
    queues: ['messages-queue'],
    socketEvents: [
      'joinConversation',
      'leaveConversation',
      'typingStart',
      'typingStop',
      'markRead',
      'sendMessage',
      'messageDelivered',
      'editMessage',
      'deleteMessage',
      'forwardMessage',
      'addReaction',
      'removeReaction',
      'pinMessage',
      'unpinMessage',
      'e2ee:',
    ],
  },
  {
    key: 'voice_messages',
    parent: 'messenger',
    service: 'messenger',
    title: { ru: 'Голосовые сообщения', en: 'Voice messages' },
    description: { ru: 'Запись и отправка голосовых', en: 'Recording and sending voice notes' },
    api: [],
    web: [],
  },
  {
    key: 'video_notes',
    parent: 'messenger',
    service: 'messenger',
    title: { ru: 'Кружки', en: 'Video notes' },
    description: { ru: 'Круглые видеосообщения', en: 'Round video messages' },
    api: [],
    web: [],
  },
  {
    key: 'chat_media',
    parent: 'messenger',
    service: 'messenger',
    title: { ru: 'Видео и файлы в чатах', en: 'Video and files in chats' },
    description: { ru: 'Видео и файлы во вложениях', en: 'Video and file attachments' },
    api: [],
    web: [],
  },
  {
    key: 'chat_themes',
    parent: 'messenger',
    service: 'messenger',
    title: { ru: 'Темы чатов', en: 'Chat themes' },
    description: { ru: 'Оформление и общие темы чатов', en: 'Chat appearance and shared themes' },
    api: ['/conversations/*/theme/**'],
    web: [],
  },
  {
    key: 'calls',
    parent: 'messenger',
    service: 'messenger',
    title: { ru: 'Звонки', en: 'Calls' },
    description: { ru: 'Аудио- и видеозвонки', en: 'Audio and video calls' },
    api: ['/calls/**'],
    web: [],
    socketEvents: ['call:'],
  },
  {
    key: 'communities',
    parent: null,
    service: 'communities',
    title: { ru: 'Сообщества', en: 'Communities' },
    description: {
      ru: 'Весь раздел сообществ: список, страницы, каналы и приглашения',
      en: 'The whole communities area: list, pages, channels and invites',
    },
    api: ['/messenger/communities', '/messenger/communities/**'],
    web: ['/communities', '/communities/**', '/invite/**'],
  },
  {
    key: 'community_create',
    parent: 'communities',
    service: 'communities',
    title: { ru: 'Создание сообществ', en: 'Creating communities' },
    description: {
      ru: 'Новые сообщества; существующие продолжают работать',
      en: 'New communities; existing ones keep working',
    },
    api: [],
    web: [],
  },
  {
    key: 'community_invites',
    parent: 'communities',
    service: 'communities',
    title: { ru: 'Приглашения', en: 'Invites' },
    description: {
      ru: 'Ссылки-приглашения и вступление по ним',
      en: 'Invite links and joining by them',
    },
    api: [
      '/messenger/communities/invites/**',
      '/messenger/communities/*/invites',
      '/messenger/communities/*/invites/**',
    ],
    web: ['/invite/**'],
  },
  {
    key: 'community_channels',
    parent: 'communities',
    service: 'communities',
    title: { ru: 'Управление каналами', en: 'Channel management' },
    description: {
      ru: 'Создание, порядок, доступ и архив каналов',
      en: 'Creating, ordering, access and archiving channels',
    },
    api: [
      '/messenger/communities/*/channels',
      '/messenger/communities/*/channels/*/access',
      '/messenger/communities/*/channels/*/archive',
      '/messenger/communities/*/channel-layout',
    ],
    web: [],
  },
  {
    key: 'community_moderation',
    parent: 'communities',
    service: 'communities',
    title: { ru: 'Модерация сообществ', en: 'Community moderation' },
    description: {
      ru: 'Баны, роли участников и передача владения',
      en: 'Bans, member roles and ownership transfer',
    },
    api: [
      '/messenger/communities/*/bans',
      '/messenger/communities/*/bans/**',
      '/messenger/communities/*/members/*/ban',
      '/messenger/communities/*/transfer',
    ],
    web: [],
  },
  {
    key: 'community_notifications',
    parent: 'communities',
    service: 'communities',
    title: { ru: 'Уведомления сообществ', en: 'Community notifications' },
    description: {
      ru: 'Настройки уведомлений сообществ и каналов',
      en: 'Community and channel notification settings',
    },
    api: [
      '/messenger/communities/*/notification-preferences',
      '/messenger/communities/*/channels/*/notification-preferences',
    ],
    web: [],
  },
  {
    key: 'voice_channels',
    parent: 'communities',
    service: 'communities',
    title: { ru: 'Голосовые каналы', en: 'Voice channels' },
    description: { ru: 'Голосовые комнаты в сообществах', en: 'Voice rooms in communities' },
    api: [],
    web: [],
    socketEvents: ['voice:'],
  },
  {
    key: 'soundboard',
    parent: 'messenger',
    service: 'messenger',
    title: { ru: 'Саундборд', en: 'Soundboard' },
    description: { ru: 'Звуки в чатах и звонках', en: 'Sounds in chats and calls' },
    api: ['/soundboard/**'],
    web: [],
    socketEvents: ['soundboard:'],
  },
  {
    key: 'watch_together',
    parent: 'messenger',
    service: 'messenger',
    title: { ru: 'Совместный просмотр', en: 'Watch together' },
    description: { ru: 'Совместный просмотр видео', en: 'Watching videos together' },
    api: ['/watch-together/**'],
    web: [],
    socketEvents: ['watchtogether:'],
  },
  {
    key: 'notifications',
    parent: null,
    service: 'core',
    title: { ru: 'Уведомления', en: 'Notifications' },
    description: { ru: 'Лента уведомлений и пуши', en: 'Notification feed and push' },
    api: ['/notifications/**'],
    web: ['/notifications'],
    queues: ['notifications-queue'],
  },
  {
    key: 'search',
    parent: null,
    service: 'core',
    title: { ru: 'Поиск', en: 'Search' },
    description: { ru: 'Поиск людей и постов', en: 'People and post search' },
    api: ['/search/**', '/posts/search', '/users/search', '/conversations/search/**'],
    web: ['/search'],
    queues: ['search-indexing-queue'],
    background: ['public-search-sync'],
  },
  {
    key: 'follows',
    parent: null,
    service: 'core',
    title: { ru: 'Подписки', en: 'Follows' },
    description: { ru: 'Подписки, подписчики и заявки', en: 'Follows, followers and requests' },
    api: [
      '/users/*/follow',
      '/users/*/followers',
      '/users/*/following',
      '/users/me/follow-requests/**',
      '/users/me/followers/**',
      '/users/me/friends',
    ],
    web: [],
  },
  {
    key: 'suggestions',
    parent: null,
    service: 'core',
    title: { ru: 'Рекомендации людей', en: 'People suggestions' },
    description: { ru: 'Кого читать и топ пользователей', en: 'Who to follow and top users' },
    api: ['/users/suggested/**', '/users/top'],
    web: [],
  },
  {
    key: 'shop',
    parent: null,
    service: 'shop',
    title: { ru: 'Магазин', en: 'Shop' },
    description: {
      ru: 'Весь магазин: витрина, покупки и предметы оформления',
      en: 'The whole shop: storefront, purchases and cosmetics',
    },
    api: [],
    web: ['/shop', '/shop/**'],
  },
  {
    key: 'decorations',
    parent: 'shop',
    service: 'shop',
    title: { ru: 'Декорации аватара', en: 'Avatar decorations' },
    description: { ru: 'Рамки и украшения аватара', en: 'Avatar decorations' },
    api: ['/decorations/**'],
    web: [],
  },
  {
    key: 'nameplates',
    parent: 'shop',
    service: 'shop',
    title: { ru: 'Таблички имени', en: 'Nameplates' },
    description: { ru: 'Фоны для имени пользователя', en: 'Username backgrounds' },
    api: ['/nameplates/**'],
    web: [],
  },
  {
    key: 'profile_effects',
    parent: 'shop',
    service: 'shop',
    title: { ru: 'Эффекты профиля', en: 'Profile effects' },
    description: { ru: 'Анимированные эффекты профиля', en: 'Animated profile effects' },
    api: ['/profile-effects/**'],
    web: [],
  },
  {
    key: 'profile_frames',
    parent: 'shop',
    service: 'shop',
    title: { ru: 'Рамки профиля', en: 'Profile frames' },
    description: { ru: 'Рамки карточки профиля', en: 'Profile card frames' },
    api: ['/profile-frames/**'],
    web: [],
  },
  {
    key: 'showcase',
    parent: null,
    service: 'core',
    title: { ru: 'Витрина профиля', en: 'Profile showcase' },
    description: { ru: 'Любимые игры, фильмы и музыка', en: 'Favourite games, films and music' },
    api: ['/users/*/showcase', '/users/showcase/**'],
    web: [],
    socketEvents: ['subscribeShowcase', 'unsubscribeShowcase'],
  },
  {
    key: 'family',
    parent: null,
    service: 'core',
    title: { ru: 'Семейный центр', en: 'Family Center' },
    description: { ru: 'Родительский контроль', en: 'Parental controls' },
    api: ['/family/**'],
    web: [],
  },
  {
    key: 'integrations',
    parent: null,
    service: 'core',
    title: { ru: 'Интеграции', en: 'Integrations' },
    description: {
      ru: 'Привязка внешних аккаунтов: GitHub, Steam, Twitch, Roblox, Facebook',
      en: 'Linking external accounts: GitHub, Steam, Twitch, Roblox, Facebook',
    },
    api: ['/integrations/oauth/**'],
    web: [],
  },
  {
    key: 'steam',
    parent: 'integrations',
    service: 'core',
    title: { ru: 'Steam', en: 'Steam' },
    description: { ru: 'Привязка Steam и статус «играет»', en: 'Steam linking and playing status' },
    api: ['/integrations/steam/**'],
    web: [],
    background: ['steam-presence'],
  },
  {
    key: 'twitch',
    parent: 'integrations',
    service: 'core',
    title: { ru: 'Twitch', en: 'Twitch' },
    description: { ru: 'Привязка Twitch-канала', en: 'Twitch channel linking' },
    api: ['/integrations/twitch/**'],
    web: [],
  },
  {
    key: 'roblox',
    parent: 'integrations',
    service: 'core',
    title: { ru: 'Roblox', en: 'Roblox' },
    description: {
      ru: 'Привязка и проверка аккаунта Roblox',
      en: 'Roblox linking and verification',
    },
    api: ['/integrations/roblox/**'],
    web: [],
  },
  {
    key: 'facebook',
    parent: 'integrations',
    service: 'core',
    title: { ru: 'Facebook', en: 'Facebook' },
    description: { ru: 'Привязка Facebook', en: 'Facebook linking' },
    api: ['/integrations/facebook/**'],
    web: [],
  },
  {
    key: 'github',
    parent: 'integrations',
    service: 'core',
    title: { ru: 'GitHub', en: 'GitHub' },
    description: { ru: 'Привязка GitHub и значки', en: 'GitHub linking and badges' },
    api: ['/auth/github/**', '/integrations/github/**', '/github/**', '/users/sync-github'],
    web: [],
  },
  {
    key: 'link_previews',
    parent: null,
    service: 'core',
    title: { ru: 'Превью ссылок', en: 'Link previews' },
    description: { ru: 'Карточки ссылок в постах и чатах', en: 'Link cards in posts and chats' },
    api: ['/og-preview/**', '/messenger/link-preview/**'],
    web: [],
  },
] as const);

export type FeatureKey = (typeof FEATURES)[number]['key'];

export const FEATURE_KEYS: readonly FeatureKey[] = FEATURES.map((feature) => feature.key);

export const FEATURE_BY_KEY: ReadonlyMap<FeatureKey, FeatureDefinition> = new Map(
  FEATURES.map((feature) => [feature.key, feature as FeatureDefinition]),
);

export const KILL_SWITCH_PREFIX = 'feature.';

export function killSwitchFlagKey(feature: FeatureKey): string {
  return `${KILL_SWITCH_PREFIX}${feature}`;
}

export function featureKeyFromFlagKey(flagKey: string): FeatureKey | null {
  if (!flagKey.startsWith(KILL_SWITCH_PREFIX)) return null;
  const candidate = flagKey.slice(KILL_SWITCH_PREFIX.length);
  return isFeatureKey(candidate) ? candidate : null;
}

export function isFeatureKey(value: string): value is FeatureKey {
  return (FEATURE_KEYS as readonly string[]).includes(value);
}

export function featureAncestors(key: FeatureKey): FeatureKey[] {
  const chain: FeatureKey[] = [];
  let current = FEATURE_BY_KEY.get(key)?.parent ?? null;
  while (current !== null && isFeatureKey(current) && !chain.includes(current)) {
    chain.push(current);
    current = FEATURE_BY_KEY.get(current)?.parent ?? null;
  }
  return chain;
}

export function featureChildren(key: FeatureKey): FeatureKey[] {
  return FEATURES.filter((feature) => feature.parent === key).map((feature) => feature.key);
}

export function featureForQueue(queue: string): FeatureKey | null {
  const feature = FEATURES.find(
    (candidate) => 'queues' in candidate && (candidate.queues as readonly string[]).includes(queue),
  );
  return feature ? feature.key : null;
}

export function featureForBackground(task: string): FeatureKey | null {
  const feature = FEATURES.find(
    (candidate) =>
      'background' in candidate && (candidate.background as readonly string[]).includes(task),
  );
  return feature ? feature.key : null;
}
