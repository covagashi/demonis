# Prueba manual: pelea, sprites en la celda del estado (hallazgo 11)

- Fecha: 29-oct-2026
- Ejecutor: Opus 5.5 (`pm_fight`), worktree `pm-fight`
- Estado: **HECHO con reservas**. El invariante queda garantizado y probado; la secuencia exacta
  de la primera pelea del orquestador **no se ha podido reproducir**, así que la causa raíz de
  aquella sesión concreta no está confirmada (ver «Causa raíz»).

## Qué se pidió

Hallazgo 11 (P0): tras moverse la Arakna Inmadura, el sprite y su etiqueta se dibujaban en la 208
mientras el estado (`sessionInfo().actors`) y el servidor la tenían en la 163. Objetivo: causa
raíz, test en rojo, arreglo que garantice «sin animación en curso, cada sprite de luchador está en
la celda del estado» y test de ese invariante.

## Lo que muestran las capturas del orquestador

Pasando las capturas a celdas con `__dcTest.cellToPage` (misma cámara, mismo mapa 10297): la araña
empieza en la 343 y sus caminos son de 3 pasos de -15: 343, 298, 253, 208, 163. Entre `19-esc` y
`20-rodeo` el estado pasa de 253 a 163 (dos `GA`) y el sprite se queda en la 208, **el origen del
último camino**. Ese es exactamente el punto en que `ActorLayer.startMotion` deja la vista tras el
primer fotograma de un movimiento (`positionAt(t <= 0)` = origen del camino).

## Causa raíz

Comprobado en el código (los tres en rojo abajo):

1. `ActorLayer.startMotion`: un movimiento que llega vencido (`ahora - startedAt > duración + 3 s`)
   ponía `motion = null` **sin colocar la vista**. Si el último fotograma la había dejado en el
   origen o a mitad de camino (ventana sin fotogramas, por ejemplo en segundo plano: el ticker de
   Pixi va con `requestAnimationFrame`), se quedaba ahí para siempre: nada más la recolocaba porque
   `change()` solo coloca cuando cambia la celda y `stepMotion` solo cuando hay animación.
2. `ActorLayer.finishMotion` (`actor.moved` con `null`, lo que produce `placeFighter` tras un
   `GTM`, `GIC` o un teletransporte) saltaba las vistas sin animación, aunque estuvieran fuera de su
   celda.
3. No había reconciliación: el Flash, en cada `GTM`, coloca con `setSpritePosition` a todo
   luchador cuya secuencia no se reproduce (`dofus/aks/Game.as:477-486`, en
   `client/.pipeline-cache/loader_as/scripts/__Packages/` del checkout principal). El cliente solo
   recolocaba si el `GTM` traía una celda distinta del estado; si el estado ya era correcto y el
   sprite no, nadie lo corregía.

Lo que no está confirmado: qué entregó a la capa, en la sesión del orquestador, el movimiento
vencido (o el desplazamiento sin animación). Las hipótesis del encargo se comprobaron así:

- (a) reconciliación con `GTM`/`GIC`/`GA;5`/`GA;4`: el estado sí se corrige (`placeFighter`) y
  `WorldView` aplica el cambio (retenido hasta su `slide`/`teleport` o soltado en la microtarea);
  lo que faltaba era el caso «estado bien, sprite mal» (punto 3).
- (b) animación interrumpida por un `GA` nuevo: `moveActorAlong` parte de la posición interpolada
  y la capa termina en la celda final. Probado con un test de dos caminos seguidos y con un fuzz.
- (c) camino aplicado desde el sprite y no desde el estado: el `GA` de Demonis lleva el origen del
  servidor (`"a" + cellID_To_Code(fighter.getCell())`, `Fight.java:3745`) y la línea de tiempo
  parte de él; descartado.

Fuzz de la lógica de `WorldView.apply` (capa de actores real, `RetainedChanges` y `FxSequencer`
reales, mapa 10000): 300 semillas de 40 pasos con `GA;1` solapados, correcciones de `GTM`,
`GA;5` con su `slide`, teletransportes, `casterAnim` que bloquean la cola, diffs fusionados como
los de React, diffs aplicados hasta 6 s tarde y tramos sin fotogramas. Todas acababan con el
sprite en su celda con el código anterior: la lógica de retención no pierde cambios. El fuzz era
exploratorio y no se queda en el repositorio.

