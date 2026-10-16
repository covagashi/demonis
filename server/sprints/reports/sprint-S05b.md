# Informe sprint S05b: `Player` partido por temas

Estado: **HECHO** (16-oct-2026). Ejecutor: Claude (sesión única).

`game/src/client/Player.kt` pasa de 8.128 a 2.043 líneas. 234 de sus 461 funciones viven ahora en
14 ficheros de extensiones `game/src/client/Player<Tema>.kt` (6.359 líneas). Ningún cuerpo cambia:
`tools/audit/s05b/moved-bodies.py` compara cada función con la de `f6f0b43` y da 0 diferencias, y
`tools/audit/s05b/moves.sh` reproduce el reparto desde cero.

## Contrato: extensiones en vez de servicios

La hoja de ruta hablaba de "servicios". `Player` lo llaman más de 300 ficheros con receptores de
todo tipo (`p!!`, `fighter.getPlayer()!!`, `target?.`...), así que una clase de servicio obligaba a
reescribir todos esos llamadores sin resolución de tipos, o a dejar en `Player` un delegado por
función. Con funciones de extensión en el mismo paquete (`fun Player.openBank()`):

- el cuerpo se copia tal cual, porque `this` sigue siendo el `Player`;
- los llamadores del paquete `client` no cambian y los de otros paquetes solo ganan
  `import client.<función>` (114 ficheros);
- `Player` es `final`, no se pierde despacho virtual.

Transformaciones que hace `to-extension.py`, y las únicas que acepta `moved-bodies.py`:

1. `fun m(` a `fun Player.m(`, con la sangría un nivel menos.
2. `this@Player` a `this@m` (un caso, `DialogTimer`).
3. `@Synchronized` a `return synchronized(this) { cuerpo }` (16 funciones de inventario, banco y
   tienda). En una extensión `@Synchronized` bloquearía la clase estática del fichero; así se toma
   el mismo monitor que el método original.
4. Visibilidad: lo `private` de `Player` que leen las extensiones pasa a público (`@JvmField` en las
   propiedades sin accesos, para no chocar con los `get_x()` escritos a mano), y el miembro privado
   del `companion` `_hashedPositionToHex` deja de ser privado.

## Resultado

| Medida | Antes | Ahora |
| --- | --- | --- |
| `Player.kt` | 8.128 líneas, 461 funciones | 2.043 líneas, 227 funciones |
| Extensiones (`client/Player<Tema>.kt`) | 0 | 14 ficheros, 234 funciones |
| Diferencias de cuerpo (`s05b/moved-bodies.py`) | | 0 |
| `!!` (ratchet) | game 8.029, login 158 | igual |
| Cobertura de `client.Player` (con extensiones) | 32,6 % | 33,3 % (mismas 4.885 líneas) |

| Fichero | Funciones | Líneas |
| --- | --- | --- |
| `PlayerInventory.kt` | 41 | 905 |
| `PlayerTravel.kt` (teletransporte, zaaps, prismas, zaapis) | 28 | 767 |
| `PlayerStats.kt` (estadísticas, experiencia, bonificaciones) | 25 | 685 |
| `PlayerSpells.kt` (hechizos y objetos de hechizo de clase) | 34 | 642 |
| `PlayerPackets.kt` (cadenas de protocolo: `GM`, `ALK`, `As`, `PM`...) | 18 | 599 |
| `PlayerMorph.kt` (morfos, tónicos, Gladiatrool, invocaciones) | 18 | 471 |
| `PlayerJobs.kt` | 13 | 433 |
| `PlayerLifecycle.kt` (entrada al juego, muerte, fantasma) | 12 | 426 |
| `PlayerAlignment.kt` | 9 | 365 |
| `PlayerLook.kt` (clase, colores, nombre) | 8 | 297 |
| `PlayerBank.kt` | 7 | 247 |
| `PlayerStore.kt` (modo mercante) | 9 | 230 |
| `PlayerSocial.kt` (títulos, matrimonio, canales) | 9 | 149 |
| `PlayerMount.kt` | 3 | 143 |

En `Player` quedan el estado, los constructores, el `companion`, los accesos cortos y los que tocan
estado central (`getGameClient`, `setExchangeAction`, `setFight`, `setCurMap`, `setKamas`...).

## Qué se hizo

