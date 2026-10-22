# Sprint 17: combate en el núcleo (máquina de pelea, línea de visión, zonas, alcance, placaje y cambio de control)

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (protocolo de pelea, reducers con spec cerrada y aritmética de reglas con tablas de casos; nada visual); OPUS solo en T1 (contrato `FightState`, del que dependen los sprints 18, 19 y 20) |
| Revisión | OPUS revisa T3, T5 y T6 al cierre (línea de visión, máquina de pelea y acuses son la base de la pelea compartida de Héroes); el resto pasa directo con sus checks en verde |
| Depende de | 11, 13, 14 y 16 con informe `HECHO` (y por cadena 02, 03, 04) |
| Carril | Serie |
| Acerca al modo Héroes | Sí: cada sesión lleva su propia máquina de pelea, sus acuses `GKK` y su `Gt` con el reloj de la sesión (sin depender del renderer), y el cambio de control (`AI`/`Aa`) queda en el núcleo, así que un héroe en segundo plano juega su turno y el sprint 20 sabe quién controla cada turno |

## Objetivo

Al terminar, `@dc/game-core` sigue una pelea completa de Demonis sin UI: unirse (`GJK`), celdas de
colocación (`GP`), luchadores (`GM` en formato pelea), colocación (`Gp`, `Gm` de Demonis), listos
(`GR`), arranque (`GS`), orden de turnos (`GTL`), turnos (`GTS`/`GTF`/`GTR`), estado de los
luchadores (`GTM`), todas las acciones `GA` de pelea con sus efectos sobre PV, PA, PM, estados,
posiciones e invocaciones, el cambio de control (`SC`/`AB`/`AI`/`Aa`/`SL`/`SLA`/`XC`) y el fin (`GE`, o `GV`)
con la vuelta al mapa (`GC1`). En `@dc/game-core/rules` existen `lineOfSight` (algoritmo del
**servidor**, con alturas), `zoneCells` (formas `P C X L T D O`; `A` y `R` se marcan como no
predecibles), el alcance de hechizos, las celdas alcanzables con los PM y el placaje. Las
intenciones `fightPlace`, `fightSwap`, `fightMoveControlled`, `fightReady`, `fightMove`, `castSpell`,
`weaponAttack`, `passTurn`, `leaveFight` y las de duelo validan en local antes de enviar. Se comprueba
con tablas de casos numéricos calculadas con un port de referencia del Java, con dos escenarios
grabados (duelo y PvM) reproducidos en el reducer y con tres e2e del bot contra Demonis.

## Contexto mínimo

### Paquetes S→C de pelea (formato exacto)

| Paquete | Formato | Ejemplo | Java |
|---|---|---|---|
| `GJK` | `GJK<estado>\|<botónCancelar 0/1>\|<duelo 0/1>\|<espectador 0/1>\|<msColocación>\|<tipo>` | `GJK2\|0\|1\|0\|45000\|4` (PvM), `GJK2\|1\|1\|0\|0\|0` (duelo) | `common/SocketManager.java:484-495` |
| `GP` | `GP<celdasEquipo0>\|<celdasEquipo1>\|<miEquipo>`; celdas = códigos de 2 caracteres concatenados (`codeToCell` del sprint 11) | `GPaObscjc2e4fKgjgugOgT\|aPa1cOc1dHeeene3gmgW\|0` (mapa 10000) | `SocketManager.java:497-508` |
| `GM` | luchadores en formato pelea (`ParseContext.fighting = true`, sprint 13) | | `fight/Fighter.java:1705-1830` |
| `GIC` | `GIC\|<id>;<celda>;1[\|<id>;<celda>;1...]` (termina en `\|` si lleva varios); `GICe` = error (el Flash suena error) | `GIC\|12345;312;1\|-1;311;1\|` | `SocketManager.java:629-638, 824-869` |
| `GR` | `GR<0\|1><id>` (solo en colocación) | `GR112345` | `SocketManager.java:721-738` |
| `GS` | `GS` (la pelea arranca; no llega otro `GJK`) | `GS` | `SocketManager.java:871-888` |
| `GTL` | `GTL\|<id>\|<id>...` y un byte NUL extra al final (el transporte deja una línea vacía que se ignora) | `GTL\|12345\|-1` | `fight/Fight.java:6977-6984` |
| `GTS` | `GTS<id>\|<ms>\|<turnoTotal>[\|1]` (el cuarto campo `1` = turno pasivo; el Flash no baja enfriamientos) | `GTS12345\|60000\|1` | `SocketManager.java:946-958` |
| `GTF` | `GTF<id>` | `GTF12345` | `SocketManager.java:1127-1139` |
| `GTR` | `GTR<id>` | `GTR12345` | `SocketManager.java:1142-1153` |
| `GTM` | `GTM\|<id>;0;<pv>;<pa>;<pm>;<celda o -1 si invisible>;;<pvMax>\|<id>;1\|...` (`;1` = muerto). **Lista completa**: el Flash borra a los luchadores que no aparecen (`dofus/aks/Game.as:427-511`) | `GTM\|12345;0;55;6;3;312;;55\|-1;1` | `SocketManager.java:906-930` |
| `GAS` / `GAF` | `GAS<id>` / `GAF<n>\|<id>` | `GAS12345`, `GAF0\|12345`, `GAF2\|12345` | `SocketManager.java:988-1000, 1102-1109`; `Fight.java:7090-7106` |
| `GA` en pelea | kind `move.action` del sprint 14; formatos de `params` en la tabla «Acciones `GA`» | `GA;100;12345;-1,-12,2` | `SocketManager.java:1000-1049` |
| `GIE` | `GIE<efecto>;<objetivo>;<v1>;<v2>;<v3>;<v4>;<turnos>;<hechizo>[;<lanzador>]` (v3 y v4 pueden ir vacíos) | `GIE111;12345;2;;;;1;143;12345` | `SocketManager.java:1192-1235` |
| `Gd` | reto: `Gd<tipo>;<1\|0>;<idObjetivo o vacío>;<xp%>;0;<drop%>;0;` | `Gd2;0;;15;0;15;0;` | `fight/Challenge.java:104-114` |
| `GdOK` / `GdKO` | `GdOK<tipo>` / `GdKO<tipo>[;<culpable>;<turno>]` | `GdOK2` | `Challenge.java:70-101`; lectura `dofus/aks/DataProcessor.as` (charAt(3) `K` = éxito) |
| `GDZ` | `GDZ<+\|-><celda>;<tamaño>;<color>` (trampa o glifo visible); llega suelto o dentro de `GA;999` | `GDZ+250;1;7` | `SocketManager.java:1354-1366`; `fight/traps/Trap.java:80-98` |
| `GDC` | `GDC<celda>[;<datos10>;]` (redibujo de celda) | `GDC250;Haaaaaaaaz3005;` | `SocketManager.java:1393-1400` |
| `GE` | ver «Fin de pelea» | | `Fight.java:5251-5264, 6534-6547, 6614-6622, 6677-6679` |
| `GV` | `GV` (salir de la vista de pelea sin `GE`: abandono antes de empezar, espectador) | `GV` | `SocketManager.java:970-974` |
| `FC` | `FC` (Demonis; llega al arrancar la pelea y al expulsado); solo se registra | `FC` | `Fight.java:1376-1388`; `game/GameClient.java:7491` |
| `ILF0` | para la regeneración al entrar en pelea (ya lo parsea el sprint 16) | | `client/Player.java:2402` |

### Cambio de control (D §3.17, VERIFICADO `Fight.java:1951-2055, 4700-4723`; lectura `dofus/aks/DataProcessor.as:225-236`)

Secuencia al empezar el turno de un esclavo con OneWindows o de una invocación controlada, por el
socket del **controlador**: `SC`, `AB...`, (`GM` del luchador), `AI<id>`, `Ow...` + `As...`, `SB...`
(objetos de clase), `Aa<id>`, `SL...` + `SLA...`, (`SL...` otra vez), `XC...`. Al terminar el turno
(`ResetOneWindow`) y antes de `GE`, la misma serie con el id propio.

| Paquete | Formato | Qué hace el cliente Flash | Java |
|---|---|---|---|
| `AI<id>` y `Aa<id>` | id numérico | `Player.ID = id`, `Player.data = sprite id`, vacía el gestor de hechizos lanzados (`SpellsManager.clear`). Los dos hacen lo mismo | `SocketManager.java:2950-2953, 3037-3040` |
| `AB` | `AB<id>\|<nombre>\|<nivel>\|<clase>\|<sexo>\|<gfx>\|<c1>\|<c2>\|<c3>\|<objetos>` (colores hex o `-1`) | lo ignora (no hay caso `AB` en `DataProcessor`); aquí se guarda para la UI | `SocketManager.java:3067-3090` |
| `SL` | lista de hechizos de la entidad jugada (`<id>~<nivel>~<posHex>;...`) | reemplaza la lista del jugador | `SocketManager.java:3003-3035` |
| `SLA` | `SLA<idLuchador>,<hechizo>,<celda>,<enfriamiento>` | si `idLuchador == Player.ID`, fija el enfriamiento del hechizo | `SocketManager.java:3006-3015`; `dofus/aks/Spells.as:41-50` |
| `SC` | `SC` vacío (Demonis) o `SC<hechizo>;<turnos>` | `SC` vacío no hace nada (no hay hechizo con id NaN); `SC<h>;<t>` fija el enfriamiento. **Corrige D §3.17**, que lo daba como «limpia la barra» | `Fight.java:1973`; `dofus/aks/Spells.as:164-185` |
| `XC` | `XC<invocaciones>,<máximo>\|<id>;<id>;...` | el Flash no lo procesa; aquí se guarda | `SocketManager.java:3127-3140` |

