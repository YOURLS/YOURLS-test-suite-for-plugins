# YOURLS test suite for plugins [![Listed in Awesome YOURLS!](https://img.shields.io/badge/Awesome-YOURLS-C5A3BE)](https://github.com/YOURLS/awesome-yourls/)

> A PHPUnit tool for YOURLS plugins.


## About

The **YOURLS test suite for plugins** is a tool to test YOURLS plugins with standard PHPUnit tests.

This tool assumes basic knowledge of command line tools and of the [PHPUnit](https://phpunit.de/ "PHPUnit") framework.

## Usage

0. **Have a plugin with tests**  
    See the short [how-to guide](HOWTO.md) about writing unit tests for YOURLS plugins.

1. **Install the YOURLS test suite for plugins**  
    In `my-cool-plugin/` :
    ```shell
    $ git clone https://github.com/YOURLS/YOURLS-test-suite-for-plugins test-suite
    ```

2. **Install the YOURLS test suite and the testing database**  
    ```shell
    $ bash test-suite/src/install-test-suite.sh <db-name> <db-user> <db-password> [db-host, default localhost] [YOURLS version, default 1.10.2]
    ```
    Examples  :
    ```shell
    $ bash test-suite/src/install-test-suite.sh yourlstest root ""
    $ bash test-suite/src/install-test-suite.sh yourlstest mydbuser mydbpassword mysql.myserver.com:666 1.10.2
    ```

3. **Run your plugin unit tests**  
    Once you have written unit tests, run them :
    ```sh
    $ phpunit -c ./test-suite/src/phpunit.xml
    ```
    Or with a Composer-managed PHPUnit:
    ```sh
    $ vendor/bin/phpunit -c ./test-suite/src/phpunit.xml
    ```
    Expected result would be something like :
    ```sh
    $ phpunit -c ./test-suite/src/phpunit.xml
    YOURLS installed, starting PHPUnit

    Plugin Loaded : My cool plugin by Joe (my-cool-plugin/plugin.php)

    PHPUnit 11.5.0 by Sebastian Bergmann and contributors.

    ......                                                              3 / 3 (100%)

    Time: 00:00.007, Memory: 22.00 MB

    OK (3 tests, 6 assertions)
    $
    ```
4. **Automate tests**  
   On a GitHub repository, set up GitHub Actions to automatically run tests when your plugin code changes, or when there's a
   new version of YOURLS available. See the [workflows](WORKFLOWS.md) guide. The default workflow tests on PHP 7.4 → 8.5
   against YOURLS 1.10.

## Compatibility

| Component   | Supported versions                       |
|-------------|------------------------------------------|
| YOURLS      | 1.8.x, 1.9.x, 1.10.x (default: `1.10.2`) |
| PHP         | 7.4, 8.0, 8.1, 8.2, 8.3, 8.4, 8.5        |
| PHPUnit     | 9, 10, 11, 12 (paired with PHP version)  |

## License

Free software. Do whatever the hell you want with it.
YOURLS is released under the [MIT license](LICENSE).
