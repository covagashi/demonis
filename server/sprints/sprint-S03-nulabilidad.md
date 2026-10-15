# Sprint S03: nulabilidad, retirar los `!!` paquete a paquete

| Campo              | Valor                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------- |
| Ejecutor principal | Claude por paquete. Criterio en `game/`, `fight/`, `common/`: ahí un cambio de flujo rompe protocolo |
| Revisión           | Ninguna externa; cada paquete cierra con build, ratchet a la baja y smokes                 |
| Depende de         | S02 `HECHO` (15-oct-2026)                                                                 |
| Carril             | S                                                                                         |
| Desbloquea         | S05 (partir clases sin arrastrar `!!`)                                                    |

## Objetivo

Al terminar, el número de `!!` del servidor baja de forma medible paquete a paquete sin
cambiar el comportamiento visible: mismos paquetes de red, mismas filas en base de datos,
mismos smokes. Cada `!!` retirado se sustituye por una forma que corta el flujo en el mismo
punto que la NPE del Java, o por un tipo no nulo cuando el valor nunca es null. El presupuesto
de `config/unsafe-calls.budget` baja al cerrar cada paquete y no vuelve a subir.

## Contexto mínimo

### Medidas de partida (15-oct-2026, tras S02)

| Paquete (`game/src/`) | `!!` | Ficheros |
| --- | --- | --- |
| `game/` | 3.464 | 16 (`GameClient.kt` solo: 2.207) |
| `fight/` | 2.663 | 100 (`Fight.kt` 790, `ia/util/Function.kt` 463, `spells/Effect.kt` 384) |
| `feature/` | 1.512 | 230 |
| `client/` | 986 | 9 (`Player.kt` 647) |
| `area/` | 848 | 15 (`labyrinth/Minotoror.kt` 378, `GameCase.kt` 247) |
| `kernel/` | 585 | 8 (`Constant.kt` 293) |
| `entity/` | 541 | 19 |
| `command/` | 498 | 6 |
| `other/` | 477 | 7 |
| `database/` | 384 | 85 |
| `common/` | 348 | 6 |
| resto del game | 625 | `object`, `dynamic`, `job`, `event`, `quest`, `hdv`, `exchange`, `guild` |
| `login/` | 162 | 36 |

Total: game 12.990, login 162. De esos, 147 los añadió S02 a propósito (T3: getters de
`Player` y `Fight` que pasaron a nulables); están marcados en el diff de `4f35e9d`.

### Cómo trata el servidor una NPE hoy

- **Manejadores de paquete:** `GameHandler.messageReceived` envuelve cada `parsePacket` en un
  `try/catch` que registra el error y deja la sesión abierta (`game/GameHandler.kt:61-69`).
  Una NPE corta el manejador en ese punto y no hay respuesta.
- **Tareas programadas** (`ScheduledExecutorService`, hilos `TimerWaiter`): una excepción no
  capturada cancela para siempre una tarea periódica. Ahí un `!!` que salta es peor que en un
  paquete.
- **MINA `exceptionCaught`** expulsa al cliente (`GameHandler.kt:81-86`): solo llega ahí lo que
  sale de fuera del bucle de paquetes.

### Formas de sustitución permitidas

| Situación | Antes | Después | Por qué es equivalente |
| --- | --- | --- | --- |
| Función `Unit`, valor que el Java desreferenciaba sin comprobar | `this.player!!.foo()` | `val player = this.player ?: return` al principio del tramo, luego `player.foo()` | Corta en el mismo punto; solo se pierde la línea de log del `catch` |
| Comprobación previa en la misma función | `if (x != null) x!!.foo()` | smart cast o `x?.foo()` | El `!!` no podía saltar |
| Campo `var` leído varias veces | `a!!.b; a!!.c` | `val a = a ?: return` local | Además evita que otro hilo lo anule entre lecturas |
| Mapa de plantillas que el Java daba por existente | `World.world.getX(id)!!` | se deja con `!!` si el Java no comprobaba | Paridad estricta de NPE (playbook) |
| Función que devuelve valor | `x!!.y` | `?: return <valor que el Java devolvía en su rama de error>` solo si el Java tenía esa rama; si no, se deja | No se inventan valores de retorno |
| Dentro de una lambda | `list.forEach { it!!.foo() }` | `?: return@forEach` solo si el Java tenía `continue` | Un `return` pelado sale de la función (S02 T2) |

