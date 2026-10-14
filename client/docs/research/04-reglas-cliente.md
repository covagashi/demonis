# 04 - Reglas de juego y matematicas que el cliente debe replicar

Informe de investigacion para el cliente nuevo (TypeScript + PixiJS + React en Electron) contra el servidor Java **Demonis** (Dofus Retro 1.43.7).
Objetivo: que el cliente pueda **dibujar, predecir y validar localmente** (antes de enviar al servidor) todo lo que tiene geometria o reglas: rejilla, caminos, pathfinding, peleas, linea de vision, zonas, pintado, actores, chat y modo heroes.

## 0. Convenciones de este documento

| Marca | Significado |
|---|---|
| **VERIFICADO (X:linea)** | Leido literalmente en el fichero y linea indicados. |
| **VERIFICADO-CLIENTE (X:linea)** | Leido en el AS2 decompilado del `loader.swf` del cliente Demonis actual (solo como especificacion de comportamiento; no copiar codigo). |
| **CALCULADO** | Ejemplo numerico obtenido ejecutando la formula verificada con un script (`scratchpad/tools/gridcheck.py`). |
| **INFERIDO** | Deduccion razonable no comprobada linea a linea. Necesita prueba en vivo antes de darlo por bueno. |

Rutas abreviadas:

| Abreviatura | Ruta real |
|---|---|
| `G/` | `Demonis/02-game/src/` (servidor game) |
| `L/` | `Demonis/01-login/src/` (servidor login) |
| `AS/` | AS2 decompilado del cliente: `scratchpad/out/loader_as/scripts/__Packages/` (scratchpad de la sesion de investigacion, `C:/Users/usuario/AppData/Local/Temp/claude/sesion/475ab62a-159f-4a55-9a47-9a6e34d74a25/scratchpad/`) |
| `H/` | `Demonis/03-retro/heroes/` (wrapper Electron de heroes, JS legible) |

Nota de licencia: el cliente decompilado y el repo de Hetwan solo se usan para **describir comportamiento**; las formulas se reescriben en TS propio.

---

## 1. Rejilla isometrica

### 1.1 Dimensiones y numero de celdas

| Concepto | Valor / formula | Fuente |
|---|---|---|
| Ancho por defecto `w` | 15 | VERIFICADO-CLIENTE `AS/ank/battlefield/Constants.as:15` |
| Alto por defecto `h` | 17 | VERIFICADO-CLIENTE `AS/ank/battlefield/Constants.as:16` |
| `w`, `h` reales | Vienen por mapa (`GameMap.w`, `GameMap.h`, tipo `byte`) | VERIFICADO `G/area/map/GameMap.java:138-142` |
| Celdas por fila doble | `2w - 1` (una fila "par" de `w` celdas + una fila "impar" desplazada de `w-1`) | VERIFICADO `G/common/PathFinding.java:2288` |
| Numero total de celdas | `w*h + (w-1)*(h-1)` = `(2w-1)*h - (w-1)`. Para 15x17: **479** (ids 0..478) | CALCULADO |
| Longitud de mapData | 10 caracteres por celda (`data.length/10` = n celdas) | VERIFICADO `G/common/CryptManager.java:82-83` |
| Tamano de celda en pantalla | `CELL_WIDTH=53`, `CELL_HEIGHT=27`, `CELL_HALF_WIDTH=26.5`, `CELL_HALF_HEIGHT=13.5` px | VERIFICADO-CLIENTE `AS/ank/battlefield/Constants.as:9-12` |
| Altura de un nivel | `LEVEL_HEIGHT=20`, `HALF_LEVEL_HEIGHT=10` px | VERIFICADO-CLIENTE `AS/ank/battlefield/Constants.as:13-14` |
| Area visible del mapa | `DISPLAY_WIDTH=742`, `DISPLAY_HEIGHT=432` px | VERIFICADO-CLIENTE `AS/ank/battlefield/Constants.as:7-8` |

Ojo: la formula `(w-1)*(h-1)*2` que aparece en alguna nota antigua del proyecto **es incorrecta** (da 448 para 15x17). La correcta es la de la tabla (479).

### 1.2 Id de celda -> posicion de pantalla (x, y)

El cliente recorre las celdas en zigzag: fila par con `w` celdas en x = 0, 53, 106...; fila impar con `w-1` celdas desplazadas media celda (x = 26.5, 79.5...). **VERIFICADO-CLIENTE `AS/ank/battlefield/MapHandler.as:166-204`** (bucle `build`).

Formula cerrada equivalente (CALCULADO, coincide con el bucle para todas las celdas probadas):

```
fila2   = floor(id / (2w-1))          // indice de fila doble
col     = id - fila2*(2w-1)
si col < w:   sx = col*53            ; sy = fila2*27
si no:        sx = (col-w)*53 + 26.5 ; sy = fila2*27 + 13.5
sy     -= (groundLevel - 7) * 20      // nivel de suelo
```

`(sx, sy)` es el **centro** del rombo de la celda (punto de registro de suelo, objetos y sprites). Solo se calcula si la celda esta `active` (`AS/ank/battlefield/MapHandler.as:199-204`).

Posicion de un sprite sobre la celda (VERIFICADO-CLIENTE `AS/ank/battlefield/mc/Sprite.as:188-192`):

```
h  = getCellHeight(cell)              // ver 1.4
sx = cell.x
sy = cell.y - (h - floor(h)) * 20     // solo resta la fraccion (media altura en pendiente)
```

Y durante el movimiento, si la celda destino tiene `groundSlope != 1`, el destino `y` se sube `HALF_LEVEL_HEIGHT` (10 px) (`AS/ank/battlefield/mc/Sprite.as:266-269`).

`rootY` (y "del suelo plano" usada para calcular direcciones): `rootY = y - (7 - groundLevel) * 20` (VERIFICADO-CLIENTE `AS/ank/battlefield/datacenter/Cell.as:25-28`).

Ejemplos CALCULADOS (w=15, groundLevel=7):

| id | code (2 chars) | (x,y) logicas | pantalla (sx, sy) |
|---|---|---|---|
| 0 | `aa` | (0, 0) | (0, 0) |
| 1 | `ab` | (1, -1) | (53, 0) |
| 14 | `ao` | (14, -14) | (742, 0) |
| 15 | `ap` | (1, 0) | (26.5, 13.5) |
| 28 | `aC` | (14, -13) | (715.5, 13.5) |
| 29 | `aD` | (1, 1) | (0, 27) |
| 232 | `dO` | (8, 8) | (0, 216) |
| 250 | `d6` | (12, 5) | (185.5, 229.5) |
| 478 | `hE` | (30, 2) | (742, 432) |

Mascara del mapa: el cliente recorta a un rectangulo `(w-1)*53 x (h-1)*27` desde el origen (`AS/ank/battlefield/mc/Container.as:68-103`, `applyMask`/`adjusteMap`; INFERIDO el tamano exacto a partir de DISPLAY 742x432 = 14*53 x 16*27).

### 1.3 Coordenadas logicas (x, y) "en diagonal"

Son las que usa el servidor para **distancias, alcance, alineacion, zonas y linea de vision**. Ejes girados 45 grados respecto a la pantalla.

| Funcion | Formula | Fuente |
|---|---|---|
| `getCellYCoord(id)` | `r = floor(id/(2w-1)); c = id - r*(2w-1); y = r - (c % w)` | VERIFICADO `G/common/PathFinding.java:2286-2292` |
| `getCellXCoord(id)` | `x = (id - (w-1)*y) / w` (division entera; siempre exacta) | VERIFICADO `G/common/PathFinding.java:2279-2284` |
| Mismo calculo (objeto Coord) | `GameCase.getCaseCoordonnee(map,id)` | VERIFICADO `G/area/map/GameCase.java:229-241` |
| Inversa `getCaseByPos(x,y)` | `id = x*w + y*(w-1)` | VERIFICADO `G/common/PathFinding.java:2631-2634` y cliente `AS/ank/battlefield/utils/Pathfinding.as:589-593` |
| Cliente (identico) | `getCaseCoordonnee` | VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:245-255` |

Trampa: `GameCase` tiene ademas `coordX/coordY` calculados con **`map.getH()` en lugar de `w`** (`G/area/map/GameCase.java:71-77`). Esos campos son "legacy" y estan mal para mapas no cuadrados; el servidor moderno usa `modernCoordX/Y` (con `w`, lineas 60-63) y `getCaseCoordonnee`. El cliente debe usar SIEMPRE la formula con `w`. `casesByCroix` (zona `A`) usa los `coordX/Y` legacy (`G/common/PathFinding.java:2242`), ver 4.8.

Validez de coordenadas (usada al dibujar circulos): `isValidCoordinate` (VERIFICADO `G/common/PathFinding.java:126-136`):
```
maxrange = h + w ; diff = |h - w|
valida si (X+Y) >= 0 && (X+|Y|) <= maxrange && Y <= X && Y > -w && Y < h
         y ademas NO (Y <= 0 && (X+|Y|) > maxrange - 2*diff)
```

### 1.4 Niveles de suelo, pendientes y altura

Campos de celda decodificados del mapData (ver 2.4):

| Campo | Rango | Significado |
|---|---|---|
| `groundLevel` | 0..15 (normal 7) | Altura del suelo en niveles; cada nivel = 20 px hacia arriba respecto al 7 |
| `groundSlope` | 1..15 (1 = plano) | Pendiente; codifica que esquinas del rombo estan medio nivel arriba |

Altura numerica (servidor, para linea de vision): `height = (slope==1 ? 0 : 0.5) + (level - 7)` (VERIFICADO `G/area/map/GameCase.java:81-89`).

Esquinas del rombo por pendiente: tabla `CELL_COORD[slope] = [[izq],[arriba],[der],[abajo]]` con desplazamientos (VERIFICADO-CLIENTE `AS/ank/battlefield/Constants.as:18`). Ejemplo: slope 1 -> `[[-26.5,0],[0,-13.5],[26.5,0],[0,13.5]]` (rombo plano); slope 2 -> la esquina izquierda sube 20 px `[-26.5,-20]`. El cliente la usa para dibujar el rombo de seleccion/zonas sobre terreno inclinado.

Bits de la pendiente (usados por `getSlopeOk`, `AS/ank/battlefield/utils/Pathfinding.as:432-501`): con `s = slope-1`, bit0 = esquina abajo?, bit1, bit2, bit3 = cada una de las 4 esquinas elevada medio nivel. `getSlopeOk(s1,l1,s2,l2,dir)` comprueba que las esquinas compartidas entre dos celdas vecinas estan a la misma altura. **En la version actual del cliente `pathFind` NO llama a `getSlopeOk`**; solo exige `|level2 - level1| < 2` (VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:155-160`).

Cambio de rotacion del suelo: si `groundSlope == 1` y `layerGroundRot != 0`, el clip se rota `rot*90` grados y, si la rotacion es impar (90/270), se escala `_yscale=192.86`, `_xscale=51.85` (compensa el rombo 2:1). Si `layerGroundFlip`, `_xscale *= -1`. Si `groundSlope != 1`, se hace `gotoAndStop(groundSlope)` del clip de suelo. VERIFICADO-CLIENTE `AS/ank/battlefield/MapHandler.as:282-298`. Igual para `layerObject1` (lineas 342-354).

### 1.5 Las 8 direcciones

Codigos 0..7 y su letra en paths (`a`..`h` = indice 0..7 del alfabeto HASH):

| Dir | Letra | Nombre cliente | Delta de id | Delta (x,y) logico | Delta pantalla (px) | Permitida en pelea |
|---|---|---|---|---|---|---|
| 0 | `a` | EAST | `+1` | (+1, -1) | (+53, 0) | NO |
| 1 | `b` | SOUTH_EAST | `+w` | (+1, 0) | (+26.5, +13.5) | SI |
| 2 | `c` | SOUTH | `+(2w-1)` | (+1, +1) | (0, +27) | NO |
| 3 | `d` | SOUTH_WEST | `+(w-1)` | (0, +1) | (-26.5, +13.5) | SI |
| 4 | `e` | WEST | `-1` | (-1, +1) | (-53, 0) | NO |
| 5 | `f` | NORTH_WEST | `-w` | (-1, 0) | (-26.5, -13.5) | SI |
| 6 | `g` | NORTH | `-(2w-1)` | (-1, -1) | (0, -27) | NO |
| 7 | `h` | NORTH_EAST | `-(w-1)` | (0, -1) | (+26.5, -13.5) | SI |

