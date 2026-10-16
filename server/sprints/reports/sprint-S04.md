# Informe sprint S04: logging y errores

Estado: **HECHO** (16-oct-2026). Ejecutor: Claude (sesión única).

Se cumplen los criterios de aceptación: build, detekt, los dos ratchets y las auditorías de S02 en
verde; smokes `pass=19 skip=1 fail=0` sobre imágenes reconstruidas (igual que tras S03); el game
llega a "Server is ready" en 32 líneas de log.

## Resultado

| Medida | Antes (tras S03) | Ahora |
| --- | --- | --- |
| `println` / `print` (game + login) | 224 | 0 |
| `System.out` / `System.err` | 113 | 0 |
| `printStackTrace()` | 449 | 0 (queda un `printStackTrace(pw)` hacia un `StringWriter`) |
| Ficheros con `java.util.logging` | 9 | 0 |
| `internal` | 112 (el 115 de la spec contaba una función llamada `internal`) | 0 |
| `setLevel` en código | 8 | 1 (`World`, ligado a `mode.log`) |
| Líneas del game hasta "Server is ready" | 867 | unas 30 |
| `!!` en login | 159 | 158 |

Los recuentos de la primera tabla de la spec incluían comentarios; el ratchet nuevo
(`tools/logging-ratchet.sh`) usa el lexer de las auditorías y solo cuenta código.

## Qué se hizo

| Tarea | Cambio |
| --- | --- |
| T1 | `logback.xml` en `game/src/resources` y `login/src/resources`: consola con fecha, hilo, nivel y logger; nivel general con `DEMONIS_LOG_LEVEL`. Game: root `INFO`, Hikari, MINA y `ExchangeClient` en `WARN`. Login: root `WARN`, `org.starloco.locos.kernel` (consola y arranque) en `INFO` |
| T1 | Fuera los `setLevel(OFF)`/`ALL` en código salvo el de `World` (opción `mode.log` del juego) |
| T2 | `tools/audit/s04/to_slf4j.py`: 580 sustituciones en 114 ficheros, cada uno con un `private val log = LoggerFactory.getLogger("<paquete>.<Fichero>")` de nivel superior (sin cambios de firma). stdout pasa a `info`, stderr y `printStackTrace` a `error` |
| T3 | `java.util.logging` a slf4j en 9 ficheros de `feature/`, con los mismos nombres de logger (`DemonisHdvSales`...) y el mismo texto |
| T4 | Ver la sección siguiente |
| T5 | `tools/audit/s04/internal_vis.py`: 10 a `private` (nadie los usa fuera de su fichero), el resto públicos. 72 propiedades de `Player`, `Fighter` y `EliotropePortalNetwork` chocaban con sus getters a mano (`getId()`...) y llevan `@JvmField`: mismo acceso desde Kotlin y los nombres JVM de los getters intactos |
| T6 | `tools/logging-ratchet.sh` y su paso en `.github/workflows/server-check.yml` |

## T4: errores que matan hilos

- `TimerWaiter.catchRunnable` registraba con `System.err.println(e.cause!!.message)`: si la
  excepción no tenía causa, la NPE salía del propio `catch`. Ahora `log.error(..., e)`.
- `Thread.setDefaultUncaughtExceptionHandler` en los dos `main`: lo que se escape de cualquier hilo
  queda en el log con su traza.
- `exceptionCaught` de MINA (game, exchange del game, login, exchange del login): `IOException`
  (cliente que corta) en `warn` sin traza; lo demás en `error` con traza. El comportamiento
  (expulsar en el game) no cambia. Se quitó la línea `error` duplicada de `World` en el game: el
  healthcheck de Docker la provocaba cada 10 s.
- Login: el `TimerTask` de plazas libres (`kernel/Main.kt`) se envuelve en `try/catch`; una
  excepción en un `TimerTask` cancela el `Timer` para siempre.
- Bucle principal del game: ya capturaba `Exception` y ahora la registra. No se amplía a
  `Throwable` (un `Error` lo mataría como en el Java); el manejador por defecto al menos lo deja
  escrito.

## Lo que el log ha sacado a la luz

- **Login: NPE en su propio `exceptionCaught` de exchange**, 512 trazas en pocos minutos. El
  healthcheck abre y cierra el puerto 6667 sin identificarse, y el registro hacía
  `client.server!!.id`. Antes no se veía porque el login ponía el logger root en `OFF` tras
  arrancar (tampoco se veía ningún otro error). Se cambia a `client.server?.id` solo en esa línea
  de registro (el Java tenía la misma NPE latente).
- **Login: `System.setOut` con `IBM850`**, la página de códigos de la consola de Windows. En Linux
  estropeaba los acentos de la consola. Se quita.
- **Login: `System.setProperty("logback.configurationFile", "logback.xml")`** se ejecutaba después
  de que el logger del propio objeto inicializara logback: nunca tuvo efecto. Se quita.
- **Login: el `UPDATE accounts` falla siempre en el Docker.** Escribe `banned = 'false'` en una
  columna entera (`AccountData.kt:59`, igual que `AccountData.java:64`). En el WAMP de upstream
  MySQL no estricto lo convertía en 0 con un aviso; el MariaDB del Docker está en modo estricto y
  rechaza la sentencia entera, así que no se guardan `logged`, `subscribe` ni el resto de campos.
  48 veces durante los smokes. No se toca en S04 (es un bug de upstream, no de conversión ni de
  logging): queda como decisión abierta, ver Pendiente.
- Ruido de arranque del game bajado a `debug`: 706 líneas "no tenido en cuenta en el cálculo por
  no estar tipado" (`SpellGrade`) y 129 "DD N - ID non valide" (`World`).

## Auditorías de S02

`traps.py` salía con código 1 desde el S03 (el CI de `server-check` estaba rojo): S03 cambió el
texto de 6 líneas con casts que tenían veredicto (`var` a `val`, `!!` quitados) y la clave del
veredicto es el texto. Se reasignan los 6 veredictos al texto nuevo. `literal-diff.py`: tres
literales nuevos del login (`IBM850`, `logback.configurationFile`, `logback.xml`) con veredicto
`intencionado`.

## Comprobaciones

```
./gradlew build detekt                    # verde
tools/smoke/run_all_demonis.sh            # pass=19 skip=1 fail=0 (el SKIP de siempre: sin NPC en el mapa)
tools/unsafe-calls-ratchet.sh             # game 8029, login 158
tools/logging-ratchet.sh                  # 0 y 0
python3 tools/audit/literal-diff.py       # pendientes=0
python3 tools/audit/traps.py              # pendientes=0 sobrantes=0
```

## Pendiente

- **Decidir el `banned = 'false'` del login** (arriba): corregirlo en el código (`if (isBanned) 1
  else 0`) o poner MariaDB en modo no estricto como el WAMP de upstream. Propuesta: el código, en un
  sprint de corrección de bugs de upstream junto con los de la pregunta 2 del S03.
- E2e del cliente: no se lanzaron en este sprint (no cambian paquetes; los smokes cubren el protocolo).
- El login sigue escribiendo cada paquete por la consola (`Console.write`, nivel `INFO`), también
  las conexiones del healthcheck: unas 6 líneas cada 5 s. Es el comportamiento heredado; si
  molesta, bajar `org.starloco.locos.kernel.Console` a `WARN` en `logback.xml`.
- `kernel/Logging.kt` (auditoría a `Logs/`) sigue aparte: lo lee el panel PHP (S06).