`As` y `SL` durante el control son los de la entidad controlada: el estado de stats y hechizos de
la sesión pasa a ser el de la entidad jugada, como en el Flash. Tras `GE` llega la serie con el id
propio y todo vuelve.

### Acciones `GA` en pelea (`move.action` del sprint 14; VERIFICADO-CLIENTE `dofus/aks/GameActions.as:321-760`, `extend/GameActionsEx.as:134-619`)

`GA<gaId>;<tipo>;<actor>;<params>`: `gaId` vacío en casi todas; numérico en el movimiento (`GA<n>;1;...`)
y en el placaje (`GA<n>;104/129/102;...`). `params` es todo lo que sigue al tercer `;`.

| Tipo | `params` | Efecto en el estado | Java |
|---|---|---|---|
| 1 | `a<origen><bloques>` | mover al actor (camino expandido, sprint 11); celda final | `Fight.java:3733-3757` |
| 100, 108, 110 | `<objetivo>,<delta>[,<elemento>]` (`-12` daño, `+8` cura) | `pv += delta`, acotado a `[0, pvMax]` | `fight/spells/Effect.java:1051, 1711, 1723`; `SocketManager.java:1017-1035` |
| 101, 102, 111, 120, 168 | `<objetivo>,<delta>` | `pa += delta`; 102 = PA gastados (sin mensaje) | `Fight.java:3324, 3349` |
| 127, 128, 129, 78, 169 | `<objetivo>,<delta>` | `pm += delta`; 129 = PM gastados | `Fight.java:3797, 5195` |
| 103 | `<idMuerto>` | `dead = true`; sale de `GTL` visible | `SocketManager.java:1180-1188` |
| 104 | vacío (`GA<n>;104;<id>;;`) | placaje fallido: evento; los PM y PA llegan con 129 y 102 | `Fight.java:3689-3697` |
| 4 | `<objetivo>,<celda>` | teletransporte (sin animación de paso) | `Effect.java:1231-1234` |
| 5 | `<objetivo>,<celda>` | empuje o deslizamiento (`slide`) | `Effect.java:1092, 1137` |
| 11 | `<objetivo>,<dirección>` | orientación | `GameActions.as:323-328` |
| 50 | `<idLlevado>` (actor = porteador) | llevar | `Effect.java:1277` |
| 51 | `<celda>` (actor = porteador) | lanzar al llevado a la celda | `Effect.java:1303` |
| 52 | `<idLlevado>,<celda>` | soltar | `GameActions.as:346-357` |
| 950 | `<objetivo>,<estado>,<0\|1>` | añade o quita el estado | `Effect.java:910`; `SocketManager.java:78-90` |
| 150 | `<objetivo>,<turnos>[,<1>]` | `turnos > 0` → invisible; `0` → visible | `Fighter.java:1344`; `GameActions.as:693-726` |
| 180, 181, 780, 147, 185, 2144 | entrada `GM` sin `GM\|`: `+<celda>;<dir>;...` en formato pelea | alta de luchador (invocación, revivir); `params.split(";")[3]` = id | `Effect.java:2020, 2192` |
| 300 | `<hechizo>,<celda>,<gfx>,<nivel>,<tipoVisual>,<anim>,<delante 0\|1>` (`anim`: número → `"anim"+n`; `-1` ninguna; `-2` ninguna con efecto; o lista `a~b`) | registra el lanzamiento propio (límites por turno y objetivo) | `Fight.java:3306, 3355-3375` |
| 301 / 302 | `<visual de 300>` o `0` (crítico de arma) / `<hechizo>` | evento crítico / fallo crítico | `Fight.java:3158, 3290, 3310` |
| 303 / 305 | `<celda>` / vacío | ataque con arma / fallo crítico de arma | `Fight.java:3155-3170` |
| 306 / 307 | `<hechizo>,<celda>,<gfx>,<nivel>,1,<lanzador>` / glifo | trampa activada / glifo | `Trap.java:110`; `GameActionsEx.as:576-611` |
| 308 / 309 | `<objetivo>,<valor>` | esquiva de PA / de PM (mensaje) | `Effect.java:1345, 1465` |
| Grupo de buffs: 112, 114-119, 122-126, 138, 142, 145, 152-157, 160-163, 178, 179, 182, 186, 210-219, 225, 226, 240-249, 606-611, 2008-2010, 2112-2114 | `<objetivo>,<valor>,<turnos>` | buff de característica | `GameActions.as:606-678` |
| 200 | `<celda>,<frame>` | frame del objeto de capa 2 (como `GDF`) | `GameActions.as:734-739` |
| 208, 228 | `<celda>,<gfx>,<tipoVisual>,<anim>,<nivel>` | efecto visual suelto | `Fight.java:3384-3394` |
| 999 | una línea de servidor completa (`GDZ...`, `GDC...`) | se procesa como si llegara sola, en su orden | `Trap.java:80-98`; `GameActions.as:757-758` |
| 105, 164, 106, 107, 130, 132, 140, 151, 166, 149, 165, 2011 | `<id>,<valor>...` | solo evento de registro (mensaje en el chat del sprint 18) | `GameActions.as:505-605, 679-733` |
| 0 | `GA;0` | rechazo de la acción propia (sprint 14) | `SocketManager.java:1053-1075` |
| 900 a 903 | duelo: `GA;900;<retador>;<retado>`, `GA;901;<a>;<b>` (aceptado), `GA;902;<a>;<b>` (anulado), `GA;903;<id>;<o\|z>` (error) | estado de duelo pendiente | `SocketManager.java:445-475` |

### Paquetes C→S de pelea

| Intención | Línea | Reglas del servidor (VERIFICADO) | Java |
|---|---|---|---|
| `fightPlace` | `Gp<celda>` | estado 2, celda de inicio de su equipo, libre, sin estar listo | `GameClient.java:7432-7441`; `Fight.java:4145-4166` |
| `fightSwap` | `Gm<idLuchador>` | mismo equipo, ninguno listo, mismo **grupo** (`Party`); si no, mensaje y nada | `GameClient.java:6403-6421`; `Fight.java:4168-4224` |
| `fightMoveControlled` | `Gm<idLuchador>;<celda>` | colocación de un personaje propio (esclavo o mismo grupo y misma IP), sin listo, celda de inicio | `Fight.java:4226-4257` |
| `fightReady` | `GR1` / `GR0` | solo en colocación; el maestro marca a sus esclavos del mapa | `GameClient.java:7506-7546` |
| `fightMove` | `GA001<bloques>` | turno propio, `pasos <= PM`; si el camino es inválido, `GA;0` | `Fight.java:3665-3722` |
| `castSpell` | `GA300<hechizo>;<celda>` | `split(";").length == 2`; un `GA300` a menos de 400 ms de un `GR` **expulsa** | `GameClient.java:6809-6857`; `Fight.java:3225-3249` |
| `weaponAttack` | `GA303<celda>` | solo con `curAction` vacía y en su turno | `GameClient.java:6859-6877` |
| `passTurn` | `Gt` | solo con `curAction` vacía (`playerPass`) | `GameClient.java:6390-6398`; `Fight.java:2542-2546` |
| `leaveFight` / `kickFromFight` | `GQ` / `GQ<idJugador>` | expulsar: colocación, mismo equipo, no iniciador | `GameClient.java:7443-7504` |
| acuse de movimiento | `GKK<gaId>` | en pelea llama a `onGK` (envía `GA;129` y `GAF2`) solo si quien acusa es el luchador del turno | `GameClient.java:7372-7382`; `Fight.java:5188-5227` |
| volver al mapa | `GC1` | tras `GE` o `GV` | `GameClient.java:6319-6322` |
| `challengePlayer` / `acceptChallenge` / `refuseChallenge` | `GA900<id>` / `GA901<idRetador>` / `GA902<idOtro>` | mismo mapa, sin pelea, mapa con celdas de pelea y sin la capacidad 8 | `GameClient.java:6925-7003` |

### Decisiones de comportamiento (VERIFICADO-CLIENTE salvo que se diga)

1. **Unirse:** `GJK` vacía `actors` (el Flash hace `cleanMap(1)`, `Game.as:137-191`) y crea `FightState`
   con `phase = "placement"` si estado 2 y `"active"` si estado 3 (reincorporación, captura C14). Desde
   ese momento `ParseContext.fighting = true` (regla del sprint 04: `state.fight !== null`).
2. **`GS`:** `phase = "active"`; PA y PM de los luchadores se reinician con el siguiente `GTM`.
3. **Acuse del movimiento propio:** todo `GA<gaId>;1;<idJugado>;...` con `gaId` numérico se confirma con
   `GKK<gaId>` cuando termina su línea de tiempo (`movementTimeline` del sprint 14, modo `run` si el
   camino tiene más de 3 celdas). `idJugado = fight.controlledId ?? character.id`. Lo programa
   `game-core` con el reloj de la sesión (igual que el sprint 14). Un mismo `gaId` se acusa una sola
   vez (el placaje manda tres `GA<n>` con el mismo `n`).
