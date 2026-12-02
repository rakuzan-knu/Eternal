import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { authHandlers } from './handlers/auth.handlers';
import { profileHandlers } from './handlers/profile.handlers';
import { postsHandlers } from './handlers/posts.handlers';
import { chatHandlers } from './handlers/chat.handlers';
import { notificationsHandlers } from './handlers/notifications.handlers';
import { storiesHandlers } from './handlers/stories.handlers';
import { musicHandlers } from './handlers/music.handlers';
import { familyHandlers } from './handlers/family.handlers';

const fallbackHandlers = [
  http.get('*/flags', () => HttpResponse.json({})),
  http.get('*/profile-effects', () => HttpResponse.json([])),
  http.get('*/profile-frames', () => HttpResponse.json([])),
  http.get('*/nameplates', () => HttpResponse.json([])),
  http.get('*/soundboard/my', () => HttpResponse.json([])),
  http.get('*/soundboard/chat/:chatId', () => HttpResponse.json([])),
  http.post('*/e2ee/keys', () => HttpResponse.json({ ok: true })),
  http.post('*/conversations/folders', () =>
    HttpResponse.json({ id: 'folder-mock' }, { status: 201 }),
  ),
  http.patch('*/conversations/folders/:id', () => HttpResponse.json({ ok: true })),
  http.delete('*/conversations/folders/:id', () => new HttpResponse(null, { status: 204 })),
  http.get('*/integrations/soundcloud/search', () => HttpResponse.json({ items: [], total: 0 })),
  http.get('https://open.spotify.com/oembed', () =>
    HttpResponse.json({ title: 'Mock Track', thumbnail_url: '' }),
  ),
  // Never allow unhandled requests to open real TCP sockets in jsdom/Node tests:
  // real ECONNREFUSED sockets under @mswjs/interceptors trigger libuv uv__stream_destroy crashes.
  http.all('*', () => HttpResponse.json({ message: 'Not Found' }, { status: 404 })),
];

export const server = setupServer(
  ...profileHandlers,
  ...authHandlers,
  ...postsHandlers,
  ...chatHandlers,
  ...notificationsHandlers,
  ...storiesHandlers,
  ...musicHandlers,
  ...familyHandlers,
  ...fallbackHandlers,
);
