# Sprint 11: núcleo del mapa (rejilla, celdas, caminos y codificación de rutas)

| Campo | Valor |
|---|---|
| Ejecutor principal | DEVIN (aritmética pura con casos numéricos cerrados y checks por comando; nada visual) |
| Revisión | Ninguna por tarea salvo T4 (findPath), que revisa OPUS al final por ser la base de movimiento, pelea y Héroes |
| Depende de | 00, 01, 02, 03, 04 con informe `HECHO` |
| Carril | A (último sprint del carril; el 12 lo consume) |
| Acerca al modo Héroes | Base: cada héroe calcula y envía su propio camino por su socket (el servidor no mueve a los esclavos, R §8.3), así que esta aritmética corre una vez por sesión |

## Objetivo

Al terminar existe en `@dc/game-core/rules` el contrato C5 de rejilla y caminos completo
(salvo `lineOfSight` y `zoneCells`, que van en el sprint 17): descifrado y decodificación de
`mapData`, proyección de celdas a pantalla, coordenadas lógicas, distancias, vecinos con el
filtro de borde del cliente, direcciones, codificación y expansión de rutas y un A* que
reproduce los costes del cliente Flash 1.43.7. La sesión construye su `MapState` pidiendo el
mapa completo con `GD` tras cada `GDM`. Se comprueba con tablas de casos numéricos, con cinco
mapas reales de la BD de Demonis (entre ellos el 10000, de 479 celdas) y con un e2e del bot.

## Contexto mínimo

### Constantes (R §1.1, VERIFICADO-CLIENTE `ank/battlefield/Constants.as:7-25`)

```ts
export const CELL_W = 53, CELL_H = 27, CELL_HALF_W = 26.5, CELL_HALF_H = 13.5;
export const LEVEL_H = 20, HALF_LEVEL_H = 10;
export const DISPLAY_W = 742, DISPLAY_H = 432;      // 14*53 x 16*27
export const DEFAULT_MAP_W = 15, DEFAULT_MAP_H = 17;
export const HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"; // CryptManager.java:17-20
export const MAP_TRIGGER_LAYEROBJECTS = [1030, 1029, 4088];   // R §2.4
export const MAP_UNWALKABLE_LAYEROBJECTS = [7020];            // R §2.4
// Esquinas del rombo por pendiente [izq, arriba, der, abajo], índice = groundSlope (1..15). Constants.as:18
export const CELL_COORD: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [],
  [[-26.5,0],[0,-13.5],[26.5,0],[0,13.5]],      [[-26.5,-20],[0,-13.5],[26.5,0],[0,13.5]],
  [[-26.5,0],[0,-33.5],[26.5,0],[0,13.5]],      [[-26.5,-20],[0,-33.5],[26.5,0],[0,13.5]],
  [[-26.5,0],[0,-13.5],[26.5,-20],[0,13.5]],    [[-26.5,-20],[0,-13.5],[26.5,-20],[0,13.5]],
  [[-26.5,0],[0,-33.5],[26.5,-20],[0,13.5]],    [[-26.5,-20],[0,-33.5],[26.5,-20],[0,13.5]],
  [[-26.5,0],[0,-13.5],[26.5,0],[0,-6.5]],      [[-26.5,-20],[0,-13.5],[26.5,0],[0,-6.5]],
  [[-26.5,0],[0,-33.5],[26.5,0],[0,-6.5]],      [[-26.5,-20],[0,-33.5],[26.5,0],[0,-6.5]],
  [[-26.5,0],[0,-13.5],[26.5,-20],[0,-6.5]],    [[-26.5,-20],[0,-13.5],[26.5,-20],[0,-6.5]],
  [[-26.5,0],[0,-33.5],[26.5,-20],[0,-6.5]],
];
```

Número de celdas de un mapa `w x h`: `w*h + (w-1)*(h-1)` (15x17 = 479). La fórmula
`(w-1)*(h-1)*2` que circula en notas antiguas es **incorrecta**.

### Paquetes que toca este sprint (formato exacto)

| Dirección | Paquete | Formato | Ejemplo | Java |
|---|---|---|---|---|
| S→C | `GDM` corto | `GDM\|<mapId>\|<date>\|<keyHex>` | `GDM\|10000\|0706131721\|55473D4D5D5A214F...` (clave de 278 caracteres hex) | `SocketManager.java:332-336` |
| C→S | `GD` | `GD` a secas | `GD` | `GameClient.java:6326-6328` |
| S→C | `GDM` completo | `GDM\|<id>\|<date>\|\|<w>\|<h>\|<backgroundId>\|<musicId>\|<ambianceId>\|<outDoor>\|<capabilities>\|<mapData descifrado>\|1` | `GDM\|10000\|0706131721\|\|15\|17\|341\|128\|0\|1\|1\|HhfDeaaaaa...\|1` | `SocketManager.java:338-349` |
| S→C | `AR` | `AR<restricciones en base 36>` | `AR6bk` (8192 = 0x2000), `AR3K` (128 = 0x80) | `SocketManager.java:299-303`, `Player.java:1754-1760, 2393, 2427` |

- `outDoor` es un `int` en Java (`GameMap.java:134, 1150`): llega `0` o `1`, no `true/false`
  (cierra la duda A §11.7).
- El `mapData` del `GDM` completo es `GameMap.mapData`, que el constructor descifra al cargar si
  la clave no está vacía (`GameMap.java:150-160`). Si la clave es inválida, el servidor captura la
  excepción y deja el dato **cifrado**. Por eso el parser comprueba el alfabeto (ver Trampas).
- `capabilities` (bits, `GameMap.java:1042-1085`): 1 sin agresión, 2 arena, 4 mazmorra,
  8 sin desafío, 16 sin recaudador, 32 sin mercante, 64 abono, 128 sin prisma, 256 no guardar
  zaap, 512 no teletransporte.