4. **`GAF` no se acusa** (desviación del Flash, que manda `GKK<n>` al recibir `GAF<n>|<idJugado>`,
   `GameActions.as:111-138`): en pelea el servidor no borra las acciones acusadas
   (`GameClient.java:7372-7382`) y un `GKK0`/`GKK2` tardío puede cerrar la `curAction` de otra acción.
   Ver Pregunta abierta 2.
5. **`GTR<id>`:** el Flash responde `GT<id>`, que el servidor ignora (no hay caso `T` en el `switch` de
   `G`). No se envía.
6. **`Gt` diferido:** `passTurn` no se envía mientras haya acuses propios pendientes o un lanzamiento
   propio sin cerrar; un lanzamiento se cierra al llegar `GA;102;<idJugado>;<idJugado>,-0` (el servidor
   lo manda 800 ms después de vaciar `curAction`, `Fight.java:3346-3351`) o a los 1500 ms. Se envía en
   cuanto se cumple (como el `prepareTurnEnd` del Flash, `Game.as:512-525`).
7. **Fin:** `GE` pone `phase = "ended"` y guarda `result`; cuando no quedan acuses propios pendientes se
   envía `GC1` (el Flash: `terminateFight` → `onLeave` → `Game.create()`,
   `dofus/managers/GameManager.as` y `extend/GameIn.as:935-948`). Con `GV` (sin `GE`), se envía `GC1`
   enseguida. `fight` pasa a `null` al llegar el siguiente `GDM` (`map.data`); el resultado se copia a
   `lastFightResult`.
8. **`GTM`** es la verdad: fija PV, PA, PM, celda y muerte de cada luchador y elimina los que no
   aparecen. Entre dos `GTM`, PV/PA/PM se ajustan con los deltas de `GA`.
9. **Celdas ocupadas** (para caminos y línea de visión): luchadores vivos y no invisibles. Los
   invisibles no bloquean (`area/map/GameCase.java:144-152, 260-269`).

### Línea de visión del servidor (VERIFICADO `common/PathFinding.java:2563-2629, 2631-2666`; `area/map/GameCase.java:153-161, 238-249, 269-278`)

```
lineOfSight(map, from, to, occupied):           // occupied = celdas con luchador visible
  S = cellToXY(from), E = cellToXY(to)          // sprint 11
  zS = trunc(height(from) + (los(from)?1.5:0) + (los(from) && !occupied.has(from) ? 1.5 : 0))
  zE = trunc(height(to)   + (los(to)  ?1.5:0) + (los(to)   && !occupied.has(to)   ? 1.5 : 0))
  dz = zE - zS ; maxD = max(|S.y-E.y|, |S.x-E.x|)
  slope = (S.y-E.y)/(S.x-E.x) ; icpt = S.y - slope*S.x        // si S.x == E.x el bucle exterior no corre
  xd = (E.x-S.x >= 0) ? 1 : -1 ; yd = (E.y-S.y >= 0) ? 1 : -1
  cy = S.y ; xo = S.x + 0.5*xd
  mientras xo*xd <= E.x*xd:
     yos = slope*xo + icpt
     si yd > 0: up = round(yos) ; down = ceil(yos - 0.5)   si no: up = ceil(yos - 0.5) ; down = round(yos)
     yy = cy ; mientras yy*yd <= down*yd: si !cellView(xo - xd/2, yy, false) → false ; yy += yd
     cy = up ; xo += xd
  yy = cy ; mientras yy*yd <= E.y*yd: si !cellView(xo - 0.5*xd, yy, false) → false ; yy += yd
  si !cellView(xo - 0.5*xd, yy - yd, true) → false
  true
cellView(x, y, última):
  id = trunc(x)*w + trunc(y)*(w-1) ; c = celda id (si no existe → false; en Java sería una excepción)
  d = max(|S.y - trunc(y)|, |S.x - trunc(x)|)
  zRayo = (maxD != 0 && dz != 0) ? d/maxD*dz + zS : zS
  bloqueadaPorLuchador = occupied.has(id) && d != 0 && !última && !(trunc(x) == E.x && trunc(y) == E.y)
  pasa si (c.lineOfSight && c.active && c.height <= zRayo && !bloqueadaPorLuchador) o si es la última
```

`round(v)` = `Math.round` de JS, que coincide con `Math.round` de Java (el entero más cercano y,
en el empate, hacia `+∞`). **No** es `Math.floor(v + 0.5)`: con `v = 0.49999999999999994` la suma
redondea a 1 y Java da 0 (corregido en T3b: mapa 10000, `15 -> 74` con `{15}` recorre
`15, 30, 45, 59, 74, 74`). `trunc` = `Math.trunc`.
`height` es la altura del servidor (`GameCase.height`, `serverHeight(celda)` en el cliente):
`(slope == 1 ? 0 : 0.5) + level - 7` del sprint 11 y, en los mapas con terreno moderno de la
1.8.102, `floor * 27f / 860f` (T3b, `GameCase.java:91-96`; ver `docs/fight.md`, F6). Duda R §9.5
cerrada: con `S.x == E.x` el bucle exterior no se ejecuta y la pendiente infinita no se usa.

Casos (CALCULADO con un port de referencia del Java sobre el mapa 10000 real; lanzador en 270,
coordenadas lógicas `(18,0)`, `occupied = {270}` salvo que se diga; «recorrido» = celdas consultadas):

| Destino (x,y) | Resultado | Recorrido |
|---|---|---|
| 229 (19,-4) | `false` en 257 | 270, 256, 242, 257 |
| 288 (22,-3) | `false` en 285 | 270, 285 |
| 371 (21,4) | `false` en 357 | 270, 284, 299, 313, 328, 342, 357 |
| 375 (25,0) | `false` en 285 | 270, 285 |
| 272 (20,-2) | `false` en 271 | 270, 271 |
| 300 (20,0), celda sin LdV | `false` en 285 | 270, 285 |
| 240 (16,0) | `true` | 270, 255, 240, 240 |
| 326 (18,4), misma `x` | `true` | 270, 284, 298, 312, 326, 326 |
| 354 (18,6) | `true` | 270, 284, 298, 312, 326, 340, 354, 354 |
| 212 (16,-2) | `true` | 270, 241, 212, 212 |
| 270 (misma celda) | `true` | 270, 270 |
| 284 (18,1) | `true` | 270, 284, 284 |
| 354 con luchador visible en 326 | `false` en 326 | 270, 284, 298, 312, 326 |
| 354 con luchador **invisible** en 326 (no está en `occupied`) | `true` | igual que sin luchador |
| 354 con luchador en 354 (destino) | `true` | el destino nunca bloquea por luchador |
| 240 con luchador en 255 | `false` en 255 | 270, 255 |
| duelo: 312 → 311 y 311 → 312, ambos ocupados | `true` | 312, 311, 311 |

Casos de altura (CALCULADO, mapa sintético 15x17 de `makeTestMap` con todo `level 7`, `slope 1`,
`lineOfSight 1`, `movement 4`; lanzador en 270 ocupado):

| Caso | Resultado |
|---|---|
| A: 270 → 326, celda 298 con `level 9`, destino ocupado | `false` en 298 |
| B: igual que A con el destino vacío (`zE` sube 1,5) | `true` |
| C: 298 con `level 8`, destino ocupado | `true` |
| D: 298 con `level 8` y `slope 2` (altura 1,5), destino ocupado | `false` en 298 |
| E: lanzador en `level 9` y 298 en `level 9`, destino ocupado | `true` |
| F: 298 inactiva, destino ocupado | `false` en 298 |
| G: 270 → 354, 312 con `level 9`, destino ocupado | `false` en 312 |

El algoritmo del cliente Flash (`Pathfinding.as:502-588`, sin alturas) **no** se implementa: dice
«sí» donde el servidor responde `Im1174`.

### Zonas de efecto (VERIFICADO `PathFinding.java:126-213, 706-729, 2004-2056, 2059-2240, 2256-2275`)

Código de 2 caracteres por efecto: forma + tamaño en `HASH` (`a` = 0 ... `_` = 63). Las zonas de un
grado son `S[id].l<nivel>[15]` del lang: primero las de los efectos normales y después las de los
críticos, 2 caracteres por efecto (`Spell.as:492-499`).

