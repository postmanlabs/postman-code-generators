#!/bin/bash
set -ev; # stop on error

echo "Installing dependencies required for tests in codegens/php-httprequest2"
composer global require pear/http_request2:2.8.0
VENDOR="$(composer global config home)/vendor/pear"
echo "include_path=\".:/usr/share/php:$VENDOR/http_request2:$VENDOR/net_url2:$VENDOR/pear_exception\"" | sudo tee "$(php -r 'echo PHP_CONFIG_FILE_SCAN_DIR;')/99-http-request2.ini"
php -r "require_once 'HTTP/Request2.php'; echo 'HTTP_Request2 loaded', PHP_EOL;"