- Restricciones: en el cliente Flash, `canMoveInAllDirections = (restrictions & 0x2000) != 0`
  (VERIFICADO-CLIENTE `dofus/datacenter/LocalPlayer.as:739-742`). El servidor envía `AR6bk` al
  entrar y `AR3K` a personajes transformados o fantasmas.

### Descifrado de `mapData` (P §7.2, VERIFICADO `CryptManager.java:120-156, 197-216`)

```
prepareKey(keyHex): s = chars(parseInt(keyHex[i..i+2],16) for i=0,2,4..) ; return unescape(s)
checksum(k)       : (sum(charCode(c) % 16 for c in k) % 16)       // un dígito hex 0..15
c                 = checksum(k) * 2
decryptMapData(hex, keyHex):
    k = prepareKey(keyHex)
    out[i/2] = chr(parseInt(hex[i..i+2],16) XOR charCode(k[(i/2 + c) % len(k)]))  // i = 0,2,4..
    return unescape(out)
unescape(s) = sustituir cada %XX por el carácter de código 0xXX (latin1), sin tratar '+'.
```

Si `keyHex` está vacía, `decryptMapData` devuelve el dato tal cual (mapas sin clave).

El dato cifrado son pares hexadecimales (`0-9a-fA-F`), que caen todos dentro de `HASH`: pasa el
filtro de alfabeto y daría el doble de celdas basura. La detección de dato aún cifrado es «solo
`[0-9a-fA-F]` y longitud par» (revisión final; ningún `mapData` real cumple eso).

### Decodificación de una celda (10 caracteres, P §7.3, R §2.4, VERIFICADO `CryptManager.java:78-118`)

`b[n]` = índice en `HASH` del carácter n (0..63).

| Campo | Fórmula |
|---|---|
| `active` | `(b0 & 0x20) >> 5` |
| `lineOfSight` | `b0 & 1` (1 = no bloquea visión) |
| `layerGroundRot` | `(b1 & 0x30) >> 4` |
| `groundLevel` | `b1 & 0x0F` |
| `movement` | `(b2 & 0x38) >> 3` |
| `layerGroundNum` | `((b0 & 0x18) << 6) + ((b2 & 7) << 6) + b3` |
| `groundSlope` | `(b4 & 0x3C) >> 2` |
| `layerGroundFlip` | `(b4 & 2) >> 1` |
| `layerObject1Num` | `((b0 & 4) << 11) + ((b4 & 1) << 12) + (b5 << 6) + b6` |
| `layerObject1Rot` | `(b7 & 0x30) >> 4` |
| `layerObject1Flip` | `(b7 & 8) >> 3` |
| `layerObject2Flip` | `(b7 & 4) >> 2` |
| `layerObject2Interactive` | `(b7 & 2) >> 1` |
| `layerObject2Num` | `((b0 & 2) << 12) + ((b7 & 1) << 12) + (b8 << 6) + b9` |

Derivados (se calculan al decodificar y se guardan en `CellData`):

- `raw`: los 10 caracteres.
- `serverWalkable = movement != 0 && raw != "bhGaeaaaaa" && raw != "Hhaaeaaaaa"` (`CryptManager.java:99-104`).
- `isTrigger = layerObject1Num ∈ MAP_TRIGGER_LAYEROBJECTS || layerObject2Num ∈ MAP_TRIGGER_LAYEROBJECTS`.
- `isUnwalkableObject = layerObject1Num ∈ MAP_UNWALKABLE_LAYEROBJECTS || layerObject2Num ∈ MAP_UNWALKABLE_LAYEROBJECTS`.
- `height = (groundSlope == 1 ? 0 : 0.5) + (groundLevel - 7)` (servidor `GameCase.java:81-89`, cliente
  `MapHandler.as:893-899`, idénticos).

Valores de `movement` para el cliente: 0 no caminable; 1 solo como destino final (puertas,
salidas, objetos interactivos); 2..7 caminable con coste extra `(5 - movement)/3`.

### Geometría (R §1.2-1.6)

```
cellToScreen(id, w, groundLevel):
    fila2 = floor(id / (2w-1)) ; col = id - fila2*(2w-1)
    si col < w:  x = col*53            ; y = fila2*27
    si no:       x = (col-w)*53 + 26.5 ; y = fila2*27 + 13.5
    y -= (groundLevel - 7) * 20
    devuelve el CENTRO del rombo
cellToXY(id, w):  r = floor(id/(2w-1)); c = id - r*(2w-1); y = r - (c % w); x = trunc((id - (w-1)*y) / w)
xyToCell(x, y, w): x*w + y*(w-1)                          // PathFinding.java:2631-2634
distance(a, b, w): |xa-xb| + |ya-yb| (0 si a == b)       // PathFinding.java:732-741
spriteYOffset(cell): -(height - floor(height)) * 20        // Sprite.as:188-192: -10 si groundSlope != 1
rootY(cellId, w, groundLevel): y - (7 - groundLevel) * 20   // Cell.as:25-28, y plana para orientar sprites
```

Las 8 direcciones (R §1.5; deltas del servidor `PathFinding.java:706-729`):

| Dir | Letra | Delta id | Delta (x,y) lógico | Delta pantalla | En pelea |
|---|---|---|---|---|---|
| 0 | `a` | `+1` | (+1,-1) | (+53, 0) | no |
| 1 | `b` | `+w` | (+1, 0) | (+26.5,+13.5) | sí |
| 2 | `c` | `+(2w-1)` | (+1,+1) | (0,+27) | no |
| 3 | `d` | `+(w-1)` | (0,+1) | (-26.5,+13.5) | sí |
| 4 | `e` | `-1` | (-1,+1) | (-53, 0) | no |
| 5 | `f` | `-w` | (-1, 0) | (-26.5,-13.5) | sí |
| 6 | `g` | `-(2w-1)` | (-1,-1) | (0,-27) | no |
| 7 | `h` | `-(w-1)` | (0,-1) | (+26.5,-13.5) | sí |