| Forma | Celdas, en el orden del servidor | Detalles que hay que copiar |
|---|---|---|
| `P` | centro | |
| `C` | unión de bordes de radio `0..n` (`drawCircleBorder`): radio 0 = centro; radio r recorre 4 tramos de `r` pasos desde `(x-r, y)` con deltas `(+1,-1)`, `(+1,+1)`, `(-1,+1)`, `(-1,-1)` | cada punto pasa `isValidCoordinate` y debe existir; radio `>= h + w` no añade nada |
| `X` | centro y `n` pasos en las direcciones `b`, `d`, `f`, `h` (deltas de id `+w`, `+(w-1)`, `-w`, `-(w-1)`) | **sin filtro de borde**: en la celda 14 `Xb` da `14, 29, 28, 0` (la 0 está al otro lado del mapa); ids fuera de `[0, cellCount)` se omiten |
| `L` | centro y `n` pasos en la dirección lanzador → centro (`b d f h`, buscando hasta 64 pasos) | sin alinear, o centro == lanzador: solo el centro |
| `T` | centro, y `n..0` pasos en las direcciones perpendiculares (`dir-2` y `dir+2` con vuelta, en coordenadas lógicas `b(1,0) d(0,1) f(-1,0) h(0,-1)`) | sin alinear o centro == lanzador: **el servidor lanza una excepción** → no predecible |
| `D` | bordes de radio `p, p+2, ... < n` con `p = n impar ? 1 : 0` | `Db` no tiene celdas; `Dc` = centro |
| `O` | centro y celdas con `\|dx\|+\|dy\| == n` (`casesByDistances`) | **sin** `isValidCoordinate`: en la celda 0, `Ob` incluye la 14 |
| `A`, `R`, otra | | no predecibles (R §4.7: `A` usa coordenadas antiguas calculadas con el alto; `R` está roto en el propio código) |

`isValidCoordinate(X, Y)` (`PathFinding.java:126-137`): `diff = |h-w|`, `mr = h+w`; válida si
`X+Y >= 0`, `X+|Y| <= mr`, `Y <= X`, `Y > -w`, `Y < h`, y no (`Y <= 0` y `X+|Y| > mr - 2*diff`).

Casos (CALCULADO con el port sobre el mapa 10000, `zona centro lanzador → celdas`):

| Caso | Celdas |
|---|---|
| `Pa 250 232` | 250 |
| `Cb 250 232` | 250, 236, 265, 264, 235 |
| `Cc 250 232` | 250, 236, 265, 264, 235, 221, 222, 251, 280, 279, 278, 249, 220 |
| `Xc 250 232` | 250, 265, 280, 264, 278, 235, 220, 236, 222 |
| `Xb 14 0` | 14, 29, 28, 0 |
| `Xb 15 0` | 15, 30, 29, 0, 1 |
| `Db 250 232` | (vacía) |
| `Dc 250 232` | 250 |
| `Dd 250 232` | 236, 265, 264, 235 |
| `Ob 250 232` | 250, 264, 236, 265, 235 |
| `Oc 250 232` | 250, 278, 222, 279, 251, 249, 221, 280, 220 |
| `Ob 0 1` | 0, 14, 15 |
| `Lc 250 220` | 250, 265, 280 |
| `Lc 250 232` (sin alinear) | 250 |
| `Lc 250 250` | 250 |
| `Tb 250 220` | 250, 236, 264 |
| `Tc 250 280` | 250, 278, 264, 222, 236 |
| `Tb 250 232` (sin alinear) | no predecible |
| `Cb 0 1` | 0, 15 |
| `Cb 478 477` | 478, 464, 463 |

### Alcance de hechizos (VERIFICADO `Fight.java:3405-3649`; cliente `SpellsManager.as:211-247`, `GameManager.as:382-407`)

Datos del grado en el lang: `S[id].l<nivel>` con índices `0` efectos, `1` efectos críticos, `2` PA,
`3` PO mín., `4` PO máx., `5` tasa de crítico, `6` tasa de fallo, `7` solo en línea, `8` necesita LdV,
`9` celda libre, `10` PO modificable, `12` lanzamientos por turno, `13` por objetivo, `14` intervalo,
`15` zonas, `16` estados requeridos, `17` estados prohibidos, `18` nivel mínimo del personaje. Ejemplos
reales del lang `es` (`l1`): 141 Pression `[.., 5, 1, 2, 40, 100, false, true, false, false, 0, 0, 0, 0, "PaPa"]`;
161 Flecha Magique `PA 4, PO 1-7, LdV, PO modificable`; 92 Rayon Obscur `PA 4, PO 1-6, solo en línea, LdV`;
142 Bond `PA 6, PO 1-2, celda libre, sin LdV`; 145 Espada Divine `PA 5, PO 0-0, zonas XbXbXb`.

`checkSpellCast(input) → { ok: true } | { ok: false; reason }`, en este orden (el del servidor, con
las dos reglas extra del Flash al final):

1. `notMyTurn` si el turno no es del luchador jugado; `unknownSpell` si el hechizo no está en `spells`.
2. `ap` si `PA actuales < l[2]` (el servidor descuenta bonus de objetos de clase que el cliente no
   conoce: se usa el coste del lang, como el Flash).
3. `state` si falta un estado de `l[16]` o hay uno de `l[17]` (estados de `GA;950`).
4. `cell` si la celda no existe.
5. `line` si `l[7]` y la celda no tiene la misma `x` o la misma `y` lógica que el lanzador.
6. `los` si `l[8]` y `!lineOfSight(map, lanzador, celda, ocupadas)`.
7. `range` si `d < poMin` o `d > poMax'`, con `d = distance()` (sprint 11) y
   `poMax' = poMax + (l[10] ? poBonus : 0)`; si `l[10]` y `poMax' <= poMin` → `poMin + 1`; si
   `poMax' < poMin` → `poMin`. (El Flash usa `max(poMin, poMax + poBonus)`: difiere solo con PO negativa.)
8. `cooldown` si el hechizo tiene enfriamiento > 0; `perTurn` si ya se lanzó `l[12]` veces este turno
   (`l[12] > 0`); `perTarget` si se lanzó `l[13]` veces sobre el luchador de esa celda este turno.
9. Reglas del Flash: `freeCell` si `l[9]` y la celda tiene luchador o `movement <= 1`; `walkable` si
   `!l[8]` y `movement == 0`.

Casos (CALCULADO, mapa 10000, lanzador en 270 con 6 PA, `poBonus 0`, sin otros luchadores salvo que
se diga):

| Hechizo | Celda (d) | Resultado |
|---|---|---|
| 161 | 354 (6) | `ok` |
| 161 | 371 (7) | `los` |
| 161 | 375 (7), misma `y` | `los` (bloquea la 285) |
| 161 con `poBonus -7` | 255 (1) | `ok` (ver nota) |
| 161 con `poBonus -7` | 298 (2) | `ok` |
| 161 con `poBonus -7` | 312 (3) | `range` |
| 92 | 354 (6), misma `x` | `ok` |
| 92 | 368 (7), misma `x`, con LdV | `range` |
| 92 | 375 (7), misma `y` | `los` (la LdV se comprueba antes que la distancia) |
| 92 | 229 (5) | `line` |
| 141 | 284 (1) | `ok` |
| 141 con 4 PA | 284 | `ap` |
| 142 | 284 con luchador en 284 | `freeCell` |
| 145 | 270 (0) | `ok` |
| 141 | 270 (0) | `range` |

Nota de las filas con `poBonus -7`: `poMax' = 7 - 7 = 0 <= poMin 1` → `poMin + 1 = 2`, así que el
alcance efectivo es `[1, 2]` (con la regla del Flash sería `[1, 1]` y la celda 298 daría `range`). El
test se llama `checkSpellCast: server rule when PO bonus pushes max below min`.

### Movimiento en pelea, celdas alcanzables y placaje

- Camino de `fightMove`: `findPath(map, desde, hasta, { fight: true, diagonals: false, maxSteps: PM, blockers: ocupadas })`
  (sprint 11; el Flash usa 4 direcciones y `nMaxLength = PM`, R §9.2).
- `reachableCells(map, desde, pm, ocupadas)`: BFS de 4 direcciones con `neighbor` (sprint 11) y las
  mismas exclusiones de `findPath` (paso 4 de su algoritmo, en pelea), hasta `pm` pasos; devuelve
  `Map<celda, pasos>` sin la de origen. Propiedad: para toda celda devuelta, `findPath(... maxSteps: pm)`
  no es `null` y tiene como mucho `pm` celdas.
- Terreno moderno (T3b): en los 1.685 mapas 15x21 que admite `ModernTerrainCells.admits`, el servidor
  decide la caminabilidad de pelea por `terrain.fight` (`GameCase.java:91-96, 117-119`). `findPath`
  en pelea, `reachableCells` y las reglas `freeCell`/`walkable` de `checkSpellCast` usan
  `fightMovement(celda)`: `movement` en los mapas clásicos; en los modernos, `0` si `terrain.fight`
  es falso y, si es cierto, `movement` cuando ya era 2..7 o `4` si no. El placaje no mira la
  caminabilidad (`PathFinding.java:453-473`).
- Placaje (`common/Formulas.java:477-509`): `escape(agiM, huidaM, agiP, placajeP) =
  trunc(300 * (aM + 25) / (aM + aP + 50)) - 100` con `aM = max(0, agiM + huidaM)`,
  `aP = max(0, agiP + placajeP)`. Casos: `(0,0,0,0) = 50`, `(100,0,0,0) = 150`, `(0,0,100,0) = -50`,
  `(100,0,100,0) = 50`, `(300,0,50,0) = 143`, `(10,5,20,10) = 26` (corregido en T4: la tabla daba 35 por error de cálculo; `Formulas.java:503-509` da `300·40/95 − 100`). Estado 95 del placador → 100.
