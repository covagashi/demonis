# Sprint S07: sincronización con upstream 1.8.102

| Campo              | Valor                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------- |
| Ejecutor principal | Claude. Traducción Java a Kotlin por funciones, en serie                                    |
| Depende de         | S06 `HECHO`                                                                                 |
| Carril             | S                                                                                           |
| Desbloquea         | Las pantallas del panel 1.8.102 que dependen del game (bouclier runique) y el cliente de upstream |

## Objetivo

El game Kotlin hace lo mismo que el Java 1.8.102 de `Demonis/02-game/src`. El port partió de la
1.8.60 (commit `39c3fe6`). El delta son 43 ficheros modificados y 28 nuevos, unas 5.000 líneas
(3.000 de código, 1.700 de datos de terreno y 700 de copias `.before-*` que no son código).

## Por qué se abre sin decisión explícita

La sincronización estaba "pendiente de decisión" desde el 15-oct-2026. El usuario pidió el
17-oct-2026 seguir con los sprints sin parar, y era lo único que quedaba en la hoja de ruta del
servidor. Además, el panel PHP 1.8.102 (S06) ya lo usa. Cada parte va en su propio commit, así que
se puede parar en cualquier punto.

## Reglas

1. Cada cambio cita el Java 1.8.102 (`Fichero.java:línea`).
2. Por funciones, no por ficheros: muchos cambios en clases existentes llaman a clases nuevas.
3. Ningún `!!` nuevo (ratchet). Las incidencias de detekt nuevas se corrigen; solo van a la línea
   base las que son deliberadas en upstream (excepciones tragadas con comentario).
4. Los cuerpos de funciones que S05, S05b y S05c trasladaron y S07 cambia se anotan en los
   `moved-allow.tsv` con su motivo.
5. Tras cada parte: build, detekt, ratchets, comprobadores de traslado y suite de smokes.

## Partes

| Parte | Qué | Estado |
| --- | --- | --- |
| A | IA de monstruos (`MonsterTurnTrace`, `AbstractIA`, `IA38`, `IAHandler`), opciones nuevas de `GameplayOptions`, fallo crítico de arma, escudo porcentual | hecha |
| B | Casilla dedicada de piedra de alma (`SoulStoneSlot`, posición 17, `YSS1`, captura, conjuntos rápidos) | hecha |
| C | Bouclier runique (`feature/runeshield/*`, columna `rune_shield_state`, HDV, botín, intercambio de alimentación) | hecha |
| D | Previsualización de combate (`fight/preview/CombatPreview`, `ModernCombatPreview`, `Formulas.previewDamage`, `YPV`) | hecha |
| E | Fabricación desde el banco (`feature/craft/*`, `YCF`) | hecha |
| F | Exploración de Frigost, `MapPrefetch` (`YMP`), `ModernTerrainData`, navegación | hecha |
| G | Arreglos sueltos: certificados de Dopeul, `NpcQuestion`, `CommandPlayer`, `AutoHdvManager`, `PlayerData`, `HeroTeamActions.travel`, clases modernas | hecha |

## Contrato con el cliente

Upstream exige que el cliente anuncie `YSS1` antes de `GC` (si no, rechaza la entrada al juego) y
añade los paquetes `YCF`, `YPV` y `YMP`. Se porta tal cual: el helper de los smokes envía `YSS1` como
el cliente de upstream, y el cliente TS del monorepo tendrá que hacerlo también (anotado en el backlog).

## Base de datos

Los dumps 1.8.102 (`Demonis/00-kit/db-1.43.7`, 15-oct-2026) traen el esquema nuevo, así que una base
nueva ya sale bien. Una base importada de los dumps 1.8.60 se migra con `docker/migrate-1.8.102.sh`:
aplica `docker/db-init/20-migrations.sql` (columna `rune_shield_state`, recibos del bouclier y de la
fabricación, índices de HDV) y recarga desde el dump 1.8.102 solo las tablas estáticas que cambiaron
(plantillas, drops, mapas, PNJ, celdas con script, subáreas, zaaps), sin tocar personajes ni objetos.

## Criterios de aceptación

```bash
cd server
./gradlew build detekt && tools/unsafe-calls-ratchet.sh && tools/logging-ratchet.sh
python3 tools/audit/s05/moved-bodies.py && python3 tools/audit/s05b/moved-bodies.py && python3 tools/audit/s05b/moved-bodies.py --class Fight
sg docker -c tools/smoke/run_all_demonis.sh       # fail=0
```
