# Sprint S02: auditoría de la conversión Java a Kotlin

| Campo              | Valor                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------- |
| Ejecutor principal | Claude (sesión única). Criterio: un error de conversión en protocolo se propaga a todo     |
| Revisión           | Ninguna externa; cada corrección cita `archivo:línea` del Java y lleva smoke o test        |
| Depende de         | S00 y S01 `HECHO`                                                                         |
| Carril             | S                                                                                         |
| Desbloquea         | S03 (quitar `!!` sin miedo) y el cierre de los e2e del cliente (`AlEf`)                   |

## Objetivo

Al terminar, cada diferencia de comportamiento entre el Java original (`../../Demonis/02-game/src`,
`../../Demonis/01-login/src`) y el Kotlin está o corregida o documentada como intencionada, en
las zonas donde una diferencia rompe el contrato con el cliente: cadenas de protocolo, casts,
nulabilidad escondida, `split`, `switch` con caída, `return` en lambdas, `==`/`===` y cierre de
sockets. Se comprueba con la suite de smokes (`fail=0`), los tests de S01 y los e2e del
cliente que no dependen del fallo de ráfaga del propio cliente.

## Contexto mínimo

> **Aviso del 15-oct-2026.** `../../Demonis/` es ahora la distribución 1.8.102, pero el port
> Kotlin sale de la 1.8.60. Esta auditoría compara siempre con el Java 1.8.60, que vive en el
> commit `39c3fe6`. Para sacarlo y apuntar las herramientas a él:
> `git -C .. archive 39c3fe6 Demonis/01-login/src Demonis/02-game/src | tar -x -C /ruta/ref` y
> `DEMONIS_JAVA_REF=/ruta/ref/Demonis` (lo lee `tools/audit/audit_common.py`). Las citas
> `archivo:línea` de este sprint son de la 1.8.60. El delta 1.8.60 a 1.8.102 se porta aparte.

### Medidas de partida (14-oct-2026)

- 553 ficheros Java del game y 553 Kotlin, emparejados uno a uno por ruta (`find` sin
  extensión): el diff por fichero es directo.
