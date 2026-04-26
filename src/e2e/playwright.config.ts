/**
 * YOURLS test suite for plugins — default Playwright configuration.
 *
 * Plugin-specific settings come from environment variables so the same
 * config works for any plugin without forking. The minimum a plugin
 * author has to set is:
 *
 *   PLUGIN_SLUG=my-plugin            # plugin folder name (used in URLs / activate links)
 *   PLUGIN_NAME="My Plugin"          # human-readable name shown on the plugins page
 *
 * Optional:
 *   PLUGIN_E2E_DIR=./e2e             # where the plugin's spec files live (default: ./e2e relative to cwd)
 *   YOURLS_BASE_URL=http://127.0.0.1:8080
 *   YOURLS_ADMIN_USER=admin
 *   YOURLS_ADMIN_PASS=admin
 *   EXTRA_PLUGINS=otherplugin1,otherplugin2     # extra plugins to activate (already mounted into the container)
 *   E2E_BASELINE=1                              # set to 0 to skip the bundled baseline tests
 *
 * Usage from a plugin's CI:
 *
 *   npx playwright test --config=test-suite/src/e2e/playwright.config.ts
 */
import { defineConfig } from '@playwright/test';
import * as path from 'node:path';

const baseURL = process.env.YOURLS_BASE_URL ?? 'http://127.0.0.1:8080';

// Where the plugin author's own specs live. Defaults to ./e2e under the
// directory PHPUnit was invoked from (typically <plugin>/tests).
const pluginSpecDir = path.resolve(
    process.cwd(),
    process.env.PLUGIN_E2E_DIR ?? 'e2e'
);

const baselineEnabled =
    process.env.E2E_BASELINE === undefined || process.env.E2E_BASELINE === '1';

const projects: NonNullable<Parameters<typeof defineConfig>[0]['projects']> = [];

if (baselineEnabled) {
    projects.push({
        name: 'baseline',
        testDir: path.resolve(__dirname, 'specs'),
        use: { browserName: 'chromium' },
    });
}

projects.push({
    name: 'plugin',
    testDir: pluginSpecDir,
    use: { browserName: 'chromium' },
});

export default defineConfig({
    timeout: 90_000,
    expect: { timeout: 15_000 },
    fullyParallel: false,
    workers: 1,
    retries: process.env.CI ? 1 : 0,
    reporter: [
        ['html', { outputFolder: 'playwright-report', open: 'never' }],
        ['list'],
    ],
    globalSetup: require.resolve('./global-setup'),
    use: {
        baseURL,
        storageState: path.resolve(__dirname, '.auth/admin.json'),
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
        video: 'retain-on-failure',
        actionTimeout: 15_000,
        navigationTimeout: 45_000,
    },
    projects,
});