- Corte del servidor (`PathFinding.java:455-475, 545-600, 2279-2335`): el camino se para en la primera
  celda, sin contar la de origen, que tiene entre 1 y 3 enemigos (del equipo contrario al del turno) en
  las 4 vecinas `b d f h`, **sin filtro de borde**; con 0 o 4 enemigos no se para.
  `truncateAtTackle(cells, map, enemyCells)` devuelve el prefijo. Solo es previsualización: se anima
  siempre lo que difunde el servidor.
- Posible bug del servidor que se anota en `docs/server-issues.md` (no se arregla): cuando el camino se
  corta, `isValidPath` devuelve pasos **negativos** y `onFighterDeplace` hace
  `curPm - nStep`, que **suma** PM en el servidor aunque el `GA;129` diga `-n` (`Fight.java:3704-3722, 3797`).
  El cliente muestra lo que digan `GA;129` y `GTM`.

### Fin de pelea (VERIFICADO `Fight.java:5251-5264, 6534-6547, 6614-6622, 6677-6679`; lectura `extend/GameIn.as:950-1100`)

```
GE<duraciónMs>[;<estrellas>]|<idIniciador0>|<tipo>|<línea>|<línea>|...
```

- `;<estrellas>` solo en PvM con grupo. `tipo`: `0` desafío, PvM o PvT; `1` agresión o conquista.
- Línea tipo 0: `<res>;<id>;<nombre>;<nivel>;<bonus%>;<muerto>;<xpMin>;<xp>;<xpMax>;<xpGanada>;<xpGremio>;<xpMontura>;<drops>;<kamas>`
  (`res`: `2` ganador, `0` perdedor, `5` recaudador, `6` cofre: `6;<drops>;<kamas>`). Campos a 0 vacíos.
  `nombre` de un monstruo = id de plantilla. `drops` = `<plantilla>~<cantidad>[~<rareza>],...`
  (`Fight.java:6355-6390`).
- Línea tipo 1 (índices del Flash): `6` honor mín., `7` honor, `8` honor máx., `9` honor ganado,
  `10` grado, `11` deshonor, `12` deshonor ganado, `13` alineación (Demonis la deja vacía), `14` drops,
  `15` kamas, `16-19` xp. Demonis manda `...;<deshonorGanado>;;0;0;0;0;0|`. **Corrige R §4.10.**
- Perdedor: `0;<id>;<nombre>;<nivel>;0;<0\|1>;<xpMin>;<xp>;<xpMax>;;;;|`.
- Ejemplo (SINTÉTICO con el formato verificado): `GE52130;20|-1|0|2;12345;Dcuno;12;0;0;5000;5132;6000;132;;;286~2,8063~1~3;54|0;-1;31;2;0;1;0;0;0;;;;|`.

### Ampliaciones de contrato de este sprint

- **Ampliación de C3:** kinds `fight.join`, `fight.places`, `fight.positions`, `fight.positionError`,
  `fight.ready`, `fight.start`, `fight.turnList`, `fight.turnStart`, `fight.turnEnd`, `fight.turnReady`,
  `fight.turnStats`, `fight.actionsStart`, `fight.actionsEnd`, `fight.effect`, `fight.challenge`,
  `fight.challengeResult`, `fight.zone`, `fight.end`, `fight.leave`, `fight.closedNotice`,
  `map.cellOverride` (`GDC`), `account.playedId` (`AI` y `Aa`, campo `source: "AI" | "Aa"`),
  `account.leaderInfo` (`AB`), `spell.cooldown` (`SC`), `spell.launchedCooldown` (`SLA`),
  `demonis.controllableSummons` (`XC`). Función pura `parseFightAction(type, params): FightAction`
  en `packages/protocol/src/packets/fightActions.ts` (unión de la tabla «Acciones `GA`»).
  Emisores `out.fight.{place, swap, moveControlled, ready, castSpell, weaponAttack, pass, leave, kick, challenge, acceptChallenge, refuseChallenge}`.
- **Ampliación de C4** (`packages/game-core/src/state/fight.ts`, ruta que ya cita el sprint 20):
  ```ts
  export type FightPhase = "placement" | "active" | "ended";
  export interface FighterState {
    id: number; team: 0 | 1; cell: number; dir: number;
    hp: number | null; hpMax: number | null; ap: number | null; mp: number | null;
    dead: boolean; hidden: boolean; ready: boolean;
    states: ReadonlySet<number>; summonedBy: number | null; carriedBy: number | null;
    kind: "player" | "monster" | "collector" | "prism" | "double";
  }
  export interface FightState {
    fightKey: string;                 // "<sessionId>:<mapId>:<contador por sesión>"
    phase: FightPhase; type: number; duel: boolean; spectator: boolean; canCancel: boolean;
    placementEndsAt: number | null;   // now + ms de GJK si ms > 0
    myTeam: 0 | 1 | null; placementCells: readonly [readonly number[], readonly number[]];
    fighters: ReadonlyMap<number, FighterState>;
    turnOrder: readonly number[];
    turn: { actorId: number; total: number; startedAt: number; durationMs: number; passive: boolean } | null;
    turnSerial: number;               // +1 en cada GTS, aunque repita el actor (sprint 20)
    controlledId: number | null;      // AI/Aa con id distinto del personaje; null = el propio
    controlledInfo: { id: number; name: string; level: number; classId: number; gfx: number } | null;  // AB
    summons: { count: number; max: number; controllable: readonly number[] } | null;                     // XC
    effects: ReadonlyArray<{ effectId: number; targetId: number; values: readonly string[]; turns: number; spellId: number; casterId: number | null }>;
    challenges: ReadonlyArray<{ type: number; targetId: number | null; xpBonus: number; dropBonus: number; status: "running" | "ok" | "ko" }>;
    zones: ReadonlyMap<number, { size: number; color: number }>;   // GDZ por celda
    spellCasts: ReadonlyMap<number, { perTurn: ReadonlyMap<number, number>; perTarget: ReadonlyMap<string, number>; cooldowns: ReadonlyMap<number, number> }>; // por luchador jugado
    events: ReadonlyArray<FightEvent>;   // últimos 300, con seq creciente; los consume el sprint 18
    eventSeq: number;
    result: FightResult | null;
  }
  export type FightEvent = { seq: number; at: number; actorId: number | null; action: FightAction | { t: "turnStart" | "turnEnd" | "ready" | "start" | "end"; id?: number } };
  export interface FightResult { durationMs: number; stars: number | null; initiatorId: number; type: 0 | 1; lines: FightResultLine[] }
  ```
  `SessionState` gana `lastFightResult: FightResult | null` y `duel: { from: number; to: number } | null`.
  `PendingState` gana `fight: { passQueued: boolean; castOpenSince: number | null; gameCreateDue: boolean; lastReadyAt: number | null }`.
  Selectores en `selectors/fight.ts`: `selectFight`, `selectPlayedId`, `selectPlayedFighter`,
  `selectIsMyTurn`, `selectOccupiedCells`, `selectEnemyCells`, `selectSpellCast(state, lang, spellId, cell)`,
  `selectReachable(state)`, `selectFightPath(state, cell)`.
  Intenciones en `intents/fight.ts`: `fightPlace { cell }`, `fightSwap { fighterId }`,
  `fightMoveControlled { fighterId, cell }`, `fightReady { ready }`, `fightMove { cell }`,
  `castSpell { spellId, cell }` (la de C4), `weaponAttack { cell }`, `passTurn {}` (la de C4),
  `leaveFight {}`, `kickFromFight { playerId }`, `challengePlayer { playerId }`,
  `acceptChallenge { playerId }`, `refuseChallenge { playerId }`.
- **Ampliación de C5** (`packages/game-core/src/rules/`): `lineOfSight` según el algoritmo de arriba
  (`occupied` = celdas con luchador visible); `zoneCells(zone, center, origin, mapWidth, mapHeight, cellCount = cellCountFor(mapWidth, mapHeight))` (`mapHeight` obligatorio desde T3b)
  (los dos últimos parámetros opcionales) y `zoneInfo(...)` con la misma firma que devuelve
  `{ cells: number[]; exact: boolean; reason?: "A" | "R" | "T-unaligned" | "unknown" }`
  (`zoneCells` = `zoneInfo(...).cells`, con solo el centro cuando no es exacta);
  `spellGrade(lang, spellId, level): SpellGradeData | null`; `checkSpellCast(input)`;
  `effectivePoMax(poMin, poMax, poModifiable, poBonus)`; `reachableCells`; `tackleEscapeChance`;
  `enemiesAround(cell, mapWidth, cellCount, enemyCells)`; `truncateAtTackle`.

## Entregables

