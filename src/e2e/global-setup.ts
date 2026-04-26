/**
 * Generic YOURLS bootstrap for Playwright e2e tests.
 *
 * Reads plugin identity from environment variables (see playwright.config.ts)
 * so it can drive the same install / login / activate dance for any plugin.
 *
 * Side effects:
 *   1. Polls YOURLS until /admin/install.php is reachable.
 *   2. Runs the YOURLS installer if the database is fresh.
 *   3. Logs in as the admin user.
 *   4. Activates $PLUGIN_SLUG.
 *   5. Optionally activates each plugin listed in $EXTRA_PLUGINS.
 *   6. Saves the authenticated storage state to .auth/admin.json so individual
 *      specs don't have to repeat steps 1-5.
 */
import { chromium, request, FullConfig, Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import * as path from 'node:path';

const BASE_URL = process.env.YOURLS_BASE_URL ?? 'http://127.0.0.1:8080';
const ADMIN_USER = process.env.YOURLS_ADMIN_USER ?? 'admin';
const ADMIN_PASS = process.env.YOURLS_ADMIN_PASS ?? 'admin';

const PLUGIN_SLUG = process.env.PLUGIN_SLUG;
const PLUGIN_NAME = process.env.PLUGIN_NAME;

const EXTRA_PLUGINS = (process.env.EXTRA_PLUGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

if (!PLUGIN_SLUG || !PLUGIN_NAME) {
    throw new Error(
        'PLUGIN_SLUG and PLUGIN_NAME must be set so the e2e harness knows which plugin to activate. ' +
        'Example: PLUGIN_SLUG=my-plugin PLUGIN_NAME="My Plugin" npx playwright test'
    );
}

async function waitForYourls(): Promise<void> {
    const ctx = await request.newContext({ baseURL: BASE_URL });
    for (let i = 0; i < 90; i++) {
        try {
            const r = await ctx.get('/admin/install.php', { maxRedirects: 0 });
            const status = r.status();
            // 200 / 302 once YOURLS is running. 503 is what YOURLS returns
            // from the installer page before the database tables exist —
            // the install flow we kick off below still works against it.
            if (status === 200 || status === 302 || status === 503) {
                await ctx.dispose();
                return;
            }
        } catch {
            /* still booting */
        }
        await new Promise((res) => setTimeout(res, 2000));
    }
    await ctx.dispose();
    throw new Error(`YOURLS at ${BASE_URL} did not become reachable`);
}

async function runInstaller(page: Page): Promise<void> {
    await page.goto('/admin/install.php');
    const installButton = page
        .locator(
            'input[type=submit][value*="Install" i], button:has-text("Install YOURLS")'
        )
        .first();
    if (await installButton.isVisible({ timeout: 5000 }).catch(() => false)) {
        await installButton.click();
        await page.waitForLoadState('networkidle');
    }
}

async function loginAsAdmin(page: Page): Promise<void> {
    await page.goto('/admin/');
    const usernameInput = page.locator('input[name=username]');
    if (await usernameInput.isVisible({ timeout: 5000 }).catch(() => false)) {
        await usernameInput.fill(ADMIN_USER);
        await page.locator('input[name=password]').fill(ADMIN_PASS);
        const loginButton = page
            .locator(
                'input[type=submit][value*="Login" i], input[type=submit][name="submit"], button[type=submit]'
            )
            .first();
        await Promise.all([
            page.waitForLoadState('networkidle'),
            loginButton.click(),
        ]);
    }

    // Confirm we are actually logged in — /admin/index.php only renders
    // #new_url_form and #admin_menu when a valid session cookie is present.
    await page.goto('/admin/index.php');
    const loggedIn = await page
        .locator('#new_url_form, #admin_menu')
        .first()
        .isVisible({ timeout: 5000 })
        .catch(() => false);
    if (!loggedIn) {
        const url = page.url();
        const title = await page.title().catch(() => '?');
        const bodyExcerpt = (await page.content().catch(() => ''))
            .replace(/\s+/g, ' ')
            .slice(0, 6000);
        throw new Error(
            `Admin login failed — no admin nav visible after sign-in.\n` +
            `URL after login: ${url}\nTitle: ${title}\nFirst 6000 chars of body:\n${bodyExcerpt}`
        );
    }
}

async function activatePlugin(
    page: Page,
    slug: string,
    displayName: string,
    { required }: { required: boolean }
): Promise<boolean> {
    await page.goto('/admin/plugins.php');

    // Already active? Then we are done.
    const alreadyActive = await page
        .locator('tr.plugin.active', { hasText: displayName })
        .first()
        .isVisible({ timeout: 1500 })
        .catch(() => false);
    if (alreadyActive) {
        return true;
    }

    const activateLink = page.locator(
        `a[href*="action=activate"][href*="plugin=${slug}"]`
    );
    const count = await activateLink.count();
    console.log(`[global-setup] activate link count for ${slug}: ${count}`);
    if (count === 0) {
        if (required) {
            const bodyExcerpt = (await page.content().catch(() => ''))
                .replace(/\s+/g, ' ')
                .slice(0, 4000);
            throw new Error(
                `Plugin "${slug}" not found on the plugins page — was the plugin folder mounted into the YOURLS container?\n` +
                `First 4000 chars of plugins page:\n${bodyExcerpt}`
            );
        }
        console.warn(
            `[global-setup] plugin "${slug}" not found on plugins page — skipping`
        );
        return false;
    }

    // Use the link's href directly — Playwright's click sometimes misbehaves
    // with locators inside table rows that aren't in the viewport.
    const href = await activateLink.first().getAttribute('href');
    console.log(`[global-setup] activating ${slug} via: ${href}`);
    if (href) {
        await page.goto(href);
        await page.waitForLoadState('networkidle');
    }

    const activated = await page
        .locator('div.notice', { hasText: /plugin has been activated/i })
        .or(page.locator('tr.plugin.active', { hasText: displayName }))
        .first()
        .isVisible({ timeout: 5000 })
        .catch(() => false);
    if (!activated) {
        if (required) {
            const url = page.url();
            const bodyExcerpt = (await page.content().catch(() => ''))
                .replace(/\s+/g, ' ')
                .slice(0, 6000);
            throw new Error(
                `Plugin "${slug}" did not activate.\n` +
                `URL: ${url}\nFirst 6000 chars of plugins page:\n${bodyExcerpt}`
            );
        }
        console.warn(`[global-setup] plugin "${slug}" did not activate`);
        return false;
    }

    return true;
}

export default async function globalSetup(_config: FullConfig): Promise<void> {
    await waitForYourls();

    const browser = await chromium.launch();
    const context = await browser.newContext({ baseURL: BASE_URL });
    const page = await context.newPage();

    await runInstaller(page);
    await loginAsAdmin(page);
    await activatePlugin(page, PLUGIN_SLUG!, PLUGIN_NAME!, { required: true });

    for (const extra of EXTRA_PLUGINS) {
        // Each entry can be either "slug" or "slug:Display Name". When no
        // display name is provided we fall back to the slug, which is what
        // YOURLS shows in the plugins table for plugins that don't set
        // Plugin Name explicitly.
        const [slug, ...rest] = extra.split(':');
        const display = rest.length > 0 ? rest.join(':') : slug;
        await activatePlugin(page, slug, display, { required: false });
    }

    // Persist the authenticated state so individual specs do not have to
    // repeat the install / login dance.
    const authDir = path.resolve(__dirname, '.auth');
    await mkdir(authDir, { recursive: true });
    await context.storageState({ path: path.join(authDir, 'admin.json') });
    await browser.close();
}
