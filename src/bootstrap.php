<?php
/**
 * YOURLS test suite for plugins - bootstrap file
 * @link https://github.com/YOURLS/YOURLS-test-suite-for-plugins
 * @author Ozh
 * @author YOURLS contributors
 */

/**
 * Paths to YOURLS root that will be checked out with Git in this directory.
 * We're not using the current YOURLS root the tested plugin belongs to, as the test suite may be missing or out of date.
 */
define('YOURLS_ABSPATH', dirname(__DIR__) . '/YOURLS');

/**
 * Other paths set to the current plugin directory
 */

// Check if the plugin is within a YOURLS install or not.
// Layout when installed inside YOURLS: <yourls>/user/plugins/<plugin>/test-suite/src/bootstrap.php
// Layout when stand-alone:             <somewhere>/<plugin>/test-suite/src/bootstrap.php
define('YOURLS_PARENT_USER', dirname(__DIR__, 4));
if (
       file_exists(YOURLS_PARENT_USER . '/plugins')
    && file_exists(YOURLS_PARENT_USER . '/languages')
    && file_exists(YOURLS_PARENT_USER . '/pages')
) {
    // The current plugin is within an actual YOURLS install: use the YOURLS directories
    define('YOURLS_PLUGINDIR', YOURLS_PARENT_USER . '/plugins/');
    define('YOURLS_PAGEDIR',   YOURLS_PARENT_USER . '/pages/');
    define('YOURLS_LANG_DIR',  YOURLS_PARENT_USER . '/languages/');
} else {
    // Otherwise use the parent of the plugin folder, so yourls_activate_plugin()
    // can resolve <pluginsdir>/<pluginslug>/plugin.php as expected.
    define('YOURLS_PLUGINDIR', dirname(__DIR__, 3));
}

// YOURLS Unit tests use a sample language file to test translations - don't use it here
define('YOURLS_LANG', '');

// Suppress warnings and notices triggered by YOURLS test suite when redefining constants.
// PHP 8.4 promotes some E_DEPRECATED to E_WARNING, so silence those too.
$errorReportingLevel = error_reporting();
error_reporting(E_ALL & ~E_NOTICE & ~E_WARNING & ~E_DEPRECATED & ~E_STRICT);

// Load YOURLS and its test suite
if (!file_exists(dirname(__DIR__) . '/YOURLS/tests/bootstrap.php')) {
    echo "YOURLS test suite not found. Please run script `install-test-suite.sh`\n";
    exit(1);
}
require_once dirname(__DIR__) . '/YOURLS/tests/bootstrap.php';

// Restore error reporting level
error_reporting($errorReportingLevel);

// Load plugin
$plugin = dirname(__DIR__, 2) . '/plugin.php';
printf("Loading plugin file: %s\n", $plugin);

$plugin_data = yourls_get_plugin_data($plugin);
$activate    = yourls_activate_plugin($plugin);

if ($activate !== true) {
    echo "Failed to activate plugin. Error was: $activate\n";
    exit(1);
}

printf(
    "Plugin Loaded : %s by %s (%s)\n\n",
    yourls_kses_decode_entities($plugin_data['Plugin Name']),
    yourls_kses_decode_entities($plugin_data['Author']),
    basename(dirname($plugin)) . '/plugin.php'
);

// The plugin tests will now start
