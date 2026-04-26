
# Setting up GitHub workflows

How to automate all the things : run tests every time
* you commit new code,
* someone opens a pull request
* YOURLS releases a new version

# Run tests on every code change

In your plugin repository, create and commit `.github/workflows/tests.yml` with the following code :

```yml
name: Tests

on:
  workflow_dispatch:
  push:
    branches: [main, master]
  pull_request:
    branches: [main, master]

jobs:
  test:
    name: PHP ${{ matrix.php }}
    runs-on: ubuntu-latest

    strategy:
      fail-fast: false
      matrix:
        # PHPUnit pinning: each PHP version is paired with the highest PHPUnit
        # release that still supports it (PHPUnit 10+ requires PHP 8.1+,
        # PHPUnit 11+ requires 8.2+, PHPUnit 12+ requires 8.3+).
        include:
          - php: '7.4'
            phpunit: '9'
          - php: '8.0'
            phpunit: '9'
          - php: '8.1'
            phpunit: '10'
          - php: '8.2'
            phpunit: '11'
          - php: '8.3'
            phpunit: '12'
          - php: '8.4'
            phpunit: '12'
          - php: '8.5'
            phpunit: '12'

    services:
      mysql:
        image: mariadb:11
        ports:
          - 3306:3306
        env:
          MARIADB_ALLOW_EMPTY_ROOT_PASSWORD: 'true'
        options: >-
          --health-cmd="mysqladmin ping --silent"
          --health-interval=10s
          --health-timeout=5s
          --health-retries=10

    steps:
      - uses: actions/checkout@v4

      - name: Set up PHP ${{ matrix.php }}
        uses: shivammathur/setup-php@v2
        with:
          php-version: ${{ matrix.php }}
          extensions: mbstring, curl, zip, dom, simplexml, intl, pdo_mysql, mysqli
          tools: composer:v2, phpunit:${{ matrix.phpunit }}

      - name: Wait for MariaDB
        run: |
          for i in $(seq 1 30); do
            if mysqladmin ping -h 127.0.0.1 --protocol=tcp --silent 2>/dev/null; then
              echo "MariaDB is up."
              exit 0
            fi
            sleep 1
          done
          echo "::error::MariaDB never became reachable"
          exit 1

      - name: Install the YOURLS test suite for plugins
        # The 5th argument pins the YOURLS version. Use a release tag (e.g.
        # `1.10.2`) for stability or `master` to track upstream.
        run: |
          git clone --depth 1 https://github.com/YOURLS/YOURLS-test-suite-for-plugins test-suite
          bash test-suite/src/install-test-suite.sh yourls_tests root '' 127.0.0.1 1.10.2

      - name: Run the tests
        run: phpunit -c ./test-suite/src/phpunit.xml
```

This workflow will run every time a commit or a pull request is made ; you can also run it manually.

What it does :
* Installs PHP and the needed extensions for each version in the matrix.
* Runs the tests against PHP 7.4 → 8.5 in parallel jobs (`fail-fast: false` so
  one PHP version going red doesn't cancel the others).
* Pins each job to the highest PHPUnit release that still supports its PHP
  version, so PHPUnit upstream churn doesn't break older PHP runners.
* Installs YOURLS (default: `1.10.2`) into a temporary directory and runs
  your plugin's PHPUnit suite against it.

> :information_source:  Drop any rows from the matrix you don't want to support.
> The minimum YOURLS 1.10 baseline is PHP 7.4, so 7.4 is the floor here.

# Using Composer instead of a global PHPUnit

If you prefer to keep your dependencies in `composer.json` instead of relying
on the GitHub-Actions-supplied `phpunit:` tool, the test suite ships a
`composer.json` so you can simply `require --dev` it:

```bash
composer require --dev \
    "yourls/test-suite-for-plugins:dev-main" \
    --prefer-source
```

Then run PHPUnit from your project's vendor directory:

```bash
vendor/bin/phpunit -c ./test-suite/src/phpunit.xml
```

# Automatically check if there's a new YOURLS release

Maybe your plugin is fine as-is and you won't update it for years. But maybe a future YOURLS version will change something and break it ? Here's how to find out.

Create and commit two files :
* An empty `.github/.latest-yourls-release`, that will contain the latest [YOURLS release](https://github.com/YOURLS/YOURLS/releases), eg `1.10.2`
* A workflow named `.github/workflows/check-yourls-release.yml` with the following code :

```yml
name: Check if new YOURLS release

on:
  # Run every Monday
  schedule:
    - cron:  '37 13 * * 1'
  # Also allow manually triggering the workflow.
  workflow_dispatch:

jobs:
  get-version:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Fetch release version
        run: |
          curl -sL https://api.github.com/repos/yourls/yourls/releases/latest | \
          jq -r ".tag_name" > .github/.latest-yourls-release

      - name: Commit and push if change
        id: commit-if-new
        run: |
          git diff
          git config user.name "github-actions"
          git config user.email "github-actions@github.com"
          git add -A
          if git commit -m "New YOURLS release" ; then
            echo "NEWVERSION=new" >> "$GITHUB_OUTPUT"
            git push
          fi

      - name: Create Issue on new release
        if: steps.commit-if-new.outputs.NEWVERSION == 'new'
        uses: peter-evans/create-issue-from-file@v5
        with:
          token: ${{ secrets.GITHUB_TOKEN }}
          title: New YOURLS release !
          content-filepath: .github/.latest-yourls-release
```

What it does :
* Runs manually and automatically once a week (given the release pace of YOURLS, you could even safely run this once a month), and downloads the latest YOURLS tag
* Updates `.github/.latest-yourls-release` if there's a new release
* Opens a new issue if there's a new release, as a reminder to check things

Happy automating !