Fuentes: deltas servidor VERIFICADO `G/common/PathFinding.java:706-729` (`GetCaseIDFromDirrection`: con `Combat=true` las direcciones `a,c,e,g` devuelven `-1`); nombres y deltas cliente VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:3-10,41,283`; deltas pantalla y (x,y) CALCULADOS para la celda 250 de un mapa 15x17.

Para w=15 las diagonales de pelea son `+15, +14, -15, -14` (el servidor lo tiene incluso cableado: `isCacTo` y `getCaseIdWithPo` usan 15/14 fijos, `G/common/PathFinding.java:476-492, 262-317`; `isNextTo` usa `+-14/+-15` fijos, lineas 494-503). Esas funciones con constantes fijas solo valen para mapas de ancho 15.

Vectores (dx,dy) por letra en el servidor (`getCoordByDir`, VERIFICADO `G/common/PathFinding.java:2027-2037`): `a(1,-1) b(1,0) c(1,1) d(0,1) e(-1,1) f(-1,0) g(-1,-1) h(0,-1)`, coinciden con la tabla.

Direccion opuesta: `a<->e, b<->f, c<->g, d<->h` (`G/common/PathFinding.java:852-870`).

Direccion entre dos celdas:

| Uso | Algoritmo | Fuente |
|---|---|---|
| Servidor `getDirBetweenTwoCase(c1,c2,map,combat)` | Prueba direcciones en orden `b,d,f,h` (+ `a,b,c,d` si no es pelea) avanzando hasta 64 pasos en linea recta; devuelve la primera que alcanza `c2`, o `0` si ninguna. **Solo funciona si estan alineadas.** | VERIFICADO `G/common/PathFinding.java:2004-2026` |
| Servidor `getDirBetweenCells(id1,id2)` | `dX = x1-x2, dY = y1-y2`; si `\|dX\|>\|dY\|`: `dX>0 ? 'f' : 'b'`; si no: `dY>0 ? 'h' : 'd'` (solo 4 diagonales) | VERIFICADO `G/common/PathFinding.java:2823-2843` |
| Cliente `getDirection(c1,c2)` | Si `c2-c1` coincide con un delta de la tabla, esa direccion; si no, por coordenadas: `dx==0 ? (dy>0 ? 3 : 7) : (dx>0 ? 1 : 5)` | VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:280-311` |
| Cliente orientacion de sprite por pixeles | `atan2(y2-y1, x2-x1)` en sectores: 8 dirs `[-pi/8,pi/8)=0, [pi/8,pi/3)=1, [pi/3,2pi/3)=2, [2pi/3,7pi/8)=3, resto=4, [-7pi/8,-2pi/3)=5, [-2pi/3,-pi/3)=6, [-pi/3,-pi/8)=7`; 4 dirs: cuadrantes -> 1,3,5,7 | VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:328-386` |
| Cliente direccion lanzador -> impacto | `cx>ix ? 5 : cx<ix ? 1 : cy<iy ? 3 : 7` (en coords logicas) | VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:312-327` |
| Reducir a 4 direcciones | `dir \| 1` (0->1, 2->3, 4->5, 6->7) | VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:428-431` |

### 1.6 Distancias y vecindad

| Funcion | Formula | Fuente |
|---|---|---|
| `getDistanceBetween(id1,id2)` (la que usa TODO: aggro, PO, trampas, zonas) | **Manhattan en coords logicas**: `\|x1-x2\| + \|y1-y2\|`; 0 si iguales | VERIFICADO `G/common/PathFinding.java:732-741` |
| Cliente `goalDistance` (alcance de hechizo) | Igual, Manhattan | VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:237-244` |
| Cliente `goalDistEstimate` (heuristica A*) | Euclidea `sqrt(dx^2+dy^2)` en coords logicas | VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:229-236` |
| `getDistanceBetweenTwoCase` | Pasos en linea recta usando `getDirBetweenTwoCase` (solo alineadas) | VERIFICADO `G/common/PathFinding.java:832-850` |
| Vecino "a cuerpo" en pelea | 4 diagonales `b,d,f,h` | VERIFICADO `G/common/PathFinding.java:453-474` |
| Alineadas (`checkAlign`) | `x1==x2 \|\| y1==y2` | VERIFICADO `G/common/PathFinding.java:109-122` y `AS/ank/battlefield/utils/Pathfinding.as:594-607` |

Ejemplo CALCULADO: celdas 250 (12,5) y 232 (8,8): distancia = 4+3 = **7**.

Filtro anti-salto de borde del cliente: un vecino `n` de `c` solo vale si `|cell[n].x - cell[c].x| <= 53` px (evita que `+1` en el borde derecho salte a la fila siguiente). VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:151` y `:422`. El servidor **no** tiene ese filtro (confia en `map.getCase(id)==null` o en la validacion del path); el cliente debe aplicarlo siempre.

---

## 2. Caminos: codificacion, validacion y celdas

### 2.1 Alfabeto HASH (base 64 de Ankama)

`HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"` (indice 0..63). VERIFICADO `G/common/CryptManager.java:17-20`.

| Funcion | Formula | Fuente |
|---|---|---|
| `cellID_To_Code(id)` | `HASH[id/64] + HASH[id%64]` (2 chars) | VERIFICADO `G/common/CryptManager.java:24-28` |
| `cellCode_To_ID(code)` | `idx(c0)*64 + idx(c1)` | VERIFICADO `G/common/CryptManager.java:36-49` |
| Celdas de colocacion (`places`) | Igual, 2 chars por celda, equipos separados por `\|` | VERIFICADO `G/common/CryptManager.java:62-76` |
| Cliente decode de path | `cell = (idx(c1) & 0x0F) << 6 \| idx(c2)` (max 1023) | VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Compressor.as:196` |

Ejemplo: celda 250 -> `250/64=3 -> 'd'`, `250%64=58 -> '6'` -> **`d6`**.

### 2.2 Formato del path comprimido

Un path es una secuencia de **bloques de 3 caracteres** `[dir][cellHi][cellLo]`:
- `dir` = letra `a`..`h` (direccion 0..7 con la que se LLEGA a esa celda).
- `cellHi cellLo` = codigo de 2 chars de la celda donde termina ese tramo recto.

Solo se emiten los **puntos de cambio de direccion** y la celda final ("light path"): el cliente recorre el camino completo de atras a delante y conserva solo los nodos cuya direccion difiere de la del siguiente (VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Compressor.as:158-182`, `makeLightPath`; `compressPath` lineas 135-157).

| Paquete | Formato | Fuente |
|---|---|---|
| Cliente -> servidor | `GA001` + bloques (sin celda de origen). Ej.: `GA001bd6` | VERIFICADO `G/game/GameClient.java:6426` (actionId = `packet.substring(2,5)`), `:6637` (`path = packet.substring(5)`) |
| Servidor -> mapa (fuera de pelea) | `GA<gaId>;1;<actorId>;a<codeOrigen><bloques validados>` | VERIFICADO `G/game/GameClient.java:6771-6774`; constructor `G/common/SocketManager.java:1079` |
| Servidor -> pelea | `GA<gaId>;1;<fighterId>;a<codeOrigen><bloques>` precedido de `GAS<id>` (solo si el que mueve es jugador) | VERIFICADO `G/fight/Fight.java:3726-3737` |
| Rechazo | `GA;0` (sin id) | VERIFICADO `G/common/SocketManager.java:1053-1063` llamado con `("", "0", "", "")` en `G/game/GameClient.java:6645..6722` |

El primer bloque del path difundido es `a` + celda de origen: la letra `a` ahi es solo relleno (direccion 0) y el cliente lo usa como punto de partida (`extractFullPath` toma `aLightPath[0].num` como inicio, `AS/ank/battlefield/utils/Compressor.as:212-219`).

