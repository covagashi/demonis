# Imagen del servidor Demonis Kotlin. Contexto: server/. Targets: login, game, gateway.
#   docker compose build          (desde server/)
# El stage build compila con el wrapper de Gradle (JDK 21 = toolchain del build.gradle).

FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY gradlew settings.gradle build.gradle gradle.properties ./
COPY gradle ./gradle
COPY game/build.gradle game/build.gradle
COPY login/build.gradle login/build.gradle
COPY gateway/build.gradle gateway/build.gradle
COPY telemetry/build.gradle telemetry/build.gradle
# Descarga la distribución de Gradle y las dependencias en una capa que se cachea mientras
# no cambien los build.gradle (builder clásico de Docker: sin BuildKit).
RUN ./gradlew --no-daemon -q dependencies > /dev/null || true
COPY telemetry/src telemetry/src
COPY game/src game/src
COPY login/src login/src
RUN ./gradlew --no-daemon -q :game:installDist :login:installDist \
    && cp -r game/build/install/game /opt/game \
    && cp -r login/build/install/login /opt/login
# La pasarela va aparte para que un cambio suyo no recompile login y game.
COPY gateway/src gateway/src
RUN ./gradlew --no-daemon -q :gateway:installDist \
    && cp -r gateway/build/install/gateway /opt/gateway

FROM eclipse-temurin:21-jre AS runtime-base
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh && mkdir -p /app && chmod 777 /app
WORKDIR /app
ENV HOME=/tmp
ENTRYPOINT ["/entrypoint.sh"]

FROM runtime-base AS login
COPY --from=build /opt/login /opt/login
COPY docker/login.config.properties /embedded/config.properties
CMD ["/opt/login/bin/login"]

FROM runtime-base AS game
COPY --from=build /opt/game /opt/game
COPY docker/game.config.properties /embedded/config.properties
CMD ["/opt/game/bin/game"]

# Pasarela WebSocket (sprint 35): no lee config.properties, solo variables GATEWAY_*.
FROM eclipse-temurin:21-jre AS gateway
COPY --from=build /opt/gateway /opt/gateway
ENV HOME=/tmp
CMD ["/opt/gateway/bin/gateway"]
