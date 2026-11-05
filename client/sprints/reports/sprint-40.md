# Informe del sprint 40: sin agresiones

**Estado:** HECHO (5-nov-2026). Ejecutor: Opus 5.5 (orquestador, sin subagentes).

## Qué se hizo

- **T1. Monstruos.** `options.monsterAggro` (apagada por defecto) sustituye a la antigua
  `monster.aggression.enabled`, que venía encendida. `MobGroup.getAggroDistance` devuelve
  `Aggression.aggroDistance(...)`: 0 con la opción apagada, así que ni el corte del camino
  (`GameMap.isAggroByMob`, que usa `PathFinding`) ni la llegada a una celda
  (`GameMap.onPlayerArriveOnCell`) lanzan combate. El código del Java sigue ahí. Atacar un grupo a
  propósito (`YAM`, clic en el grupo) no depende de la distancia de agresión y sigue igual.
- **T2. Jugadores.** `options.playerAggression` (apagada). `GamePackets.gameAggro` contesta a un
  `GA906` con el mensaje `cs` «Las agresiones entre jugadores están desactivadas. El PvP se juega
  en el Kolizeum.» antes de cualquier otra comprobación. Es el único camino que abre un combate de
  tipo 1 (`newFight(..., FIGHT_TYPE_AGRESSION)`). Prismas (`gamePrism`) y percepteurs
  (`gameCollector`) no pasan por ahí y se siguen atacando (pregunta 1, firmada). El Kolizeum usa
  su propio emparejamiento (`fight/arena`).
- **T3. Cliente.** No había nada que quitar: el menú del jugador (`selectors/actorMenu.ts`) y las
  acciones sociales (`social/playerActions.ts`) nunca tuvieron agredir, y no hay botón de alas ni
  avisos de «puedes ser agredido». Un test nuevo de `actorMenu.test.ts` fija que ninguna entrada ni
  intención agrede, dentro y fuera de pelea.
- **T4. Honor y alas.** Sin agresiones el honor de un jugador ya no se mueve en combate: solo la
  agresión daba o quitaba honor (en conquista el jugador gana 0, `FightRewards.kt`). Bajar las alas
  costaba el 5 % del honor (`toggleWings('-')`) y ahora no cuesta nada con la agresión apagada, de
  modo que el rango queda congelado hasta la liga del sprint 45. Se queda la pérdida de 500 de honor
  al abandonar o morir en una conquista de prisma (`FightEnd.kt`), porque las conquistas se
  mantienen. Anotado en `docs/decisions.md`.

Las reglas puras están en `server/game/src/feature/aggression/Aggression.kt` con su test.
Configuración nueva en `config.properties.example`, `docker/game.config.properties` y el
`game/config.properties` local; documentada en `server/README.md`.

De paso: la regla 10 de `client/AGENTS.md` decía que cambiaba «al cerrar el sprint 40»; era la
numeración vieja, cuando el 40 era la publicación. Ahora dice sprint 43.

## Comandos y resultados

- `cd server && ./gradlew build detekt`: verde. `AggressionTest`: 3 tests, 0 fallos.
- `cd client && pnpm check`: verde, 474 ficheros, 3838 tests.
- E2E nuevo `tools/bot/e2e/sprint40-no-aggression.e2e.ts`
  (`pnpm exec vitest run --project e2e sprint40`) contra el Docker con la imagen recién construida:
  1. Dcuno salta al mapa 800 (isla de los Wabbits, con grupos naturales), genera un grupo de
     Wabbits (`aggroDistance` 3), salta a otra celda y vuelve andando hasta la celda del grupo: sin
     `GJK` ni `GA;905`/`GA;906`, `state.fight` nulo.
  2. Dcuno manda `GA906<id de Dcdos>` en el mismo mapa: llega
     `cs<font color='#B9121B'>Las agresiones entre jugadores están desactivadas. El PvP se juega en el Kolizeum.</font>`
     y ninguno de los dos entra en combate.

  Resultado: `1 passed` (6,6 s).
- Control en rojo, con las dos opciones a `true` en `game/config.properties` y el game
  reiniciado: el mismo e2e falla. Un grupo natural del 800 ataca a Dcuno nada más llegar
  (`GA0;1;38;...` y `GJK2|0|1|0|45000|4` tras el `TP`) y el rechazo de `GA906` no llega
  (`waitLine(/PvP se juega en el Kolizeum/) timeout`). Opciones vueltas a `false` y e2e de nuevo en
  verde.

Un primer intento en el mapa 10000 pasaba también con la agresión encendida: ese mapa tiene la
bandera «sin agresión» (`capabilities` 1). Por eso el e2e usa el 800.

## Desviaciones

- La clave antigua `monster.aggression.enabled` ya no se lee. Un `config.properties` de otro
  servidor que la tuviera a `true` se queda sin agresión de monstruos hasta que ponga
  `options.monsterAggro=true`.

## Pendiente

Nada.