## Reproducción en vivo

Electron propio en Xvfb :88, CDP 9333, cuenta dctest1 (Tinstastaand), mapa 10297, con registro de
paquetes (`window.dc.net.onLine`) y un muestreador cada 500 ms que compara `actorToPage(id)` con
`cellToPage(celda del estado)` y anota los desfases de más de 3 s. Seis peleas: Arakna sola
(turnos que expiran con hechizo seleccionado y `Escape`), Arakna + Moskito, dos grupos de tres,
Moskito solo con pases en cola (dos turnos de monstruo seguidos) y lanzamientos fallidos con el
puntero sobre el monstruo. Ningún desfase persistente ni error en consola (solo los avisos de
suelos del mapa). La secuencia de movimientos de la araña coincide con la del orquestador
(`GA0;1;-1;...` de 3 pasos, 359, 314, 269, 253, 208, 163, 120), pero el fallo no apareció. Sin
reproducción no hay fixture de paquetes.

## Qué se hizo

- `packages/world/src/actors/ActorLayer.ts`
  - `startMotion` con movimiento vencido llama a `finishMotion` (coloca la vista y sus enlazados).
  - `finishMotion` coloca siempre, haya animación o no.
  - `keepAtRest` en cada `tick`: una vista sin animación que no está en su punto de reposo se
    recoloca (y avisa una vez por la vía `warn`). `restPoint` sale de `position`.
- `packages/world/src/fight/Retained.ts`: `unsyncedActors`, actores cuyo modelo dibujado no es el
  vigente y que nada retiene.
- `packages/world/src/WorldView.ts`, `tickFight`: en pelea y con la cola de efectos vacía, suelta
  lo retenido (`retained.settle()`) y resincroniza la capa con el modelo vigente (`change` y, si
  difiere, `move`), con aviso. Es el equivalente del `setSpritePosition` del `GTM` del Flash.
- Tests: `packages/world/test/actors/restPosition.test.ts` (3) y un caso nuevo en
  `packages/world/test/fight/retained.test.ts`.

## Tests en rojo antes del arreglo

```
× ... > a stale movement does not leave the sprite on the path
  → expected { x: 371, y: 27 } to deeply equal { x: 450.5, y: 67.5 }
× ... > a sprite with no motion is put back on its cell
  → expected { x: +0, y: +0 } to deeply equal { x: 371, y: 27 }
× ... > finishing a motion that already ended puts the sprite on its cell
  → expected { x: 1, y: 1 } to deeply equal { x: 450.5, y: 67.5 }
Tests  3 failed (3)
```

El primero es la forma exacta del hallazgo: estado en la 81, sprite en el origen del camino (36).

## Comandos

- `git merge main` (avance rápido a c607be3d, arreglos de `pm-small`).
- `pnpm check` desde `client`: biome, tsc, dependency-cruiser («no dependency violations found»)
  y vitest: 461 ficheros, 3735 tests en verde.
- `pnpm --filter @dc/world exec vitest run`: 26 ficheros, 96 tests en verde.
- `electron-vite build` y `xvfb-run -a pnpm exec playwright test --project=ui
  e2e/sprint18-fight.spec.ts`: 2 en verde. El primer intento falló con `ambiguousServer` porque el
  Docker estaba parado tras el corte de sesión; repetido tras arrancarlo el orquestador. No cambian
  capturas aprobadas.

## Desviaciones y dudas

- Sin reproducción en vivo no hay fixture ni escenario con paquetes reales del fallo; el test en
  rojo es de la capa de actores.
- La resincronización de `WorldView` avisa por consola cada vez que corrige algo: si el orquestador
  vuelve a ver el hallazgo con esta rama, el aviso «no dibujaba su modelo vigente» o «estaba fuera
  de su celda» dirá cuál de las dos redes actuó y acotará la causa. Conviene repetir la prueba
  con la consola registrada.
- Hallazgo lateral sin tocar: cada cambio de un `Actor` crea un `ActorLook` nuevo
  (`selectActorLook` memoiza por identidad del `Actor`), así que `ActorLayer.change` crea una
  `ActorView` nueva en cada movimiento. No causa el fallo, pero cuesta una vista por paso; queda
  para el backlog si se confirma en una medida.