`neighbor(id, dir, w, cellCount)`: `t = id + delta[dir]`; `null` si `t < 0`, si `t >= cellCount`
o si `|cellToScreen(t).x - cellToScreen(id).x| > 53` (filtro anti salto de borde del cliente,
`Pathfinding.as:151, 422`; el servidor no lo tiene).

Direcciones entre celdas (R §1.5):

- `directionBetween(a, b, w)` (cliente `getDirection`): si `b - a` coincide con un delta de la
  tabla, esa dirección; si no, por coordenadas lógicas `dx = xb-xa, dy = yb-ya`:
  `dx == 0 ? (dy > 0 ? 3 : 7) : (dx > 0 ? 1 : 5)`.
- `directionFromPixels(x1, y1, x2, y2, allDirs)` (cliente, orientación de sprites, `Pathfinding.as:328-386`):
  `a = atan2(y2-y1, x2-x1)`. Con 8 direcciones: `[-π/8, π/8) → 0`, `[π/8, π/3) → 1`,
  `[π/3, 2π/3) → 2`, `[2π/3, 7π/8) → 3`, `[-7π/8, -2π/3) → 5`, `[-2π/3, -π/3) → 6`,
  `[-π/3, -π/8) → 7`, resto → 4. Con 4 direcciones: cuadrantes `x>=0,y>=0 → 1`, `x<0,y>=0 → 3`,
  `x<0,y<0 → 5`, `x>=0,y<0 → 7` (sobre `dx, dy`).
- `opposite(dir) = (dir + 4) % 8`; `to4(dir) = dir | 1`.

Tabla de casos (CALCULADO con las fórmulas anteriores, w = 15, groundLevel 7 salvo que se diga):

| id | código | (x,y) lógico | pantalla (x,y) |
|---|---|---|---|
| 0 | `aa` | (0,0) | (0,0) |
| 1 | `ab` | (1,-1) | (53,0) |
| 14 | `ao` | (14,-14) | (742,0) |
| 15 | `ap` | (1,0) | (26.5,13.5) |
| 28 | `aC` | (14,-13) | (715.5,13.5) |
| 29 | `aD` | (1,1) | (0,27) |
| 43 | `aR` | (15,-13) | (742,27) |
| 232 | `dO` | (8,8) | (0,216) |
| 250 | `d6` | (12,5) | (185.5,229.5) |
| 264 | `ei` | (12,6) | (159,243) |
| 265 | `ej` | (13,5) | (212,243) |
| 280 | `ey` | (14,5) | (238.5,256.5) |
| 314 | `e6` | (20,1) | (503.5,283.5) |
| 478 | `hE` | (30,2) | (742,432) |
| mapa 6, celda 197, level 8 | | | (450.5,155.5) |
| mapa 4, celda 407, level 8, slope 10 | | | (53,358); `spriteYOffset = -10` |

Distancias: `distance(250,232) = 7`; `distance(0,478) = 32`; `distance(14,464) = 32`.

Vecinos (`cellCount = 479`): `neighbor(14,0) = null` (salto de borde), `neighbor(28,1) = 43`,
`neighbor(0,5) = null` (negativo), `neighbor(29,3) = null` (borde), `neighbor(250,0) = 251`,
`neighbor(250,7) = 236`, `neighbor(15,4) = null`, `neighbor(28,0) = null`, `neighbor(464,2) = null`,
`neighbor(465,1) = null`.

### Codificación de rutas (R §2.1-2.2, VERIFICADO-CLIENTE `Compressor.as:135-243`)

- `cellToCode(id) = HASH[floor(id/64)] + HASH[id % 64]`; `codeToCell(cc) = (idx(c0) & 0x0F) << 6 | idx(c1)`.
  0 → `aa`, 250 → `d6`, 314 → `e6`, 478 → `hE`, 220 → `dC`, 266 → `ek`.
- Una ruta comprimida es una secuencia de bloques de 3 caracteres `<dir><cellHi><cellLo>`: la
  letra de la dirección con la que se **llega** a la celda del bloque y el código de esa celda.
  Solo se emiten los puntos donde cambia la dirección y la celda final (light path): recorriendo
  los pasos de atrás hacia delante, se conserva un paso si su dirección difiere de la del último
  conservado.
- C→S `GA001<bloques>` (sin celda de origen). S→C difunde `GA<gaId>;1;<actorId>;a<códigoOrigen><bloques>`
  (`GameClient.java:6771-6774`): el primer bloque lleva `a` de relleno y la celda de origen.
- Expansión (cliente `makeFullPath`): se parte de la celda del primer bloque; para cada bloque
  siguiente se suma el delta de su dirección hasta alcanzar su celda; si tras `2w+1` sumas no la
  alcanza, la ruta es imposible (`null`).
- Ejemplos (R §2.2): 250 → 235 → 220 por `f` envía `GA001fdC` y se difunde `ad6fdC`;
  250 → 265 → 280 → 266 (`b`, `b`, `h`) envía `GA001beyhek` y se difunde `ad6beyhek`.

### A* del cliente (VERIFICADO-CLIENTE `ank/battlefield/utils/Pathfinding.as:14-228`, descrito con palabras propias)

Parámetros: `diagonals` (8 direcciones si `true`, 4 si `false`), `maxSteps` (límite de coste
base acumulado, por defecto 500; en pelea = PM), `fight`, `blockers` (celdas con sprite que
bloquea, las calcula quien llama).

1. Vecindario: con 8 direcciones, deltas `[+1, +w, +(2w-1), +(w-1), -1, -w, -(2w-1), -(w-1)]`
   (índices 0..7) y coste base `[1.5, 1, 1.5, 1, 1.5, 1, 1.5, 1]`; con 4, deltas
   `[+w, +(w-1), -w, -(w-1)]` (índices 0..3, que son las direcciones 1, 3, 5, 7) y coste base 1.
2. Nodo inicial: `g = 0`, `v = 0`, `f = h`, `level = groundLevel(from)`, `m = movement(from)`,
   `d = indefinida`.
