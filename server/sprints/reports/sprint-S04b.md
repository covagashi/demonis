# Informe sprint S04b: red de tests del servidor antes de partir clases

Estado: **HECHO** (16-oct-2026). Ejecutor: Claude (sesión única, en dos tramos).

La suite de smokes pasa de 20 a 28 escenarios y ahora recorre lo que S05 va a reescribir: un
combate completo hasta las recompensas con turnos de IA, una derrota, la primera sala de una
mazmorra, un oficio, la forjamagia moderna, el banco y las monturas. Hay una medida objetiva de
lo que cubre (JaCoCo sobre el game del Docker) con línea base guardada. Por el camino, el smoke de
oficio destapó un fallo de conversión que dejaba a cinco oficios sin ninguna habilidad.

## Resultado

Cobertura de líneas del game bajo la suite completa (`tools/smoke/coverage.sh`, JaCoCo):

| Clase | Antes (suite de 20) | Ahora (suite de 28) | Líneas cubiertas |
| --- | --- | --- | --- |
| `game.GameClient` | 20,8 % | 23,1 % | 1.341 -> 1.491 de 6.442 |
| `fight.Fight` | 28,1 % | 35,2 % | 1.245 -> 1.559 de 4.424 |
| `fight.Fighter` | 36,7 % | 37,9 % | 375 -> 387 de 1.021 |
| `client.Player` | 28,2 % | 32,6 % | 1.370 -> 1.586 de 4.861 |
| `fight.ia.*` | 9,8 % | 13,1 % | 607 -> 815 de 6.204 |
| `fight.spells.*` | 26,5 % | 27,6 % | 579 -> 604 de 2.185 |
| `job.*` | 19,5 % | 44,7 % | 432 -> 989 de 2.214 |
| `entity.mount.*` | 21,1 % | 21,4 % | 151 -> 153 de 714 |
| `common.SocketManager` | 33,5 % | 37,8 % | 698 -> 788 de 2.082 |
| `common.Formulas` | 21,4 % | 29,5 % | 226 -> 312 de 1.056 (sin contar los tests unitarios) |
| total game | 23,9 % | 27,2 % | 21.158 -> 24.066 de 88.337 |

La línea base nueva está en `tools/smoke/coverage-baseline.tsv`; `coverage.sh` falla si una fila baja
más de 0,5 puntos.

El objetivo orientativo de la spec (el doble en `GameClient`, `Fight` y `Player`) no se alcanza; ver
"Por qué no se dobla" más abajo.

## Qué se hizo

| Tarea | Entregable |
| --- | --- |
| T1 | `docker/coverage.compose.yml` (clases del `installDist` del host y agente JaCoCo en el game), `tools/smoke/coverage.sh`, tarea `smokeCoverageReport` en `game/build.gradle`, `tools/smoke/coverage_summary.py` y `coverage-baseline.tsv` |
| T2 | `dofus_proto.py`: `admin` (paquete `BA`), `console_text`, `wait_for`, `parse_ge`. `smoke_fight.py`: bucle de combate, `spawn_and_attack`, `leave_fight` y `ensure_alive` |
| T3 | Ocho smokes nuevos (tabla siguiente), en `run_all_demonis.sh` al final de la suite |
| T4 | `game/test/common/FormulasCaracterizacionTest.kt`: 10 tests de fórmulas puras (experiencia de oficio y de forjamagia, probabilidades de forjamagia, placaje, energía de montura, dopeuls, coste de hechizos, pérdida de energía) |
| T5 | Suite tres veces seguidas sin fallos y línea base final |

| Smoke | Qué comprueba |
| --- | --- |
| `demonis_fight_end_smoke.py` | Dos Tofus generados con `SPAWN`; Mully pasa el primer turno para que juegue la IA (mover y atacar, `GTS`/`GTF` de cada Tofu); Flecha Mágica; `GA;103` de cada muerte; `GE` con Mully ganador, experiencia ganada, experiencia nueva = anterior + ganada, Tofus muertos y botín |
| `demonis_fight_lose_smoke.py` | Vida al 1 % contra tres Bouftous; `GE` perdedor, `Im034;665` (5 × nivel 133) y energía real 665 menor, reaparición en el punto de guardado (`GDM` tras el `GI`) |
| `demonis_fight_team_smoke.py` | Ougi se une durante la colocación (`GA903`, `Fight.joinFight`, que ningún smoke ejecutaba); `GE` con los dos jugadores ganadores y los dos Tofus perdedores |
| `demonis_dungeon_smoke.py` | Donjon des Tofus, sala 1 (mapa 9521, ocho Tofus fijos): ocho muertes, victoria y paso a la sala 2 (`GDM|9523`) por `endfight_action` |
| `demonis_job_smoke.py` | Sierra del mapa 898, habilidad 101: `ECK3`, 20 maderas (`EMKO+`), `EcK;459` (Planche en Frêne), `JX` |
| `demonis_fm_smoke.py` | Taller de cordomago del mapa 8731: `YFM|S` lista botas y runa; `YFM|C` confirmado con resultado (`SC`/`SN`/`EC`), runa consumida |
| `demonis_bank_smoke.py` | `.banque`: coste de apertura (`Im020;263` y kamas del `As`), kamas y objeto dentro y fuera (`EsKG`, `EsKO±`, `OR`/`OAKO`), `EV` |
| `demonis_mount_smoke.py` | Ficha `Rd`, reparto de experiencia `Rx50` y tope `Rx200 -> Rx90`, renombrar (`Rn` y ficha nueva), montar y desmontar (`Rr+`/`Rr-`); deja todo como estaba |

