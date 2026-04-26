/**
 * Bundled baseline tests — sanity-check that YOURLS itself keeps working
 * with the plugin under test active. Plugin-specific behaviour belongs in
 * the plugin's own spec files; these only catch the broad-strokes
 * regressions (TypeError on every shortlink visit, blank admin page, etc).
 *
 * Skip with E2E_BASELINE=0 if a plugin needs full control over the run.
 */
import { test, expect, createYourlsShortlink } from '../fixtures';

const PLUGIN_NAME = process.env.PLUGIN_NAME!;

test.describe('YOURLS still works with the plugin active', () => {
    test('admin link table loads without errors', async ({ page, errors }) => {
        const response = await page.goto('/admin/index.php');
        expect(response?.status()).toBeLessThan(400);
        await expect(page.locator('#new_url_form')).toBeVisible();
        expect(errors.serverErrors).toEqual([]);
    });

    test('plugin appears as Active on plugins page', async ({ page }) => {
        await page.goto('/admin/plugins.php');
        await expect(
            page.locator('tr.plugin.active', { hasText: PLUGIN_NAME })
        ).toBeVisible();
    });

    test('creating a YOURLS shortlink works and the shortlink redirects', async ({
        page,
        errors,
    }) => {
        const keyword = `base${Date.now().toString(36)}`;
        await createYourlsShortlink(page, {
            url: 'https://example.com/yourls-base',
            keyword,
            title: 'YOURLS base test',
        });

        // Use the request API rather than a full navigation so we can
        // inspect the very first response for the keyword (a 3xx redirect
        // to the long URL) without Playwright trying to fetch external
        // example.com.
        const resp = await page.request.get(`/${keyword}`, {
            maxRedirects: 0,
        });
        expect(
            resp.status(),
            `GET /${keyword} returned ${resp.status()}: ${(await resp.text()).slice(0, 200)}`
        ).toBeLessThan(400);
        expect(errors.serverErrors).toEqual([]);
    });
});