Expansion a camino completo (cliente, `makeFullPath`, VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Compressor.as:212-243`): desde la celda actual, para cada bloque suma el delta de su `dir` hasta alcanzar la celda del bloque; si tras `2w+1` sumas no la alcanza -> "Chemin impossible" (path invalido).

Ejemplo CALCULADO (w=15): de 250 a 220 recto por `f` (-15): 250 -> 235 -> 220. Bloque: `f` + code(220)=`dC` -> cliente envia `GA001fdC`; servidor difunde `GA<n>;1;<id>;ad6fdC`.

Ejemplo con giro: 250 -> (b) 265 -> (b) 280 -> (h) 266. Light path: `b` en 280 (`ey`), `h` en 266 (`ek`) -> cliente envia `GA001beyhek`; servidor difunde `GA<n>;1;<id>;ad6beyhek`.

### 2.3 Validacion del servidor (`isValidPath` / `ValidSinglePath`)

VERIFICADO `G/common/PathFinding.java:27-83` y `:505-590`. Por cada bloque de 3 chars:

1. **En pelea, si no es el primer bloque**: si hay enemigo adyacente a la posicion actual (placaje, `getEnemyFighterArround`) o la posicion esta a distancia `<= size` de una trampa -> corta el path ahi (devuelve pasos hechos).
2. `ValidSinglePath` avanza celda a celda en la direccion `dir` (max 64 pasos) hasta llegar a la celda del bloque:
   - En pelea, celda destino ocupada -> `no` (path invalido entero, `-1000`).
   - Al llegar: si `isWalkable(true, inFight, targetCell)` -> `ok`; si no -> `stop` en la celda anterior.
   - **Fuera de pelea**, en cada celda intermedia: si tiene `onCellStopAction` (trigger/teleport) -> `stop` ahi; si entra en rango de aggro de un grupo de monstruos (`isAggroByMob`) -> `stop` ahi; si no es caminable -> `stop` en la anterior.
   - **En pelea**, en cada celda intermedia: ocupada -> `no`; enemigo adyacente -> `stop` ahi (placaje); dentro de trampa -> `stop` ahi.
3. Devuelve el numero de pasos (`nSteps`) y reescribe `pathRef` con el path recortado.

Fuera de pelea (`gameParseDeplacementPacket`, VERIFICADO `G/game/GameClient.java:6636-6780`), el servidor rechaza con `GA;0` si:

| Condicion | Linea |
|---|---|
| `player.getBlockMovement()` | 6644 |
| Personaje muerto (`isDead()==1`) -> responde `BN` (no `GA;0`) | 6649-6652 |
| `getDoAction()` (accion en curso) | 6654 |
| Sobrecarga de pods (propios o montura) -> `Im112` + `GA;0` | 6659-6673 |
| Celda final inexistente o `!isWalkable(false)` | 6683-6693 |
| Resultado 0 pasos (si la celda final tiene objeto interactivo se dispara su accion igualmente) | 6706-6724 |

Si `result == -1000` (path invalido) el servidor NO rechaza: sustituye el path por `<orientacionActual><celdaActual>` (movimiento nulo) y lo difunde (linea 6732-6733).

En pelea (`Fight.onFighterDeplace`, VERIFICADO `G/fight/Fight.java:3665-3847`):

| Regla | Detalle |
|---|---|
| Solo el luchador del turno, estado `ACTIVE` | linea 3675 |
| Tirada de placaje antes de mover (si hay enemigo adyacente y no tiene estados 6/8/inplacable) | `Formulas.getTacleChance`; si falla: `GA;104;<id>;` + pierde todos los PM (`GA;129`) y `PA*esquiva/100` PA (`GA;102`) (lineas 3681-3701) |
| Rechazo si `pasos > PM actuales` o path invalido -> `GA;0` | linea 3707 |
| PM gastados = pasos; acumula `curFighterUsedPm` | 3721-3722 |
| Tras moverse, curAction = `GA;129;<id>;<id>,-<pasos>` (se envia al recibir `GKK`) | 3797 |
| Monstruos: el servidor duerme `400 + 100*sqrt(pasos)` ms | 3810 |

### 2.4 Campos de celda (mapData) y caminabilidad

Cada celda = 10 chars HASH -> 10 enteros `b[0..9]` (0..63). VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Compressor.as:39-83`, servidor `G/common/CryptManager.java:78-118`:

| Campo | Bits | Notas |
|---|---|---|
| `active` | `(b0 & 0x20) >> 5` | Si 0 la celda no existe visualmente (no se dibuja ni se calcula posicion) |
| `lineOfSight` | `b0 & 1` | 1 = NO bloquea vision |
| `layerGroundRot` | `(b1 & 0x30) >> 4` | |
| `groundLevel` | `b1 & 0x0F` | |
| `movement` | `(b2 & 0x38) >> 3` | 0..7, ver tabla siguiente |
| `layerGroundNum` | `((b0 & 0x18) << 6) + ((b2 & 7) << 6) + b3` | id de gfx de suelo |
| `groundSlope` | `(b4 & 0x3C) >> 2` | |
| `layerGroundFlip` | `(b4 & 2) >> 1` | |
| `layerObject1Num` | `((b0 & 4) << 11) + ((b4 & 1) << 12) + (b5 << 6) + b6` | |
| `layerObject1Rot` | `(b7 & 0x30) >> 4` | |
| `layerObject1Flip` | `(b7 & 8) >> 3` | |
| `layerObject2Flip` | `(b7 & 4) >> 2` | |
| `layerObject2Interactive` | `(b7 & 2) >> 1` | El servidor crea un `InteractiveObject` con id `layerObject2Num` si este bit esta a 1 (y el mapa no es "sniffed") |
| `layerObject2Num` | `((b0 & 2) << 12) + ((b7 & 1) << 12) + (b8 << 6) + b9` | |

El mapData en BD viene cifrado; descifrado: `key' = urldecode(hex->chars(key))`, `checksum = (sum(ord(c)%16 for c in key') % 16) * 2`, `plain[i] = chr(hex(data[2i..2i+1]) XOR ord(key'[(i + checksum) % len(key')]))`, y al final `urldecode`. VERIFICADO `G/common/CryptManager.java:120-156, 197-216`.

**Valores de `movement`** (cliente):

| movement | Significado para el cliente | Fuente |
|---|---|---|
| 0 | No caminable | VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:157` + `Cell.isTargetable` (`datacenter/Cell.as:63-66`) |
| 1 | Solo caminable como **destino final** (puertas, salidas, objetos interactivos "pisables"); coste -1000 si es el destino | `Pathfinding.as:154,157,188` |
| 2..7 | Caminable; coste extra `(5 - movement)/3` (mayor movement = camino preferido) | `Pathfinding.as:188` |

Servidor: `walkable = movement != 0` salvo dos patrones de celda especiales `bhGaeaaaaa` y `Hhaaeaaaaa` que fuerza a no caminables (VERIFICADO `G/common/CryptManager.java:99-104`). `GameCase.isWalkable(useObject)` = `walkable && (objeto ? objeto.isWalkable() : true)` (VERIFICADO `G/area/map/GameCase.java:104-108`). Con `targetCell` y fuera de pelea, los objetos de plantilla 7511-7518, 7533-7535, 7550, 7551 se consideran caminables (no bloquean) cuando NO son la celda destino; 6763, 6766, 6767, 6772 nunca caminables (`G/area/map/GameCase.java:110-138`).

**Constantes de capa del cliente** (VERIFICADO-CLIENTE `scratchpad/out/constants.txt`, extraidas de `dofus.Constants`):

| Constante | Valor | Uso |
|---|---|---|
| `MAP_TRIGGER_LAYEROBJECTS` | `[1030, 1029, 4088]` | Celda trigger (salida/teleport): `isTrigger` si layerObject1 o 2 es uno de esos (`datacenter/Cell.as:29-45`). Fuera de pelea el A* **no pasa por** triggers salvo si son el destino (`Pathfinding.as:73-81,174-177`). |
| `MAP_UNWALKABLE_LAYEROBJECTS` | `[7020]` | Bloquea el paso salvo como destino (`Pathfinding.as:66-70,179-182`) |

**Celdas de salida y triggers del servidor**: no viajan en el mapData. El servidor guarda acciones `onCellStop` por celda (`GameCase.addOnCellStopAction`, `G/area/map/GameCase.java:272-310`) cargadas de la tabla de `scripted_cells` (`G/database/dynamics/data/ScriptedCellData.java`). Al llegar a la celda (tras `GKK`) se ejecutan en `GameMap.onPlayerArriveOnCell` (`G/area/map/GameMap.java:2336+`). El cliente solo puede inferirlas visualmente por `isTrigger` (gfx 1029/1030/4088) o mostrar el indicador del cliente original (`MapHandler.showTriggers`, `AS/ank/battlefield/MapHandler.as:1095-1109`).

### 2.5 Ciclo de un movimiento fuera de pelea

1. Cliente calcula A* local, comprime, envia `GA001<bloques>`.
2. Servidor valida y difunde `GA<gaId>;1;<id>;a<origen><bloques>` a todo el mapa (incluido el emisor).
3. Todos los clientes animan. El emisor, al terminar la animacion, envia **`GKK<gaId>`** (accion terminada OK). Si el jugador interrumpe el movimiento (nuevo clic) envia **`GKE<gaId>|<celdaDondeParo>`** (VERIFICADO `G/game/GameClient.java:7305-7417`: `isOk = packet.charAt(2)=='K'`; en `E` lee `infos[1]` como celda).
4. Con `GKK` el servidor fija celda = ultima celda del path validado, orientacion = indice HASH del char `dir` del ultimo bloque, envia `BN` (ack), y ejecuta `onPlayerArriveOnCell` (triggers, aggro de monstruos, objeto interactivo en la celda destino).

Sin `GKK` el personaje queda "en accion" (`getDoAction`) y el siguiente `GA001` recibe `GA;0`.

Modo `walkFast` (admin/opcion): el servidor teletransporta en lugar de animar (borra y re-anade el sprite con `GM|-id` + `GM|+...`), lineas 6739-6768.

Respuesta a peticion de mapa: el servidor envia `GDM|<id>|<date>|<key>` (cliente carga `maps/<id>_<date>X.swf` y descifra con `key`) (VERIFICADO `G/common/SocketManager.java:331-335`). **Extension Demonis**: si el cliente envia `GD`, el servidor responde `GDM|<id>|<date>||<w>|<h>|<backgroundId>|<musicId>|<ambianceId>|<outdoor>|<capabilities>|<mapData DESCIFRADO>|1` (VERIFICADO `G/common/SocketManager.java:338-349`, disparado en `G/game/GameClient.java:6326-6328`). Esto permite al cliente nuevo obtener la rejilla sin SWF de mapa ni clave.

`capabilities` (bits, VERIFICADO `G/area/map/GameMap.java:1042-1085`): 1 sin agresion, 2 arena, 4 mazmorra, 8 sin desafio, 16 sin recaudador, 32 sin mercante, 64 abono, 128 sin prisma, 256 no guardar zaap, 512 no teletransporte.

---

## 3. Pathfinding y velocidad de animacion

### 3.1 Pathfinding del cliente (el que hay que replicar)

El servidor **no calcula caminos para jugadores**: solo valida el que llega (seccion 2.3). El calculo lo hace el cliente con un A* propio (VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:14-228`):

| Parametro | Valor |
|---|---|
| Direcciones | **En pelea: 4 dirs y `nMaxLength = PM`** (VERIFICADO-CLIENTE `AS/dofus/managers/InteractionsManager.as:89`; ademas el servidor invalida `a,c,e,g` en pelea porque `GetCaseIDFromDirrection(...,Combat=true)` devuelve -1). **Fuera de pelea: 8 dirs solo si `restrictions & 0x2000`** (`canMoveInAllDirections`, `AS/dofus/datacenter/LocalPlayer.as:739-742`; `InteractionsManager.as:76`, `DofusBattlefield.as:1303-1305`). El servidor envia `AR6bk` (= 8192 = 0x2000, base 36) al entrar (`G/client/Player.java:2427`, `G/common/SocketManager.java:299-303`) y `AR3K` (= 128 = 0x80, sin 0x2000 -> solo 4 dirs) a personajes transformados/fantasmas (`Player.java:1754-1760, 2393, 6257`) |
| Destino invalido | Destino con `movement == 0` -> no se calcula; `movement == 1` en pelea -> no; fuera de pelea, destino con un sprite que no es miembro del grupo: se reintenta ignorando sprites (VERIFICADO-CLIENTE `AS/dofus/managers/InteractionsManager.as:29-71`, `DofusBattlefield.as:1305-1321`) |
| Cadencia de clics | Minimo 800 ms entre dos ordenes de movimiento (`CLICK_MIN_DELAY = 800`) (VERIFICADO-CLIENTE `scratchpad/out/constants.txt:150`, `DofusBattlefield.as:1325-1329`) |
| En pelea | Al pasar el raton se calcula y resalta el camino; el clic lo envia via secuenciador (`transmittingMove`; `InteractionsManager.as:83-90`, `DofusBattlefield.as:1336-1343`) |
| Coste base por paso | 8 dirs: `[1.5,1,1.5,1,1.5,1,1.5,1]` (las ortogonales de pantalla `a,c,e,g` cuestan 1.5; las diagonales `b,d,f,h` 1); 4 dirs: 1 |
| Coste extra | `+1000 (+3 si dir par)` si `movement` es 0 o 1; `+0.5` si cambia de direccion respecto al padre (en el codigo decompilado ambas ramas suman 0, por lo que el "+0.5" es INFERIDO del original); `+(5-movement)/3` |
| Destino con `movement==1` | coste `-1000` (fuerza a llegar) |
| Heuristica | Euclidea en coords logicas (`goalDistEstimate`) |
| Limite | `nMaxLength` (defecto 500) sobre `g` acumulado |
| Saltos de nivel | Prohibido pasar entre celdas con `\|groundLevel2 - groundLevel1\| >= 2` |
| Celdas excluidas | `!active`; `movement==1` salvo destino; triggers fuera de pelea salvo destino; `layerObject 7020` salvo destino |
| Sprites | En pelea: cualquier celda con sprite bloquea. Fuera de pelea: solo bloquean otros `Character` (jugadores) y solo si no son el destino. `bIgnoreSprites` lo desactiva |
| Path con `movement==0` en medio | Si al reconstruir encuentra `m==0` vacia el path (lineas 119-122) |

Recomendacion para el cliente nuevo: implementar A* con esos costes y luego aplicar las mismas comprobaciones que `ValidSinglePath` (triggers, aggro, placaje, trampas) para **predecir el corte** del servidor y no mandar paths imposibles.

### 3.2 Pathfinding del servidor (solo IA / seguir)

| Funcion | Tipo | Fuente |
|---|---|---|
| `getShortestPathBetween` / `getShortestStringPathBetween` | Voraz "vecino mas cercano a destino" con backtracking, solo 4 diagonales, dos pasadas y se queda con la mas corta. Devuelve path ya comprimido `a<origen><dir><celda>...` | VERIFICADO `G/common/PathFinding.java:2353-2463` |
| `AstarPathfinding` | A* de la IA de monstruos | `G/fight/ia/util/AstarPathfinding.java` (no leido en detalle) |
| Celdas alcanzables con PM | BFS por 4 diagonales, sin luchadores, `isWalkable(true,true,-1)` | VERIFICADO `G/common/PathFinding.java:592-646` |

### 3.3 Velocidad de animacion (cliente)

VERIFICADO-CLIENTE `AS/ank/battlefield/mc/Sprite.as:25-27` (velocidades en **px por ms**, indexadas por direccion 0..7) y `:244-356` (`moveToCell`, `basicMove`):

