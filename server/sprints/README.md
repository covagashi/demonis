# Sprints del servidor Kotlin

Lee antes `../../AGENTS.md` (reglas comunes del monorepo), `../MIGRATION.md`
(playbook de la conversión y sus trampas) y `../README.md`. La convención de
sprints es la misma que la del cliente (`../../client/sprints/README.md` y su
`_PLANTILLA.md`), con numeración `S00`, `S01`... para no confundirla con la del
cliente.

## Punto de partida (medido el 14-oct-2026)

La conversión mecánica Java a Kotlin ha terminado. Lo que hay:

| Medida                                         | Valor                      |
| ---------------------------------------------- | -------------------------- |
| Ficheros Kotlin (game + login)                 | 587 (150.382 líneas)       |
| Ficheros Java restantes                        | 0                          |
| Tests unitarios                                | 0                          |
| Smoke tests (Python, socket real)              | 20 Demonis + 10 StarLoco   |
| `!!` (el playbook dice "nunca")                | 10.016                     |
| `println` / `printStackTrace` (sin logger)     | 673                        |
| `internal` (manglea nombres, playbook lo veta) | 115                        |
| `TODO` / `FIXME` heredados del Java            | 59                         |
| Casts `as Int/Float/Long...` (crash potencial) | 18                         |
| `lateinit`                                     | 15                         |

Ficheros más grandes: `game/src/game/GameClient.kt` (9.897 líneas, 2.201 `!!`),
`client/Player.kt` (8.110), `fight/Fight.kt` (6.712), `command/CommandAdmin.kt`
(6.262). Hay una ruta de Windows incrustada como fallback en
`game/src/kernel/GameplayOptions.kt:34`.

No existe ningún roadmap previo: Devin dejó el playbook y los smokes, nada más.
El `docker-compose.yml` solo levanta MariaDB; login y game se arrancan con
Gradle en el host.

## Por qué el servidor va antes que el cliente

El cliente tiene los sprints 01, 02, 03, 04, 11, 12 y 13 en `PARCIAL` y en
todos los casos lo pendiente es lo mismo: los e2e contra un Demonis levantado
en Docker. Ese Docker no existe en esta máquina. El sprint S00 lo crea con el
servidor Kotlin y desbloquea el cierre de esos sprints del cliente.

## Carriles

- **Carril S (servidor):** S00 → S01 → S02 → S03 → S04 → S04b → S05 → S05b → S05c → S06 → S07, en serie.
- **Cliente:** cuando S00 y S01 tengan informe `HECHO`, se cierran los
  `PARCIAL` del cliente (01 a 04, 11 a 13) y se sigue con el 14 en adelante.
  El cliente puede avanzar en paralelo con S02 en adelante porque el protocolo
  no cambia (la auditoría corrige bugs de conversión, no reinterpreta el wire).

## Tabla de sprints

