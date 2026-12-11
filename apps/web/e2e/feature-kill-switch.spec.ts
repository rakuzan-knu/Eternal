import type { Page, Request } from '@playwright/test';
import { test, expect, mockApi } from './fixtures';

const REELS_OFF = {
  version: 'reels-off',
  switches: { reels: false },
  messages: { reels: 'Reels are resting tonight.' },
};

const MOCK_USER = {
  id: 'usr-alice',
  username: 'alice',
  displayName: 'Alice Mock',
  bio: null,
  avatar: null,
  banner: null,
  followersCount: 0,
  followingCount: 0,
  createdAt: '2024-01-01T00:00:00.000Z',
};

function isReelsTraffic(request: Request): boolean {
  const url = new URL(request.url());
  const path = decodeURIComponent(url.pathname).toLowerCase();
  if (url.port === '5173') {
    return /\/(features\/reels|pages\/reels)\//.test(path) || /\/assets\/reel[^/]*\.js$/.test(path);
  }
  return /(^|\/)reels(\/|$)/.test(path);
}

async function trackReelsTraffic(page: Page): Promise<string[]> {
  const hits: string[] = [];
  page.on('request', (request) => {
    if (isReelsTraffic(request)) hits.push(request.url());
  });
  return hits;
}

test.describe('Feature kill switch (reels disabled)', () => {
  test.beforeEach(async ({ authenticatedPage }) => {
    await mockApi(authenticatedPage, '/flags/features', { json: REELS_OFF });
    await mockApi(authenticatedPage, '/users/by-username/alice', { json: MOCK_USER });
    await mockApi(authenticatedPage, '/users/alice/showcase', { json: null });
    await mockApi(authenticatedPage, '/users/usr-alice/posts?**', {
      json: { posts: [], nextCursor: null },
    });
  });

  test('shows the paused page on /reels without loading reels code or calling the reels API', async ({
    authenticatedPage: page,
  }) => {
    const hits = await trackReelsTraffic(page);
    await page.goto('/reels');

    await expect(page.getByRole('heading', { name: 'Reels' })).toBeVisible();
    await expect(page.getByText('Temporarily paused')).toBeVisible();
    await expect(page.getByText('Reels are resting tonight.')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(hits).toEqual([]);
  });

  test('hides reels navigation and the profile reels tab with zero reels requests', async ({
    authenticatedPage: page,
  }) => {
    const hits = await trackReelsTraffic(page);
    await page.goto('/profile/alice');

    await expect(page.getByText('Alice Mock').first()).toBeVisible();
    await expect(page.getByRole('tab', { name: /reels/i })).toHaveCount(0);
    await expect(page.locator('a[href="/reels"]')).toHaveCount(0);

    await page.goto('/profile/alice?tab=reels');
    await expect(page.getByText('Alice Mock').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(hits).toEqual([]);
  });
});