| Modo | Dir 0/4 (horizontal) | Resto | Cuando |
|---|---|---|---|
| `walk` | 0.07 | 0.06 | Path de hasta 6 celdas (`DEFAULT_RUNLINIT = 6`, `AS/ank/battlefield/SpriteHandler.as:10`) |
| `run` | 0.17 | 0.15 | Path de mas de 6 celdas (`path.length > runLimit`, `SpriteHandler.as:522-528`) |
| `run` montado | 0.23 | 0.20 | Si `isMounting` y modo run |
| `slide` | 0.25 | 0.25 | Empujes/deslizamientos |

Ajustes: `speed *= speedModerator` del sprite; `+0.01` si baja de nivel o pasa de pendiente a plano, `-0.01` si sube (lineas 311-330). `basicMove` avanza `speed * min(dt,125)` px por frame. Si la diferencia de altura entre celdas consecutivas es `> 0.5` y el salto esta activado, usa animacion `jump` en modo run (`SpriteHandler.as:590-600`).

Tiempos por celda CALCULADOS (distancia entre centros: horizontal 53 px; diagonal `sqrt(26.5^2+13.5^2) = 29.74` px; vertical 27 px):

| Modo | Diagonal (b,d,f,h) | Horizontal (a,e) | Vertical (c,g) |
|---|---|---|---|
| walk | ~496 ms | ~757 ms | ~450 ms |
| run | ~198 ms | ~312 ms | ~180 ms |
| montura run | ~149 ms | ~230 ms | ~135 ms |

Ver `path.length` = numero de celdas del camino COMPLETO expandido (incluida la de origen, `SpriteHandler.as:524`). Si la ventana no tiene foco, el cliente mueve el sprite con animacion `static` (`Sprite.as:274-299`; detalle de Electron, opcional).

El servidor no impone tiempo minimo entre `GA001` y `GKK` (hay un `FIXME anti speedhack`, `G/game/GameClient.java:7343`), salvo para monstruos en pelea (sleep `400+100*sqrt(pasos)` ms, `G/fight/Fight.java:3810`).

---

## 4. Peleas

### 4.1 Constantes

| Constante | Valor | Fuente |
|---|---|---|
| Estados de pelea | `INIT=1`, `PLACE=2`, `ACTIVE=3`, `FINISHED=4` | VERIFICADO `G/kernel/Constant.java:49-52` |
| Tipos de pelea | `0` desafio (duelo), `1` agresion, `2` conquista (prisma), `3` dopeul, `4` PvM, `5` PvT (recaudador), `8` Gladiatrool | VERIFICADO `G/kernel/Constant.java:41-47` |
| Tiempo de colocacion | `TIME_START_FIGHT = 45000` ms (0 en desafio: sin cuenta atras) | VERIFICADO `G/kernel/Constant.java:25`, `G/fight/Fight.java:164` |
| Arranque automatico tras colocacion | `scheduleTimer(45)` -> `startFight()` a los 45 s si nadie lo inicio | VERIFICADO `G/fight/Fight.java:162, 1284-1291` |
| Duracion de turno | `gameplay.combat.turnSeconds`, **por defecto 60 s**, rango [5, 300]; se relee en cada turno | VERIFICADO `G/kernel/GameplayOptions.java:17-21, 61-65`, `G/fight/Fight.java:2183` |
| Corte de turno del servidor | `duracion + 2000` ms (el cliente debe enviar `Gt` antes) | VERIFICADO `G/fight/turn/Turn.java` (constructor: `TimerWaiter.addNext(this, durationMillis + 2000L, ...)`) |
| Turnos maximos | 666 (fin forzado) | VERIFICADO `G/kernel/Constant.java:39`, `G/fight/Fight.java:2060-2063` |

### 4.2 Maquina de estados y paquetes

Secuencia normal (PvM). Todos VERIFICADOS en `G/common/SocketManager.java` y `G/fight/Fight.java`:

| Fase | Servidor -> cliente | Formato exacto | Fuente |
|---|---|---|---|
| Creacion | `GDF` de las celdas con objeto interactivo del mapa de pelea | `GDF\|<cell>;<estado>;<interactivo>` | `Fight.java:159` |
| Unirse | `GJK` | `GJK<state>\|<cancelBtn>\|<duel>\|<spec>\|<timeMs>\|<fightType>`. Ej.: `GJK2\|0\|1\|0\|45000\|4` | `SocketManager.java:484-495`; llamada `Fight.java:165` |
| Celdas de colocacion | `GP` | `GP<celdasEquipo0>\|<celdasEquipo1>\|<miEquipo>` (celdas en codigo HASH de 2 chars concatenados; equipo 0 o 1) | `SocketManager.java:497-508`; `Fight.java:177-178` |
| Estados iniciales | `GA;950;<id>;<id>,<estado>,0` (borra estados 3/8: porteador/portado) | | `Fight.java:182-185` |
| Luchadores | `GM\|+...` en formato pelea (ver 6.3) | | `Fight.java:211` |
| Cambio de celda en colocacion | `GIC\|<id>;<cell>;1` | | `SocketManager.java:629-638` |
| Listo | `GR<0\|1><id>` (solo si state==2) | | `SocketManager.java:721-738` |
| Arranque | `GIC\|<id>;<cell>;1\|<id>;<cell>;1\|...` (todos), luego **`GS`**, luego `GTL`, luego `GTM` | | `Fight.java:1394-1405` |
| Orden de turnos | `GTL\|<id1>\|<id2>\|...` + **byte NUL (0x00) final** (solo vivos) | | `Fight.java:6977-6984` |
| Desafios | `Gd<tipo>;<conObjetivo 0/1>;<idObjetivo>;<xp%>;0;<drop%>;0;` | | `Challenge.java:104-114`, `SocketManager.java:2625` |
| Inicio de turno | `GTS<id>\|<ms>\|<turnoTotal>`. Ej.: `GTS-1\|60000\|1` | | `SocketManager.java:946-958`; `Fight.java:2184` |
| Fin de turno | `GTF<id>` | | `SocketManager.java:1127-1139`; `Fight.java:2305` |
| Al cerrar cada turno | `As...` al jugador, `GTR<id>` a todos, `GTM...` a todos | | `Fight.java:2516-2521` |
| Stats de luchadores | `GTM\|<id>;0;<pdv>;<pa>;<pm>;<cell o -1 si invisible>;;<pdvMax>\|<id>;1\|...` (`;1` = muerto, sin mas campos) | | `SocketManager.java:906-930` |
| Fin | `GE...` (ver 4.10). **No hay `GV` despues** salvo abandono | | `Fight.java:4735`, `5251+` |

Cliente -> servidor:

| Accion | Paquete | Restricciones | Fuente |
|---|---|---|---|
| Colocarse | `Gp<cellId>` (decimal) | state==2, celda libre de su lista de inicio, no estar listo | `G/game/GameClient.java:6378-6379, 7432-7441`; `Fight.java:4145-4166` |
| Intercambiar sitio con aliado | `Gm<fighterId>` | mismo equipo, ninguno listo | `GameClient.java:6387-6420`; `Fight.java:4168+` |
| Mover a un heroe controlado en colocacion (extension Demonis) | `Gm<fighterId>;<cellId>` | -> `moveControlledPreparation` | `GameClient.java:6414-6416` |
| Listo / no listo | `GR1` / `GR0` | Solo en state==2. El maestro propaga a sus esclavos en el mismo mapa | `GameClient.java:6384-6386, 7506-7546` |
| Mover | `GA001<path>` | ver 2.3 | |
| Lanzar hechizo | `GA300<spellId>;<cellId>` | `split(";").length == 2`; sin "undefined" | `GameClient.java:6809-6857` |
| Cuerpo a cuerpo | `GA303<cellId>` | solo si `curAction` vacia y es su turno | `GameClient.java:6859-6877` |
| Fin de animacion | `GKK<gaId>` (el `gaId` del `GA<gaId>;1;...` recibido) | Imprescindible tras cada movimiento propio | `GameClient.java:7372-7382` -> `Fight.onGK` (`Fight.java:5188-5227`) |
| Pasar turno | `Gt` | solo si `canPlay` y `curAction` vacia | `GameClient.java:6390-6398`; `Fight.java:2538-2543` |
| Abandonar / expulsar | `GQ` / `GQ<playerId>` | expulsar solo en colocacion, no a iniciadores | `GameClient.java:6381-6382, 7443-7504` |
| Unirse a pelea | `GA903<fightId>` (espectador) o `GA903<fightId>;<idJugadorDeLaPelea>` | estado <= 2 | `GameClient.java:7005-7045` |

Respuesta a `GKK` en pelea (`onGK`): el servidor emite `curAction` (p. ej. `GA;129;<id>;<id>,-<pasos>` = PM gastados) y `GAF2|<id>` (fin de accion), y despues aplica trampas en la celda final (VERIFICADO `G/fight/Fight.java:5195-5223`; `GAF` en `SocketManager.java:1104`).

Mientras `curAction` no esta vacia el servidor **ignora** `Gt` y `GA303`, y difiere `endTurn` en bucles de 200 ms (tras 4 reintentos fuerza `GA;102;<id>;<id>,-0`) (VERIFICADO `G/fight/Fight.java:2285-2300`). El cliente nuevo debe mandar `Gt` solo despues de su `GKK`.

Tras lanzar un hechizo: `GA;300;<id>;<spell>,<cell>,<gfx>,<nivel>,<displayType>,<animId>,<inFront>`, `GA;301;...` si critico, `GA;302;<id>;<spell>` si fallo critico, efectos, `GA;102;<id>;<id>,-<PA>`, y a los 800 ms `GA;102;<id>;<id>,-0` (VERIFICADO `G/fight/Fight.java:3287-3351, 3355-3374`). Fallo critico con `isEcEndTurn` termina el turno. Antiflood: un `GA300` a menos de 400 ms de un `GR` provoca **kick** (`Fight.java:3245-3249`).

Muerte: `GA;103;<id>;<id>` (VERIFICADO `G/common/SocketManager.java:1183`).

### 4.3 PA, PM y alcance de movimiento

| Regla | Detalle | Fuente |
|---|---|---|
| PA/PM al empezar turno | `curPa = fighter.getPa()`, `curPm = fighter.getPm()` (totales con buffs) | VERIFICADO `G/fight/Fight.java:2114-2117` |
| Coste de movimiento | 1 PM por celda (pasos validados por `isValidPath`) | VERIFICADO `G/fight/Fight.java:3704-3722` |
| Celdas alcanzables (zona de movimiento) | BFS por las 4 diagonales desde la celda actual, `PM` niveles, excluyendo celdas con luchador o no caminables (`isWalkable(true,true,-1)`) | VERIFICADO `G/common/PathFinding.java:592-646` |
| Cliente original | Dibuja un rombo Manhattan de radio PM con `drawZone(cell,0,MP,"move",...,'C')` | VERIFICADO-CLIENTE `AS/dofus/graphics/battlefield/DofusBattlefield.as:2719` |
| Coste PA de hechizo | `paCost` del grado; menos bonus de objeto de clase (`STATS_SPELL_REM_PA`) y buff; minimo 1 | VERIFICADO `G/fight/Fight.java:3430-3447` |
| Rechazo por PA | `Im1175;<PAactual>~<PAnecesario>` | VERIFICADO `G/fight/Fight.java:3453-3456` |

### 4.4 Placaje / esquiva (afecta a la prediccion de movimiento)

`Formulas.getTacleChance(mover, placador)` y `calculateTackleEscapeChance` (VERIFICADO `G/common/Formulas.java:477-509`):

```
agiM = max(0, agilidad(mover) + huida(mover))
agiP = max(0, agilidad(placador) + placaje(placador))
esquiva% = floor(300 * (agiM + 25) / (agiM + agiP + 50)) - 100
```
- Estado 95 del placador -> 100 (siempre escapa); invocaciones estaticas (`Constant.STATIC_INVOCATIONS`) -> 100.
- El servidor tira `rand(0..99)`; si `rand > esquiva%` el movimiento falla: `GA;104;<id>;`, pierde **todos los PM** y `PA * esquiva / 100` PA (VERIFICADO `G/fight/Fight.java:3683-3701`).
- Solo se tira si hay un enemigo adyacente en diagonal (`getEnemyAround`, `PathFinding.java:743-757`) y el mover no tiene estados 6, 8 o "inplacable".

