# Formaciones de seguimiento (sprint 20, T7)

Diseño propio de `formationTarget` (`packages/game-core/src/heroes/formation.ts`). El AS2 original de
`world-follow` no está desensamblado (D §6.9), así que no hay algoritmo que copiar; la pregunta 2 del
sprint 20 (firmada por el usuario el 10-oct-2026) deja el diseño a T7 y su aprobación a las capturas de
T11. Firma congelada por T1 (`docs/heroes.md` §14):

```ts
formationTarget(input: FormationInput): number | null
// FormationInput = { map: PathMap; anchor; formation: FollowFormation; lastStepDir: number | null; start;
//                    reserved: ReadonlySet<number>; occupied: ReadonlySet<number>; exit: boolean; canMoveAllDirections: boolean }
```

Quien llama (T8) asigna los seguidores uno detrás de otro en el orden de hueco y mete en `reserved` la
celda de cada uno antes de pedir la del siguiente.

## 1. Coordenadas

Todo se cuenta en las coordenadas lógicas de C5 (`cellToXY`, `xyToCell`; `PathFinding.java:2279-2292,
2631-2634`). En pantalla, `x+1` es abajo a la derecha (dirección 1, `+w`) e `y+1` abajo a la izquierda
(dirección 3, `+(w-1)`). Cada dirección de `directionBetween` tiene un vector lógico fijo, el mismo
para cualquier ancho porque `xyToCell` es lineal:

| Dirección | Delta de id | Vector `(dx, dy)` | En pantalla |
|---|---|---|---|
| 0 (`a`) | `+1` | `(1,-1)` | derecha |
| 1 (`b`) | `+w` | `(1,0)` | abajo a la derecha |
| 2 (`c`) | `+(2w-1)` | `(1,1)` | abajo |
| 3 (`d`) | `+(w-1)` | `(0,1)` | abajo a la izquierda |
| 4 (`e`) | `-1` | `(-1,1)` | izquierda |
| 5 (`f`) | `-w` | `(-1,0)` | arriba a la izquierda |
| 6 (`g`) | `-(2w-1)` | `(-1,-1)` | arriba |
| 7 (`h`) | `-(w-1)` | `(0,-1)` | arriba a la derecha |

Una celda candidata es `xyToCell(ancla.x + dx, ancla.y + dy)` **solo si** está en `[0, cellCount)` y
`cellToXY` de vuelta da el mismo `(x, y)`. Sin esa vuelta, un desplazamiento que se sale por el borde
caería en otra celda válida del mapa (en un 15x17, `(0,1)` desde la celda 0 da el id 14, que es
`(14,-14)`).

## 2. Listas de desplazamientos

En el orden en que se prueban:

| Formación | Desplazamientos | Huecos |
|---|---|---|
| `compact` | Manhattan 1 `(1,0) (0,1) (-1,0) (0,-1)`; diagonales lógicas `(1,1) (-1,-1) (1,-1) (-1,1)`; ejes a 2 `(2,0) (0,2) (-2,0) (0,-2)` | 12 |
| `cross` | ejes a 1, a 2 y a 3, cada radio en el orden `(+x) (+y) (-x) (-y)` | 12 |
| `circle` | anillo de Manhattan 2 en sentido horario en pantalla desde arriba: `(-1,-1) (0,-2) (1,-1) (2,0) (1,1) (0,2) (-1,1) (-2,0)`; después el de Manhattan 3, también horario desde arriba: `(-1,-2) (0,-3) (1,-2) (2,-1) (3,0) (2,1) (1,2) (0,3) (-1,2) (-2,1) (-3,0) (-2,-1)` | 20 |
| `spread` | `2·v` para los ejes y las diagonales lógicas (`(2,0) (0,2) (-2,0) (0,-2) (2,2) (-2,-2) (2,-2) (-2,2)`); después `4·v` en el mismo orden | 16 |
| `line` | `k·b` con `k = 1..8`, donde `b` es el vector opuesto al del último paso del maestro (`lastStepDir`); sin paso, `b = (-1,0)` | 8 |

Si los huecos de la lista no bastan (más seguidores, muros, salidas), entra el respaldo del §3.

## 3. Algoritmo

1. Si `exit`, devuelve `anchor` tal cual: todos van a la misma celda de salida y no se reserva
   (sprint 20, «Seguimiento a pie»). No se mira nada más.
