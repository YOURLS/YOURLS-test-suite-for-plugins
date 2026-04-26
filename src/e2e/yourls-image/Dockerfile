# YOURLS image used by the e2e Playwright suite.
#
# Built from php:8.4-apache rather than pulling the upstream `yourls:*`
# images, because (1) those bundle whatever PHP version is current — making
# the e2e harness non-deterministic, and (2) the YOURLS images on Docker
# Hub aren't kept consistently in sync with new YOURLS releases.
#
# Pin a different YOURLS version with --build-arg YOURLS_VERSION=1.10.x or
# the YOURLS_VERSION env var on docker compose build.
ARG PHP_VERSION=8.4
FROM php:${PHP_VERSION}-apache

# YOURLS needs mysqli + mod_rewrite. git so composer can install YOURLS'
# deps, unzip / curl for fetching the source.
RUN apt-get update -qq \
    && apt-get install -qq -y --no-install-recommends \
        curl unzip ca-certificates git \
    && docker-php-ext-install mysqli pdo_mysql \
    && a2enmod rewrite \
    && rm -rf /var/lib/apt/lists/*

# Pull composer in from its official image.
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

# Allow .htaccess overrides so YOURLS can rewrite short URLs.
RUN printf '<Directory /var/www/html/>\n\
    AllowOverride All\n\
</Directory>\n' > /etc/apache2/conf-available/yourls.conf \
    && a2enconf yourls

WORKDIR /var/www/html

ARG YOURLS_VERSION=1.10.2
ENV YOURLS_VERSION=${YOURLS_VERSION}

# Fetch the requested YOURLS tag and let composer resolve its runtime deps.
# `--ignore-platform-req=php` keeps composer from refusing to install when
# YOURLS' composer.json declares a PHP constraint we don't quite satisfy
# (typical when testing on a yet-to-be-released PHP).
RUN curl -fsSL "https://github.com/YOURLS/YOURLS/archive/refs/tags/${YOURLS_VERSION}.tar.gz" \
        -o /tmp/yourls.tgz \
    && tar -xzf /tmp/yourls.tgz -C /tmp \
    && cp -a "/tmp/YOURLS-${YOURLS_VERSION}/." /var/www/html/ \
    && rm -rf /tmp/yourls.tgz "/tmp/YOURLS-${YOURLS_VERSION}" \
    && composer install --no-dev --optimize-autoloader --no-progress --no-interaction \
        --ignore-platform-req=php --ignore-platform-req=php+ \
    && chown -R www-data:www-data /var/www/html

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["apache2-foreground"]
