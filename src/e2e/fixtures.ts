/**
 * Reusable test fixtures and helpers for YOURLS plugin e2e tests.
 *
 * Every spec gets an `errors` fixture that records:
 *   - browser console errors (with a small ignore list for benign noise)
 *   - uncaught JavaScript page errors
 *   - HTTP 5xx responses
 *   - PHP fatal/parse error markup that ends up in a rendered page
 *
 * On test teardown the fixture soft-asserts that none of these buckets is
 * non-empty, so a plugin error pollutes the test output even if the spec
 * itself doesn't explicitly check for it.
 *
 * The fixture pulls $PLUGIN_SLUG and $PLUGIN_NAME from the environment so
 * Warning/Notice messages that point back at the tested plugin's directory
 * are flagged but unrelated YOURLS-core deprecation noise is ignored.
 */
import { test as base, expect, Page, Response } from '@playwright/test';

export type ErrorLog = {
    consoleErrors: string[];
    pageErrors: string[];
    serverErrors: string[];
};

const PLUGIN_SLUG = process.env.PLUGIN_SLUG ?? '';

// Patterns that almost always indicate a real PHP failure rendered into a
// response body. Deprecation / strict-warning noise is intentionally not
// caught here — those are usually upstream YOURLS or PHP itself.
const PHP_ERROR_PATTERNS: RegExp[] = [
    /<b>\s*Fatal error\s*<\/b>/i,
    /<b>\s*Parse error\s*<\/b>/i,
    /Uncaught\s+(?:Error|TypeError|ValueError|ArgumentCountError|ArgumentError)/,
    /Stack trace:/i,
];

// Narrower patterns: only flag a Warning / Notice when it points back at the
// plugin's own directory, since those are something the plugin author can fix.
function buildPluginOnlyPatterns(slug: string): RegExp[] {
    if (!slug) {
        return [];
    }
    const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return [
        new RegExp(`<b>\\s*Warning\\s*<\\/b>:[^<]*${escaped}`, 'i'),
        new RegExp(`<b>\\s*Notice\\s*<\\/b>:[^<]*${escaped}`, 'i'),
    ];
}

// Console messages YOURLS itself emits that we don't want to flag — typically
// favicon 404s on the admin pages or transient resource warnings out of the
// plugin author's control.
const CONSOLE_IGNORE: RegExp[] = [
    /favicon\.ico/i,
    /Failed to load resource: the server responded with a status of 404/i,
];

async function snapshotPhpErrors(
    page: Page,
    sink: string[],
    pluginPatterns: RegExp[]
): Promise<void> {
    try {
        const html = await page.content();
        const all = [...PHP_ERROR_PATTERNS, ...pluginPatterns];
        for (const pattern of all) {
            const m = html.match(pattern);
            if (m) {
                const idx = html.indexOf(m[0]);
                const excerpt = html
                    .substring(
                        Math.max(0, idx - 80),
                        Math.min(html.length, idx + 240)
                    )
                    .replace(/\s+/g, ' ')
                    .trim();
                sink.push(
                    `PHP error matched ${pattern} on ${page.url()}: …${excerpt}…`
                );
            }
        }
    } catch {
        /* page may have navigated away */
    }
}

const pluginPatterns = buildPluginOnlyPatterns(PLUGIN_SLUG);

export const test = base.extend<{ errors: ErrorLog }>({
    errors: async ({ page }, use) => {
        const errors: ErrorLog = {
            consoleErrors: [],
            pageErrors: [],
            serverErrors: [],
        };

        page.on('console', (msg) => {
            if (msg.type() !== 'error') return;
            const text = msg.text();
            if (CONSOLE_IGNORE.some((re) => re.test(text))) return;
            errors.consoleErrors.push(text);
        });

        page.on('pageerror', (err) => {
            errors.pageErrors.push(`${err.name}: ${err.message}`);
        });

        page.on('response', (response: Response) => {
            const status = response.status();
            const url = response.url();
            if (
                status >= 500 &&
                !/\.(?:png|jpg|jpeg|gif|svg|ico)$/i.test(url)
            ) {
                errors.serverErrors.push(`HTTP ${status} ${url}`);
            }
        });

        page.on('framenavigated', async (frame) => {
            if (frame !== page.mainFrame()) return;
            await snapshotPhpErrors(page, errors.serverErrors, pluginPatterns);
        });

        await use(errors);

        // Re-scan the final page state so errors triggered by the last
        // action are still caught even without a navigation.
        await snapshotPhpErrors(page, errors.serverErrors, pluginPatterns);

        expect.soft(errors.serverErrors, 'YOURLS / PHP errors').toEqual([]);
        expect.soft(errors.pageErrors, 'Uncaught JavaScript errors').toEqual(
            []
        );
        expect.soft(errors.consoleErrors, 'Browser console errors').toEqual([]);
    },
});

export { expect };

/**
 * Pre-create a YOURLS shortlink via the public API at /yourls-api.php.
 *
 * Faster and more reliable than driving the AJAX form on /admin/index.php
 * (which scrapes the URL for a <title> before responding and routinely hits
 * 30 s+ on cold DNS).
 *
 * Auth credentials default to admin/admin to match docker-compose.yml; pass
 * `auth` to override for plugins / setups that use a different account.
 */
export async function createYourlsShortlink(
    page: Page,
    opts: {
        url: string;
        keyword: string;
        title?: string;
        auth?: { username: string; password: string };
    }
): Promise<void> {
    const auth = opts.auth ?? {
        username: process.env.YOURLS_ADMIN_USER ?? 'admin',
        password: process.env.YOURLS_ADMIN_PASS ?? 'admin',
    };

    const resp = await page.request.post('/yourls-api.php', {
        form: {
            username: auth.username,
            password: auth.password,
            action: 'shorturl',
            url: opts.url,
            keyword: opts.keyword,
            ...(opts.title !== undefined ? { title: opts.title } : {}),
            format: 'json',
        },
        timeout: 60_000,
    });
    if (!resp.ok()) {
        const body = await resp.text().catch(() => '');
        throw new Error(
            `YOURLS API rejected create for "${opts.keyword}" (HTTP ${resp.status()}): ${body.slice(0, 300)}`
        );
    }
    const json = (await resp.json().catch(() => ({}))) as {
        status?: string;
        code?: string;
        message?: string;
    };
    // YOURLS returns status: "success" for new entries, or status: "fail" with
    // code: "error:keyword" when the keyword is already taken — that's
    // harmless for tests that re-run against a persisted DB.
    if (json.status !== 'success' && json.code !== 'error:keyword') {
        throw new Error(
            `YOURLS API rejected create for "${opts.keyword}": ${JSON.stringify(json)}`
        );
    }
}
