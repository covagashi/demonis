# Informe sprint S05c: `Fight` partido por fases

Estado: **HECHO** (17-oct-2026). Ejecutor: Claude (sesión única).

`game/src/fight/Fight.kt` pasa de 6.753 a 1.481 líneas. 64 de sus 173 funciones (las de más de
cinco líneas) viven en siete ficheros de extensiones `game/src/fight/Fight<Fase>.kt`. Mismo contrato
que S05b: `fun Fight.m()`, cuerpos sin tocar, comprobado por
`tools/audit/s05b/moved-bodies.py --class Fight` (0 diferencias contra `ff01a38`, paso nuevo del CI)
y reproducible con `tools/audit/s05b/moves-fight.sh` (resultado idéntico byte a byte).

## Resultado

| Fichero | Funciones | Líneas |
| --- | --- | --- |
| `FightRewards.kt` (`getGE`) | 1 | 1.621 |
| `FightEnd.kt` (abandono, fin, victoria, derrota) | 11 | 1.045 |
| `FightPlacement.kt` (inicio, unirse, colocación, orden) | 22 | 1.042 |
| `FightActions.kt` (hechizos, cuerpo a cuerpo, movimiento, muerte, trampas) | 13 | 1.019 |
| `FightTurns.kt` (turnos e invocaciones controlables) | 13 | 551 |
| `FightConnection.kt` (desconexión y reconexión) | 2 | 130 |
| `FightPackets.kt` (`GTL`, información de combate) | 2 | 75 |
| `Fight.kt` (estado, constructores, `companion`, accesos) | 109 | 1.481 |

- 8 funciones `@Synchronized` pasan a `return synchronized(this) { ... }`.
- 45 ficheros ganan `import fight.<función>`. Algunos sobran (`.cast(` con receptores que no son
  `Fight`): son inocuos y la regla `UnusedImports` de detekt está desactivada.
- Las herramientas de S05b aceptan `--class Fight`. Los ficheros de extensiones se reconocen por
  `<Clase>[A-Z]*.kt`, que deja fuera `Fighter.kt`.
- Lo que el traslado dejaba sin uso, el `log` de `Fight.kt`, se retira en el propio `moves-fight.sh`
  en vez de ir a la línea base de detekt.

## Comandos y salida

```text
./gradlew build detekt                              BUILD SUCCESSFUL
tools/unsafe-calls-ratchet.sh                       game 8029 (8029), login 158 (158)
tools/logging-ratchet.sh                            0 y 0
python3 tools/audit/literal-diff.py                 pendientes=0
python3 tools/audit/traps.py                        pendientes=0 sobrantes=0
python3 tools/audit/s05b/moved-bodies.py --class Fight   funciones: 173, trasladadas: 64, diferencias: 0
python3 tools/audit/s05b/moved-bodies.py            Player: 0 diferencias
python3 tools/audit/s05/moved-bodies.py             GameClient: 0 diferencias
tools/audit/s05b/moves-fight.sh (desde ff01a38)     idéntico
```

detekt: el conjunto de incidencias (regla y firma) de `Fight.kt` antes y de `Fight.kt` más
extensiones después es el mismo, salvo la firma de `UnusedPrivateMember getSpecificCell` (ahora
`fun Fight.getSpecificCell`). El resto de módulos no cambia.

Suite con cobertura:

- Primera pasada: `pass=21 skip=2 fail=7`, todos `no AYK` por tiempo. La máquina estaba sin memoria
  (15 de 15 GB, swap llena, carga 65 por un proceso de scraping del usuario). Repetidos los siete:
  cinco PASS y dos SKIP posicionales (sin el reset de la suite).
- Segunda pasada, con memoria libre: `pass=29 skip=1 fail=0`, primer guardado en 1,2 s.

| Clase | Base | Ahora |
| --- | --- | --- |
| `game.GameClient` (+ handler) | 23,1 % | 25,4 % |
| `fight.Fight` (+ `Fight*Kt`) | 35,2 % | 35,6 % |
| `client.Player` (+ `Player*Kt`) | 32,6 % | 33,2 % |
| `fight.ia.*` | 13,1 % | 13,8 % |
| `common.Formulas` | 29,5 % | 26,8 % |
| total game | 27,2 % | 27,8 % |

`common.Formulas` baja 2,7 puntos sin que el sprint lo toque. Sus ramas dependen del azar de los
combates (críticos, esquivas, golpes fallados) y ya ha variado entre 26,4 y 29,4 % en las suites de
estos días. La línea base no se actualiza.

## Dudas abiertas

| # | Duda | Propuesta |
| - | ---- | --------- |
| 1 | `getGE` sigue siendo una función de 1.576 líneas | Partirla por dentro cambia cuerpos: va en un paso aparte con smokes de recompensas por tipo de combate |
| 2 | Umbral de cobertura para filas que dependen del azar (`fight.ia.*`, `common.Formulas`) | Subir el umbral de esas filas a 3 puntos en `coverage_summary.py` |