| Ruta | Qué es |
|---|---|
| `docs/fight.md` | Contrato de pelea: estado, invariantes, acuses y fin (T1) |
| `packages/protocol/src/packets/{fight,fightActions,control}.ts`, `out/fight.ts` | Parsers, `parseFightAction` y emisores |
| `packages/game-core/src/state/fight.ts` | Tipos de C4 |
| `packages/game-core/src/rules/{lineOfSight,zones,spellCast,reach,tackle}.ts` | Reglas de C5 |
| `packages/game-core/src/fight/{reducer,actions,control,result}.ts` | Máquina de pelea |
| `packages/game-core/src/selectors/fight.ts` | Selectores |
| `packages/game-core/src/intents/fight.ts` | Intenciones con reglas locales |
| `packages/game-core/src/movement/scheduler.ts` | Ampliado: acuses de pelea, `Gt` diferido, `GC1` |
| `tools/rules-ref/` (arnés Java y generadores), `fixtures/rules/los-*.json`, `zones-*.json`, `terrain-*.json` | Tablas de referencia generadas con el Java real (T3, T3b) |
| `fixtures/scenarios/fight-duel.jsonl`, `fight-pvm.jsonl` | Escenarios grabados con el bot (T7) |
| `packages/game-core/test/{rules,fight,scenarios}/*.test.ts` | Tests |
| `tools/bot/e2e/sprint17-fight.e2e.ts` | E2E contra Demonis |
| `sprints/reports/sprint-17.md` | Informe |

## Tareas

### T1: contrato de pelea (OPUS, tipos e invariantes que usan los sprints 18, 19 y 20)

- **Lectura:** `docs/CONTRACTS.md` C3, C4 y C5; este sprint, «Decisiones de comportamiento» y
  «Ampliaciones»; `sprints/sprint-20-heroes-ii.md` §«Eventos de pelea para `HeroesManager`»;
  `packages/game-core/src/actors/types.ts` (sprint 13); `packages/game-core/src/movement/reducer.ts` (sprint 14).
- **Pasos:**
  1. Escribir `state/fight.ts` con los tipos de «Ampliación de C4» y `FightAction` (unión de la tabla de
     acciones, con `t` como discriminante: `move`, `lp`, `ap`, `mp`, `die`, `tackle`, `teleport`,
     `slide`, `direction`, `carry`, `throw`, `uncarry`, `state`, `invisible`, `summon`, `spell`,
     `critical`, `criticalFail`, `weapon`, `weaponFail`, `trap`, `glyph`, `dodgeAp`, `dodgeMp`, `buff`,
     `objectFrame`, `visual`, `command`, `message`, `duel`, `reject`, `unknown`).
  2. `docs/fight.md`: diagrama de fases (`null` → `placement` → `active` → `ended` → `null`) con el paquete
     que provoca cada paso; invariantes numeradas: (F1) `fight !== null` ⇔ `ParseContext.fighting`;
     (F2) solo se acusa lo que tiene `gaId` numérico y actor `selectPlayedId`, una vez por `gaId`;
     (F3) `Gt` y `GC1` nunca salen con acuses propios pendientes; (F4) `GTM` manda sobre los deltas;
     (F5) ninguna regla local envía si dice que no, y ninguna bloquea lo que el servidor permitiría
     salvo `freeCell` y `walkable` (reglas del Flash); (F6) la LdV es la del servidor; (F7) `A`, `R` y
     `T` sin alinear no se predicen; (F8) el estado de stats y hechizos es el de la entidad jugada.
  3. Decidir y documentar cómo se integra con `actors` (sprint 13): en pelea `actors` tiene los
     luchadores (con su `ActorWire` de pelea) para dibujarlos, y `fight.fighters` los datos de pelea;
     las dos se actualizan en el mismo reducer.
- **Checks nombrados:** `pnpm check` en verde con los tipos; `docs/fight.md` enumera F1 a F8.
- **Test primero:** no (contrato).

### T2: parsers y emisores de pelea (SONNET, formatos cerrados con ejemplo y línea Java)

- **Lectura:** este sprint, «Paquetes S→C», «Cambio de control», «Acciones `GA`», «Paquetes C→S» y
  «Fin de pelea»; `docs/CONTRACTS.md` C3; `packages/protocol/src/packets/move.ts` (sprint 14);
  `fixtures/golden/fight/pvm.jsonl` y `fight/rejoin.jsonl` (sprint 01, capturas C08 y C14, si existen).
- **Pasos:**
  1. Un parser por fila de la tabla S→C y de la tabla de control, con su comentario Java. `GTL` ignora
     entradas vacías; `GIC` ignora el `|` final y `GICe` da `fight.positionError`; `GTS` con 2 o 3
     campos (el `turnoTotal` puede faltar en la reincorporación: `null`); `GE` devuelve
     `{ durationMs, stars, initiatorId, type, lines }` con `lines` tipadas por `res` y por `type`
     (índices de «Fin de pelea»; `drops: { templateId, quantity, rarity: number | null }[]`).
  2. `Gd` frente a `GdOK`/`GdKO`: prefijos más largos (`GdOK`, `GdKO`) registrados aparte.
  3. `parseFightAction(type, params)` con la tabla de acciones; deltas con signo (`+8` → 8); tipo 999
     devuelve `{ t: "command", line }`; entradas de invocación reutilizan el parser de entrada `GM` del
     sprint 13 con `fighting = true` (`params` empieza por `+`).
  4. Emisores de «Ampliación de C3» con un caso por emisor: `place(312)` → `Gp312`, `swap(5)` → `Gm5`,
     `moveControlled(5, 311)` → `Gm5;311`, `ready(true)` → `GR1`, `castSpell(141, 311)` → `GA300141;311`,
     `weaponAttack(311)` → `GA303311`, `pass()` → `Gt`, `leave()` → `GQ`, `kick(7)` → `GQ7`,
     `challenge(7)` → `GA9007`, `acceptChallenge(7)` → `GA9017`, `refuseChallenge(7)` → `GA9027`.
- **Checks nombrados:** `parses GJK placement and duel`, `parses GP places with my team`,
  `parses GIC list with trailing pipe`, `parses GTS with and without total`, `parses GTM dead and invisible`,
  `parses GAF n and id`, `parses GIE with empty values`, `parses Gd and GdOK GdKO`,
  `parses GE pvm winner loser and drops with rarity`, `parses GE aggression line by client indexes`,
  `parses AI Aa AB XC SC SLA`, `parseFightAction: table` (una fila por tipo de la tabla),
  `parseFightAction: 999 wraps GDZ`, `parseFightAction: summon entry is a fighter GM`,
  `emits fight lines`, golden `fight/pvm.jsonl` y `fight/rejoin.jsonl` sin `malformed`.
- **Test primero:** no.

### T3: línea de visión y zonas del servidor (SONNET, aritmética con tablas cerradas)

- **Lectura:** este sprint, «Línea de visión del servidor» y «Zonas de efecto»;
  `../Demonis/02-game/src/common/PathFinding.java:126-213, 2004-2275, 2563-2665`;
  `fixtures/maps/10000.json` (sprint 11); `packages/game-core/test/rules/helpers.ts` (`makeTestMap`, sprint 11).
- **Pasos:**
  1. Tests primero con las dos tablas de LdV y la de zonas (deben fallar).
  2. `tools/bot/scripts/los-reference.ts`: port literal del Java (nombres de variable del Java en
     comentarios) que genera `fixtures/rules/los-10000.json` (para 3 lanzadores, 270, 312 y 100, todas
     las celdas caminables a distancia <= 10, con y sin ocupar el destino) y
     `fixtures/rules/zones-10000.json` (formas `P C X L T D O`, tamaños 0 a 4, centros 0, 14, 250, 478 y
     lanzadores alineados y sin alinear). Se ejecutaba con `pnpm exec tsx tools/bot/scripts/los-reference.ts`
     (Node a secas no resuelve los alias). **Sustituido en T3b** por `tools/rules-ref`: el Java real
     de la 1.8.102 compilado, con matriz completa de lanzadores y destinos de 10000, 6731 y 31408,
     ocupaciones al azar y zonas hasta tamaño 20 (ver `docs/fight.md`, §9 T3b).
  3. Implementar `rules/lineOfSight.ts` y `rules/zones.ts` **sin** copiar el script (el script es la
     referencia, la implementación es la de producción) y comprobarlas contra las dos tablas JSON.
  4. Propiedades: `lineOfSight(a, a)` siempre `true`; en un mapa sintético todo plano y con LdV,
     `lineOfSight` es `true` para cualquier par; `zoneCells` no devuelve ids repetidos ni fuera de rango.
- **Checks nombrados:** `lineOfSight: map 10000 table`, `lineOfSight: height table`,
  `lineOfSight: matches reference json`, `lineOfSight: invisible fighter does not block`,
  `zoneCells: table`, `zoneCells: X and O wrap like the server`, `zoneInfo: A R and unaligned T are not exact`,
  `zoneCells: matches reference json`, `zoneCells: no duplicates in range`.
- **Test primero:** sí.

### T4: alcance, celdas alcanzables y placaje (SONNET, reglas con orden y casos cerrados)

- **Lectura:** este sprint, «Alcance de hechizos» y «Movimiento en pelea, celdas alcanzables y placaje»;
  `docs/research/04-reglas-cliente.md` §4.3-4.5; `packages/game-core/src/rules/pathfinding.ts` (sprint 11);
  `../Demonis/02-game/src/common/Formulas.java:477-509`.
