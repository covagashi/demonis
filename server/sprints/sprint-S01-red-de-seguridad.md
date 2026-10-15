# Sprint S01: red de seguridad (tests unitarios, linters y CI)

| Campo              | Valor                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------- |
| Ejecutor principal | Claude (sesión única). Spec cerrada: oráculo determinista, checks por comando            |
| Revisión           | Ninguna por tarea; el criterio de "qué es puro" queda escrito aquí                       |
| Depende de         | S00 `HECHO`                                                                             |
| Carril             | S                                                                                       |
| Desbloquea         | S02 (la auditoría necesita tests que fallen cuando rompe algo) y los sprints del cliente |

## Objetivo

Al terminar, `cd server && ./gradlew build` compila y ejecuta tests unitarios en Kotlin
(`kotlin-test` + JUnit 5, ya declarados en `build.gradle`) sobre las funciones puras del
protocolo y de las reglas de juego, usando como oráculo los mismos ficheros que usa el cliente
(`client/fixtures/maps/*.json`, con `sha1Plain` del mapa descifrado) y vectores del oráculo
Python de los smokes. `./gradlew detekt` falla si aparece cualquier incidencia nueva respecto a
una línea base; `ktlint` informa sin bloquear. GitHub Actions ejecuta todo en cada push que toque
`server/`.

## Contexto mínimo

### Qué es "puro" (y por tanto testeable sin servidor ni base de datos)

Funciones `@JvmStatic` o de instancia que no tocan `World`, `Database` ni sockets:

| Función                                                                 | Fichero                                    | Oráculo                                           |
| ----------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------- |
| `decryptMapData(mapData, key)`, `prepareKey`, `checksumKey`, `decypherData` | `game/src/common/CryptManager.kt:215-270`  | `client/fixtures/maps/*.json` (`sha1Plain` del texto plano en latin1, `places`) |
| `cellID_To_Code` / `cellCode_To_ID`, `HASH`, `getIntByHashedValue`       | `CryptManager.kt:18-50`                     | Inversas entre sí; tabla de 64 símbolos del protocolo |
| `cryptMessage` / `decryptMessage`                                       | `CryptManager.kt:111-150`                   | Ida y vuelta                                       |
| `countCell`, `getMinJet`, `getMaxJet`, `sortStatsByOrder`, `will*AdditionOverflow` | `game/src/common/Formulas.kt`      | Valores calculados a mano desde el Java            |
| `getCaseIdWithPo`, `getOpositeDirection`, `GetCaseIDFromDirrection`     | `game/src/common/PathFinding.kt:249-320, 665-818` | Aritmética de rejilla 15x17 (`client/packages/game-core/src/rules/directions.ts`) |
| `Password.decryptPassword(pass, key)`                                   | `login/src/.../packet/Password.kt:27`       | `crypt_pass` de `tools/smoke/dofus_proto.py:26-33` (vectores fijos + port en el test) |

`decryptPassword` es `private`: pasa a `public` (ampliar visibilidad es compatible en bytecode;
`MIGRATION.md` lo permite para package-private). No se cambia ninguna otra firma.

### Linters

- **detekt 1.23.8** con la configuración por defecto más `config/detekt/detekt.yml` y una
  línea base por módulo (`detekt-baseline.xml`, tarea `detektBaseline`). Cualquier incidencia
  nueva hace fallar `./gradlew detekt`. `UnsafeCallOnNullableType` (el `!!`) solo se evalúa
  con resolución de tipos (`detektMain`, experimental) y esa tarea revienta en
  `CommandAdmin.kt`; el ratchet del `!!` es `tools/unsafe-calls-ratchet.sh` con el presupuesto
  por módulo en `config/unsafe-calls.budget`. S03 lo baja paquete a paquete.
- **ktlint 1.8 vía `org.jlleitschuh.gradle.ktlint` 14.2.0**, con `ignoreFailures = true`: la
  conversión mecánica no sigue el estilo y reformatear 150.000 líneas ahora ensuciaría el diff
  de la auditoría S02. Se activa como bloqueante en S05 (idiomatización), tras un `ktlintFormat`
  en un commit propio.