Prohibido: `?.` que deja seguir el flujo donde el Java abortaba (las sentencias siguientes se
ejecutarían con efectos que el Java no tenía), valores por defecto inventados (`?: 0`, `?: ""`)
salvo que el Java tuviera ese mismo valor, y cambiar firmas públicas (`fun f(): T` a `T?`) fuera
de lo que pida un llamador concreto.

## Entregables

| Ruta | Qué es |
| --- | --- |
| Cambios en `game/src` y `login/src` | Un commit por paquete o por fichero grande, con el número de `!!` antes y después |
| `config/unsafe-calls.budget` | Bajado con `tools/unsafe-calls-ratchet.sh --update` al cerrar cada paquete |
| `tools/audit/bang-kinds.py` | Clasifica cada `!!` por la tabla anterior (comprobación previa, campo, mapa de plantillas, resto) para elegir el orden |
| `sprints/reports/sprint-S03.md` | Informe con la tabla de paquetes antes y después |

## Tareas

### T1: clasificador (Claude, mecánico)

`bang-kinds.py` reutiliza el lexer de `tools/audit/audit_common.py` y cuenta por fichero cuántos
`!!` caen en cada fila de la tabla. Criterio: el recuento total coincide con el del ratchet.

### T2: los que no pueden saltar (Claude, mecánico con build)

`x!!` precedido en la misma función por `if (x != null)` o `x ?: return` sin reasignación entre
medias: smart cast o variable local. Se hace en todo el árbol de una vez porque no cambia nada.
`./gradlew :game:compileKotlin` tras cada fichero grande.

### T3: `GameClient.kt` (Claude, criterio)

2.207 `!!`, la mayoría `this.player!!` y `this.account!!`. Por manejador de paquete:
`val player = this.player ?: return` al inicio y el resto con la local. Smokes completos al
terminar (tocan casi todos los manejadores).

### T4: `fight/`, `client/`, `common/` (Claude, criterio)

Mismo patrón. En `fight/` cuidado con los temporizadores de turno: si un `!!` está dentro de un
`schedule`, documentar en el informe qué tarea podía cancelarse y no cambiarlo sin smoke de combate.

### T5: resto del game y login (Claude, mecánico con revisión)

Por paquete, de menor a mayor riesgo: `database/`, `entity/`, `area/`, `feature/`, `kernel/`,
`command/`, `other/` y los pequeños. Login entero al final.

### T6: cierre

Build, detekt, ratchet con el presupuesto final, auditorías de S02 a cero, smokes y los e2e de
`sprint03-login` y los dos de `sprint04` que pasan desde S02.

## Criterios de aceptación

```bash
cd server
./gradlew build detekt && tools/unsafe-calls-ratchet.sh       # presupuesto final < 12990 y < 162
python3 tools/audit/literal-diff.py --report /tmp/l.md        # pendientes=0
python3 tools/audit/traps.py --report /tmp/t.md               # pendientes=0
tools/smoke/run_all_demonis.sh                                # fail=0
cd ../client && npx pnpm@10.14.0 exec vitest run --project e2e tools/bot/e2e/sprint03-login.e2e.ts   # 4 de 4
```

Objetivo cuantitativo orientativo: game por debajo de 6.000 `!!` al cerrar. Lo que quede se
justifica por categoría en el informe (sobre todo paridad de NPE en mapas de plantillas).

## Fuera de alcance

- Logging (`println` a slf4j, S04), partir clases (S05).
- Portar el delta Java 1.8.60 a 1.8.102: sprint de sincronización aparte.
- Los 147 `uncheckedCast` que dejó S02 se tocan solo si un `!!` vecino lo pide.

## Trampas conocidas

- `!!` dentro de cadenas y comentarios cuentan en el ratchet (`grep -o '!!'`). S02 ya limpió
  los que había metido la conversión; los textos con `!!` legítimos (por ejemplo
  `"¡¡MODIFICADOR DE NPC!! :D"`) se quedan.
- `this!!.player!!`: el `this!!` es ruido del conversor y se quita sin más.
- Un `return` dentro de `synchronized(x) { }` o `use { }` sale de la función (son inline): es
  correcto, pero hay que mirar si el Java hacía lo mismo con su `try-with-resources`.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
| - | -------- | ------- | ------------------ |
| 1 | ¿Se registra algo al cortar con `?: return` donde antes había NPE y log? | bajo | No: el log del `catch` era ruido; S04 decide el logging |
| 2 | ¿Se aprovecha para corregir NPE que el Java también tenía (fallos de upstream)? | medio | No en S03; se apuntan en el informe para un sprint de corrección |