| #   | Sprint                                                        | Ejecutor principal                                | Desbloquea              |
| --- | ------------------------------------------------------------- | ------------------------------------------------- | ----------------------- |
| S00 | Entorno Docker completo: MariaDB + login + game, dumps, cuentas, smokes verdes | SONNET (hay que probarlo en esta máquina con Docker real) | Cliente 01 a 04, 11 a 13 |
| S01 | Red de seguridad: tests unitarios de lo puro con los goldens del cliente como oráculo, CI | DEVIN (oráculo determinista) + OPUS decide qué es "puro" | S02 en adelante        |
| S02 | Auditoría de la conversión: diff dirigido Java a Kotlin por las trampas del playbook | OPUS (criterio; un error se propaga a todo) | Confianza en el servidor |
| S03 | Nulabilidad: retirar los `!!` (12.990 en game y 162 en login tras S02) paquete a paquete, sin cambiar firmas | SONNET por paquete, OPUS en `game`, `fight`, `common` | S05 |
| S04 | Logging y errores: `println` a slf4j/logback, errores de red no tumban el servidor, `internal` a `public` o privado real | SONNET | Operación |
| S04b | Red de tests del servidor antes de partir clases: smokes de combate completo hasta las recompensas, IA de monstruos, oficios y forgemagia, banco, monturas y mazmorras; tests unitarios de lo puro que S05 vaya a mover | SONNET (smokes) + OPUS (qué cubrir) | S05 |
| S05 | `GameClient` partido en manejadores por prefijo (`game/handler/`), traslado textual comprobado por `tools/audit/s05/moved-bodies.py` | OPUS (contrato) + script (mecánico) | S05b |
| S05b | `Player` partido por temas (inventario, banco, oficios, hechizos, viajes...) en ficheros de extensiones `client/Player<Tema>.kt`, con el mismo método de traslado comprobado (`tools/audit/s05b/`) | OPUS (contrato) + script | S05c |
| S05c | `Fight` partido por fases (colocación, turnos, acciones, fin, recompensas) en extensiones `fight/Fight<Fase>.kt`, mismo método | OPUS (contrato) + script | Mantenibilidad |
| S06 | Panel PHP de upstream (`Demonis/04-Management/Web/public`, 1.8.102) funcionando en el Docker de Linux: sustituir las llamadas a los 13 scripts PowerShell (`Start/Stop/Restart/Status/Save/Backup-Demonis`, `*-Game-Demonis`, HDV, borrado de cuentas, `Check-Cold` de Studio) por equivalentes que hablen con el contenedor y el canal `management-control` | SONNET (scripts) + OPUS (contrato de control) | Operación |
| S07 | Sincronización con upstream 1.8.102: bouclier runique, casilla de piedra de alma, previsualización de combate, fabricación desde el banco, exploración de Frigost, IA de monstruos | Claude + subagentes | Paridad con upstream |

**Decisión del 15-oct-2026 sobre el panel.** Se vuelve al panel PHP de upstream
y `server/management-web/` (port TypeScript del panel 1.8.60) queda congelado como
referencia: no se mantiene ni se borra. Motivo: upstream ha pasado el panel de unas
3.900 a unas 12.900 líneas de PHP con Demonis Studio, y portar cada pack a
TypeScript sería un trabajo continuo. Su `src/ops.ts` y `src/control.ts` sirven de
guía para el S06, porque ya resolvieron el control sin PowerShell. Algunas pantallas
del PHP 1.8.102 (bouclier runique, borrado de cuentas) necesitan que el game Kotlin
tenga portado el delta 1.8.60 a 1.8.102.

**S04b, añadido el 15-oct-2026.** Hoy el servidor tiene 20 smokes y 21 tests unitarios.
Combate, oficios, banco, monturas, mazmorras e IA quedan casi sin cubrir, y S05 va a reescribir
justo `GameClient`, `Fight` y `Player`. Además, S05 tendrá que decidir qué hacer con los null
reales que S03 dejó como NPE: sin tests que fijen el comportamiento actual, esas decisiones van a
ciegas.

**S04b cerrado el 16-oct-2026.** Ocho smokes nuevos (28 en la suite) y cobertura medida con JaCoCo
(`tools/smoke/coverage.sh`): `GameClient` 23 %, `Fight` 35 %, `Player` 33 %. Regla para S05: antes
de partir un manejador que salga en la lista de métodos sin cubrir de `coverage.sh`, primero su
smoke; y la cobertura no puede bajar de `tools/smoke/coverage-baseline.tsv`.

**S05 cerrado el 16-oct-2026.** `GameClient.kt` baja de 10.079 a 1.828 líneas; las 26 familias de
paquetes están en `game/src/game/handler/`. El traslado es textual y lo comprueba
`tools/audit/s05/moved-bodies.py` (paso del CI) contra `c256f66`; `tools/audit/s05/moves.sh` lo
reproduce desde cero. `Player` y `Fight` pasan a S05b y S05c con el mismo método.