Ejemplos CALCULADOS: (agiM, agiP) = (0,0) -> 50 %; (100,0) -> 150 % (siempre escapa); (0,100) -> -50 % (siempre placado); (100,100) -> 50 %; (300,50) -> 143 %.

Ademas, en mitad de un path el servidor **corta** el movimiento al entrar en una celda adyacente a un enemigo (`ValidSinglePath`, `PathFinding.java:580-581`; `getEnemyFighterArround` devuelve null si hay 0 o **4** enemigos alrededor, linea 470). El cliente debe truncar el path previsto en la primera celda con enemigo adyacente.

### 4.5 Alcance (PO) de hechizos

Servidor `canCastSpell1` (VERIFICADO `G/fight/Fight.java:3405-3649`), en este orden:

1. Es el turno del lanzador; hechizo existe (`Im1169` si no); PA suficientes (`Im1175`).
2. Estados requeridos/prohibidos (`Im1175;`).
3. Celda existe (`Im1172`).
4. **Lanzamiento en linea** (`isLine`): la celda debe estar en una de las 4 diagonales de pelea (`casesAreInSameLine(...,'z',70)`, `PathFinding.java:1764-1791` = misma `x` o misma `y` logica), si no `Im1173`.
5. **Linea de vision** (`needLOS`, salvo objeto de clase que la anule): `PathFinding.checkView(map, casterCell, targetCell)`; si falla `Im1174`.
6. **Distancia** Manhattan `dist` con `minPO <= dist <= maxPO'`:
   ```
   maxPO' = poMax (+ bonus PO de objeto de clase)
   si isPoModif (u objeto de clase "PO modificable"): maxPO' += PO_del_lanzador ; si maxPO' <= poMin: maxPO' = poMin + 1
   si maxPO' < poMin: maxPO' = poMin
   ```
   Si falla: `Im1171;<min>~<max>~<dist>`.
7. Cooldown (`LaunchedSpell.cooldownGood`), lanzamientos por turno (`maxByTurn` + bonus) y por objetivo (`maxByTarget` + bonus).

**`needEmptyC` (celda libre) NO se comprueba en el servidor** para hechizos nativos: el campo solo tiene getter (`G/fight/spells/SpellGrade.java:159`). Las clases modernas si lo hacen (`G/feature/modernclass/ModernCastPolicy.java:29`). El cliente original lo filtra (abajo).

Cliente original `checkCanLaunchSpellOnCell` (VERIFICADO-CLIENTE `AS/dofus/managers/SpellsManager.as:211-247`) y `checkRange` (`AS/ank/battlefield/utils/Pathfinding.as:608-630`):
```
si celda == mi celda y rangeMin != 0 -> no
si rangeMax != 0: rangeMax = max(rangeMin, rangeMax + rangeModerator)   // rangeModerator = PO del jugador si canBoostRange
si lineOnly y no checkAlign -> no
si goalDistance > rangeMax o < rangeMin -> no
si freeCell: celda con sprite o movement <= 1 -> no
si lineOfSight: checkView (version cliente) ; si no: movement != 0
```
Diferencia: cuando `PO + poMax <= poMin` el servidor usa `poMin+1` y el cliente `poMin` (caso raro con PO negativa).

Datos de hechizo en el lang del cliente (`S[id].l<nivel>[indice]`, VERIFICADO-CLIENTE `AS/dofus/datacenter/Spell.as:130-260, 471-524`):

| Indice | Campo |
|---|---|
| 0 / 1 | efectos normales / efectos criticos |
| 2 | coste PA |
| 3 / 4 | PO min / PO max |
| 5 / 6 | tasa critico / tasa fallo critico |
| 7 | lanzamiento en linea |
| 8 | linea de vision |
| 9 | celda libre |
| 10 | PO modificable |
| 11 | clase |
| 12 / 13 | lanzamientos por turno / por objetivo |
| 14 | intervalo entre lanzamientos |
| 15 | **zonas de efecto** (string, 2 chars por efecto) |
| 16 / 17 | estados requeridos / prohibidos |

`rangeMax == 63` = alcance ilimitado (el cliente dibuja todo el mapa, `AS/dofus/managers/GameManager.as:382-407`).

En el servidor los mismos datos vienen de la tabla de grados: `paCost, poMin, poMax, ratioCC, ratioEC, isLine, needLOS, needEmptyC, isPoModif, maxByTurn, maxByTarget, CD, lvlLearn, endTurn, stateNeed` (VERIFICADO `G/database/dynamics/data/SpellGradeData.java:48`) y la zona por efecto en la columna `area` (`G/database/dynamics/data/SpellEffectData.java:38`).

### 4.6 Linea de vision (algoritmo exacto del servidor)

`PathFinding.checkView(map, origen, destino)` (VERIFICADO `G/common/PathFinding.java:2563-2629`) y `checkCellView` (`:2637-2665`). Recorrido de rejilla tipo DDA sobre coordenadas logicas con alturas:

```
S = coord(origen), E = coord(destino)                  // (x,y) logicos
zS = int(height(origen)  + (LoS(origen)?1.5:0)  + (blockLoS(origen)?1.5:0))
zE = int(height(destino) + (LoS(destino)?1.5:0) + (blockLoS(destino)?1.5:0))
dz = zE - zS
maxDist = max(|S.y-E.y|, |S.x-E.x|)
slope = (S.y - E.y) / (S.x - E.x) ; intercept = S.y - slope*S.x     // double Java: /0 -> Infinity/NaN
dirX = (E.x - S.x >= 0) ? 1 : -1 ; dirY = (E.y - S.y >= 0) ? 1 : -1
y = S.y ; xOff = S.x + 0.5*dirX
mientras xOff*dirX <= E.x*dirX:
    yOnSlope = slope*xOff + intercept
    si dirY > 0: up = round(yOnSlope) ; down = ceil(yOnSlope - 0.5)
    si no:       up = ceil(yOnSlope - 0.5) ; down = round(yOnSlope)
    yy = y
    mientras yy*dirY <= down*dirY:
        si !checkCellView(xOff - dirX/2, yy, false) -> NO HAY VISION
        yy += dirY
    y = up ; xOff += dirX
yy = y
mientras yy*dirY <= E.y*dirY:
    si !checkCellView(xOff - 0.5*dirX, yy, false) -> NO HAY VISION
    yy += dirY
si !checkCellView(xOff - 0.5*dirX, yy - dirY, true) -> NO HAY VISION
HAY VISION
```

`checkCellView(x, y, esUltima)`:
```
cell = getCaseByPos((int)x, (int)y)                    // id = x*w + y*(w-1)
d = max(|S.y-(int)y|, |S.x-(int)x|)
zRayo = (maxDist != 0 && dz != 0) ? d/maxDist*dz + zS : zS
bloqueadaPorLuchador = hay luchador visible en cell && d != 0 && !esUltima && (x,y) != E
pasa si: cell.LoS && cell.active && cell.height <= zRayo && !bloqueadaPorLuchador
si no pasa pero esUltima -> pasa igualmente
```

Notas:
- `Math.round` de Java y de JS son ambos `floor(x + 0.5)` (p. ej. `round(-2.5) = -2` en los dos), asi que se puede portar tal cual; `Math.ceil` identico. Cuidado con el `(int)` de Java: trunca hacia cero (`(int)-0.5 = 0`); en TS usar `Math.trunc`, no `Math.floor`.
- Las celdas origen y destino nunca bloquean por luchador; los luchadores **invisibles** no bloquean (`isEmpty()` ignora ocultos, `G/area/map/GameCase.java:260-269`).
- `blockLoS()` del servidor es `loS && todos los luchadores de la celda estan ocultos` (`GameCase.java:144-152`).
- Existe una funcion antigua `checkLoS` (pasos en diagonal) que solo usan el hechizo 67 y la IA (`PathFinding.java:2668-2806`); no valida a los jugadores.

Cliente original (`checkView`, VERIFICADO-CLIENTE `AS/ank/battlefield/utils/Pathfinding.as:502-588`): mas simple y **sin alturas**: la celda destino debe tener `lineOfSight` y `active`; recorre las celdas intermedias con un DDA en coords logicas (`getCellsIdBetween`: pasos `1/|dx|` y `1/|dy|` normalizados; en empate (`|tx-ty| < 1e-10`) avanza en diagonal) excluyendo la ultima; cada intermedia debe tener `lineOfSight`, `active` y ningun sprite visible (`!isInvisibleInFight`).

Recomendacion: para **validar antes de enviar** implementar la version del servidor (con alturas). La del cliente original puede decir "si" donde el servidor dice "no" en mapas con desnivel (el servidor responde `Im1174`).

### 4.7 Zonas de efecto

Codificacion: cada efecto lleva 2 caracteres `<forma><tamano>`, con `tamano = indice HASH` (`a`=0, `b`=1, `c`=2...; `_`=63). Ej.: `Pa` punto, `Cb` circulo radio 1, `Xc` cruz radio 2, `Ld` linea de 3. VERIFICADO servidor `G/common/PathFinding.java:2066` (`getIntByHashedValue(zoneStr.charAt(1))`), cliente `AS/dofus/datacenter/Spell.as:492-499` (`decode64`).

`getCellListFromAreaString(map, celdaObjetivo, celdaLanzador, zona)` (VERIFICADO `G/common/PathFinding.java:2059-2200`):

| Forma | Celdas | Notas |
|---|---|---|
| `P` | solo la celda objetivo | |
| `C` (circulo) | celdas con distancia Manhattan `<= n` al objetivo (union de anillos `drawCircleBorder(i)` para i=0..n, filtrados por `isValidCoordinate`) | CALCULADO: `Cb` en 250 -> {250, 235, 236, 264, 265}; `Cc` -> 13 celdas |
| `X` (cruz) | objetivo + `n` celdas en cada una de las 4 diagonales `b,d,f,h` | CALCULADO `Xc` en 250 -> {250, 265, 280, 264, 278, 235, 220, 236, 222} |
| `L` (linea) | objetivo + `n` celdas en la direccion lanzador->objetivo (`getDirBetweenTwoCase`, solo si estan alineados) | |
| `T` (linea perpendicular) | objetivo + `n` celdas a cada lado en las direcciones `dir-2` y `dir+2` (`dir` = direccion lanzador->objetivo; `correctDir` envuelve `a..h`) | |
| `D` (damero) | anillos de radio `pair, pair+2, ...` < n (`pair = n impar ? 1 : 0`) | |
| `O` (anillo) | objetivo + celdas con `\|dx\|+\|dy\| == n` (`casesByDistances`) | |
| `A` | objetivo + para a=n..0 las 4 celdas a distancia `a` en ejes x/y logicos desde el **lanzador**, usando `coordX/coordY` legacy (calculadas con `h`) | Probablemente erronea en mapas no cuadrados |
| `R` (rectangulo) | marcado como "is broken" en el propio codigo | No tomar como referencia |
| otra | solo objetivo + log "Zone d'effet inconnue" | |

Filtrado de objetivos por efecto (`effectTarget`, bits): `1` no aliados, `2` no lanzador, `4` no enemigos, `8` solo invocaciones... (VERIFICADO `G/fight/spells/Effect.java:2941-2960`).

Dibujado en el cliente original: zona de alcance con `drawZone(cell, rangeMin, rangeMax, 'C' o 'X')` y zonas de efecto con `addPointerShape(shape, size, ...)` salvo `size >= 63 && shape != 'L'` (VERIFICADO-CLIENTE `AS/dofus/managers/GameManager.as:382-415`). `drawZone` con `radiusIn > 0` dibuja anillo (`drawRing(radiusIn-1, radiusOut)`) o cruz hueca (VERIFICADO-CLIENTE `AS/ank/battlefield/ZoneHandler.as:42-160`). Con la opcion "AdvancedLineOfSight" resalta ademas las celdas validas (`drawAllowedZone`, `GameManager.as:442-474`).