3. Bucle: se toma del conjunto abierto el nodo con menor `f` (comparación estricta; ver empates
   en Trampas). Si es el destino, se reconstruye (paso 7). Si el abierto se vacía, `null`.
4. Para cada índice `i` del vecindario, `n = cur + delta[i]`. Se descarta `n` si:
   - no existe (fuera de 0..cellCount-1) o `|x_pantalla(n) - x_pantalla(cur)| > 53`;
   - `|groundLevel(n) - level(cur)| >= 2`;
   - `!active(n)`;
   - `movement(n) == 1` y `n` no es el destino;
   - `n ∈ blockers` y (estamos en pelea o `n` no es el destino);
   - fuera de pelea, `n` no es el destino y `isTrigger(n)`;
   - `n` no es el destino e `isUnwalkableObject(n)`.
5. Coste: `endMov1 = (n == destino && movement(n) == 1)`.
   `v' = cur.v + base[i] + (movement(n) ∈ {0,1} ? 1000 + (i % 2 == 0 ? 3 : 0) : 0) + (endMov1 ? -1000 : (i == cur.d ? 0 : 0.5) + (5 - movement(n)) / 3)`;
   `g' = cur.g + base[i]`. El `+0.5` por cambio de dirección **existe** en el bytecode
   (`i == parent.d ? 0 : 0.5`); el primer paso siempre lo paga porque el nodo inicial no tiene `d`.
   Esto corrige la duda R §9.1. Revisión final: comprobado en el bytecode de `pathFind`
   (`loader.swf`, rama `i != parent.d` empuja `0.5`).
6. Si `n` no está ni en abierto ni en cerrado, o su `v` guardado es mayor que `v'`, y además
   `g' <= maxSteps`: se quita de cerrados si estaba, y se guarda en abierto con `g', v', h = euclídea lógica(n, destino), f = v' + h, d = i, level = groundLevel(n), m = movement(n), parent = cur`.
   Tras expandir, `cur` pasa a cerrados con su `v`.
7. Reconstrucción: desde el destino hacia atrás hasta `from` (excluido). Si un nodo tiene
   `m == 0`, se vacía lo acumulado y ese nodo no se añade; si no, se añade delante. Resultado:
   lista de celdas **sin** la de origen. `from == to` devuelve `[]`.

Heurística: `sqrt(dx² + dy²)` en coordenadas lógicas, calculada como `Math.sqrt(dx*dx + dy*dy)`
(el Flash usa `Math.pow` y `Math.sqrt`; `Math.hypot` difiere en 1 ulp y las comparaciones de `f`
son estrictas).

Casos esperados en el mapa 10000 (CALCULADO con un port de referencia de esta especificación,
sin `blockers` salvo que se indique; si el oráculo de T6 discrepa, manda el oráculo):

| from → to | Modo | Resultado (sin origen) | `GA001` |
|---|---|---|---|
| 28 → 100 | 8 dir | `[57, 86, 100]` | `GA001cbwdbK` |
| 28 → 100 | 4 dir | `[42, 56, 70, 85, 100]` | `GA001dbgbbK` |
| 100 → 400 | 8 dir | `[114,128,142,156,170,184,198,212,226,255,284,313,342,371,400]` | `GA001ddIcgq` |
| 100 → 400 | 4 dir | `[114,128,142,156,170,184,198,212,226,240,254,268,282,297,312,327,342,356,370,385,400]` | `GA001deAbfwdfYbgq` |
| 28 → 100 | 4 dir, pelea, `maxSteps 5` | `[42, 56, 70, 85, 100]` | |
| 28 → 100 | 4 dir, pelea, `maxSteps 4` | `null` | |
| 28 → 100 | 4 dir, pelea, `blockers {56}` | `[42, 57, 71, 85, 100]` | |
| 28 → 100 | 8 dir, fuera de pelea, `blockers {57}` | `[42, 71, 100]` | |
| 28 → 100 | 8 dir, fuera de pelea, `blockers {100}` (destino) | `[57, 86, 100]` | |
| 28 → 100 | 4 dir, pelea, `blockers {100}` (destino) | `null` | |
| 400 → 457 | 8 dir | `[414, 428, 457]` (457 es salida de mapa, `movement 2`, objeto 1030) | |

### Mapas de prueba (VERIFICADO con la BD local `demonis_game.maps`, 10-oct-2026)

| Mapa | Fecha | Clave hex (long.) | `checksum*2` | Celdas | sha1 del `mapData` descifrado | Para qué |
|---|---|---|---|---|---|---|
| 10000 | `0706131721` | 278 | 30 | 479, todas activas, 238 caminables por el servidor, `movement {0:241, 2:4, 4:234}`, todo nivel 7 y plano | `e827b531f95649907811a1cd8fe1b0a4a5171537` | caso base; salidas en 24, 202, 421, 457 |
| 6 | `0804030913` | 338 | 14 | 479, niveles 7 y 8, pendientes 1,2,3,4,5,7,9,10,13, 100 suelos rotados | `5feabf5c26dcaba9485130735227b8fcdd70e5a1` | alturas y pendientes |
| 4 | `0706131721` | 382 | 18 | 479, 220 inactivas, niveles 7, 8 y 9, `movement 1` en 6 celdas, 4 interactivos (gfx 7526) | `a49032920847fc3111a3c2e65209b7a11a377eed` | celdas inactivas y saltos de nivel |
| 7411 | `0711291819` | 438 | 14 | 479, interactivos en 170 (6749), 230 (1531), 297 (7000, zaap) | `c46f14569487ac7d919aa8b159f919b88d4c9f60` | Astrub, interactivos |
| 8954 | `0706131721` | 510 | 16 | 479, celda 468 con nivel 0 | `82e34fc2cf216524df798e0f28ef87b5f7459236` | nivel extremo |
| 7787 | | | | 8x12 declarado, 180 celdas (173 + 7 de una fila impar bajo la última par), `irregular` | `a1e57e8dab20dc30ffa641869bd4804836b73842` | mapa irregular (añadido en la implementación) |
| 1 | | vacía | | 15x17 declarado, 2970 celdas, `irregular` | `a8f3ba459c4a48ee6e4c1ea42d60a7b57f800392` | mapa sin clave e irregular (añadido en la implementación) |

