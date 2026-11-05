# Panel PHP de upstream (Demonis/04-Management/Web/public) para el Docker de Linux (sprint S06).
# Contexto: raíz del monorepo (lo fija docker-compose.yml), para leer Demonis/ sin modificarlo.
FROM php:8.3-apache

RUN apt-get update \
    && apt-get install -y --no-install-recommends mariadb-client libzip-dev libpng-dev libjpeg62-turbo-dev \
        libfreetype6-dev libonig-dev patch \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j"$(nproc)" pdo_mysql mysqli mbstring zip gd \
    && rm -rf /var/lib/apt/lists/*

# El panel de upstream sin los vídeos de la documentación (646 MB, se montan aparte), con los finales
# de línea normalizados a LF y los parches de server/panel/patches aplicados.
COPY Demonis/04-Management/Web/public /var/www/html
COPY server/panel/patches /opt/demonis-panel/patches
RUN cd /var/www/html \
    && sed -i 's/\r$//' bootstrap.php demonis-paths.php api.php \
    && for p in /opt/demonis-panel/patches/*.patch; do patch -p1 --forward < "$p"; done \
    && mkdir -p assets/videos /opt/demonis-wamp/logs

# Panel en español (sprint S09): sustituye los textos visibles según server/panel/i18n/es.json. Falla
# si un texto traducido ya no aparece (upstream cambió): se regenera la tabla con «extract».
COPY server/panel/i18n /opt/demonis-panel/i18n
RUN php /opt/demonis-panel/i18n/panel-i18n.php apply /var/www/html /opt/demonis-panel/i18n/es.json

COPY server/panel/ops /opt/demonis-ops
COPY server/panel/apache-demonis.conf /etc/apache2/conf-enabled/demonis.conf
COPY server/panel/entrypoint.sh /usr/local/bin/demonis-panel-entrypoint
RUN chmod +x /usr/local/bin/demonis-panel-entrypoint \
    && sed -i 's/^Listen 80$/Listen ${DEMONIS_PANEL_BIND}:${DEMONIS_PANEL_PORT}/' /etc/apache2/ports.conf \
    && sed -i 's/<VirtualHost \*:80>/<VirtualHost *:${DEMONIS_PANEL_PORT}>/' /etc/apache2/sites-available/000-default.conf

# DEMONIS_PANEL_BIND: 0.0.0.0 para la LAN (local); 127.0.0.1 en la VPS, donde se entra por túnel SSH.
ENV DEMONIS_PANEL_BIND=0.0.0.0 DEMONIS_PANEL_PORT=8088 DEMONIS_PROJECT_ROOT=/demonis DEMONIS_OPS_DIR=/opt/demonis-ops
ENTRYPOINT ["demonis-panel-entrypoint"]
CMD ["apache2-foreground"]