### 4.8 Trampas y glifos (para predecir cortes)

- Trampa: activa si `getDistanceBetween(celdaTrampa, celda) <= trap.size`. Corta el movimiento en la primera celda dentro (VERIFICADO `G/common/PathFinding.java:48-55, 582-585`).
- Glifo: zona = `getCellListFromAreaString(...)` del glifo (`G/fight/traps/Glyph.java:35`); se aplica al empezar turno dentro (`Fight.java:2095-2111`) y el glifo del hechizo 476 al final de turno (`Fight.java:2489-2491`).

### 4.9 Desafios

- Se generan al arrancar en PvM, Dopeul y Gladiatrool: 1 desafio, o 2 si el mapa tiene acciones de fin de pelea o es arena/mazmorra (VERIFICADO `G/fight/Fight.java:1409-1542`).
- Paquete inicial `Gd<id>;<1 si tiene objetivo>;<idObjetivo>;<xp>;0;<drop>;0;` (`G/fight/Challenge.java:104-114`).
- Exito: `GdOK<id>`; fracaso: `GdKO<id>;<nombreCulpableURLencoded>;<turno>` + `Im0188;<nombre>` (VERIFICADO `G/fight/Challenge.java:70-101`). El cliente nativo solo lee el id numerico; el sufijo es informativo.
- La evaluacion es del servidor (`onPlayerMove`, `onPlayerAction`, `onPlayerSpell`, `onFighterDie`, `onPlayerStartTurn`, `onPlayerEndTurn`). El cliente solo muestra estado.

### 4.10 Fin de pelea: formato `GE`

VERIFICADO `G/fight/Fight.java:5251-5264` (cabecera) y `:6534-6547` (linea PvM de ganador):

```
GE<duracionMs>[;<estrellasGrupo>]|<idIniciador0>|<tipo>|<linea>|<linea>|...
```
- `;<estrellasGrupo>` solo en PvM con grupo de monstruos.
- `tipo`: `0` desafio/PvM/PvT, `1` agresion o conquista (lineas con honor).

Linea de luchador PvM/desafio:
```
<res>;<id>;<nombre>;<nivel>;<bonus%>;<muerto 0/1>;<xpMin>;<xpActual>;<xpMax>;<xpGanada>;<xpGremio>;<xpMontura>;<drops>;<kamas>
```
- `res`: `2` ganador, `0` perdedor, `5` recaudador (`Fight.java:6807`).
- `xpMin;xpActual;xpMax` = `Fighter.xpString(";")` (`G/fight/Fighter.java:1679-1688`); para mobs `0;0;0`.
- Campos vacios cuando valen 0.
- `drops` = `<templateId>~<cantidad>,<templateId>~<cantidad>...` (`Fight.java:6301-6355`).
- `nombre` de un mob = id de plantilla (`Fighter.getPacketsName`, `Fighter.java:1690-1700`).

Linea de agresion/conquista (`Fight.java:6576-6594, 6613-6622`):
```
2;<id>;<nombre>;<nivel>;0;<muerto>;<honorMinGrado>;<honor>;<honorMaxGrado>;<honorGanado>;<grado>;<deshonor>;<deshonorGanado>;<drops>;<kamas>;0;0;0;0|
```

Perdedor tipico: `0;<id>;<nombre>;<nivel>;0;<0|1>;<xpString>;;;;|` (`Fight.java:6677-6679`).

Tras `GE` el servidor envia a cada jugador `SC`, `AB...`, `As...`, `AI<id>`, `SL...`, `Aa<id>` (restauracion de UI para heroes/oneWindow) y `GM|-<id>` en el mapa de pelea (VERIFICADO `G/fight/Fight.java:4700-4748`).

---

## 5. Orden de pintado y profundidad

Capas del contenedor de mapa del cliente original (VERIFICADO-CLIENTE `AS/ank/battlefield/mc/ExternalContainer.as`; profundidad Flash: mayor = encima):

| Profundidad | Capa | Contenido |
|---|---|---|
| 100 | `InteractionCell` | Rombos invisibles de clic por celda (clip `i<groundSlope>`, depth = cellId) |
| 200 | `Ground` | Fondo pintado (`background`, depth -1) + suelo por celda (`layerGroundNum`, depth = cellId) |
| 300 | `Object1` | Objetos de capa 1 (decoracion plana), depth = cellId |
| 400 | `Grid` | Rejilla |
| 500 | `Zone` | Zonas (alcance, efectos) |
| 600 | `Select` | Seleccion de celdas |
| 700 | `Pointer` | Puntero de hechizo |
| 800 | `Object2` | **Objetos de capa 2 Y sprites (actores) intercalados por celda** |
| 900 | `Accessories` | Holder del clip de accesorios (solo Electron) |

Dentro de `Object2` (VERIFICADO-CLIENTE):

| Elemento | Profundidad | Fuente |
|---|---|---|
| Objeto capa 2 de la celda N | `N*100` | `AS/ank/battlefield/MapHandler.as:384, 444` |
| Objeto externo de la celda N | `N*100 + 1` | `MapHandler.as:366` |
| Sprites sobre la celda N | `N*100 + 30 + k` (k = primer hueco libre 0..99; `FIRST_SPRITE_DEPTH_ON_CELL=30`, `MAX_SPRITES_ON_CELL=100`) | `AS/ank/battlefield/utils/SpriteDepthFinder.as:6-39`, `Constants.as:24-25` |
| Sprites en "vista fantasma" | `+ MAX_DEPTH_IN_MAP (100000)`: encima de todo, alfa 60 % | `SpriteDepthFinder.as:24`, `SpriteHandler.as:69-76` |

Los sprites viven en `ExternalContainer.Object2` (VERIFICADO-CLIENTE `AS/ank/battlefield/Battlefield.as:919`).

**Regla para decidir que tapa a un actor** (consecuencia directa):
- Un objeto de capa 2 en la celda `M` tapa a un actor en la celda `N` si y solo si `M > N` (pintado por id de celda creciente: id mayor = mas abajo en pantalla = mas cerca de la camara).
- En la misma celda, el objeto de capa 2 queda **detras** del actor (`N*100 < N*100+30`).
- Capa 1 y suelo **nunca** tapan actores.
- Entre actores de la misma celda, el primero en llegar queda detras.

Equivalente en Pixi: un unico contenedor ordenable con `zIndex = cellId*100 + offset` (`0` objeto2, `1` externo, `30+k` sprites); suelo y capa 1 en contenedores inferiores; zonas/seleccion/puntero entre capa 1 y capa 2.

Cambio de profundidad durante el movimiento (VERIFICADO-CLIENTE `AS/ank/battlefield/mc/Sprite.as:337-356`): en cada paso, si la celda destino tiene **id mayor** que la actual, la profundidad se cambia al **empezar** el paso; si es menor, al **terminar**. Evita que el sprite se meta detras de objetos durante la transicion.

Clips: `gotoAndStop(groundSlope)` para suelos con pendiente; rotacion y escala 192.86 / 51.85 para rotaciones de 90 grados; `flip` = `xscale *= -1` (seccion 1.4). Objetos de capa 2 con bit interactivo reciben hover/clic (`MapHandler.as:452-456`). Excepciones cableadas en el cliente Demonis: gfx 7536 y 7558-7562 (recursos Frigost: hitbox rectangular x -27..27, y -42..7 + PNG `clips/gfx/frigost_resources/<mapId>_<cellId>.png`) y mapa 20605 celda 239 gfx 7000 (`MapHandler.as:382-419`).

Fondo: si `backgroundNum != 0`, se adjunta en `Ground` a profundidad -1. Mapas Frigost cargan `clips/gfx/frigost_backgrounds/<n>.swf` o `g3_frigost3.swf` / `g2_frigost1y2.swf` segun rangos de id (VERIFICADO-CLIENTE `MapHandler.as:54-149`). El `backgroundId` lo da el GDM completo (2.5).

---

## 6. Actores en el mapa (`GM`)

### 6.1 Envoltura

| Paquete | Significado | Fuente |
|---|---|---|
| `GM\|+<datos>` | Anadir actor | `G/common/SocketManager.java:431` (jugador) |
| `GM\|~<datos>` | Re-crear/alterar actor (el cliente lo borra y lo vuelve a crear con efecto de transicion) | `SocketManager.java:2083, 2956`; cliente `AS/dofus/aks/extend/GameIn.as:107-111, 168-172, 522-525` |
| `GM\|-<id>` | Quitar actor | `SocketManager.java:389` |
| Varios en un paquete | `GM\|+a\|+b\|-c` (separador `\|`); el cliente los procesa **del ultimo al primero** | `GameIn.as:13-14, 95` |

`<datos>` = campos separados por `;`. Campos comunes a todos los tipos (VERIFICADO-CLIENTE `AS/dofus/aks/extend/GameIn.as:118-167`):

| Indice | Campo |
|---|---|
| 0 | celda (`-1` = la celda del jugador local) |
| 1 | direccion 0..7 |
| 2 | bonus (estrellas del grupo de monstruos; 0 en el resto) |
| 3 | id del actor (jugadores > 0; monstruos/NPC/fighters de IA < 0) |
| 4 | nombre (o id de plantilla para NPC/mob) |
| 5 | tipo: `-1` criatura, `-2` monstruo (pelea), `-3` grupo de monstruos, `-4` NPC, `-5` mercante, `-6` recaudador, `-7`/`-8` mutante, `-9` montura en cercado, `-10` prisma; si es un numero >= 0 (o `clase,titulo*param`) -> **jugador** (valor = clase) |
| 6 | `gfx^escala` (ver 6.4) |

### 6.2 Jugador fuera de pelea

Servidor `Player.parseToGM()` (VERIFICADO `G/client/Player.java:2618-2688`), lectura del cliente (VERIFICADO-CLIENTE `GameIn.as:471-606`):

| Idx | Valor enviado | Lectura cliente |
|---|---|---|
| 0 | celda | cell |
| 1 | orientacion | dir |
| 2 | `0` | bonus |
| 3 | id | id |
| 4 | nombre | name |
| 5 | `clase[,tituloFrigost]` | tipo/clase + titulo (`titulo*param`) |
| 6 | `gfx^size[escolta][,gfxMascota^100]` | gfx y seguidores (ver 6.4) |
| 7 | sexo (0/1) | sex |
| 8 | `align,0,grado(si alas),nivel+id[,1 si deshonor con alas]` | `alignment(index=align, value=0)`, `rank=grado`, `fallenAngelDemon = campo[4]==1`; `campo[3] - id` = nivel (para calcular ganancia PvP) |
| 9,10,11 | colores 1..3 en **hex** sin `#` (o `-1`) | color1..3 |
| 12 | accesorios (6.5) | accessories |
| 13 | aura: `0` (<100), `1` (100-199), `2` (>=200); `3` si lleva ciertos objetos; nivel forzado a 1 para GM ocultos | aura |
| 14 | emote (vacio) | emote |
| 15 | timer emote (vacio) | emoteTimer |
| 16 | nombre gremio (si el gremio tiene >= 10 miembros) | guildName |
| 17 | emblema gremio | emblem (`back,backColor,up,upColor` en base 36, `CharactersManager.as:572-594`) |
| 18 | `[-1]<speed>` (restricciones; prefijo `-1` si muerto y no fantasma) | restrictions |
| 19 | colores de montura si montado (`Mount.getStringColor`) | mount (`id,c1hex,c2hex,c3hex` o id) |
| 20 | `isDead()` | (no leido) |
| 21 | (no enviado) | `hasTtgCollection == "1"` |

Ejemplo INFERIDO (construido con el formato verificado; valores ficticios): `GM|+250;1;0;12345;Aeren;8;80^100;0;0,0,0,12415;ff8800;-1;3a2b1c;1f4,8a1,,,;1;;;;;0;;0;`

### 6.3 Luchadores (formato pelea)

