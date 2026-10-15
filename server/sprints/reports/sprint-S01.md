# Informe sprint S01: red de seguridad (tests unitarios, linters y CI)

Estado: **HECHO** (14-oct-2026). Ejecutor: Claude Fable 5.1 (sesión única).

## Qué existe ahora

| Entregable                                                    | Resultado                                                                     |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `game/test/common/CryptManagerTest.kt` (8 tests)              | Descifrado de los 7 mapas de `client/fixtures/maps` idéntico al cliente (SHA-1 del texto plano en latin1), tabla HASH, códigos de celda, `checksumKey`, `prepareKey`, ida y vuelta de `cryptMessage` |
| `game/test/common/FormulasTest.kt` (6 tests)                  | `countCell`, jets `XdY+Z`, `getRandomValue`, overflow, `sortStatsByOrder`     |
| `game/test/common/PathFindingTest.kt` (4 tests)               | Diagonales, dirección opuesta, `GetCaseIDFromDirrection` en combate y fuera    |
| `login/test/.../PasswordTest.kt` (3 tests)                    | Tres vectores del oráculo Python (`crypt_pass`) y port del cifrado para ida y vuelta |
| `build.gradle`                                                | detekt 1.23.8 y ktlint-gradle 14.2.0 (ktlint 1.8.0) en `game` y `login`; `source` apunta a `src` y `test` |
| `config/detekt/detekt.yml`                                    | Config por defecto menos nombres, tamaños y números mágicos (se tratan en S05)  |
| `game/detekt-baseline.xml` (1.705), `login/detekt-baseline.xml` (39) | Líneas base: cualquier incidencia nueva hace fallar `./gradlew detekt`  |
| `tools/unsafe-calls-ratchet.sh`, `config/unsafe-calls.budget` | Presupuesto de `!!`: game 12.843, login 165; falla si sube                     |
| `.github/workflows/server-check.yml`                          | `./gradlew build`, `./gradlew detekt`, ratchet; solo con cambios en `server/`  |
| `login/.../Password.kt:27`                                    | `decryptPassword` pasa de `private` a `public @JvmStatic` (misma firma)        |

## Comandos y resultado

```
./gradlew build          # BUILD SUCCESSFUL: 21 tests, 0 fallos (game 18, login 3); detekt y ktlint dentro de `check`
./gradlew detekt         # 0 incidencias fuera de la línea base
tools/unsafe-calls-ratchet.sh   # game: 12843 (presupuesto 12843), login: 165 (165)
```

Pruebas del ratchet, las dos con el fichero restaurado después:

- Función privada sin usar con `!!` en un test: `./gradlew detekt` falla (`UnusedPrivateMember`).
- Un `!!` extra en `Formulas.kt`: `tools/unsafe-calls-ratchet.sh` falla (`12844 > 12843`).

## Desviaciones respecto a la spec

1. **`UnsafeCallOnNullableType` no se puede medir con detekt.** La regla necesita resolución de
   tipos (`detektMain`, tarea experimental) y esa tarea revienta en `CommandAdmin.kt`
   (`Exception while analyzing expression in (3270,13)`): el compilador embebido de detekt 1.23
   no digiere la función `command` de 6.000 líneas. Sustituido por el script de conteo con
   presupuesto por módulo. detekt queda sin tipos (1.744 incidencias en línea base: 323
   `UseCheckOrError`, 250 `UseRequire`, 232 `EmptyElseBlock`, 137 `TooGenericExceptionCaught`,
   97 `LoopWithTooManyJumpStatements`, 90 `WildcardImport`, 90 `ThrowsCount`, 84 `PrintStackTrace`...).
2. **Conteo de `!!` corregido:** el punto de partida de `sprints/README.md` decía 10.016; eran
   líneas con `!!`, no llamadas. Por ocurrencias son 13.008 (12.843 + 165).
3. **ktlint informa 191.242 líneas en game y 660 en login** (`build/reports/ktlint/`). No bloquea,
   como estaba previsto; el `ktlintFormat` va en S05 en un commit propio.
4. **Trampa de Kotlin encontrada al escribir los tests:** los comentarios de bloque se anidan;
   un `/*` dentro de un KDoc (`maps/*.json`) deja el comentario sin cerrar. Anotado en
   `MIGRATION.md` no, porque no afecta a la conversión; aquí sí.

## Hallazgos para S02

- Ninguno nuevo del servidor: las funciones puras probadas coinciden con el Java y con el
  cliente. En particular `unescape` (URL-decode en UTF-8, `CryptManager.kt:274`) da el mismo
  texto plano que el `unescapeLatin1` del cliente en los siete mapas; la diferencia solo
  aparecería con `%XX` por encima de 0x7F, que ningún mapa del fixture tiene. Conviene un test
  con un mapa que los tenga cuando se exporte alguno (sprint 11 del cliente).
- `decypherData` usa `Math.round(... % Key.length.toDouble())` para un índice entero
  (`CryptManager.kt:246`): es fiel al Java pero innecesario; S05.

## Pendiente

- Tests que necesiten `World` o base de datos: los pedirá S02 cuando los necesite, con el Docker.
- `detektMain` cuando detekt 2.x sea estable o `CommandAdmin.command` esté partido (S05).

## Comprobación del 15-oct-2026

Sigue **HECHO**. Con todas las tareas forzadas:

```
./gradlew build detekt --rerun-tasks    # BUILD SUCCESSFUL; 21 tests, 0 fallos (game 18, login 3)
tools/unsafe-calls-ratchet.sh           # game 12843 (12843), login 162 (162)
```

detekt rechazó la primera versión del arreglo de `Console.kt` (`SwallowedException` y
`LoopWithTooManyJumpStatements`): la red de seguridad funciona. Los arreglos de `kick()` en
login (S02, `AlEf`) bajan el login de 165 a 162 `!!`, y el presupuesto baja con ellos.
