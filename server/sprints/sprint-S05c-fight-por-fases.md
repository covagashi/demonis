# Sprint S05c: `Fight` partido por fases

| Campo              | Valor                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------- |
| Ejecutor principal | Claude. Mismo contrato que S05b; criterio solo en el reparto por fases                       |
| Revisión           | Automática: `tools/audit/s05b/moved-bodies.py --class Fight` contra `ff01a38`                |
| Depende de         | S05b `HECHO` (16-oct-2026)                                                                  |
| Carril             | S                                                                                           |
| Desbloquea         | S06 y la sincronización con upstream 1.8.102, con `Fight` legible                           |

## Objetivo

`game/src/fight/Fight.kt` (6.753 líneas, 173 funciones) se queda con el estado del combate, los
constructores, el `companion` y los accesos cortos. La lógica de cada fase pasa a ficheros de
funciones de extensión `game/src/fight/Fight<Fase>.kt`. Ningún cuerpo cambia.

## Contrato

El de S05b (`sprint-S05b-player-por-temas.md`): `fun Fight.m()` en el mismo paquete `fight`, cuerpos
sin tocar, `@Synchronized` a `return synchronized(this) { cuerpo }`, lo privado que lean las
extensiones pasa a público. `Fight` es `final` y su estado lo comparten todas las fases, así que una
clase por fase no aportaría encapsulación y sí obligaría a reescribir los llamadores.

Las herramientas de S05b se generalizan con `--class Fight`. Los ficheros de extensiones se reconocen
por el patrón `<Clase>[A-Z]*.kt` (`Fighter.kt` queda fuera porque sigue una minúscula).

## Reparto

| Fichero | Qué |
| --- | --- |
| `FightPlacement.kt` | Inicio, unirse (jugador, recaudador, prisma, espectador), candados, colocación y orden de juego |
| `FightTurns.kt` | Inicio y fin de turno, control de invocaciones |
| `FightActions.kt` | Hechizos, cuerpo a cuerpo, movimiento, muerte de un luchador, trampas |
| `FightEnd.kt` | Abandono, fin de combate, comprobación de equipos muertos, victoria y derrota |
| `FightRewards.kt` | `getGE` (1.576 líneas): cálculo y paquete de recompensas |
| `FightConnection.kt` | Desconexión y reconexión durante el combate |
| `FightPackets.kt` | `GTL` y la información del combate para la lista de combates |

## Entregables

| Ruta | Qué es |
| --- | --- |
| `game/src/fight/Fight<Fase>.kt` | Siete ficheros de extensiones |
| `tools/audit/s05b/moves-fight.sh` | Reproduce el reparto desde `ff01a38` |
| `tools/audit/s05b/to-extension.py`, `moved-bodies.py` | Aceptan `--class Fight` |
| `tools/audit/audit_common.py`, `tools/smoke/coverage_summary.py` | `Fight.java` y la fila de cobertura de `Fight` suman las extensiones |
| `sprints/reports/sprint-S05c.md` | Informe |

## Criterios de aceptación

```bash
cd server
./gradlew build detekt && tools/unsafe-calls-ratchet.sh && tools/logging-ratchet.sh
python3 tools/audit/s05b/moved-bodies.py --class Fight      # 0 diferencias
python3 tools/audit/traps.py --report build/t.md && python3 tools/audit/literal-diff.py --report build/l.md
sg docker -c tools/smoke/coverage.sh                        # fail=0, sin bajadas
wc -l game/src/fight/Fight.kt                               # menos de 2.000 líneas
```

## Fuera de alcance

Cambiar lo que hace una función, retirar `!!`, renombrar heredados (`getGE`, `canCastSpell1`,
`LvlMoyenJoueurs`...), partir `getGE` por dentro (es una función: partirla sí cambia cuerpos).