`Fighter.getGmPacket('+', true)` (VERIFICADO `G/fight/Fighter.java:1705-1830`). Prefijo comun `GM|+<cell>;1;0;<id>;<nombre>;` (direccion siempre 1):

| Tipo | Campos a partir del indice 5 |
|---|---|
| Jugador (type 1) | `5 clase; 6 gfx^size; 7 sexo; 8 nivel; 9 align,0,grado,nivel+id[,1]; 10-12 colores hex; 13 accesorios; 14 pdv; 15 PA; 16 PM; 17 %resNeutra; 18 %resTierra; 19 %resFuego; 20 %resAgua; 21 %resAire; 22 esquivaPA; 23 esquivaPM; 24 equipo; 25 colores montura` |
| Monstruo (type 2) | `5 -2; 6 gfx^size; 7 grado; 8-10 colores (los del template, con "," cambiada a ";"); 11 accesorios ("0,0,0,0"); 12 pdvMax; 13 PA; 14 PM; 15-21 resistencias+esquivas (7 valores); 22 equipo` |
| Recaudador (type 5) | `5 -6; 6 6000^100; 7 nivelGremio; 8 1; 9 2; 10 4; 11-17 resistencias = floor(nivelGremio/2) x7; 18 equipo` |
| Prisma (type 7) | `5 -2; 6 8101 o 8100 ^100; 7 nivel; 8-10 -1;-1;-1; 11 0,0,0,0; 12 pdvMax; 13 PA; 14 PM; 15-21 res(214,210,213,211,212) y esquivas(160,161); 22 equipo` |
| Doble (type 10) | como jugador (clase del doble) |

Lectura del cliente en pelea (VERIFICADO-CLIENTE `GameIn.as:175-216, 413-470`): jugador -> `team = [24]`, `LPmax = [28]` (el servidor **no** envia el 28: el cliente lo deja indefinido y usa `GTM`); monstruo -> si hay mas de 19 campos, `team = [22]`, `LPmax = [23]`; si no, `team = [15]`, `LPmax = [16]`. Regla practica: **el equipo es el ultimo campo** salvo jugador montado (montura en [25]).

### 6.4 gfx, escala y seguidores

`campo6 = gfxSpec[,gfxSpec2...]` o `gfxSpec[:gfxSpec2...]` (VERIFICADO-CLIENTE `GameIn.as:132-167, 1346-1387`):
- `gfxSpec = <gfxId>^<escala>` donde escala es `N` (mismo X e Y, en %) o `NxM` (X e Y distintos). Sin `^` -> 100.
- Sufijo `*` en el campo 6 -> `noFlip` (no reflejar el sprite en direcciones izquierdas). Prefijo `*` -> no permite modo fantasma.
- Separador `,` -> seguidores en **circulo** alrededor del actor; `:` -> en **linea** (cada uno sigue al anterior). Cada seguidor es un sprite enlazado `id_<n>` cargado de `clips/sprites/<gfx>.swf` y se mueve con `pathFind(bIgnoreSprites)` 200-400 ms despues del actor (`SpriteHandler.as:546-566`).
- Jugador: `gfxId` = `clase*10 + sexo` por defecto (INFERIDO por la tabla de colores `10/11 ... 120/121`), sustituido por morfologias; mascota PNJ seguidor `,<gfx>^100` (`Player.java:2634-2635`).
- NPC: escala `scaleX^scaleY` -> `gfx^S` o `gfx^SxS2` (`G/entity/npc/Npc.java:51-57`).
- Grupo de monstruos: `gfx1^size1,gfx2^size2,...` (todos los del grupo) (`G/entity/monster/Monster.java:1183-1233`).

Sprites: fichero `clips/sprites/<gfxId>.swf`; animaciones nombradas `<anim><dir>` (`static`, `walk`, `run`, `jump`...). Direcciones con `noFlip == false` se obtienen reflejando (INFERIDO del flag; detalle en el informe de assets).

### 6.5 Accesorios (objetos visibles)

Servidor `Player.getGMStuffString()` (VERIFICADO `G/client/Player.java:2716-2797`): 5 posiciones separadas por coma, **siempre 4 comas**:

```
<arma>,<sombrero>,<capa>,<mascota>,<escudo>
```
- Cada valor es el **id de plantilla en hexadecimal** (vacio si no hay).
- Mimibiote (stat 915): se envia el id de la apariencia en hex en lugar del objeto.
- Obvijevan (stat 970) en sombrero/capa: `<idHex>~<tipo 16|17>~<look>`.

Cliente (VERIFICADO-CLIENTE `AS/dofus/managers/CharactersManager.as:526-568`): `split(",")`; si contiene `~`: `id = parseInt(a,16)`, `tipo = parseInt(b)`, `frame = parseInt(c) - 1` (min 0); si no `id = parseInt(x,16)`. Crea `Accessory(id, tipo, frame)` por posicion.

Ejemplo: `1f4,8a1,,,` = arma 500 (0x1f4), sombrero 2209 (0x8a1), sin capa/mascota/escudo.

### 6.6 Colores

- Servidor: `Integer.toHexString(color)` o `-1` (VERIFICADO `Player.java:2655-2657`).
- Cliente: `Number("0x" + colorHex)` (VERIFICADO-CLIENTE `CharactersManager.as:22`) y lo aplica con `ColorTransform` **multiplicador 0 + desplazamiento RGB** (`ra=0, rb=R, ga=0, gb=G, ba=0, bb=B`): la zona coloreable queda pintada de ese color plano, sin conservar el sombreado original (VERIFICADO-CLIENTE `AS/ank/battlefield/GlobalSpriteHandler.as:51-74`). En Pixi equivale a un filtro de matriz de color que pone RGB constante (no a `tint`, que multiplica).
- Los clips de personaje llaman a `applyHeadColor/BodyColor/BottomColor` que traducen zona -> color segun el gfx (tabla `getColorIndex`, `GlobalSpriteHandler.as:75-308`; p. ej. gfx 10/11: cabeza->color3, cuerpo->color1, piernas->color2; gfx 90/91: identidad). El resto de clips llaman `applyColor(mc, zona)` directamente.
- Color `-1` = no tocar (conserva el color del clip).

### 6.7 Otros tipos de actor

| Tipo | Formato servidor | Fuente | Lectura cliente (`GameIn.as`) |
|---|---|---|---|
| NPC `-4` | `+cell;dir;0;id;templateId;-4;gfx^escala;sexo;c1hex;c2hex;c3hex;accesorios;quest(-1 o 4);customArtwork` | `G/entity/npc/Npc.java:43-79` | `278-294`: `[7]` sexo, `[8-10]` colores, `[11]` accesorios, `[12]` extraClipID (`4` = signo de mision), `[13]` artwork |
| Grupo de monstruos `-3` | `+cell;dir;estrellas;idGrupo;tpl1,tpl2,..;-3;gfx1^s1,gfx2^s2,..;niv1,niv2,..;cols1;acc1;cols2;acc2;...` (`colsN` = "c1,c2,c3") | `G/entity/monster/Monster.java:1183-1233` | `217-277`: `[7]` niveles, `[8]` colores del primero, `[9]` accesorios; con opcion "ViewAllMonsterInGroup" `[8+2i]/[9+2i]` para cada mob i |
| Mercante `-5` | `cell;dir;0;id;nombre;-5;gfx^size;c1;c2;c3;accesorios;gremio;emblema;0;` | `G/client/Player.java:2690-2714` | `295-312`: `[13]` offlineType, `[14]` characterID |
| Recaudador `-6` | `+cell;dir;0;id;N1base36,N2base36;-6;6000^100;nivelGremio;nombreGremio;emblema` | `G/entity/Collector.java:73-107` | `313-338`: fuera de pelea `[8]` gremio, `[9]` emblema, `[10]` isMine |
| Montura en cercado `-9` | `+cell;dir;0;id;nombre;-9;7009\|7005\|7002 ^size;dueno\|"Sans Maitre";nivel;color` | `G/entity/mount/Mount.java:1140-1153` | `380-392` |
| Prisma `-10` | `+cell;dir;0;id;nombre;-10;gfx^100;nivel;grado;alineacion` | `G/entity/Prism.java:258-267` | `393-404`: `Alignment([9], [8])` |

`Gc+...` / `Gc-<id>` muestran / quitan la **espada de pelea** en el mapa: `Gc+<id>;<tipo>|<id1>;<cell1>;<ali>|<id2>;<cell2>;<ali>` y `Gt<equipo>|+<id>;<nombre>;<nivel>` para los miembros (VERIFICADO `G/common/SocketManager.java:515-560`).

---

## 7. Chat

### 7.1 Envio (cliente -> servidor)

Formato: `BM<canal>|<mensaje>|<datosObjetos>` (VERIFICADO-CLIENTE `AS/dofus/aks/Chat.as:9-88`). El cliente:
- elimina `|` del mensaje;
- sustituye cada `[NombreObjeto]` enlazado por `°0`, `°1`...;
- `datosObjetos` = `<unicId>!<efectosComprimidos o .>!<unicId>!<efectos>...`;
- limita `datosObjetos` a 1000 chars y el mensaje a 200 (`MAX_DATA_LENGTH=1000`, `MAX_MESSAGE_LENGTH=200`, `dofus/Constants.as:147-148`).

Servidor `tchat` (VERIFICADO `G/game/GameClient.java:2236-2515`): quita `<` y `>` de todo el paquete; descarta paquetes de menos de 6 chars; `msg = packet.split("|", 2)[1]` (o sea `mensaje|datosObjetos` se reenvia tal cual).

| Canal | Char | Destino | Antiflood / condiciones | Linea |
|---|---|---|---|---|
| General (mapa) | `*` | mapa (o pelea entera si estas en pelea; equipo si espectador) | 500 ms (`M10`); **los comandos `.xxx` solo se interpretan aqui** | 2262-2296 |
| Incarnam | `^` | canal Incarnam | 30 s; nivel <= 150 | 2297-2319 |
| Equipo (pelea) | `#` | equipo en pelea | | 2320-2336 |
| Grupo | `$` | miembros del grupo | requiere grupo | 2338-2351 |
| Comercio | `:` | todos | 50 s (sin grupo GM); no en prision | 2353-2384 |
| Admin | `@` | administradores | requiere grupo GM | 2385-2393 |
| Reclutamiento | `?` | todos | 40 s | 2394-2426 |
| Gremio | `%` | gremio | requiere gremio | 2427-2440 |
| Alineacion | `!` | misma alineacion | 30 s; alineado; sin deshonor | 2441-2469 |
| Privado | `<nombre>` (longitud > 1) | destinatario | enemigos/no disponible -> `Im114;<nombre>`; inexistente -> `cMEf<nombre>` | 2470-2513 |

El canal debe estar activo en `get_canaux()` del jugador (excepto `^`, `@` y privado). Mensaje repetido -> `Im184`. Antiflood -> `Im0115;<segundos>`.

### 7.2 Recepcion (servidor -> cliente)

`cMK<canal>|<idEmisor>|<nombre>|<mensaje>|<datosObjetos>` (VERIFICADO `G/common/SocketManager.java:1274-1298`; como `msg` incluye `|datosObjetos`, llega como quinto campo). Privado: el destinatario recibe canal `F` (from) y el emisor `T` (to) (`GameClient.java:2507-2508`). Canal vacio = general.

Cliente (VERIFICADO-CLIENTE `AS/dofus/aks/Chat.as:197-380`): campos `[0]` id, `[1]` nombre, `[2]` mensaje, `[3]` objetos; `objetos.split("!")` en pares `(templateId, efectos)`; `°i` se reemplaza por `[NombreObjeto]` enlazado (`ChatManager.parseInlineItems`, `AS/dofus/managers/ChatManager.as:625-656`); `parseInlinePos` convierte `[x,y]` en enlace de posicion. Prefijos mostrados: `(Equipo)`, `(Gremio)`, `(Grupo)`, `(Alineacion)`, `(Reclutamiento)`, `(Comercio)`, `(Meetic/Incarnam)`, `(Canal privado)`; canal `e` = eventos de juego. En canal general: `*texto*` = emote (burbuja), `!THINK!texto` = pensamiento.