- **Pasos:**
  1. Tests primero con la tabla de alcance (todas sus filas), los 6 casos de placaje y dos casos de
     `truncateAtTackle` en un mapa sintético 15x17: camino `[270, 285, 300, 315, 330]` con un enemigo en
     314 (vecina `d` de 300) → `[270, 285, 300]`; `enemiesAround(250, ...)` con enemigos en 265, 264, 235
     y 236 = 4, y `truncateAtTackle([221, 236, 250, 264], ...)` con esos 4 enemigos devuelve el camino
     entero (la función no valida ocupación; 236 y 264 no tienen enemigos en sus vecinas `b d f h` y 250
     tiene 4).
  2. `spellGrade(lang, id, level)` lee `S[id]["l" + level]` y devuelve
     `{ ap, poMin, poMax, lineOnly, needLos, freeCell, poModifiable, perTurn, perTarget, interval, zones: { shape, size }[], requiredStates, forbiddenStates, minLevel }`;
     `null` si falta. `zones` se parte de 2 en 2 con `HASH`.
  3. `checkSpellCast({ map, grade, casterCell, cell, ap, poBonus, occupied, targetFighterId, states, casts, isMyTurn })`
     con el orden del contexto.
  4. `reachableCells` y su test de propiedad sobre 20 celdas caminables del mapa 10000 con PM 3 y 6.
  5. `tackleEscapeChance`, `enemiesAround` (vecinas `+w, +(w-1), -w, -(w-1)` sin filtro de borde, solo
     ids en rango) y `truncateAtTackle`.
- **Checks nombrados:** `checkSpellCast: table`, `checkSpellCast: server rule when PO bonus pushes max below min`,
  `checkSpellCast: per turn and per target limits`, `spellGrade: reads lang indexes`,
  `reachableCells: bfs matches findPath`, `tackleEscapeChance: table`, `truncateAtTackle: stops at first cell with 1 to 3 enemies`.
- **Test primero:** sí.

### T5: máquina de pelea y cambio de control (SONNET, reducer con reglas cerradas; OPUS revisa al cierre)

- **Lectura:** este sprint, «Decisiones de comportamiento», «Acciones `GA`», «Cambio de control» y
  «Ampliación de C4»; `docs/fight.md` (T1); `packages/game-core/src/movement/reducer.ts` y
  `rules/movement.ts` (sprint 14); `packages/game-core/src/actors/reducer.ts` (sprint 13).
- **Pasos (tests primero con reloj falso):**
  1. `fight.join`: decisión 1; `fightKey` con contador por sesión; `placementEndsAt`.
  2. `fight.places` → `myTeam`, `placementCells`. `actor.list` en pelea → alta en `actors` (sprint 13) y
     en `fighters` (`team` del `ActorWire` de pelea, `hp` del campo de PV si existe, `kind`).
     `fight.positions` → celda de cada luchador (y de su actor). `fight.ready` → `ready`.
  3. `fight.start` → `active`; `fight.turnList` → `turnOrder`; `fight.turnStart` → `turn`,
     `turnSerial + 1`; si el actor es el jugado y no es pasivo, bajar en 1 los enfriamientos y vaciar
     `perTurn`/`perTarget` de ese luchador. `fight.turnEnd` → `turn = null`. `fight.turnStats` → decisión 8.
  4. `move.action` con `fight !== null` (el reducer del sprint 14 ya no hace nada en pelea): aplicar
     `parseFightAction` a `fighters` y `actors` según la tabla; tipo 1 reutiliza el movimiento del
     sprint 14 (`movementTimeline` en modo pelea) y añade el acuse de la decisión 3 con `kind: "move"`;
     tipo 300 del jugado registra el lanzamiento (`perTurn`, `perTarget` con el luchador de la celda,
     `cooldowns` = `interval` del lang si es > 0) y abre `castOpenSince`; `GA;102;<jugado>;<jugado>,-0`
     lo cierra; tipo 999 vuelve a pasar `line` por `parseServer` y `reduce` en el mismo paso; tipo 0
     igual que en el sprint 14. Cada acción añade un `FightEvent` con `seq` creciente (máximo 300).
  5. Control: `account.playedId` con id distinto del personaje → `controlledId = id`; igual al personaje
     → `null`; fuera de pelea solo se registra. `account.leaderInfo` → `controlledInfo`;
     `demonis.controllableSummons` → `summons`; `spell.launchedCooldown` con el id jugado → enfriamiento;
     `spell.cooldown` vacío → nada.
  6. Fin: `fight.end` → decisión 7 (`phase = "ended"`, `result`, `pending.fight.gameCreateDue = true`);
     `fight.leave` → `gameCreateDue = true` y `fight = null`; `map.data` con `phase === "ended"` →
     `fight = null`, `lastFightResult = result`.
  7. Duelo: `move.action` 900 con el propio como retado → `duel = { from, to }`; 901 o 902 que lo
     incluya → `duel = null`.
  8. HUD del sprint 16: `selectDisplayedHp` y `selectApMp` leen en pelea `selectPlayedFighter` (PV, PA y PM
     de `fighters`); si el sprint 16 dejó otra forma provisional, se sustituye aquí sin cambiar sus tests
     de fuera de pelea.
- **Checks nombrados:** `fight: GJK clears actors and sets fighting context`, `fight: GJK 3 rejoins as active`,
  `fight: GP sets my team and places`, `fight: GM fighter adds actor and fighter`, `fight: GIC moves fighters`,
  `fight: GS then GTL then GTS sets turn and serial`, `fight: GTS repeated actor still increments serial`,
  `fight: GTM is authoritative and removes missing fighters`, `fight: lp ap mp deltas`,
  `fight: death and invisibility`, `fight: summon entry adds fighter`, `fight: 999 GDZ adds zone`,
  `fight: own move in fight schedules GKK once per gaId`, `fight: other fighter move is not acked`,
  `fight: AI to slave sets controlledId and own move ack uses it`, `fight: AI to self clears controlledId`,
  `fight: empty SC is a no-op`, `fight: SLA sets cooldown of played fighter`,
  `fight: cast opens and GA102 -0 closes`, `fight: cooldown decrements on played turn start`,
  `fight: GE ends and next GDM clears fight`, `fight: GV leaves immediately`, `fight: duel invite and accept`,
  `selectDisplayedHp: uses GTM in fight` (el del sprint 16, en verde con `FightState`).
- **Test primero:** sí.

### T6: intenciones de pelea y programador (SONNET, reglas locales y orden de paquetes cerrados; OPUS revisa al cierre)

- **Lectura:** este sprint, «Paquetes C→S» y «Decisiones de comportamiento» (3, 6 y 7);
  `packages/game-core/src/movement/scheduler.ts` e `intents/move.ts` (sprint 14); `docs/fight.md` (T1).
- **Pasos (tests primero con reloj y transporte falsos):**
  1. `fightPlace`: `ok:false` con `"phase"`, `"notMyPlace"` (celda fuera de `placementCells[myTeam]`),
     `"occupied"`, `"ready"`; si no, `Gp<celda>`. `fightSwap`: `"phase"`, `"ready"`, `"notAlly"`;
     `fightMoveControlled`: además `"notMyPlace"`. `fightReady`: `"phase"`; registra `lastReadyAt`.
  2. `fightMove`: `"phase"`, `"notMyTurn"`, `"busy"` (transmitiendo o moviendo), `"noMp"`, `"noPath"`;
     camino de «Movimiento en pelea»; envía `GA001` + `encodePath` y `move.requested` (sprint 14).
  3. `castSpell`: `checkSpellCast` con los datos del estado (`poBonus` = total del efecto 117 de `stats`
     si existe, si no 0); además `"tooSoonAfterReady"` si `now - lastReadyAt < 500`; envía `GA300<h>;<c>`.
     `weaponAttack`: `"notMyTurn"`, `"busy"` (lanzamiento abierto o acuses pendientes); envía `GA303<c>`.
  4. `passTurn`: `"notMyTurn"`; si hay acuses propios pendientes o `castOpenSince` (con menos de 1500 ms),
     `passQueued = true` y `ok:true, queued:true`; si no, `Gt`. El programador envía el `Gt` en cola en
     cuanto se cumple, y lo descarta si llega `GTF` o `GTS` de otro actor antes.
  5. `GC1`: el programador lo envía cuando `gameCreateDue` y no hay acuses propios pendientes; después
     `gameCreateDue = false`.
  6. `leaveFight` (siempre `GQ`), `kickFromFight` (`"phase"` si no es colocación), duelo: `challengePlayer`
     (`"fight"`, `"sameMap"` si el actor no está en `actors`), `acceptChallenge`/`refuseChallenge`
     (`"noDuel"` si `duel` no lo incluye).
  7. Héroes: dos sesiones con el mismo reloj falso en el mismo duelo; cada una acusa solo su movimiento y
     su `Gt` sale por su transporte.
- **Checks nombrados:** `fightPlace: refuses foreign and occupied cells`, `fightMove: 4 directions limited by MP`,
  `fightMove: refuses when not my turn`, `castSpell: local reasons block sending`,
  `castSpell: refuses within 500 ms of ready`, `passTurn: queued until own GKK then sends Gt`,
  `passTurn: queued until GA102 -0 after cast`, `passTurn: dropped when turn changes`,
  `GC1: sent after GE once acks drain`, `GC1: sent immediately after GV`,
  `duel: challenge accept refuse lines`, `heroes: two sessions in a duel ack and pass independently`.
- **Test primero:** sí.

### T7: escenarios grabados y e2e contra Demonis (SONNET, flujos reales con checks por paquete)