| Tarea | Entregable |
| --- | --- |
| T1 | `tools/audit/s05b/to-extension.py` (traslado; reutiliza `s05/kt_members.py`), `moved-bodies.py` (comprobación, paso nuevo del CI). Primer traslado (banco) compilado, y el comprobador detecta un cambio de cuerpo provocado a propósito |
| T2 | `moves.sh` con los 14 temas. Los comodines de paquetes propios (`kernel.*`) se cambian por imports explícitos para no crear incidencias de detekt; `String.javaSplit` (privada de fichero) se copia donde hace falta |
| T2 | `audit_common.SPLITS` acepta un patrón y empareja `Player.java` con `Player.kt` más `Player?*.kt`; dos veredictos de `traps-verdicts.tsv` cambian de ruta a `PlayerLifecycle.kt`; `coverage_summary.py` suma `client.Player*Kt` a la fila de `Player` |
| T3 | Build, detekt, ratchets, auditorías, suite con cobertura |

### detekt

La línea base se regenera. Comparando el conjunto de incidencias (regla y firma) de `Player.kt`
antes con el de `Player.kt` más extensiones después, solo hay dos diferencias: la firma de
`ThrowsCount` en `applyGladia` (ahora `fun Player.applyGladia`, sin `@Synchronized`) y una
`UnusedPrivateProperty val template` local que en `Player` quedaba tapada por otro `template` del
mismo fichero, como ya pasó en S05. Hay más entradas que antes porque detekt deduplica por
fichero: una incidencia repetida en `Player.kt` era una sola entrada y ahora es una por fichero.
El resto de módulos no cambia.

## Comandos y salida

```text
./gradlew build detekt                         BUILD SUCCESSFUL
tools/unsafe-calls-ratchet.sh                  game 8029 (8029), login 158 (158)
tools/logging-ratchet.sh                       0 y 0
python3 tools/audit/literal-diff.py            pendientes=0
python3 tools/audit/traps.py                   pendientes=0 sobrantes=0
python3 tools/audit/lambda-blocks.py           0 pendientes
python3 tools/audit/s05/moved-bodies.py        funciones: 209, trasladadas: 172, diferencias sin permiso: 0
python3 tools/audit/s05b/moved-bodies.py       funciones: 461, trasladadas: 234, diferencias sin permiso: 0
tools/audit/s05b/moves.sh (desde f6f0b43)      idéntico a lo que se commitea
```

Suite con cobertura (`sg docker -c tools/smoke/coverage.sh`):

- Primera pasada: 4 PASS y luego `AXEd` en el login en todos los demás (el login no veía el game
  disponible). Los smokes que fallaron, lanzados sueltos justo después contra el mismo código,
  pasan y el log del game no tiene excepciones. No cuenta.
- Segunda pasada: `pass=25 skip=1 fail=4`. `fight_team` no termina el combate en el plazo y los
  tres siguientes (`dungeon`, `chat`, `shop`) dan `AXEd`: el mismo patrón que en el cierre de S05.
- Los cuatro, repetidos uno a uno contra el mismo código: los cuatro PASS, sin excepciones ni
  avisos en el log del game.

Cobertura (segunda pasada más repeticiones, mismo `.exec`):

| Clase | Base | Ahora |
| --- | --- | --- |
| `game.GameClient` (+ `game.handler.*`) | 23,1 % | 25,3 % |
| `fight.Fight` | 35,2 % | 36,0 % |
| `client.Player` (+ `client.Player*Kt`) | 32,6 % | 33,3 % |
| `fight.ia.*` | 13,1 % | 13,8 % |
| `fight.spells.*` | 27,6 % | 27,4 % |
| `job.*` | 44,7 % | 44,7 % |
| `common.Formulas` | 29,5 % | 29,4 % |
| total game | 27,2 % | 28,0 % |

Ninguna fila baja más de 0,5 puntos.

## Desviaciones

- **Sangría de 16 cabeceras.** Después de compilar el `installDist` de la suite se corrigió en
  `to-extension.py` la sangría de 16 cabeceras que el original tenía mal sangradas. Entre lo
  probado y lo que se commitea solo cambian espacios (`diff -rw` vacío).
- **Una sola pasada completa limpia de entorno.** Como en S05, el canal game-login se cae en la
  suite larga; con dos pasadas y las repeticiones queda todo en verde, pero no tres pasadas
  seguidas sin fallos.

## Dudas abiertas

| # | Duda | Propuesta |
| - | ---- | --------- |
| 1 | El `AXEd` en cadena aparece en las dos últimas suites (S05 y S05b), tras `fight_team` o a mitad | Investigar el canal game-login en un sprint de operación: ver si el game deja de contestar al login durante los combates largos o si es la carga de la máquina |
| 2 | Los imports nuevos `import client.x` en 114 ficheros | Son el coste del contrato; si molestan, se agrupan cuando se renombren las funciones heredadas |
| 3 | ¿`Fight` (S05c) con extensiones o con clases? | `Fight` tiene estado propio por fase (colocación, turnos, fin): conviene decidirlo en su spec mirando cuántos llamadores tiene |
