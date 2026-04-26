# End-to-end (Playwright) tests for YOURLS plugins

The PHPUnit harness is great for testing pure PHP behaviour — hooks, filters,
helpers — but it can't tell you whether the admin pages still render or
whether short URLs still redirect once your plugin is active. The bundled
**e2e suite** spins up a real YOURLS install in Docker, drives a Chromium
browser through Playwright, and watches for PHP fatals, JS errors, HTTP 5xx
responses and broken admin pages.

It is **opt-in**: you only need it if you want browser-level coverage. If
you're happy with PHPUnit, ignore this file.

---

## What you get out of the box

`src/e2e/` ships:

- A Dockerfile + entrypoint that builds a deterministic YOURLS image (pin
  any YOURLS tag and any PHP version via build args).
- A `docker-compose.yml` wiring that image to a MariaDB container with a
  bind-mount for your plugin source.
- A `playwright.config.ts` that you can use as `--config=...` directly —
  no need to copy or fork.
- A `global-setup.ts` that waits for YOURLS, runs the installer, logs the
  admin in, activates your plugin, and persists the session cookie so
  individual specs start authenticated.
- A `fixtures.ts` exporting an `errors` test fixture that catches PHP
  fatals / parse errors, plugin-scoped Warnings/Notices, console errors,
  uncaught JS errors, and HTTP 5xx responses across every navigation.
- A small `specs/` directory of **baseline tests** that confirm the plugins
  page lists your plugin as Active, the admin link table renders without
  errors, and creating + visiting a shortlink works.

You add: your own spec files under `<plugin>/tests/e2e/*.spec.ts`.

## How to wire it into your plugin

### 1. Install the test suite (if you haven't already)

```bash
git clone https://github.com/YOURLS/YOURLS-test-suite-for-plugins test-suite
```

### 2. Install the Playwright dependencies

```bash
cd test-suite/src/e2e
npm install
npx playwright install --with-deps chromium
```

### 3. Boot the YOURLS stack

From your plugin root:

```bash
PLUGIN_PATH="$(pwd)" \
PLUGIN_SLUG=my-plugin \
docker compose -f test-suite/src/e2e/docker-compose.yml up -d
```

`PLUGIN_PATH` is the absolute path on the host that should be mounted into
the YOURLS container as `/var/www/html/user/plugins/$PLUGIN_SLUG`. For most
plugins that is just the plugin's repo root.

### 4. Write your own specs

Put `*.spec.ts` files under `<plugin>/tests/e2e/`. Pull the test fixture
and helpers from the suite:

```ts
// my-plugin/tests/e2e/01-redirect.spec.ts
import { test, expect, createYourlsShortlink } from '../../test-suite/src/e2e/fixtures';

test('shortlink redirect still fires my filter', async ({ page, errors }) => {
    await createYourlsShortlink(page, {
        url: 'https://example.com',
        keyword: `mp${Date.now().toString(36)}`,
    });
    // … plugin-specific assertions …
    expect(errors.serverErrors).toEqual([]);
});
```

### 5. Run the tests

```bash
PLUGIN_SLUG=my-plugin \
PLUGIN_NAME="My Plugin" \
PLUGIN_E2E_DIR="$(pwd)/tests/e2e" \
npx playwright test --config=test-suite/src/e2e/playwright.config.ts
```

The first time, the runner will:

1. wait for YOURLS to come up,
2. run the installer,
3. log in as `admin/admin`,
4. activate your plugin (and any extras you list in `EXTRA_PLUGINS`),
5. run the baseline suite, then
6. run your plugin's own specs.

When you're done:

```bash
docker compose -f test-suite/src/e2e/docker-compose.yml down -v
```

## Configuration reference

All config is via environment variables — no file edits required.

| Variable             | Default                  | Purpose                                                                                                  |
|----------------------|--------------------------|----------------------------------------------------------------------------------------------------------|
| `PLUGIN_SLUG`        | *(required)*             | Plugin folder name as YOURLS sees it (`plugin=…` in activate links).                                     |
| `PLUGIN_NAME`        | *(required)*             | Human-readable plugin name as shown in the plugins table.                                                |
| `PLUGIN_PATH`        | *(required for Docker)*  | Host path mounted into the YOURLS container as the plugin source.                                        |
| `PLUGIN_E2E_DIR`     | `./e2e`                  | Where Playwright should look for the plugin's own spec files (relative to `cwd` when invoking).          |
| `YOURLS_BASE_URL`    | `http://127.0.0.1:8080`  | Base URL for the YOURLS instance under test.                                                             |
| `YOURLS_ADMIN_USER`  | `admin`                  | YOURLS admin username for the install + login + API helpers.                                             |
| `YOURLS_ADMIN_PASS`  | `admin`                  | YOURLS admin password.                                                                                   |
| `YOURLS_VERSION`     | `1.10.2`                 | YOURLS release tag baked into the Docker image.                                                          |
| `PHP_VERSION`        | `8.4`                    | PHP base image version.                                                                                  |
| `EXTRA_PLUGINS`      | *(empty)*                | Comma-separated list of additional plugin slugs to activate (`slug` or `slug:Display Name`).             |
| `E2E_BASELINE`       | `1`                      | Set to `0` to skip the suite-shipped baseline tests (use `--project=plugin` for the same effect).        |

`EXTRA_PLUGINS` is the hook for testing your plugin against other plugins —
typical example, exercising a frontend plugin against a popular admin theme:

```bash
EXTRA_PLUGINS="sleeky-backend:Sleeky Backend" \
npx playwright test --config=test-suite/src/e2e/playwright.config.ts
```

The slugs in `EXTRA_PLUGINS` must already be present on disk inside the
container (either bind-mounted via `docker compose` or copied in by your CI
step). The suite only takes care of activating them through the admin UI.

## Running just a subset

```bash
# Only the baseline suite (smoke test that YOURLS still works at all)
npx playwright test --config=test-suite/src/e2e/playwright.config.ts --project=baseline

# Only your plugin's own specs
npx playwright test --config=test-suite/src/e2e/playwright.config.ts --project=plugin

# A single file
npx playwright test --config=test-suite/src/e2e/playwright.config.ts tests/e2e/01-redirect.spec.ts
```

## See also

- [WORKFLOWS.md](WORKFLOWS.md) — sample GitHub Actions workflow that runs
  the e2e suite alongside PHPUnit.
- [Playwright docs](https://playwright.dev/) — selectors, assertions,
  debugging tips.