Errores `cME`: `S` sintaxis, `f<nombre>` no conectado, `e`, `n` (VERIFICADO-CLIENTE `Chat.as:199-215`).

Mensajes del servidor: `cs<font color='#RRGGBB'>texto</font>` (`G/common/SocketManager.java:797-807`) y `Im<id>;<args separados por ~>` (textos del lang).

---

## 8. Modo heroes desde el servidor

### 8.1 Varias sesiones por IP / cuenta

| Regla | Detalle | Fuente |
|---|---|---|
| Un socket TCP por personaje | Cada heroe es un `GameClient` propio (cuenta propia, login propio). El servidor no tiene "un socket para varios personajes" | VERIFICADO (estructura `GameClient` <-> `Player`; `HeroTeamActions` exige "the target's authenticated socket", `G/feature/heroes/HeroTeamActions.java:15-16`) |
| Limite de conexiones por IP (game) | 16 conexiones dentro de una ventana de **1 s**; al superarlo la IP queda **baneada** por el filtro | VERIFICADO `G/game/filter/PacketFilter.java:13-15, 31` |
| Limite de conexiones por IP (login) | 16 dentro de una ventana de **8 s**, mismo baneo | VERIFICADO `L/org/starloco/locos/tool/packetfilter/PacketFilter.java:17-47` |
| Recomendacion | Escalonar las conexiones de un equipo de 8 heroes (p. ej. 150-250 ms entre cada una) | INFERIDO |
| Identidad de "mismo jugador" | Siempre por **IP actual** de la cuenta (`getCurrentIp()`), nunca por cuenta | VERIFICADO `G/command/CommandPlayer.java:186, 251, 299, 1000, 1080, 1353` |

### 8.2 Comandos de chat relevantes (canal `*`, prefijo `.`)

`command(msg, cmd)` = `msg.length > cmd.length && msg.substring(1, cmd.length+1).equalsIgnoreCase(cmd)` (prefijo, sin comprobar separador; el orden de los `else if` decide colisiones) (VERIFICADO `G/command/CommandPlayer.java:1457-1459`).

| Comando | Efecto | Limites | Linea |
|---|---|---|---|
| `.groupe` | Invita y une al grupo a **todos** los personajes conectados con la misma IP | max 8 en el grupo; fuera de pelea | 992-1051 |
| `.multi` | `.groupe` + teletransporta a todos al mapa/celda del lanzador + `.maitre` + activa oneWindows | no en mazmorra ni mapas `cantTP` | 177-364 |
| `.maitre` | El lanzador se vuelve **maestro**: cada miembro del grupo con misma IP, mismo mapa, fuera de pelea y online pasa a esclavo (`setSlaveLeader`, `PlayerList1.add`) y se teletransporta a la celda del maestro | requiere grupo; un esclavo no puede ser maestro | 1336-1404 |
| `.onewindows` | Activa/desactiva el modo una ventana (el maestro juega los turnos de sus esclavos) | solo fuera de pelea; requiere esclavos | 816-835 |
| `.tp` | Teletransporta a los miembros del grupo con misma IP al lanzador | no mazmorra / `cantTP` | 1052-1099 |
| `.resetmaitre` / `.getmaster` / `.getslave` | Disuelve la relacion maestro-esclavos | fuera de pelea | 868-903 |
| `.pass` / `.slavepass` | Pasar turnos automaticamente (uno / todos los esclavos) | | 1405-1444 |
| `.controlinvo` | Controlar invocaciones | | 1416-1426 |
| `.noitems`, `.noblackitems`, `.ipdrop`, `.xpoffi` | Opciones de botin/XP del maestro y esclavos | | 800-953 |

No existen `.master` ni `.heros` en Demonis (el equivalente es `.maitre` / `.multi`). VERIFICADO por la lista completa de `command(...)` en `CommandPlayer.java`.

### 8.3 Que hace el servidor con maestro/esclavos

| Situacion | Comportamiento | Fuente |
|---|---|---|
| Andar por el mapa | **El servidor NO mueve a los esclavos**: el codigo de reenvio de `GA001` del maestro esta comentado. Cada heroe debe enviar su propio `GA001` por su socket | VERIFICADO `G/game/GameClient.java:6455-6465` (comentado); `Party.setMaster` nunca se llama (grep) |
| Seguimiento en el wrapper actual | El wrapper Electron de heroes pide a cada sesion Flash que calcule y envie su propio camino nativo hacia una casilla de formacion alrededor del maestro (Compacta, Circulo, Dispersa, Linea, Cruz) | VERIFICADO-CLIENTE `H/world-follow.cjs` (version legible `scratchpad/pretty/world-follow.cjs.txt:248`); doc `heroes-navigation-1859` |
| Teleport por accion de celda/objeto (tipo 0, etc.) | Teletransporta tambien a los esclavos en el mismo mapa, fuera de pelea, salvo los que tienen "seguimiento gestionado" (`usesHeroWorldFollowing`) y salvo dentro de mazmorra | VERIFICADO `G/other/Action.java:324-350, 860-890` |
| Zaap | `useZaap` lleva a los seguidores validos (`travelFollowers`: esclavo de este maestro, mismo grupo, misma IP, mismo mapa, online, no ocupado, `allowsHeroWorldTravel`) | VERIFICADO `G/client/Player.java:5578-5607` |
| Entrar en pelea PvM | Al empezar la pelea del maestro, **cada esclavo** en el mismo mapa y sin pelea se une inmediatamente con `fight.joinFight(slave, idMaestro)` | VERIFICADO `G/area/map/GameMap.java:1776-1811` |
| Listo (`GR`) | `GR1/GR0` del maestro marca listos a los esclavos del mismo mapa | VERIFICADO `G/game/GameClient.java:7514-7546` |
| Turno de un esclavo con oneWindows | Al empezar su turno, el servidor envia **al socket del maestro**: `SC`, `AB...` (ficha del esclavo), `AI<idEsclavo>`, stats (`Ow` + `As`), GM del luchador, objetos de clase, `Aa<idEsclavo>`, `SL...` (hechizos) y `XC<nInvoc>,<max>\|...` | VERIFICADO `G/fight/Fight.java:1951-1981`; formatos `G/common/SocketManager.java:2950-2953, 3003-3013, 3037-3040, 3067-3080, 3127-3140` |
| Acciones del maestro durante ese turno | `GA001`, `GA300`, `GA303`, `Gt` y `GKK` enviados por el socket del maestro se aplican al esclavo controlado (`getControlledInvocationForCurrentTurn`) | VERIFICADO `G/game/GameClient.java:6571-6591, 6783-6789, 6821-6851, 6866-6871, 6390-6398, 7373-7377` |
| Movimiento de esclavo invisible | El `GA` de su movimiento se envia tambien al maestro | VERIFICADO `G/fight/Fight.java:3739-3745` |
| Fin del turno / fin de pelea | `ResetOneWindow` devuelve la UI al maestro (`SC`, `AB`/`ASK`, `As`, `AI`, `SL`, `Aa`, `XC`) | VERIFICADO `G/fight/Fight.java:1983-2008, 4700-4732` |
| Desconexion de un esclavo | Se le quita de `PlayerList1` del maestro con mensaje | VERIFICADO `G/client/Account.java:665-682` |
| Rechazos `GA;0` | Si el destinatario tiene maestro y el rechazo es `GA;0`, el servidor lo envia tambien al maestro | VERIFICADO `G/common/SocketManager.java:1067-1070` |

### 8.4 Protocolo propio del equipo de heroes (opcional, Demonis)

Activacion por sesion: el cliente envia `YHQE1` (marca `heroQuestClient`) (VERIFICADO `G/game/GameClient.java:392`). Despues:

| Paquete cliente | Respuesta | Uso | Fuente |
|---|---|---|---|
| `YHT\|<uuid36>\|read` | `YHT\|<uuid>\|<json snapshot>` (max 1 cada 400 ms) | Estado del heroe: pdv, energia, pods, kamas, mapa, celda, grupo, jefe, maestro, pelea (actor actual, siguiente, PA/PM) | `G/feature/heroes/HeroTeamProtocol.java:18-77` |
| `YHT\|<uuid>\|<accion>\|<secuencia>\|<args urlencoded...>` | `YHT\|<uuid>\|{"character","status":"confirmed/refused/uncertain/already","message",...}` | Acciones: `world-follow 0/1/legacy`, `grant`, `group`, `follow`, `travel`, `unfollow`, `loot-on`, `loot-off`, `quickset`, `consume` | `G/feature/heroes/HeroTeamActions.java:36-61` |
| `YHT\|<uuid>\|quests\|<x>\|<n>`, `sets`, `consumables` | JSON | Diario, conjuntos rapidos, consumibles | `HeroTeamProtocol.java:22-24` |
| `YHQ\|...` | | Re-ejecutar dialogos de mision en heroes | `G/game/GameClient.java:394` |

Reglas de seguridad del protocolo: `nonce` (uuid) + `secuencia` estrictamente creciente por conexion; un `grant` del maestro (max 8 destinatarios, caduca a los 30 s) autoriza una accion una vez por destinatario; nunca se reintenta automaticamente (VERIFICADO `HeroTeamActions.java:36-80`). `world-follow 1` en un socket hace que el servidor **no** arrastre a ese heroe en teleports de accion (lo gestiona el cliente) pero si permita `travelFollowers` (`G/client/Player.java:382-386`).

### 8.5 Limites y consecuencias para el cliente nuevo

- Maximo **8** personajes por grupo (`CommandPlayer.java:204, 1018`) y por `grant` (`HeroTeamActions.java:66`).
- Todo lo que el servidor no hace (seguir a pie, formaciones, reintentos, colas por heroe) es responsabilidad del cliente: un modulo "orquestador" en el proceso principal con una cola de acciones por socket y espera de `GKK`/`BN` por heroe.
- El modo oneWindows es opcional: con un socket por heroe el cliente nuevo puede jugar cada turno por el socket de ese heroe (mas simple y sin depender de `ResetOneWindow`). Con oneWindows activo, las acciones del turno de un esclavo **deben** salir por el socket del maestro.
- `GR1` desde el maestro marca listos a todos; pero cada socket de esclavo sigue recibiendo su propio `GJK/GP/GM/...` y puede colocarse con `Gp` o el maestro puede moverlo con `Gm<id>;<cell>`.

---

## 9. Dudas abiertas y verificaciones pendientes

| # | Duda | Por que importa | Como cerrarla |
|---|---|---|---|
| 1 | El coste `+0.5` por cambio de direccion del A* del cliente aparece como `0 : 0` en el decompilado (`Pathfinding.as:188`) | Afecta a la forma (no a la validez) del camino | Comparar paths del cliente Flash con el A* nuevo en 20 mapas |
| 2 | (Cerrada) En pelea el cliente usa 4 direcciones y `nMaxLength = PM` (`InteractionsManager.as:89`) | | |
| 3 | Formato del campo `colors` de los monstruos en BD (hex o decimal) | Colores de mobs | Leer filas reales de la tabla `monsters` |
| 4 | `GD` (GDM completo con mapData descifrado) nunca lo envia el cliente original | Permitiria prescindir de los SWF de mapas | Probar `GD` en vivo tras `GDM` y comparar celdas |
| 5 | `checkView` del servidor con `S.x == E.x` (pendiente infinita) | Posible comportamiento raro en la misma columna logica | Test unitario Java vs TS con casos alineados |
| 6 | Campo 18 del GM de jugador (`[-1]<speed>`) concatena `-1` y la velocidad sin separador | Restricciones mal interpretadas para muertos | Comprobar en vivo con un personaje muerto/fantasma |
| 7 | Zonas `A` y `R` usan coords legacy o estan rotas | Prevision de zona distinta del servidor | Evitar predecir; pintar lo que diga el servidor tras el `GA` |
| 8 | Limite real de sesiones por cuenta/IP en el login (aparte del filtro anti-flood) | Planificar 8 heroes | Revisar `L/` (login) y la config `Config` de game |