- Literales de cadena: `SocketManager.java` 280 únicos, `SocketManager.kt` 280; las
  diferencias son traducciones de texto visible ("Bonne continuation..." a "¡Buena
  continuación...!"). El mismo diff sobre los 553 ficheros es la T1.
- 18 casts `as Int`/`as Double` sobre `Any?` (`ExchangeAction.value`, `dialogue.value`,
  `jep.evaluate`): equivalen al unboxing `(int) value` del Java y solo fallan si el valor
  guardado no es `Integer`. Lista completa: `grep -rnE '\bas (Int|Float|Long|Double|Char|Short|Byte)\b' game/src login/src`.
- 151 usos de `World.uncheckedCast(v)` (`World.kt:181`, `v as T` sin comprobar): 62 en
  `World.kt`, 19 en `GameMap.kt`, 16 en `Player.kt`, 12 en `GameObject.kt` y `CommandAdmin.kt`,
  9 en `Fight.kt`, 6 en `GameClient.kt` y `Fighter.kt`. Cada uno esconde un nulable que el Java
  declaraba (`Player.getGroupe()` devuelve `Group` no nulo donde el Java devolvía `Group`
  anulable, `Player.kt:1043` frente a `Player.java:990`) o un tipo que no cuadra.
- 115 `internal`: con 0 ficheros Java ya no manglean nada que importe. No se tocan.
- Hallazgos de S00: `AlEf` perdido por `close(true)` (`LoginClient.kt:36`); `Af` procesado en
  `WAIT_PASSWORD` (`PacketHandler.kt:71-75`); ruta de Windows en `GameplayOptions.kt:34`;
  mensaje de arranque traducido (ya corregido).

### Qué es contrato y qué no

- **Contrato:** cualquier literal que viaje por el socket como estructura: prefijos de paquete
  (`GDM`, `AlEf`, `YHT|`...), separadores (`|`, `;`, `~`, `,`, `#`, `ù`), formatos numéricos,
  nombres de columnas y de tablas SQL, claves de `config.properties`, rutas de ficheros de
  datos (`achievements/`, `gladiatrool/`...), comandos de administración y sus argumentos.
- **No contrato (traducible):** texto que el cliente muestra tal cual al jugador dentro de un
  paquete de mensaje (`cs...`, `Im1...` con texto libre, `BN`...), mensajes de log, comentarios.
  Regla práctica: si el literal contiene `|`, `;`, `~`, `#`, `ù`, empieza por dos o tres letras
  mayúsculas o aparece dentro de un `send(`/`append(` de `SocketManager`, es contrato salvo
  que se demuestre lo contrario mirando el Java.

### Trampas del playbook con comprobación automática

| Trampa (`MIGRATION.md`)        | Cómo se busca                                                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------- |
| `split` regex frente a literal | Java `split("\\|")` y `split("[...]")` frente a Kotlin `split("|")`; el helper `javaSplit` existe en `CryptManager.kt:286` y `Formulas.kt`; comprobar que cada `split(` del Kotlin usa literal o `Regex` según el Java |
| `switch` con caída             | En el Java: `case X:` seguido de otro `case` sin `break`/`return` entre medias; comparar con el `when` del Kotlin (debe duplicar el bloque) |
| `return` en lambdas            | Kotlin `forEach {`/`map {`/`filter {` con `return` pelado dentro; el Java tenía `continue` o `return` de método: decidir cuál |
| `==` frente a `===`            | Java `==` entre objetos (`Player`, `Fighter`, `GameMap`, `String`) convertido a `==` Kotlin (equals) cuando el Java comparaba identidad; buscar `== ` sobre tipos sin `equals` propio |
| Casts primitivos               | Los 18 listados; comprobar el tipo real del valor en el Java                                     |
| `!!` sobre valores nulables en el Java | No se corrige aquí (S03) salvo que un smoke o e2e lo encuentre                           |
| Cierre de socket               | `close(true)` tras `send(...)`: en el Java pasa igual con MINA 2.0.7; con 2.2.8 se pierde el paquete |

## Entregables

| Ruta                                                       | Qué es                                                                 |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| `server/tools/audit/literal-diff.py`                       | Para cada par Java/Kotlin, diff de literales; clasifica contrato/traducción/sospechoso; informe Markdown |
| `server/tools/audit/traps.py`                              | Las comprobaciones de la tabla anterior, con salida por fichero y línea |
| `server/sprints/reports/s02-literales.md`                  | Salida de `literal-diff.py` revisada: cada sospechoso con veredicto     |
| `server/sprints/reports/s02-trampas.md`                    | Salida de `traps.py` revisada                                           |
| Correcciones en `game/src` y `login/src`                   | Una por commit o agrupadas por paquete, cada una con `archivo:línea` del Java en el mensaje |
| `login/.../LoginClient.kt`, `PacketHandler.kt`             | `AlEf` entregado antes de cerrar; `Af` adelantado no expulsa           |
| `game/src/kernel/GameplayOptions.kt`                       | Sin ruta de Windows                                                     |
| Tests nuevos en `game/test`, `login/test`                  | Uno por corrección que sea pura                                         |
| `server/sprints/reports/sprint-S02.md`                     | Informe                                                                 |

## Tareas

### T1: diff de literales (automático, luego revisión)

`literal-diff.py` recorre los 553 pares (y los del login), extrae literales con el mismo
regex en ambos lados, y para cada fichero lista: iguales, solo en Java, solo en Kotlin.
Marca como **sospechoso** todo literal solo-en-Java que cumpla la regla de contrato y no
tenga un equivalente solo-en-Kotlin que difiera únicamente en letras (traducción). Revisar
los sospechosos uno a uno; corregir en Kotlin los que sean contrato. Criterio de cierre:
`s02-literales.md` sin sospechosos sin veredicto.

### T2: trampas del playbook (automático, luego revisión)

`traps.py` con una comprobación por fila de la tabla. Prioridad de revisión: `common/`,
`game/GameClient.kt`, `game/GameServer*.kt`, `exchange/`, `login/src` entero, `fight/Fight.kt`,
`client/Player.kt`. Lo que quede fuera de esa lista se revisa si el script lo marca.

### T3: nulabilidad escondida

Para cada `uncheckedCast` decidir: (a) el Java era anulable → tipo `T?` en Kotlin y
`?.`/`?:` en los llamadores Kotlin (la firma JVM no cambia); (b) era un cast real → `as T`
explícito con el tipo; (c) era un `Map<Object>` heterogéneo → dejar con comentario. Empezar por
`Player.getGroupe()` y los 16 de `Player.kt`, seguir por `GameClient.kt` y `Fight.kt`.
`World.kt` (62) se hace al final y solo si quedan horas: la mayoría son lecturas de mapas de
plantillas.

### T4: login

`kick()` pasa a `ioSession.closeOnFlush()` cuando hay un paquete pendiente (o `send` + `kick`
se sustituyen por un `sendAndKick` que escribe y cierra en el `WriteFuture`). `Af` recibido en
`WAIT_PASSWORD` tras un fallo no debe generar un segundo `AlEf`: comprobar `isConnected`/estado
antes. Verificar con `cd client && pnpm exec vitest run --project e2e tools/bot/e2e/sprint03-login.e2e.ts`
(los 4 tests, incluido `wrong password ends with AlEf`) y con `demonis_smoke.py`.

### T5: cierre

Smokes completos (`fail=0`), `./gradlew build detekt`, ratchet, y los e2e del cliente que
no dependan de la ráfaga `GD`+`GI` (`sprint03-login` entero; de `sprint04` los dos de
contraseña y segundo login). Informe con la lista de correcciones y lo que se dejó como
intencionado.

## Criterios de aceptación

```bash
cd server
python3 tools/audit/literal-diff.py --report sprints/reports/s02-literales.md   # 0 sospechosos sin veredicto
python3 tools/audit/traps.py --report sprints/reports/s02-trampas.md           # idem
./gradlew build detekt && tools/unsafe-calls-ratchet.sh
tools/smoke/run_all_demonis.sh                                                 # fail=0
cd ../client && pnpm exec vitest run --project e2e tools/bot/e2e/sprint03-login.e2e.ts   # 4 de 4
```

## Fuera de alcance

- Quitar `!!` (S03), logging (S04), partir clases (S05), traducir lo que falte al español.
- Arreglar la ráfaga perdida del cliente (es del cliente; `client/docs/backlog.md`).

## Trampas conocidas

- El diff de literales no ve cadenas construidas por concatenación ni plantillas `"$x"`: para
  las de `SocketManager` hay que leer los `append(` a mano en los sospechosos.
- `detektMain` no funciona (S01): no usar para medir nulabilidad.
- Un cambio de `T` a `T?` en una firma obliga a tocar llamadores: hacerlo por paquete y
  compilar (`./gradlew :game:compileKotlin`) antes de seguir.

## Preguntas abiertas

| # | Pregunta                                                                  | Impacto | Opción provisional                                  |
| - | ------------------------------------------------------------------------- | ------- | --------------------------------------------------- |
| 1 | ¿Los textos de juego se dejan en español (traducción de Devin) o vuelven al francés? | bajo | Español: es el objetivo del proyecto; solo se revisa que no sean contrato |
| 2 | ¿`closeOnFlush` o `sendAndKick` con `WriteFuture`?                         | medio   | `closeOnFlush`: un cambio de una línea, mismo efecto |
