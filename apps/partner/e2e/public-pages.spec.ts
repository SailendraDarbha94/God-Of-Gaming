import { expect, test } from '@playwright/test';

/** What anyone can open without signing in, and no search engine may list (ADR 0013). */
for (const path of ['/sign-in', '/terms', '/privacy', '/robots.txt']) {
  test(`${path} is served and kept out of search engines`, async ({ request }) => {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()['x-robots-tag']).toBe('noindex, nofollow');
  });
}
