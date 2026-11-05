# Sprint 41: telemetría y logs

**Estado:** HECHO (5-nov-2026, informe en `reports/sprint-41.md`). Fase W7. **Depende de:** sprint 35 (la pasarela recibe los informes del
cliente).
**Ejecutor:** SONNET; OPUS para el esquema de eventos y la privacidad.

## Objetivo

Saber qué pasa en el servidor publicado (errores, caídas, jugadores) y si el juego engancha, sin
recoger más datos de los necesarios.

## Lectura

- `../../server/game/src/kernel/Logging.kt` (ficheros propios en `Logs/`) y la configuración de
  logback del login y del game.
- `../../server/docker-compose.yml`.
- `../docs/bridge.md` (para los informes de error del cliente).

## Tareas

- **T1. Logs estructurados**: logback con salida JSON (una línea por evento), rotación diaria y
  retención de 14 días. Cada línea lleva la cuenta, el personaje y un id de sesión cuando los hay.
  Los ficheros propios de `Logging.kt` pasan a ser categorías de logback.
- **T2. Errores del cliente**: el cliente web manda a la pasarela los errores sin capturar y los
  avisos del renderer (con versión, navegador y mapa), con límite por sesión. Se guardan junto a
  los del servidor.
- **T3. Métricas** del servidor en un endpoint Prometheus solo accesible desde Docker: jugadores
  conectados, logins correctos y fallidos, combates por tipo, latencia de la pasarela, errores por
  minuto y memoria de la JVM.
- **T4. Panel** Grafana en `docker-compose.yml` con un tablero de salud y otro de juego, y una alerta
  (por ejemplo, a Discord) si el game se cae o los errores se disparan.
- **T5. Enganche**: consultas sobre la BD de cuentas nuevas por día, retención a 1, 7 y 30 días y
  tiempo de juego, en el tablero de juego. Sin herramientas de terceros.
- **T6. Privacidad**: lista de lo que se recoge y para qué en `../../docs/telemetria.md`, base de la
  página de privacidad del sprint 43. Las IP se guardan solo en los logs de seguridad.

## Comprobaciones

- `./gradlew build detekt` y `pnpm check` en verde.
- Docker arriba: un error forzado en el cliente aparece en los logs; el tablero muestra los
  jugadores del bot conectados.
