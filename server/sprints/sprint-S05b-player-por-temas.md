# Sprint S05b: `Player` partido por temas

| Campo              | Valor                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------- |
| Ejecutor principal | Claude. Criterio en el contrato (T1) y en el reparto por temas; mecánico en los traslados (T2) |
| Revisión           | Automática: `tools/audit/s05b/moved-bodies.py` compara cada función trasladada con su original |
| Depende de         | S05 `HECHO` (16-oct-2026)                                                                   |
| Carril             | S                                                                                           |
| Desbloquea         | S05c (`Fight`); hace legible el delta 1.8.102 que toca `Player`                              |

## Objetivo

Al terminar, `game/src/client/Player.kt` (8.128 líneas, 461 funciones) solo guarda el estado del
personaje, los constructores, el `companion` y los accesos cortos. La lógica de cada tema
(inventario, banco, tienda, oficios, hechizos, morfos, viajes, alineamiento, estadísticas, paquetes
de protocolo, conexión y muerte, aspecto, social, monturas) vive en su propio fichero
`game/src/client/Player<Tema>.kt`. Ningún comportamiento cambia y lo comprueba un script.

## Contrato: extensiones, no servicios

`Player` lo usan más de 300 ficheros con receptores de todo tipo (`player`, `p!!`,
`fighter.getPlayer()!!`, `target?.`...). Partirlo en clases de servicio obliga a una de dos:
reescribir todos esos llamadores (sin resolución de tipos no se puede hacer a ciegas) o dejar en
`Player` un delegado por cada función trasladada (cientos de líneas que no aportan nada).

Se usan funciones de extensión de Kotlin en el mismo paquete `client`:

```kotlin
// game/src/client/PlayerBank.kt
package client

fun Player.openBank() {
    return synchronized(this) {
        /* cuerpo original, sin tocar */
    }
}
```

- Dentro de una extensión `this` sigue siendo el `Player`: los cuerpos se copian sin cambios y las
  llamadas sin calificar entre funciones siguen resolviendo igual.
- Los llamadores del paquete `client` no cambian. Los de otros paquetes solo reciben
  `import client.<función>`.
- `Player` es `final`: no hay despacho virtual que perder.
- Lo `private` de `Player` que lea una extensión pasa a público (`@JvmField` en las propiedades sin
  accesos, para no chocar con los `getX()` escritos a mano en el bytecode). Nada de `internal`.
- Una función trasladada que nadie llama fuera de su fichero queda `private` del fichero si ya lo era.

### Transformaciones permitidas (las únicas)

1. `fun m(` pasa a `fun Player.m(` y la sangría baja un nivel.
2. `this@Player` pasa a `this@m`.
3. `@Synchronized` pasa a `return synchronized(this) { cuerpo }`. En una extensión `@Synchronized`
   bloquearía la clase estática del fichero; `synchronized(this)` toma el mismo monitor que el
   método de instancia original.
4. Visibilidad de la firma.

Cualquier otra diferencia va en `tools/audit/s05b/moved-allow.tsv` con su motivo, o no entra.

## Qué se queda en `Player`

- Estado (176 `var`, 45 `val`), constructores y `companion object`.
- Accesos de menos de cinco líneas y los que tocan estado de forma central (`getGameClient`,
  `setExchangeAction`, `setFight`, `setCurMap`, `setKamas`...).
- `toString`, `equals` y similares, y los puentes `@JvmName`.

## Entregables

| Ruta | Qué es |
| --- | --- |
| `game/src/client/Player<Tema>.kt` | Un fichero de extensiones por tema |
| `game/src/client/Player.kt` | Estado, constructores, `companion` y accesos |
| `tools/audit/s05b/to-extension.py` | Traslada una lista de funciones de `Player` a un fichero de extensiones |
| `tools/audit/s05b/moves.sh` | Todos los traslados en orden; reproduce el reparto desde `f6f0b43` |
| `tools/audit/s05b/moved-bodies.py` | Compara cada función con la de `Player.kt` en `f6f0b43`; paso del CI |
| `tools/audit/audit_common.py` | `Player.java` se empareja con `Player.kt` más `Player?*.kt` |
| `tools/smoke/coverage_summary.py` | La fila `client.Player` suma las clases `client.Player*Kt` |
| `sprints/reports/sprint-S05b.md` | Informe |

## Tareas

### T1: contrato y herramienta

`to-extension.py` y `moved-bodies.py`; primer traslado (banco), compilación y comprobación de que
el comprobador detecta un cambio de cuerpo provocado.

### T2: traslados

`moves.sh` con los catorce temas. Compilar, `moved-bodies.py`, detekt (línea base regenerada sin
que suba el conjunto de incidencias de `Player`).

### T3: cierre

Suite de smokes, `coverage.sh` sin bajadas, informe.

## Criterios de aceptación

```bash
cd server
./gradlew build detekt && tools/unsafe-calls-ratchet.sh && tools/logging-ratchet.sh
python3 tools/audit/s05/moved-bodies.py && python3 tools/audit/s05b/moved-bodies.py
python3 tools/audit/traps.py && python3 tools/audit/literal-diff.py
sg docker -c tools/smoke/run_all_demonis.sh       # fail=0
sg docker -c tools/smoke/coverage.sh              # sin bajadas frente a coverage-baseline.tsv
wc -l game/src/client/Player.kt                   # menos de 3.000 líneas
```

## Fuera de alcance

- Cambiar lo que hace una función trasladada, aunque sea un bug evidente.
- Retirar `!!` o renombrar funciones heredadas (`SwapClasse`, `Zaapi_use`, `get_wife_friendlist`...).
- Mover estado de `Player` a los temas: el estado lo comparten casi todos.
- `Fight` (S05c).

## Trampas conocidas

- `@Synchronized` en una extensión no sincroniza sobre el `Player` (ver transformación 3).
- Los miembros del `companion` no están en el ámbito de una extensión: se importan
  (`import client.Player.Companion.x`).
- `String.javaSplit` es `private` de cada fichero: se copia en cada fichero que la use.
- Hacer pública una propiedad `private var _x` sin `@JvmField` genera `get_x()`, que choca con
  funciones escritas a mano con ese nombre.
- `with(player) { m() }` desde otro paquete no lleva `.m(`: si falta el `import`, lo dice el compilador.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
| - | -------- | ------- | ------------------ |
| 1 | ¿Ficheros en `client/` o en un subdirectorio? | bajo | `client/Player<Tema>.kt`, mismo directorio y paquete |
| 2 | ¿`Fight` (S05c) con el mismo contrato? | medio | Sí si sus llamadores son tantos como los de `Player`; se decide en su spec |