- **Lectura:** `tools/bot/README.md`; este sprint, «Paquetes C→S» y «Decisiones de comportamiento»;
  `tools/bot/e2e/sprint14-move.e2e.ts`; `docs/TESTING.md`.
- **Pasos:** en `tools/bot/e2e/sprint17-fight.e2e.ts`, con la `Session` de `game-core` (los `GKK`, el `Gt`
  y el `GC1` salen del programador) y `waitForPacket`/`waitForState`, sin `sleep`:
  1. **Duelo** (`dctest1` y `dctest2`): `resetCharacter` de los dos; `BATP 10000 400` y
     `BATP 10000 414 Dcdos` desde la sesión admin; `challengePlayer` → las dos reciben `GA;900`;
     `acceptChallenge` → `GJK2|1|1|0|0|0` en las dos, `GP` con `myTeam` 0 y 1. Colocar a `h1` en 312
     (equipo 0) y a `h2` en 311 (equipo 1) (pares de celdas del mapa 10000 a distancia 2, con LdV);
     `fightReady(true)` en las dos; `GS`. Bucle hasta 6 turnos: la sesión del turno elige el primer
     hechizo de su `SL` con `checkSpellCast` en `ok` sobre la celda del otro (el 141 Pression si es
     Yopuka de nivel 1) y lo lanza; si no hay, `passTurn`. Al tercer turno `h2` hace `leaveFight`;
     esperar `GE` en las dos, `GC1` enviado y `phase === "world"` con el mapa 10000 cargado.
  2. **PvM** (`dctest1`): `BATP 10000 400`; `SPAWN 31,2,2` (Larve Bleue de nivel 2; si el servidor responde
     «Impossible de générer», elegir otro monstruo de nivel 1 a 5 en la BD y anotarlo); `attackGroup` con
     el id del grupo nuevo (sprint 14); `GJK`; `fightPlace` en una celda libre de su equipo; `fightReady`;
     bucle: en su turno, si hay enemigo a distancia 1 → `weaponAttack`; si no, `fightMove` a la celda
     alcanzable más cercana a un enemigo; `passTurn`. Si a los 20 turnos no hay `GE`, `ENDFIGHT 1`
     (`CommandAdmin.java:1834-1856`). Comprobar `GE` con línea del propio, `GC1` y vuelta al mundo.
  3. **Grabación**: con `DC_RECORD_SCENARIOS=1`, el e2e envuelve el transporte con
     `createRecordingTransport` y `createJsonlSink` (sprint 03, anonimizado) y escribe
     `fixtures/scenarios/fight-duel.jsonl` y `fight-pvm.jsonl`. Se graban una vez y se versionan.
  4. Tests de escenario (`packages/game-core/test/scenarios/fight.test.ts`): reproducir cada `.jsonl` con
     `ReplayTransport` y reloj falso; comparar con snapshot el `FightState` tras `GS`, tras el primer
     `GTM` y tras `GE` (sin `events`), y comprobar que las líneas `out` que genera la sesión coinciden
     en orden con las grabadas para `Gp`, `GR`, `GA001`, `GKK`, `GA300`, `Gt` y `GC1`.
  5. `resetCharacter` de las dos cuentas al terminar (también si falla).
- **Checks nombrados:** e2e `sprint17: duel placement turns spell and leave`, `sprint17: pvm against spawned group ends with GE`,
  `sprint17: GC1 returns to world after GE`; escenarios `scenario fight-duel replays to same state`,
  `scenario fight-pvm replays to same state`, `scenario out lines match recording`.
- **Test primero:** no (medición contra el servidor).

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `parses GJK ...` a `emits fight lines` | `packages/protocol/test/packets/fight.test.ts` | Formatos de pelea y control |
| `lineOfSight: *`, `zoneCells: *`, `zoneInfo: *` | `packages/game-core/test/rules/{lineOfSight,zones}.test.ts` | LdV del servidor y zonas |
| `checkSpellCast: *`, `reachableCells: *`, `tackleEscapeChance: *`, `truncateAtTackle: *` | `packages/game-core/test/rules/{spellCast,reach,tackle}.test.ts` | Alcance, PM y placaje |
| `fight: *` | `packages/game-core/test/fight/reducer.test.ts` | Máquina de pelea y control |
| `fightPlace: *` a `heroes: *` | `packages/game-core/test/fight/intents.test.ts` | Intenciones, `Gt` diferido y `GC1` |
| `scenario fight-*` | `packages/game-core/test/scenarios/fight.test.ts` | Sesiones reales reproducidas |
| `sprint17: *` (3) | `tools/bot/e2e/sprint17-fight.e2e.ts` | Servidor real |

## Criterios de aceptación

```bash
pnpm check                                                     # verde
pnpm exec tsx tools/rules-ref/src/generate.ts                 # Java 21: escribe fixtures/rules/los-*.json, zones-*.json y terrain-*.json (T3b)
pnpm vitest run packages/game-core/test/rules packages/game-core/test/fight packages/game-core/test/scenarios/fight.test.ts
pnpm vitest run packages/protocol/test/packets/fight.test.ts
pnpm exec vitest run --project e2e sprint17                    # 3 passed (`test:e2e -- x` no filtra)
```

El informe incluye la salida en rojo de T3 a T6 antes de implementar, el monstruo usado en el PvM y
la entrada nueva de `docs/server-issues.md` (PM al cortar por placaje).

## Fuera de alcance

- Todo lo visual: colocación en pantalla, línea de turnos, previsualización de alcance y zona, barra de
  hechizos de la entidad controlada, efectos, números y resultado (sprint 18).
- Cola de turnos de Héroes, cambio automático de vista y eventos `fight-start`/`turn-start` (sprint 20; aquí
  solo `turnSerial` y `controlledId`).
- Unirse a una pelea ajena o mirarla (`GA903`, `fL`, `fD`), opciones de pelea (`fN`, `fH`, `fP`, `fS`,
  `Go`), espadas de pelea en el mapa (`Gt<equipo>|+...`, `Gc`) y marca de celda (`Gf`): `docs/backlog.md`.
- Pelea de agresión, prisma y recaudador más allá de parsear su `GE`.
- Daño previsto de un hechizo (fórmulas de daño): no se predice; se muestra lo que diga el servidor.

## Trampas conocidas

- **`ParseContext.fighting`** se calcula con `state.fight !== null`: el `GM` que llega justo después de
  `GJK` ya va en formato pelea, y los `GM` del mapa tras volver llegan después del `GDM` que pone
  `fight = null`. No dejar `fight` a `null` en `GE`.
- **`GTL` lleva un NUL extra:** el transporte produce una línea vacía; se ignora sin `malformed`.
- **El `GKK` de pelea tiene que salir aunque la sesión no se dibuje** (héroe en segundo plano); si no,
  la `curAction` del servidor queda abierta y el `Gt` se ignora. Lo programa `game-core`.
- **`Gt` con `curAction` abierta se ignora sin respuesta** (`Fight.java:2542-2546`): por eso `passTurn` va
  en cola detrás de los acuses y del `GA;102 -0`.
- **`GA300` a menos de 400 ms de un `GR` expulsa** (`Fight.java:3245-3249`): la intención lo bloquea a 500 ms.
- **Zonas `X` y `O` y vecinas de placaje sin filtro de borde:** el servidor las calcula con sumas de id
  y pueden saltar al otro lado del mapa. No usar `neighbor` del sprint 11 (que filtra) para ellas.
- **`(int)` de Java es `Math.trunc`**, no `Math.floor`, en `cellView` y en el placaje.
- **`AI`/`Aa` cambian quién es «yo»:** acuses, límites de hechizos y «mi turno» usan `selectPlayedId`.
- **`As` y `SL` durante el control son de la entidad controlada**; no mezclarlos con los del personaje.
- **`GE` llega después de `SC`/`AB`/`As`/`AI`/`SL`/`Aa`** (`Fight.java:4697-4723`): el control vuelve al
  propio antes de que llegue el resultado.
- **No hay `GV` después de `GE`** (R §4.2): sin el `GC1` del cliente el personaje se queda sin mapa.
- **`SC` vacío no limpia nada** en el Flash (D §3.17 lo daba como INFERIDO y era incorrecto).
- **El rechazo `GA;0` de un esclavo llega también al maestro** (sprint 14): solo cuenta en `transmitting`.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Reglas de `checkSpellCast` | Firmada (usuario, 10-oct-2026) | LdV y zonas del servidor, más `freeCell` y `walkable` del Flash (invariante F5) |
| 2 | ¿Se replica el `GKK<n>` que el Flash manda al recibir `GAF<n>\|<idJugado>`? | Bajo (el servidor lo ignora casi siempre; el riesgo es cerrar una `curAction` ajena) | No se envía (decisión 4); si el e2e de T7 muestra turnos bloqueados, se activa con una bandera y se anota |
| 3 | ¿Se envía `GT<id>` como respuesta a `GTR`, igual que el Flash? | Bajo | No (el servidor no lo trata) |
| 4 | `SPAWN 31,2,2` depende de la BD local; ¿se fija un grupo estable en un mapa de pruebas con SQL? | Bajo | `SPAWN` en cada e2e y anotar el monstruo en el informe |
