# Sprint S04: logging y errores

| Campo              | Valor                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------- |
| Ejecutor principal | Claude. Mecánico con script y compilador (T2, T3, T5); criterio en T1 y T4 (niveles y qué hilo puede morir) |
| Revisión           | Ninguna externa; cada tarea cierra con build, detekt y ratchets                             |
| Depende de         | S03 `HECHO` (15-oct-2026)                                                                   |
| Carril             | S                                                                                           |
| Desbloquea         | Operación (S06 lee los logs del contenedor), S04b (los smokes necesitan ver los errores)    |

## Objetivo

Al terminar, todo lo que el servidor escribe pasa por slf4j y logback con una configuración
explícita: ningún `println`, `System.out`, `System.err` ni `printStackTrace` en `game/src` y
`login/src`, ningún `java.util.logging`, y los niveles se deciden en `logback.xml`, no en código.
Una excepción en un hilo de fondo (bucle principal, `TimerWaiter`, temporizadores, MINA) queda
registrada con su traza y no mata el hilo. Ningún `internal` en el código. Un ratchet en CI impide
que vuelvan.

## Contexto mínimo

### Medidas de partida (16-oct-2026, tras S03)

| Medida | game | login |
| --- | --- | --- |
| `println` / `print` | 222 | 2 |
| `System.out` / `System.err` | 110 | 3 |
| `printStackTrace` | 438 | 11 |
| Ficheros con `java.util.logging` | 9 (`feature/`) | 0 |
| `internal` | 115 (`Fighter.kt` 34, `Player.kt` 34) | 0 |
| `setLevel` en código | 3 (`World`, `GameServer`, `ExchangeClient`) | 5 (incluido el root a `OFF`) |

### Cómo se registra hoy

- No hay `logback.xml`: logback usa su configuración por defecto (consola, `DEBUG`). Hikari
  vuelca unas 190 líneas `DEBUG` al arrancar.
- Casi todo el game escribe por `World.world.logger` (logger `game.world.World`), que el propio
  `World` pone en `ALL` si `config.LOG` (traza de paquetes `-->`/`<--` en `TRACE`) o en `DEBUG`.
- El login pone el logger root en `OFF` tras arrancar (`login/.../kernel/Main.kt:63`): desde
  ahí no registra ni los errores.
- `kernel/Logging.kt` (game y login) es otra cosa: el registro de auditoría a ficheros
  `Logs/<categoría>/<fecha>.log` (comandos de admin, objetos, IP). Se queda como está; solo se
  cambian sus `printStackTrace`.
- `TimerWaiter.catchRunnable` hace `System.err.println(e.cause!!.message)` dentro del `catch`: si
  la excepción no tiene causa, la NPE se escapa del propio `catch`.

## Entregables

| Ruta | Qué es |
| --- | --- |
| `game/src/resources/logback.xml`, `login/src/resources/logback.xml` | Consola con hora, hilo, nivel y logger; root `INFO`; Hikari y MINA en `WARN`; `game.world.World` en `DEBUG` (el `TRACE` de paquetes lo sigue activando `config.LOG`) |
| Cambios en `game/src` y `login/src` | Sustituciones de T2 a T5 |
| `tools/audit/s04/to_slf4j.py` | Transformador de T2 |
| `tools/logging-ratchet.sh` | Falla si aparece `println`, `System.out`, `System.err`, `printStackTrace`, `java.util.logging` o `internal` en `src`; paso nuevo en `server-check.yml` |
| `sprints/reports/sprint-S04.md` | Informe |

## Tareas

### T1: configuración de logback (Claude, criterio)

`logback.xml` en los dos módulos. Los `setLevel` en código que solo silencian ruido se quitan y su
efecto pasa a `logback.xml` con `WARN` en vez de `OFF` (que se vean los errores). Se conserva el
de `World` ligado a `config.LOG`, porque es una opción de configuración del juego.
Check: arrancar el game en Docker y ver menos de 100 líneas hasta "Server is ready".

### T2: `println`, `System.out/err` y `printStackTrace` a slf4j (Claude, mecánico con compilador)

Por fichero, un `private val log = LoggerFactory.getLogger(<clase principal>::class.java)` de
nivel superior (privado: no cambia ninguna firma pública). Sustituciones:

