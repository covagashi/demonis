# Sprint 40: sin agresiones

**Estado:** HECHO (5-nov-2026, informe en `reports/sprint-40.md`). Fase W6 de `../../docs/hoja-de-ruta.md`. **Depende de:** nada.
**Ejecutor:** SONNET; OPUS revisa los efectos sobre alineamientos y honor.

## Objetivo

Que nadie pelee sin quererlo (decisión del usuario, 4-nov-2026): ni los monstruos atacan solos al
acercarse ni un jugador puede agredir a otro en el mapa. El PvP queda en el Kolizeum (y en el
fantasma del sprint 44).

## Lectura

- `../../server/game/src/area/map/GameMap.kt` (aggro de grupos, líneas 1118 y 2420;
  `mapNoAgression`).
- `../../server/game/src/entity/monster/Monster.kt` (`aggroDistance`).
- `../../server/game/src/client/PlayerAlignment.kt` y `Player.kt` (agresión entre jugadores,
  honor, alas).
- Cliente: la acción de agredir en el menú de jugador de `@dc/ui` y su paquete.

## Tareas

- **T1. Monstruos**: los grupos ya no lanzan combate por distancia. Opción de configuración
  `options.monsterAggro` (por defecto apagada) en lugar de borrar el código, con test.
- **T2. Jugadores**: el servidor rechaza la agresión fuera del Kolizeum con un mensaje claro;
  opción `options.playerAggression` (por defecto apagada). Los prismas y percepteurs siguen
  pudiéndose atacar como hoy salvo que el usuario diga lo contrario (pregunta 1).
- **T3. Cliente**: la acción de agredir desaparece del menú del jugador y los avisos de "puedes
  ser agredido" se quitan.
- **T4. Honor y alas**: el honor deja de moverse por agresiones. El rango de las alas se congela
  hasta que la liga del sprint 45 lo sustituya por la división. Se documenta en
  `../docs/decisions.md`.

## Preguntas para el usuario al empezar

1. Ataques a prismas y percepteurs: se mantienen o se quitan también. **Firmada (5-nov-2026):
   se mantienen.**

## Preguntas abiertas

| # | Pregunta | Decisión |
|---|---|---|
| 1 | (T4) ¿Qué mueve el honor y el rango de las alas sin agresiones? | Solo la agresión movía el honor de un jugador; bajar las alas deja de costar el 5 %. Se queda la pérdida de 500 al abandonar o morir en una conquista. Provisional del orquestador |
| 2 | (T3) ¿Qué quita el cliente? | Nada visible: nunca tuvo la acción de agredir; un test lo fija |

## Comprobaciones

- `./gradlew build detekt` y `pnpm check` en verde.
- Bot: cruza un mapa con grupos agresivos sin entrar en combate; un intento de agresión entre dos
  cuentas se rechaza.