## Fallo real encontrado: cinco oficios sin habilidades (`55969fd`)

`job/JobConstant.kt`, `getPosActionsToJob`: el conversor tradujo `case JOB_MINEUR: { ... }`
(`JobConstant.java:396` y siguientes) como `JOB_MINEUR -> { { ... } }`. En Kotlin la llave interior
es una lambda que nadie invoca, así que minero, pescador, alquimista, leñador y campesino no tenían
ninguna habilidad de recolección ni de taller: el servidor respondía "Oficio ausente o nivel de
oficio insuficiente" a cualquier árbol, mineral, pez, cereal o taller de esos oficios. El
compilador no avisa porque la lambda es el valor descartado de una rama de `when`. Se quita el par
de llaves interior. `tools/audit/lambda-blocks.py` (paso nuevo del CI) falla si vuelve a aparecer
un bloque con contenido dentro de una lambda así; daba 5 antes del arreglo y 0 después. Las otras
82 coincidencias del patrón (`CommandAdmin`, `GameClient`, `GameCase`) son lambdas vacías seguidas
del cuerpo real: inofensivas.

## Arreglo del login verificado

El `UPDATE accounts` con `banned` como 0/1 (`301d0bc`, del tramo anterior) queda comprobado: en las
tres suites el login no registra ni un error de `factory.Account` (antes, 48 por suite).

## Lo que se aprendió de las fixtures

- **Energía.** Cada derrota cuesta 5 × nivel de energía (665 para Mully). `demonis_fight_smoke.py`
  se rinde en cada suite, así que tras unas cuantas Mully quedaba en funeral y los smokes de combate
  se saltaban. `ensure_alive` hace siempre el ciclo completo (`GF` a fantasma, `RES`, `ENERGIE`,
  `LIFE 100`): el indicador de muerte se guarda aunque la energía vuelva a ser positiva.
- **Grupos generados.** No son fijos y echan a andar: el ataque se manda nada más aparecer el
  grupo y se reintenta. `demonis_fight_smoke.py` elegía "el último grupo del `GM`", que según el
  arranque era uno aleatorio lejano; ahora ataca el adyacente.
- **Fin de combate.** La reaparición y el paso de sala son acciones pendientes que se aplican con
  el `GI` que el cliente manda al cerrar la pantalla de resultados.
- **Equipo.** En Demonis los oficios no piden herramienta (`DemonisJobs.TOOLLESS`).
  `demonis_items_smoke.py` deja a Mully sin botas (equipa otra cosa en el hueco 5 y la quita); el
  reinicio de la suite devuelve arma y botas a su sitio.
- **Tiempos.** Con JaCoCo el game tarda más: el turno de cinco Tofus supera los 25 s y el `GM` de
  entrada puede llegar tarde; esperas a 90 s en combate y un segundo `GI` en el smoke de movimiento.

## Por qué no se dobla la cobertura

Lo que falta está muy repartido: en `GameClient` quedan 4.951 líneas sin cubrir en unos 300
métodos, y el mayor (`movementItemOrKamas`, 667) mueve objetos y kamas en todos los tipos de
intercambio: tiendas, recaudadores, cofres, mercantes, cercados y oficios en serie. En `Fight`, la
mitad de lo que falta es `getGE` (623 líneas: ramas de prismas, recaudadores, conquista, desafíos)
y los constructores de los tipos de combate que ningún smoke abre (agresión, recaudador, prisma,
koliseo). Doblarlo supone decenas de escenarios más, cada uno con su fixture (gremio, casa,
recaudador, alineamiento), y no es lo más útil antes de S05.

Lo útil para S05 es tener el hueco delante en cada manejador. `coverage.sh` lista ahora los métodos
de `GameClient`, `Fight` y `Player` con más líneas sin cubrir; la regla para S05 queda así: antes
de partir un manejador, si sale en esa lista, primero su smoke.

## Comprobaciones

```
./gradlew build detekt                      # verde, 31 tests (21 + 10)
tools/unsafe-calls-ratchet.sh               # game 8029, login 158
tools/logging-ratchet.sh                    # 0 y 0
python3 tools/audit/literal-diff.py         # pendientes=0
python3 tools/audit/traps.py                # pendientes=0
python3 tools/audit/lambda-blocks.py        # 0 pendientes
tools/smoke/coverage.sh --update            # pass=27 skip=1 fail=0 (suite 1, con JaCoCo)
tools/smoke/run_all_demonis.sh              # pass=27 skip=1 fail=0 (suite 2, imagen nueva)
tools/smoke/run_all_demonis.sh              # pass=27 skip=1 fail=0 (suite 3)
```

## Pendiente

Nada que impida cerrar el sprint. La imagen del game ya está reconstruida con el arreglo de
`JobConstant` (las suites 2 y 3 corren sobre ella).

- El SKIP que queda es el de siempre: la primera pasada de `demonis_npc_smoke.py` es posicional.
- Para S05: cubrir los métodos que lista `coverage.sh` antes de partir cada manejador.
