import { test, expect, mockApi, fulfillApi } from './fixtures';

const FEED = {
  data: [
    {
      id: 'post-1',
      authorId: 'usr-alice',
      author: 'Alice Mock',
      handle: 'alice',
      text: 'Post that breaks the rules',
      createdAt: new Date().toISOString(),
      likes: 0,
      comments: 0,
      reposts: 0,
    },
  ],
  meta: { nextCursor: null },
};

function permissions(list: string[], restrictions: unknown[] = []) {
  return {
    role: list.length ? 'moderator' : 'user',
    roles: list.length ? ['moderator'] : [],
    permissions: list,
    scoped: [],
    restrictions,
    limits: { restrictionDurations: ['1h', '24h', '7d', '30d'], banDurations: ['1h', '24h', '7d'] },
  };
}

test.describe('On-site moderation', () => {
  test.beforeEach(async ({ authenticatedPage }) => {
    await mockApi(authenticatedPage, '/posts?**', { json: FEED });
    await mockApi(authenticatedPage, '/announcements/active', { json: [] });
  });

  test('regular users see no moderation actions', async ({ authenticatedPage: page }) => {
    await mockApi(page, '/me/permissions', { json: permissions([]) });
    await page.goto('/');
    await page.locator('#post-post-1').getByRole('button', { name: 'More options' }).click();
    const menu = page.getByRole('menu', { name: 'Post actions' });
    await expect(menu.getByRole('button', { name: 'Report', exact: true })).toBeVisible();
    await expect(menu.getByRole('group', { name: 'Moderation' })).toHaveCount(0);
  });

  test('a moderator removes a post with a reason', async ({ authenticatedPage: page }) => {
    await mockApi(page, '/me/permissions', {
      json: permissions([
        'post.hide.any',
        'post.delete.any',
        'user.restrict.post',
        'user.ban.temp',
      ]),
    });
    let body: unknown = null;
    await page.route('**/admin/content/post/post-1/delete', async (route) => {
      if (route.request().method() === 'POST') body = route.request().postDataJSON() as unknown;
      await fulfillApi(route, { status: 201, json: { id: 'post-1' } });
    });

    await page.goto('/');
    await page.locator('#post-post-1').getByRole('button', { name: 'More options' }).click();
    const group = page.getByRole('menu', { name: 'Post actions' }).getByRole('group', {
      name: 'Moderation',
    });
    await expect(group.getByRole('button', { name: 'Restrict author…' })).toBeVisible();
    await group.getByRole('button', { name: 'Remove post' }).click({ timeout: 10_000 });

    const dialog = page.getByRole('dialog', { name: 'Remove post' });
    await expect(dialog).toBeVisible();
    const submit = dialog.getByRole('button', { name: 'Remove post' });
    await expect(submit).toBeDisabled();
    await dialog.getByRole('button', { name: 'Spam or scam' }).click();
    await submit.click();
    await expect(dialog).toBeHidden();
    expect(body).toEqual({ reason: 'Spam or scam' });
  });

  test('a restricted user sees why and until when', async ({ authenticatedPage: page }) => {
    await mockApi(page, '/me/permissions', {
      json: permissions(
        [],
        [
          {
            id: 'r-1',
            type: 'POST',
            reason: 'Repeated spam',
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
          },
        ],
      ),
    });
    await page.goto('/');
    const banner = page.getByRole('region', { name: 'Account restrictions' });
    await expect(banner).toBeVisible();
    await expect(banner.getByText('Posting')).toBeVisible();
    await expect(banner.getByText('Repeated spam', { exact: false })).toBeVisible();
  });
});