2. Si `anchor` o `start` no son celdas del mapa, `null`.
3. Recorre la lista de la formación y devuelve la primera celda que **sirva**:
   - existe (vuelta por `cellToXY`, §1) y no es el ancla;
   - `active`, `serverWalkable`, `movement >= 2`, sin `isTrigger` ni `isUnwalkableObject`, y
     `modernRoleplayWalkable` distinto de `false`;
   - no está en `reserved` ni en `occupied`;
   - `findPath(map, start, celda, { fight: false, diagonals: canMoveAllDirections, blockers: occupied })`
     llega **exactamente**: no es `null`, acaba en la celda (o es `[]` con `start == celda`) y cada
     paso es contiguo al anterior con un delta del vecindario usado (8 o 4 direcciones).
4. Si ninguna sirve, respaldo: todas las celdas a Manhattan lógica 1 a 6 del ancla, ordenadas por
   (distancia, id de celda), con el mismo filtro del paso 3. La primera que sirva.
5. Si tampoco, `null` (la UI de T8 lo muestra como «Sin hueco libre»).

Determinismo: no hay azar ni reloj; `reserved` y `occupied` solo se consultan con `has`, así que el
orden de inserción no cambia el resultado. `findPath` es determinista (C5).

Coste: como mucho 20 celdas de lista y 84 de respaldo (`2r(r+1)` con `r = 6`), y `findPath` solo se
llama sobre las que pasan los filtros baratos. En los tests, una asignación de 11 seguidores sobre el
mapa 10000 tarda unos milisegundos.

## 4. Ajustes respecto a la propuesta del sprint

La propuesta de partida está en la T7 del sprint 20. Cambios y concreciones, con su motivo:

1. **`spread` usa `2·v` y `4·v`.** La propuesta dice «ejes y diagonales a distancia 2»; leído como
   Manhattan 2, las diagonales serían `(1,1)`, que en pantalla está pegada al maestro (justo debajo) y
   no abre nada. Con `2·v` los ocho huecos quedan a dos pasos del maestro en cada una de las ocho
   direcciones del mapa, que es lo que se espera de una formación «abierta».
2. **`circle` empieza arriba y gira en sentido horario en pantalla.** La propuesta pide «orden
   horario» sin punto de partida; se fija arriba (dirección 6) para que el primer hueco sea siempre el
   mismo. El anillo de Manhattan 3 no tiene celda en la vertical y empieza en la primera a la derecha
   de ella.
3. **`compact` en Manhattan 2 son solo los ejes.** Las diagonales lógicas ya son de Manhattan 2, así
   que «después Manhattan 2» añade `(2,0) (0,2) (-2,0) (0,-2)` y no repite celdas.
4. **El ancla nunca es hueco.** Ahí está el maestro; ni la lista ni el respaldo la proponen (el
   respaldo empieza en distancia 1).
5. **`modernRoleplayWalkable === false` descarta la celda.** El servidor de la 1.8.102 valida los
   caminos fuera de pelea con el terreno moderno (`CellData.modernRoleplayWalkable`, `mapdata.ts`;
   `GameCase.java:91-96`). Si el cliente eligiera una de esas celdas, el `GA001` volvería como `GA;0`
   y el héroe quedaría «Suspendido: desplazamiento rechazado» sin necesidad.
6. **«Llega exactamente» comprueba también la contigüidad.** `findPath` no descarta las celdas
   `movement 0` (cuestan +1000) y la reconstrucción corta antes de la primera (C5): puede devolver un
   tramo que no acaba en la celda o que no empieza junto a `start`. Mirar solo el último elemento no
   basta; se comprueba que cada paso sea un delta del vecindario.
7. **El respaldo recorre anillos de coordenadas, no vecinas caminables.** La propuesta habla de
   «búsqueda en anchura desde el ancla»; como la alcanzabilidad ya la decide `findPath` desde
   `start`, expandir por vecinas no añade nada y haría depender el orden de la forma del terreno. Se
   ordena por (distancia, id), como pide el sprint.
8. **Seguidor ya en su hueco.** Si `start` es la celda elegida, `findPath` da `[]` y la celda vale.
   T8 no manda `GA001` en ese caso (no hay camino que mandar) y lo da por asentado.
9. **`reserved` no bloquea el camino.** La firma solo pasa `occupied` como `blockers`; las celdas
   reservadas son destinos de otros seguidores que todavía están andando, y fuera de pelea los
   personajes se cruzan.

## 5. Dibujos

Generados por `pnpm exec tsx tools/bot/scripts/print-formations.ts --write` con la función real sobre
un mapa vacío de 15x17 (todas las celdas `movement 4`), ancla en el centro lógico `(15,0)` (celda
225), seguidores asignados en orden y cada uno reservando la suya. Posición de pantalla: `M` es el
maestro, `1..9` y `a..z` el orden de asignación y `.` las celdas libres (los rombos van al tresbolillo).
`line` gira con el último paso: con `lastStepDir = 5` (el maestro andaba hacia arriba a la izquierda)
la cola sale hacia abajo a la derecha.