Celdas concretas para los tests de `decodeCell`:

| Mapa:celda | `raw` | Campos esperados |
|---|---|---|
| 10000:0 | `HhfDeaaaaa` | active 1, los 1, level 7, movement 0, ground 349, slope 1, resto 0 |
| 10000:14 | `Hhaaeaaaaa` | active 1, los 1, level 7, movement 0, ground 0; `serverWalkable false` (patrón especial) |
| 10000:15 | `HhfDeaaa0L` | movement 0, ground 349, `layerObject2Num 3365` |
| 10000:300 | `Ghaaeaaa0r` | los 0, movement 0, `layerObject2Num 3345` |
| 10000:421 | `Hhqaeqgaaa` | movement 2, `layerObject1Num 1030`, `isTrigger true` |
| 4:0 | `bhaaeaaaaa` | active 0 |
| 4:407 | `HiGaOaaaaa` | level 8, movement 4, slope 10 |
| 4:421 | `Hjiaeaaaaa` | level 9, movement 1 |
| 4:151 | `Hhiaej2d1M` | movement 1, `layerObject1Num 630`, interactive 1, `layerObject2Num 7526` |
| 4:166 | `HhHggaaaaa` | ground 70, `layerGroundFlip 1` |
| 6:19 | `HxWfeaaaaa` | `layerGroundRot 1`, level 7, movement 6, ground 5 |
| 6:182 | `HhGX0aaaaa` | slope 13, ground 49 |
| 7411:297 | `HhiaeaahTy` | movement 1, interactive 1, `layerObject2Num 7000`, `layerObject2Flip 1` |
| 8954:468 | `GaaaeaaaAV` | los 0, level 0, `layerObject2Num 1711` |

### Ampliaciones de contrato que introduce este sprint

- **Ampliación de C5:** `neighbor(cellId, dir, mapWidth, cellCount = Number.POSITIVE_INFINITY)` (cuarto
  parámetro opcional); `findPath` acepta además `opts.blockers?: ReadonlySet<number>`;
  `maxSteps` es el límite del coste base acumulado del cliente. Funciones nuevas con estos
  nombres: `xyToCell`, `cellToCode`, `codeToCell`, `expandPath(steps, mapWidth, cellCount): number[] | null`,
  `directionBetween`, `directionFromPixels`, `opposite`, `to4`, `spriteYOffset`, `rootY`,
  `cellCountFor(w, h)`. Tipos: `CellData` (campos de la tabla de decodificación más `raw`,
  `serverWalkable`, `isTrigger`, `isUnwalkableObject`, `height`) y
  `PathStep = { dir: number; cell: number }`.
- **Ampliación de C4:** `MapState = { id, date, width, height, cellCount, irregular, backgroundId, musicId, ambianceId, outdoor, capabilities, cells: ReadonlyArray<CellData> }`;
  `CharacterState.restrictions: number` y selector `selectCanMoveAllDirections(state)`.
