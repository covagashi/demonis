# Sprint 36: fuera Héroes y multicuenta

**Estado:** PENDIENTE. Fase F2 de `../../docs/hoja-de-ruta.md`. **Depende de:** nada.
**Ejecutor:** OPUS para el corte en el cliente (toca la arquitectura de sesiones); SONNET para el servidor y los tests.

## Objetivo

Que una cuenta controle a un solo personaje. Desaparecen el modo Héroes, el modo maestro y los
comandos de multicuenta, en el cliente y en el servidor.

## Lectura

- `../docs/heroes.md`, `../docs/heroes-formations.md`, `../docs/ARCHITECTURE.md` §"Modo Héroes".
- `../apps/desktop/src/main/sessionHost.ts` (hasta 8 conexiones, h1 a h8).
- `../packages/game-core/src/heroes/` (manager, follow, formation, fight-events, transfer, plans, team-client).
- `../../server/game/src/feature/heroes/` y `../../server/game/src/game/handler/DemonisPackets.kt:63-65` (`YHT|`, `YHQ|`, `YHQE1`).
- `../../server/game/src/command/CommandPlayer.kt`: comandos `maitre`, `resetmaitre`, `getmaster`, `getslave`, `slavepass`, `controlinvo`, `multi`, `commandemulti` y los que dependan de ellos.

## Tareas

- **T1. Inventario.** Lista de todo lo que toca Héroes o multicuenta en los dos lados (unos 22 ficheros
  en el servidor: `GameClient.kt`, `Player.kt`, `FightRewards.kt`, `DialogPackets.kt`,
  `RapidStuffPackets.kt`…). Cada punto con la decisión: borrar, simplificar o conservar porque lo usa otra cosa.
  No confundir con `mode.heroic` (`Config.HEROIC`), que es el modo heroico de monstruos y se queda.
- **T2. Cliente.** `SessionHost` pasa a una sola sesión; se borra `packages/game-core/src/heroes/` y la UI
  asociada (selector de héroe, formaciones, `controlledId` en pelea vuelve a ser el propio personaje).
- **T3. Servidor.** Se borra `feature/heroes/`, los paquetes `YH*` y los comandos de T1. El reparto de botín
  y XP vuelve al de grupo normal.
- **T4. Limpieza.** Borrar `docs/heroes*.md` del cliente y `server/management-web/public/docs/heroes*.html`;
  actualizar `ARCHITECTURE.md`, `fight.md` y el i18n.

## Comprobaciones

- `pnpm check` en verde; `./gradlew build detekt` en verde en `server/`.
- `grep -ri "heroes\|maitre\|YHQ" client/packages client/apps server/game/src` solo devuelve lo justificado en T1.
- e2e: login, moverse, pelear y ganar con un personaje; un grupo de dos cuentas normales reparte bien el botín.

## Fuera de alcance

Los compañeros con IA (sprint 37).