<!-- formations:begin -->

`compact` (12 huecos; celdas 240, 239, 210, 211, 254, 196, 226, 224, 255, 253, 195, 197):

```text
.   .   .   .
  b   6   c
.   3   4   .
  8   M   7
.   2   1   .
  a   5   9
.   .   .   .
```

`circle` (20 huecos; celdas 196, 197, 226, 255, 254, 253, 224, 195, 182, 183, 212, 241, 270, 269, 268, 267, 238, 209, 180, 181):

```text
.   .   .   .   .
  j   k   9   a
.   8   1   2   .
  i   .   .   b
.   7   M   3   .
  h   .   .   c
.   6   5   4   .
  g   f   e   d
.   .   .   .   .
```

`spread` (16 huecos; celdas 255, 253, 195, 197, 283, 167, 227, 223, 285, 281, 165, 169, 341, 109, 229, 221):

```text
.   .   .   .   .   .   .   .   .   .
  .   .   .   .   e   .   .   .   .
.   .   .   .   .   .   .   .   .   .
  .   .   .   .   .   .   .   .   .
.   .   .   .   .   .   .   .   .   .
  .   .   b   .   6   .   c   .   .
.   .   .   .   .   .   .   .   .   .
  .   .   .   3   .   4   .   .   .
.   .   .   .   .   .   .   .   .   .
  g   .   8   .   M   .   7   .   f
.   .   .   .   .   .   .   .   .   .
  .   .   .   2   .   1   .   .   .
.   .   .   .   .   .   .   .   .   .
  .   .   a   .   5   .   9   .   .
.   .   .   .   .   .   .   .   .   .
  .   .   .   .   .   .   .   .   .
.   .   .   .   .   .   .   .   .   .
  .   .   .   .   d   .   .   .   .
.   .   .   .   .   .   .   .   .   .
```

`line` (8 huecos, sin último paso (detrás = (-1,0)); celdas 210, 195, 180, 165, 150, 135, 120, 105):

```text
.   .   .   .   .   .
  8   .   .   .   .
.   7   .   .   .   .
  .   6   .   .   .
.   .   5   .   .   .
  .   .   4   .   .
.   .   .   3   .   .
  .   .   .   2   .
.   .   .   .   1   .
  .   .   .   .   M
.   .   .   .   .   .
```

`cross` (12 huecos; celdas 240, 239, 210, 211, 255, 253, 195, 197, 270, 267, 180, 183):

```text
.   .   .   .   .
  b   .   .   c
.   7   .   8   .
  .   3   4   .
.   .   M   .   .
  .   2   1   .
.   6   .   5   .
  a   .   .   9
.   .   .   .   .
```

<!-- formations:end -->

## 6. Tests

`packages/game-core/test/heroes/formation.test.ts`, con los mapas 10000 y 4 de `fixtures/maps/` y
mapas sintéticos (`makeTestMap` del sprint 11):

| Test | Qué fija |
|---|---|
| `formationTarget: exit returns anchor` | Salida: el ancla aunque esté reservada, ocupada o sea muro |
| `formationTarget: compact table map 10000` | Once seguidores alrededor de la celda 168 (8 y 4 direcciones), salida 202 saltada |
| `formationTarget: line goes behind last step` | `b` para las direcciones 1 a 5 y sin paso; en el 10000, muros en la línea y respaldo |
| `formationTarget: skips reserved and occupied` | Reservas, ocupadas, una ocupada que cierra el único acceso y el ancla en el borde |
| `formationTarget: skips trigger and movement 1` | Cada filtro de celda, salto de nivel 2 (no) frente a 1 (sí); mapa 4 |
| `formationTarget: falls back to nearest bfs` | Respaldo por (distancia, id), hasta Manhattan 6 |
| `formationTarget: null when nothing fits` | Todo reservado, seguidor encerrado, mapa diminuto, ancla o inicio fuera |
| `formationTarget: deterministic for same input` | Misma salida con conjuntos en otro orden, sin repetir celdas |
| `formationTarget: offsets per formation on empty map` | Las cinco listas del §2, celda a celda |

## 7. Para T8 y T11

- T8 asigna en orden de hueco y reserva cada celda; con `exit` no reserva (todos al ancla).
- `occupied` son las celdas con actores que bloquean fuera de pelea (otros jugadores, C5); el
  maestro está en el ancla, que ya se excluye.
- T11 dibuja los botones de formación en una rejilla de 7x7 rombos llamando a esta función sobre un
  mapa vacío. `spread` (a 4) y el segundo anillo de `circle` no caben enteros en 7x7: T11 dibuja los
  huecos que caigan dentro (con 8 seguidores, `spread` ya cabe; `circle` también).