**S05b cerrado el 16-oct-2026.** `Player.kt` baja de 8.128 a 2.043 líneas: 234 funciones pasan a
14 ficheros de extensiones `client/Player<Tema>.kt` (`fun Player.m()`), que no obligan a tocar a los
más de 300 llamadores salvo un `import`. `tools/audit/s05b/moved-bodies.py` (paso del CI) comprueba
cada cuerpo contra `f6f0b43`; `tools/audit/s05b/moves.sh` lo reproduce. Siguiente: S05c (`Fight`).

**S05c cerrado el 17-oct-2026.** `Fight.kt` baja de 6.753 a 1.481 líneas con el contrato de S05b
(siete ficheros `fight/Fight<Fase>.kt`). `moved-bodies.py --class Fight` en el CI. Siguiente: S06.

**S06 cerrado el 17-oct-2026.** El panel PHP de upstream funciona en el contenedor `panel`
(`docker compose --profile panel up -d --build panel`, puerto 8088): tres parches pequeños sobre el PHP
y los 13 scripts PowerShell sustituidos por PHP de línea de comandos que habla con la API de Docker y
con `management-control`. Studio queda fuera. Portada de paso la función de recuento HDV de la 1.8.102.

**S07 cerrado el 17-oct-2026: sincronización con upstream 1.8.102.** El game Kotlin hace lo mismo que el
Java 1.8.102 (43 ficheros modificados y 26 nuevos del delta). Las auditorías comparan desde ahora con el
Java 1.8.102. Bases importadas de los dumps 1.8.60: `docker/migrate-1.8.102.sh`. Informe en
`reports/sprint-S07.md`.

Cada sprint tiene su fichero `sprint-SNN-titulo.md` con la plantilla del
cliente. Se escribe el siguiente cuando el anterior tiene informe `HECHO`,
nunca antes: la auditoría S02 cambiará lo que S03 tiene que tocar.

## Reglas específicas del servidor

1. **El protocolo 1.43.7 no se toca.** Framing `ù`, `GI` cirílico, `HS`,
   `YHT|`/`YHQ|`: todo eso es contrato con el cliente (ver `MIGRATION.md`).
   Si un smoke o un golden del cliente cambia de resultado, el cambio es un bug.
2. **El Java original es la referencia**, en `../../Demonis/02-game/src` y
   `../../Demonis/01-login/src`. Toda corrección de conversión cita
   `archivo:línea` del Java.
3. **Firmas públicas intactas hasta S05.** S02, S03 y S04 no renombran nada
   público; el cliente y los smokes dependen de los nombres de paquete, no de
   las clases, pero StarLoco y `management-web` sí leen clases por nombre.
4. **Un `.kt` nunca queda roto.** `./gradlew compileKotlin compileTestKotlin`
   en verde al cerrar cada tarea.
5. **Smokes verdes al cerrar cada sprint** desde S00:
   `tools/smoke/run_all_demonis.sh` con `fail=0`.

## Ejecutores

Mismo reparto que el cliente (`../../client/AGENTS.md`): SONNET para lo
mecánico con spec cerrada y para revisiones por paquete, HAIKU para lo
puramente mecánico, OPUS para contratos y criterio. Devin ya no se usa
(20-oct-2026); las menciones en sprints cerrados son historia. Orquestador Opus 5.5 en `medium`; Fable 5.1 solo como
escalado tras un fallo de Opus, y se anota en el informe.

## Definición de HECHO (todo sprint)

- [ ] Todos los entregables existen en las rutas indicadas.
- [ ] `./gradlew build` en verde (incluye tests desde S01).
- [ ] `tools/smoke/run_all_demonis.sh` con `fail=0` (desde S00).
- [ ] Informe en `reports/sprint-SNN.md`: qué se hizo, comandos y salida
      resumida, desviaciones y dudas abiertas.
- [ ] Ningún `TODO` nuevo sin línea en `../../client/docs/backlog.md` (backlog
      único del monorepo).
- [ ] Commit con mensaje que empiece por `server: sprint-SNN:`.