| Antes | Después |
| --- | --- |
| `e.printStackTrace()` en un `catch (e: ...)` | `log.error("<función>", e)` |
| `println(x)`, `System.out.println(x)`, `print(x)` | `log.info(x)` si `x` es `String`; si no, `log.info("{}", x)` |
| `System.err.println(x)` | `log.error(...)` igual |
| `println()` | se borra |

El nivel por defecto respeta lo que hacía el Java (stderr es error, stdout es info). Los mensajes
de alta frecuencia que no son errores (avisos de carga repetidos por cada fila) bajan a `debug`
en T4 tras mirar el arranque real. El texto de los mensajes no se cambia.

### T3: `java.util.logging` a slf4j (Claude, mecánico)

`SEVERE` a `error`, `WARNING` a `warn`, `INFO` a `info`, `FINE`/`FINER` a `debug`. Mismo texto.

### T4: errores que matan hilos (Claude, criterio)

1. `TimerWaiter.catchRunnable`: registrar con `log.error(..., e)` y sin desreferenciar `cause`.
2. Bucle principal de `kernel/Main.kt` y temporizadores (`Timer`, `scheduleAtFixedRate`): un
   `catch` que registra. No se añade `catch (Throwable)` donde el Java no lo tenía, salvo que un
   `Error` mate un hilo que nada vuelve a arrancar (se apunta en el informe).
3. `Thread.setDefaultUncaughtExceptionHandler` en los dos `main`: registra lo que se escape de
   cualquier hilo.
4. `exceptionCaught` de MINA (game, login, intercambio): `IOException` (conexión reiniciada por el
   cliente) en `warn` sin traza; lo demás en `error` con traza. El comportamiento (expulsar) no
   cambia.
5. Repasar el arranque en Docker y bajar a `debug` las líneas repetidas que no son errores.

### T5: `internal` (Claude, mecánico con compilador)

Cada declaración `internal`: `private` si nadie la usa fuera de su fichero, `public` si no. Si el
`public` choca con un getter o setter explícito (`platform declaration clash`), se resuelve con
`@JvmField`, `private` o `@get:JvmName`, lo que mantenga los nombres JVM que ya existían para
el resto de clases. El compilador valida cada caso.

### T6: cierre

Build, detekt, ratchets (`!!` y logging), auditorías de S02, smokes y e2e.

## Criterios de aceptación

```bash
cd server
./gradlew build detekt && tools/unsafe-calls-ratchet.sh && tools/logging-ratchet.sh   # todo a 0
python3 tools/audit/literal-diff.py --report /tmp/l.md        # pendientes=0
python3 tools/audit/traps.py --report /tmp/t.md               # pendientes=0
tools/smoke/run_all_demonis.sh                                # fail=0 (19 de 20 como S03; el SKIP conocido)
docker compose logs game | sed -n '1,/Server is ready/p' | wc -l   # < 100
```

## Fuera de alcance

- Migrar `kernel/Logging.kt` (auditoría a ficheros) a appenders de logback: funciona y el panel
  PHP lee esos ficheros (S06).
- Cambiar el texto de los mensajes o traducirlos.
- Decidir qué excepciones de juego se tragan o se propagan: S05.

## Trampas conocidas

- `log` como nombre del logger: si la clase tiene un miembro `log` o `logger` de otro tipo, el
  miembro gana. Se comprueba con el compilador (error de tipo) y se renombra el nuevo a `LOG`.
- `print` sin salto de línea a veces construye una línea en varias llamadas; se juntan a mano.
- Los mensajes con `{}` literal: con un solo argumento slf4j no sustituye, así que es seguro.
- `internal` a `public` cambia el nombre JVM de los miembros (sin el sufijo `$game`): nada fuera
  del módulo los usa, pero el compilador avisa si chocan con otro.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
| - | -------- | ------- | ------------------ |
| 1 | ¿Fichero rotado además de la consola? | bajo | No: en Docker la consola es el log (`docker compose logs`); `Logs/` sigue para auditoría |
| 2 | ¿`printStackTrace` en `catch` de flujo normal (parseo de entrada del jugador) va a `error`? | bajo | Sí en S04 por paridad (antes iba a stderr); S05 decide por manejador |