### CI

`.github/workflows/server-check.yml`: `ubuntu-latest`, JDK 21 (temurin), `gradle/actions/setup-gradle`,
`./gradlew build detekt --no-daemon` desde `server/`. Solo con `paths: server/**`. Los smokes
no van en CI (necesitan los dumps).

## Entregables

| Ruta                                                       | Qué es                                                   |
| ---------------------------------------------------------- | -------------------------------------------------------- |
| `server/build.gradle`                                      | Plugins detekt y ktlint aplicados a `game` y `login`      |
| `server/config/detekt/detekt.yml`                          | Ajustes sobre la config por defecto                        |
| `server/game/detekt-baseline.xml`, `server/login/detekt-baseline.xml` | Líneas base                                   |
| `server/tools/unsafe-calls-ratchet.sh`, `server/config/unsafe-calls.budget` | Ratchet del `!!`                          |
| `server/game/test/common/CryptManagerTest.kt`              | Mapas del cliente como oráculo, tabla hash, mensajes       |
| `server/game/test/common/FormulasTest.kt`                  | Jets, celdas, orden de stats, overflow                     |
| `server/game/test/common/PathFindingTest.kt`               | Direcciones y desplazamientos                              |
| `server/login/test/org/starloco/locos/login/packet/PasswordTest.kt` | Vectores de `crypt_pass` y port del cifrado        |
| `.github/workflows/server-check.yml`                       | CI del servidor                                            |
| `server/sprints/reports/sprint-S01.md`                     | Informe                                                    |

## Tareas

### T1: plugins y línea base

Aplicar detekt y ktlint en `subprojects`, apuntar `source` a `src` y `test` (el layout no es el
estándar de Gradle), generar las líneas base, comprobar que `./gradlew detekt` pasa y que una
incidencia nueva lo hace fallar (añadir un `!!` temporal, ver el fallo, quitarlo).

### T2: tests del game

Los tres ficheros de `game/test/common/`. El de `CryptManager` lee
`../../client/fixtures/maps/*.json` con Jackson (ya es dependencia del game) y comprueba, para
cada mapa: `sha1(latin1(decryptMapData(mapDataHex, keyHex))) == sha1Plain` y que
`decompile`/`places` no revientan. Si el `sha1` no cuadra en algún mapa, el test documenta cuál
y por qué (candidato: `unescape` decodifica en UTF-8 y el cliente en latin1).

### T3: test del login

`PasswordTest` con los tres vectores fijos del oráculo Python y un port de `crypt_pass` para
una ida y vuelta sobre contraseñas con todos los símbolos de `CHAIN`.

### T4: CI y documentación

Workflow, `server/README.md` (sección "Calidad"), `../AGENTS.md` raíz (comando del servidor).

## Criterios de aceptación

```bash
cd server
./gradlew build            # compila game y login, ejecuta los tests, todos en verde
./gradlew detekt           # 0 incidencias fuera de la línea base
tools/unsafe-calls-ratchet.sh   # `!!` por módulo dentro del presupuesto
./gradlew ktlintCheck      # informa, no falla
cat .github/workflows/server-check.yml   # existe y usa los mismos comandos
```

## Fuera de alcance

- Tests que necesiten `World` o base de datos (combate, mapas con `GameMap` completo): S02 los
  pedirá cuando los necesite, con el Docker de S00.
- Corregir lo que los tests encuentren: va al informe y a S02.
- Reformatear con ktlint.

## Trampas conocidas

- Gradle 9.7 + Kotlin 2.1.21: detekt 1.23.x funciona pero avisa de API obsoleta; no subir a
  detekt 2.x (alpha).
- `GameMap` tiene un constructor corto (`GameMap.kt:288`) que no toca `World`; el largo sí.
- Los tests corren con `workingDir` = carpeta del módulo (`game/`): las rutas relativas al
  cliente son `../../client/...`.