- **Ampliación de C3:** kind `account.restrictions` (`AR`) con `{ value: number }`; kind
  `map.dataFull` con `{ mapId, date, width, height, backgroundId, musicId, ambianceId, outdoor: boolean, capabilities, mapData }`.
  Emisor de `GD`: se reutiliza `out.game.mapFull()` del sprint 02 (no existe `out.map.requestFull`).

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/game-core/src/rules/constants.ts` | Constantes de la rejilla, `HASH`, `CELL_COORD`, listas de capas |
| `packages/game-core/src/rules/mapdata.ts` | `decryptMapData`, `decodeCell`, `decodeMapData`, `cellCountFor` |
| `packages/game-core/src/rules/grid.ts` | `cellToScreen`, `cellToXY`, `xyToCell`, `distance`, `neighbor`, `spriteYOffset`, `rootY(cellId, mapWidth, groundLevel)`, `directionDeltas` (aquí y no en `directions.ts` para evitar un ciclo de imports) |
| `packages/game-core/src/rules/directions.ts` | `directionBetween`, `directionFromPixels`, `opposite`, `to4` |
| `packages/game-core/src/rules/pathcodec.ts` | `cellToCode`, `codeToCell`, `encodePath`, `decodePath`, `expandPath` |
| `packages/game-core/src/rules/pathfinding.ts` | `findPath` |
| `packages/game-core/src/rules/index.ts` | Reexporta C5 |
| `packages/game-core/src/map/mapState.ts` | `buildMapState(packet: map.dataFull, fallbackKey?)` |
| `packages/game-core/src/reducers/map.ts` | Reducción de `map.data`, `map.dataFull`, `account.restrictions` |
| `packages/game-core/src/state/selectors.ts` | `selectMapGrid`, `selectCanMoveAllDirections` |
| `packages/protocol/src/packets/map.ts`, `account.ts` | Parsers `map.dataFull` y `account.restrictions`, emisor `GD` |
| `tools/bot/scripts/export-map-fixtures.ts` | Exporta mapas de la BD local a `fixtures/maps/` |
| `fixtures/maps/{10000,6,4,7411,8954,7787,1}.json` | `{ id, date, width, height, keyHex, mapDataHex, places, sha1Plain }` |
| `packages/game-core/test/rules/*.test.ts` | Tests unitarios por fichero |
| `tools/bot/e2e/sprint11-map.e2e.ts` | E2E: `GD` contra Demonis |
| `tools/bot/scripts/path-parity.ts` | Paridad de caminos contra golden del oráculo |
| `sprints/reports/sprint-11.md` | Informe |

## Tareas

### T1: fixtures de mapas, descifrado y decodificación de celdas (DEVIN, datos y aritmética de bits con valores esperados cerrados)

- **Lectura:** este sprint, secciones "Descifrado", "Decodificación" y "Mapas de prueba";
  `docs/research/01-protocolo.md` §7.2-7.3; `../Demonis/02-game/src/common/CryptManager.java:78-216`.
- **Pasos:**
  1. `tools/bot/scripts/export-map-fixtures.ts` (Node 24 ejecuta TypeScript con eliminación de
     tipos, pero no resuelve los imports sin extensión del monorepo: se ejecuta con
     `pnpm exec tsx tools/bot/scripts/export-map-fixtures.ts 10000 6 4 7411 8954 7787 1`, o con
     `--dump ../Demonis/00-kit/db-1.43.7/demonis_game.sql` para leer el volcado). Lee cada fila con
     `docker exec demonis-mariadb sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" demonis_game -N -B -e "select id,date,width,heigth,\`key\`,mapData,places from maps where id=<id>"'`
     (la columna se llama `heigth`, con la errata). No escribe contraseñas en disco.
  2. Escribe `fixtures/maps/<id>.json` con `sha1Plain` calculado con el descifrado de este sprint.
  3. Escribe primero los tests de la tabla de mapas y de celdas (deben fallar), luego
     implementa `decryptMapData`, `decodeCell`, `decodeMapData(plain): CellData[]`.
  4. `decodeMapData` exige `plain.length % 10 == 0` y todos los caracteres en `HASH`; si no, lanza
     `MapDataError` (es la única función de rules que lanza; la captura `buildMapState`).
- **Checks nombrados:**
  - `decryptMapData: map <id> matches sha1` para los 5 mapas (sha1 de la tabla).
  - `decryptMapData: map 10000 has 479 cells and starts with HhfDeaaaaa`.
  - `decodeCell: <mapa>:<celda>` para las 14 filas de la tabla de celdas.
  - `decodeMapData: map 10000 movement histogram {0:241,2:4,4:234}` y `serverWalkable count 238`.
  - `decodeMapData: map 4 has 220 inactive cells`.
  - `decodeMapData: rejects non HASH input`.
- **Test primero:** sí.

### T2: geometría, direcciones y alturas (DEVIN, aritmética de rejilla con tabla de casos)

- **Lectura:** este sprint, sección "Geometría"; `docs/research/04-reglas-cliente.md` §1.2-1.6;
  `../Demonis/02-game/src/common/PathFinding.java:706-741, 2279-2292, 2631-2634`.
- **Pasos:**
  1. Tests primero con todas las filas de la tabla de casos, las distancias y los vecinos.
  2. Implementar `grid.ts` y `directions.ts` con las fórmulas del contexto. `cellToXY` usa
     `Math.trunc` (división entera de Java).
  3. Test de propiedad: para los 479 ids de un mapa 15x17, `xyToCell(cellToXY(id)) == id`.
  4. Test de propiedad: para cada celda y dirección, si `neighbor` no es `null`,
     `directionBetween(id, neighbor(id,dir)) == dir` y `distance(id, neighbor(id, d)) == 1` para
     `d ∈ {1,3,5,7}` y `== 2` para `d ∈ {0,2,4,6}`.
  5. `directionFromPixels`: casos de los 8 sectores con vectores (1,0)→0, (1,1)→1, (0,1)→2,
     (-1,1)→3, (-1,0)→4, (-1,-1)→5, (0,-1)→6, (1,-1)→7; y en 4 direcciones (1,1)→1, (-1,1)→3,
     (-1,-1)→5, (1,-1)→7.
- **Checks nombrados:** `cellToScreen: table`, `cellToXY: table`, `distance: table`,
  `neighbor: border filter table`, `xyToCell roundtrip 479 cells`, `neighbor/direction consistency`,
  `directionFromPixels: 8 sectors`, `directionFromPixels: 4 quadrants`,
  `spriteYOffset: slope 10 gives -10`, `CELL_COORD has 16 entries and slope 1 is flat`.
- **Test primero:** sí.

### T3: codificación y expansión de rutas (DEVIN, formato cerrado con ejemplos)

- **Lectura:** este sprint, sección "Codificación de rutas"; `docs/research/04-reglas-cliente.md` §2.1-2.2;
  `../Demonis/02-game/src/common/CryptManager.java:24-49`.
- **Pasos:**
  1. Tests primero con los ejemplos: códigos de celda; `encodePath([250,235,220], 15) == "fdC"`;
     `encodePath([250,265,280,266], 15) == "beyhek"`; `encodePath([28,57,86,100], 15) == "cbwdbK"`.
  2. `encodePath(cells, w)`: `cells[0]` es el origen; las direcciones se calculan con
     `directionBetween` entre celdas consecutivas; devuelve los bloques sin origen.
  3. `decodePath(s)`: bloques de 3 caracteres a `PathStep[]`; longitud no múltiplo de 3 o
     carácter fuera de `HASH` devuelve `[]`.
  4. `expandPath(steps, w, cellCount)`: algoritmo de expansión; `null` si se superan `2w+1`
     sumas o si una celda sale de `[0, cellCount)`.
  5. Ida y vuelta: para los casos de la tabla de `findPath` del contexto (columna `GA001`),
     `expandPath(decodePath("a" + cellToCode(from) + bloques)) == [from, ...resultado]`.
- **Checks nombrados:** `cellToCode/codeToCell table`, `encodePath: R examples`,
  `decodePath: broadcast with origin block`, `expandPath: impossible path returns null`,
  `path codec roundtrip on findPath cases`.
- **Test primero:** sí.

### T4: findPath con los costes del cliente (DEVIN, algoritmo especificado paso a paso; revisión OPUS al cierre)

- **Lectura:** este sprint, sección "A* del cliente" y tabla de casos; `fixtures/maps/10000.json`;
  `docs/research/04-reglas-cliente.md` §3.1.
- **Pasos:**
  1. Tests primero con las 11 filas de la tabla de casos (usando el mapa 10000 decodificado).
  2. Implementar `findPath(map, from, to, opts)` según los pasos 1-7. El conjunto abierto es
     un `Map<number, Node>` con orden de inserción; la selección recorre las claves **de la más
     reciente a la más antigua** y se queda con la primera de `f` estrictamente menor (empates:
     gana el nodo insertado más tarde; actualizar un nodo que ya está en abierto no cambia su
     posición). Ver Pregunta abierta 1.
  3. Mapas sintéticos (helper `makeTestMap(w, h, overrides)` con todas las celdas `movement 4`):
     - salto de nivel: una pared de celdas `groundLevel 9` en un mapa de nivel 7 impide cruzar;
     - `movement 1` en medio se rodea; como destino se alcanza;
     - trigger en medio se rodea fuera de pelea y se atraviesa en pelea;
     - `isUnwalkableObject` en medio se rodea en ambos modos;
     - destino `movement 0` devuelve el tramo previo a la primera celda no caminable (paso 7).
  4. Rendimiento: 1000 llamadas aleatorias entre celdas caminables del mapa 10000 en menos de
     1 s en la máquina de CI (test con `performance.now()`, umbral documentado).
- **Checks nombrados:** `findPath: map 10000 table` (11 casos), `findPath: level jump >= 2 blocked`,
  `findPath: movement 1 only as destination`, `findPath: triggers avoided out of fight`,
  `findPath: unwalkable layer object 7020`, `findPath: truncates at first movement 0`,
  `findPath: from == to returns []`, `findPath: 1000 random queries under 1s`.
- **Test primero:** sí.

### T5: MapState en la sesión, restricciones y e2e (DEVIN, cableado de protocolo con formato cerrado)

- **Lectura:** este sprint, secciones "Paquetes" y "Ampliaciones"; `docs/CONTRACTS.md` C3 y C4;
  `docs/research/01-protocolo.md` §7.1; el reducer y el mecanismo de respuestas automáticas que
  dejó el sprint 04 (fichero indicado en `sprints/reports/sprint-04.md`).
- **Pasos:**
  1. Parsers `map.dataFull` (se distingue del corto porque el cuarto campo está vacío y hay
     13 campos) y `account.restrictions` (`parseInt(resto, 36)`), cada uno con su comentario
     `// SocketManager.java:338` o `:299` y un caso golden.
  2. Al recibir `map.data`, la sesión envía `GD` y después el `GI` que ya enviaba el sprint 04
     (orden: `GD`, `GI`). Se guarda la clave del `GDM` corto.
  3. Al recibir `map.dataFull`, `buildMapState`: si `mapData` no pasa `decodeMapData` (dato aún
     cifrado), se reintenta con `decryptMapData(mapData, claveGuardada)`; si vuelve a fallar,
     `map = null` y se registra un `map.error` en el estado. `irregular = cells.length != cellCountFor(w, h)`.
  4. `account.restrictions` actualiza `character.restrictions`; selector
     `selectCanMoveAllDirections = (restrictions & 0x2000) != 0`.
  5. E2E (`tools/bot/e2e/sprint11-map.e2e.ts`): con la cuenta de test admin, consola `BATP 10000 400`
     (formato del comando `TP <mapID> <cellID>`, `CommandAdmin.java:440-500`; el bot lo envía como
     `BA` + comando); esperar `map.dataFull` del 10000; comprobar sha1 y 479 celdas; repetir con
     `BATP 7411 311`; devolver el personaje con `resetCharacter()`.
- **Checks nombrados:** `parses GDM full for map 10000`, `parses AR6bk as 8192`, `parses AR3K as 128`,
  `session sends GD then GI after GDM`, `buildMapState: falls back to local decrypt`,
  `buildMapState: irregular map flag`, e2e `sprint11: GD returns decrypted map 10000` y
  `sprint11: GD returns decrypted map 7411`.
- **Test primero:** no (cableado; la aritmética ya está probada).

### T6: paridad de caminos con el cliente Flash (DEVIN, comparación de datos grabados)

- **Lectura:** este sprint, secciones "A* del cliente" y "Codificación"; `docs/TESTING.md` (C9 de
  `docs/CONTRACTS.md`); informe del sprint 01 (cómo grabar con el oráculo).
- **Pasos:**
  1. Si `fixtures/golden/move/` no tiene al menos 20 `GA001` enviados por el cliente Flash en los
     mapas 10000, 7411 y 6, se pide al usuario una sesión de oráculo de 10 minutos con este guion:
     teletransporte a cada mapa y 7 clics a celdas lejanas en cada uno (dejarlo como `BLOQUEADO`
     parcial en el informe hasta tenerla).
  2. `tools/bot/scripts/path-parity.ts`: por cada `GA001` del cliente toma la celda de origen
     (última posición conocida del jugador en la grabación) y el destino (última celda del
     bloque), llama a `findPath` con el modo que tenía el jugador (`AR`), codifica con
     `encodePath` y compara con la línea grabada.
  3. Informe: número de coincidencias exactas, número de caminos distintos con la misma
     longitud (diferencia de desempate) y número de discrepancias reales. Criterio: 0
     discrepancias de longitud; las de desempate se listan.
- **Checks nombrados:** `pnpm exec tsx tools/bot/scripts/path-parity.ts fixtures/golden/move` imprime
  `exact=<n> sameLength=<m> mismatches=0`.
- **Test primero:** no (es una medición contra el oráculo).

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `decryptMapData: map <id> matches sha1` (×5) | `packages/game-core/test/rules/mapdata.test.ts` | Descifrado idéntico al de Java/AS2 |
| `decodeCell: <mapa>:<celda>` (×14) | idem | Bits de celda |
| `cellToScreen: table`, `cellToXY: table`, `distance: table`, `neighbor: border filter table` | `test/rules/grid.test.ts` | Geometría |
| `xyToCell roundtrip 479 cells`, `neighbor/direction consistency` | idem | Propiedades |
| `encodePath: R examples`, `path codec roundtrip on findPath cases` | `test/rules/pathcodec.test.ts` | Rutas |
| `findPath: map 10000 table` y casos sintéticos | `test/rules/pathfinding.test.ts` | A* |
| `parses GDM full for map 10000`, `parses AR6bk as 8192` | `packages/protocol/test/map.test.ts` | Parsers |
| `sprint11: GD returns decrypted map 10000` | `tools/bot/e2e/sprint11-map.e2e.ts` | Servidor real |

## Criterios de aceptación

```bash
pnpm exec tsx tools/bot/scripts/export-map-fixtures.ts 10000 6 4 7411 8954 7787 1   # 7 ficheros en fixtures/maps
pnpm check                                                          # verde
pnpm vitest run packages/game-core/test/rules                       # todos los nombrados en verde
pnpm test:e2e -- sprint11                                            # 2 passed
pnpm exec tsx tools/bot/scripts/path-parity.ts fixtures/golden/move   # mismatches=0
```

## Fuera de alcance

- `lineOfSight`, `zoneCells`, alcance de hechizos y placaje (sprint 17).
- Dibujar el mapa, la cámara y el picking (sprint 12).
- Enviar movimientos, `GKK`, velocidades de animación y cambio de mapa (sprint 14).
- Barras de borde `YEQ`/`YEM` y Autopilot de Demonis (sprint 24).
- Leer los SWF de mapa: el cliente usa `GD`; los JSON de `assets-out/maps` del sprint 06 solo
  sirven para previsualizar sin servidor.

## Trampas conocidas

- **Empates del A*:** el cliente Flash elige entre nodos de igual `f` según el orden de
  enumeración de propiedades de AVM1 (`for..in`), que recorre de la más reciente a la más
  antigua. Un `Map` de JS recorrido hacia delante da caminos de la misma longitud pero con otra
  forma. Implementar exactamente la regla de T4 y medirlo en T6.
- **`Math.trunc`, no `Math.floor`,** en `cellToXY` (división entera de Java). Con ids válidos el
  numerador es positivo, pero los tests de propiedad usan también coordenadas negativas en `xyToCell`.
- **`neighbor` sin `cellCount`** no detecta ids por encima del mapa; dentro de `findPath` y de
  `expandPath` se pasa siempre.
- **`GD` puede devolver el dato cifrado** si la clave del mapa en BD es inválida
  (`GameMap.java:154-158`). Por eso `buildMapState` valida el alfabeto antes de decodificar.
- **Mapas irregulares:** el mapa 1 (`kenzhu`) dice 15x17 en BD pero su `mapData` tiene 2970 celdas.
  No se rompe la sesión: `irregular = true` y se usa `cells.length` como `cellCount`.
- **`unescape` latin1:** se reemplaza `%XX` por el carácter de código `0xXX`. No usar
  `decodeURIComponent` (falla con secuencias que no son UTF-8 válidas).
- **Cliente vs servidor en caminabilidad:** el A* usa `movement` y `active` (cliente); el servidor
  usa `serverWalkable` y los objetos interactivos (`GameCase.java:104-138`). Se guardan los dos;
  la predicción de cortes del servidor es del sprint 14.
- **No inventar:** la tabla de `findPath` es un cálculo de referencia. Si T6 demuestra que el Flash
  hace otra cosa, se corrige la especificación en el informe y se actualiza el test con la línea
  grabada como prueba (única excepción a "no cambiar lo que espera un test").

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | ¿El desempate por "nodo más reciente" coincide con el Flash en todos los casos? | Bajo (forma del camino, no validez) | Regla de T4; se mide en T6 |
| 2 | ¿Se avisa al usuario cuando un mapa es irregular (como el 1)? | Bajo | Solo log y `irregular = true` |
| 3 | El filtro de salida `mapData` cifrado: ¿conviene pedir también el SWF de mapa del sprint 06 como respaldo? | Bajo | No; si falla el descifrado se queda sin mapa y se registra |
| 4 | Mapas irregulares (7787: 180 celdas con 8x12; 1: 2970 con 15x17) | Bajo | Se conservan todas las celdas, `irregular = true`, `cellCount = cells.length`: `CryptManager.decompileMapData` (`CryptManager.java:78-118`) crea un `GameCase` por cada 10 caracteres y `GameMap.getCase` los encuentra, así que el servidor valida caminos por ellas. El sprint 12 decide qué dibuja fuera de la máscara |
| 5 | Forma de `MapState` y fallo de decodificación | Bajo | Cabecera o cabecera más rejilla; un `GDM` completo no decodificable deja `error` en la cabecera en lugar de `map = null` |
| 6 | `mapData` que llega aún cifrado | Bajo | Un dato de longitud par y solo hexadecimal se trata como cifrado y se descifra con la clave del `GDM` corto (el servidor lo deja cifrado si su descifrado lanza, `GameMap.java:150-160`). En ese caso la rejilla del servidor es basura (`decompileMapData` sobre el hexadecimal) y puede cortar caminos válidos: anotado en `docs/server-issues.md` |
| 7 | Scripts de `tools/bot/scripts` con `node` | Bajo | Con `pnpm exec tsx` (Node no resuelve los imports sin extensión del monorepo) |
| 8 | Rarezas del A* del Flash que dan caminos que el servidor corta: no marca triggers ni objetos 7020 en la última celda del mapa (bucle hasta `length - 1`) y, al reintentar con `bIgnoreSprites`, deja de esquivar triggers | Bajo | No se replican: `findPath` esquiva siempre triggers y 7020 salvo en el destino (un trigger pisado a mitad de camino teletransporta al héroe). Si T6 muestra una discrepancia por esto, se lista como diferencia conocida (revisión final del sprint 11) |
| 9 | Heurística del A* | Bajo | `Math.sqrt(dx*dx + dy*dy)` como `goalDistEstimate` del Flash, no `Math.hypot` (difiere en 1 ulp en V8 y las comparaciones de `f` son estrictas; sin efecto medido en 3 mapas) |
